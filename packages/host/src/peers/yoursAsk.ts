// A server device asking its person's own computers for their workspaces (0467). A server device (0170) cannot read the list of
// your workspaces in your settings: it is sealed with your settings key (0376, 0454), which no server device or server
// holds. So, as you ask from the browser, the server device asks your computers it is connected to through your settings (`yours`,
// on their control channel), and they answer: which workspaces they know of that the server device does not hold (`list`), or
// what one of them is copied by (`entry`: its secret and the devices that hold it), which the server device then copies as any
// device of yours does.
//
// What the server could ask for itself it must not get: so each ask is signed by one of your present keys (0174), which
// only your browser holds, unlocked by your passkey, over the asking device's key, what is asked, when and a nonce. A
// computer answers only an ask so signed, by a key your identity vouched for and no server holds, from a device of
// yours, within minutes, once. This module carries the asking and the answers; whether one is answered, and how, is
// the answering hub's (`YoursAnswerer`).
import * as z from 'zod';
import { yoursAskText } from '@kuraa-writer/kernel/signed';
import { randomBytes } from '../base/crypto.js';
import type { ControlMessage, PeerLink } from './link.js';
import { hexKey, parsed, signature } from './shapes.js';

/** What a server device asks of your computers: the list, or one workspace's entry. */
export interface YoursAsk {
  op: 'list' | 'entry';
  /** The workspace's own id, for `entry`; null for `list`. */
  workspace: string | null;
  /** The workspaces the asking device holds, by their own ids: not offered back. */
  held: string[];
  /** When it was asked (ms since 1970). */
  at: number;
  nonce: string;
  /** The present key that signed it (hex), and its signature over `yoursAskMessage`. */
  key: string;
  signature: string;
}

/** What a present key signs for an ask: the asking device's key binds it to that device alone. */
export function yoursAskMessage(device: string, a: Pick<YoursAsk, 'op' | 'workspace' | 'at' | 'nonce'>): Buffer {
  return Buffer.from(yoursAskText(device, a.op, a.workspace ?? '', a.at, a.nonce));
}

/** A new nonce for an ask. */
export const yoursNonce = (): string => randomBytes(16).toString('hex');

/** The most workspace ids an ask says it holds. */
const MOST_HELD = 2000;
const workspaceId = z.string().regex(/^[0-9a-f]{16,128}$/);
const asked = {
  held: z.array(workspaceId).max(MOST_HELD),
  at: z.number().int().refine(Number.isSafeInteger),
  nonce: z.string().regex(/^[0-9a-f]{32}$/),
  key: hexKey,
  signature,
};
/** An ask, as an answering device takes one: the list (no workspace), or one workspace's entry. */
const yoursAsk = z.discriminatedUnion('op', [
  z.object({ op: z.literal('list'), workspace: z.null(), ...asked }),
  z.object({ op: z.literal('entry'), workspace: workspaceId, ...asked }),
]);

/** An ask, as an answering device reads what another said: bounded, of the right shape; null where it is not. */
export const readYoursAsk = (v: unknown): YoursAsk | null => parsed(yoursAsk, v);

/** How an answering device answers an ask from a device it is connected to (its key): what to send back, or why not (thrown). */
export type YoursAnswerer = (asker: string, ask: YoursAsk) => Promise<unknown>;

/** A device asked that keeps no list of your workspaces (another server device of yours): why, as it says it. */
export const NOT_A_COMPUTER = 'it is not a computer that keeps your list of workspaces';

/** How long an answer is waited for. */
export const YOURS_ANSWER_MS = 20_000;
/** The most asks one device may have waiting here for an answer. */
const MOST_WAITING = 4;

type YoursMessage = Extract<ControlMessage, { type: 'yours' | 'yours-answer' }>;

/** The asking and answering, on one workspace's links (your settings'). */
export class YoursAsking {
  private readonly waiting = new Map<string, { link: PeerLink; done(answer: { ok: true; answer: unknown } | { ok: false; why: string }): void }>();
  /** Asks of each device being answered here now. */
  private readonly answering = new Map<string, number>();

  constructor(private readonly answerer: YoursAnswerer | null, private readonly log: (m: string) => void) {}

  /** Ask a device; its answer, or why not (thrown): refused there, no answer in time, or the link closed. */
  ask(link: PeerLink, ask: YoursAsk, ms = YOURS_ANSWER_MS): Promise<unknown> {
    const id = randomBytes(12).toString('base64url');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish({ ok: false, why: 'it did not answer (it may run an older Kuraa)' }), ms);
      timer.unref?.();
      const finish = (a: { ok: true; answer: unknown } | { ok: false; why: string }) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        if (a.ok) resolve(a.answer);
        else reject(new Error(a.why));
      };
      this.waiting.set(id, { link, done: finish });
      link.send({ type: 'yours', id, ask });
    });
  }

  received(link: PeerLink, m: YoursMessage): void {
    // Of its shape (messages.ts, as it came); the ask in it, read here (readYoursAsk), as one not understood is answered so.
    if (m.type === 'yours-answer') {
      const w = this.waiting.get(m.id);
      if (!w || w.link !== link) return;
      w.done(m.ok ? { ok: true, answer: m.answer } : { ok: false, why: m.why?.slice(0, 500) ?? 'refused' });
      return;
    }
    const refuse = (why: string) => link.send({ type: 'yours-answer', id: m.id, ok: false, why });
    if (!this.answerer) return refuse(NOT_A_COMPUTER);
    const ask = readYoursAsk(m.ask);
    if (!ask) return refuse('the ask was not understood');
    const n = this.answering.get(link.key) ?? 0;
    if (n >= MOST_WAITING) return refuse('too many asks at once');
    this.answering.set(link.key, n + 1);
    void this.answerer(link.key, ask).then(
      (answer) => link.send({ type: 'yours-answer', id: m.id, ok: true, answer }),
      (e: Error) => {
        this.log(`peers: an ask for your workspaces refused: ${e.message}`);
        refuse(e.message);
      },
    ).finally(() => {
      const left = (this.answering.get(link.key) ?? 1) - 1;
      if (left > 0) this.answering.set(link.key, left);
      else this.answering.delete(link.key);
    });
  }

  /** Links closing: what waits on them is answered now. */
  closed(link: PeerLink): void {
    for (const w of [...this.waiting.values()]) if (w.link === link) w.done({ ok: false, why: 'the connection closed' });
  }

  close(): void {
    for (const w of [...this.waiting.values()]) w.done({ ok: false, why: 'closing' });
  }
}
