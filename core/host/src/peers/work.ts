// Work sent to a device that can do it (0368): asking a device of the workspace that offers it to do some work for this
// one, and answering such asking. The kinds of work are the host's (WorkKind; 1000 M4): this module says who may ask,
// about which document, and how much at once, hands what is asked to its kind, and names none. Over the control channel,
// on links let in: `work` (asked: what is asked, under its kind's name), `worked` (taken, with the record of it there, or
// not, and why), `work-stop` (stop what was asked for a document).
//
// What is asked is named, never code to run as such: the device doing it runs only what its own copy of the document
// holds, after the workspace's rules have judged that copy (its kind's to see to). Whether this device works for the
// asking one at all (its operator's choice, `forWhom`), whether that device's person may read the document, and how much
// one device may have waiting here, are this module's to say; the work itself is its kind's.
//
// A render (0368's step 4) is asked over a stream of its own (link.ts, `kuraa/work/1`), as what it makes may be far
// larger than a message: the request, then the doer's answer as lines of JSON (its progress; refused, and why; or done,
// with what it said and the file's size), then the file's bytes.
import type { Duplex } from 'node:stream';
import { randomBytes } from '../base/crypto.js';
import type { ControlMessage, PeerLink } from './link.js';
import type { Offer, OfferedFor, OfferReader } from './offers.js';
import { isHexKey } from './shapes.js';

/** A render asked of another device (0368, step 4): a document, as the asker has it committed, to a format. */
export interface RenderAsk {
  path: string;
  format: string;
  /** The document's content as the asker committed it, by its SHA-256: rendered only once the doer's is that. */
  hash: string;
  /** Its comments, for a format that takes them (0216). */
  comments?: unknown[];
}

/** What a render asked of another device came to: refused (another may be asked), or done, well or not. */
export type RenderAnswer =
  | { refused: string }
  | { ok: boolean; message: string; log: string; output: Buffer | null };

/** The largest render taken from another device: as large as one kept here. */
const MOST_OUTPUT = 256 * 1024 * 1024;
/** The longest line of a doer's answer: a render's log (200,000 characters) and what it said, as JSON. */
const MOST_LINE = 4 * 1024 * 1024;
/** The most comments sent with a render. */
const MOST_COMMENTS = 5000;

/** A render asked, as this device reads what another said: bounded, of the right shape; null where it is not. */
export function readRenderAsk(v: Record<string, unknown>): RenderAsk | null {
  if (v.kind !== 'render') return null;
  if (typeof v.path !== 'string' || !v.path || v.path.length > MOST_PATH || v.path.endsWith('/')) return null;
  if (typeof v.format !== 'string' || !/^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/.test(v.format)) return null;
  if (!isHexKey(v.hash)) return null;
  if (v.comments !== undefined && (!Array.isArray(v.comments) || v.comments.length > MOST_COMMENTS)) return null;
  return { path: v.path, format: v.format, hash: v.hash, ...(Array.isArray(v.comments) && v.comments.length ? { comments: v.comments } : {}) };
}

/** Work asked of another device, of any kind: about a document. */
export interface WorkAsk {
  path: string;
  /** The id its asker knows it by: asked again under it (a link replaced), it is joined to what it came to, not done twice (1000 A11). */
  id?: string;
}

/** What asking came to: the record of it as it was taken there, or why not. */
export type WorkAnswer = { ok: true; record: Record<string, unknown> } | { ok: false; why: string };

/** Who asked, as this device knows them: their device's key, their person's (null: none, a server), their name. */
export interface Asker {
  key: string;
  person: string | null;
  name: string;
}

/** What an asker may of the work asked, beside having it done: for its kind to do it by. */
export interface AskerMay {
  /** Whether their person may change the document (0066). */
  write(): boolean;
}

/** A kind of work's words, to a device refused and here. */
export interface WorkWords {
  /** Refused a device with no person in the workspace (a server). */
  people: string;
  /** Refused, as this device does it for no other. */
  nobody: string;
  /** Refused, as this device does it for its own person's alone. */
  own: string;
  /** Refused, as the asker has as much waiting here as one device may. */
  enough: string;
  /** Not done there, the device asked not saying why. */
  undone: string;
}

/** A kind of work offered to the workspace's other devices, and read of what they offer (0368; 1000 M4). */
export interface OfferedWork extends OfferReader {
  /** What this device offers of it now, whomever it is for; none where it can do none. */
  offers(): Promise<readonly Offer[]>;
}

/** A kind asked by a message, and answered by one: a record of it, small, what comes of it reaching the asker otherwise. */
export interface MessageWork<A extends WorkAsk = WorkAsk> extends OfferedWork {
  readonly by: 'message';
  readonly words: WorkWords;
  /** Work asked, as this device reads what another said: bounded, of the right shape; null where it is not. */
  read(v: unknown): A | null;
  /** Whom this device does it for (its operator's choice). */
  forWhom(): OfferedFor;
  /** What is done, for the log: `running r in notes.Rmd`. */
  doing(ask: A): string;
  /** Do it, for a device this one does it for, whose person may read the document. */
  do(asker: Asker, ask: A, may: AskerMay): Promise<WorkAnswer>;
  /** Stop what is done of it for a document. */
  stop?(path: string): void;
}

/** A kind of work, as a host gives it. */
export type WorkKind = OfferedWork | MessageWork;

const byMessage = (k: WorkKind): k is MessageWork => 'by' in k && k.by === 'message';

/** What the work module reaches of its peers and host (workElsewhere.ts builds it). */
export interface WorkContext {
  /** The kinds of work this device's host does and asks for. */
  kinds: readonly WorkKind[];
  /** Whom this device runs code for (its operator's: 0368). */
  runFor(): OfferedFor;
  /** This device's person's key; null: none (a server). */
  myPerson(): string | null;
  /** Who a device of the workspace is, as this device knows it; null: no one here, or out. */
  asker(key: string): Promise<Asker | null>;
  /** Whether a device's person may read a document (0066). */
  mayRead(key: string, path: string): boolean;
  /** Whether a device's person may change a document (0066). */
  mayWrite(key: string, path: string): boolean;
  /** Whom this device renders for without running code (its operator's: 0368; its own person's devices by default). */
  renderFor(): OfferedFor;
  /**
   * Render it, as the host would for a person here, with this device's own renderers only, once its copy of the
   * document is the asker's; with code only where `mayRunCode`. Refused (why) where it will not; else what it made.
   */
  render(asker: Asker, ask: RenderAsk, mayRunCode: boolean, progress: (m: string) => void, signal: AbortSignal): Promise<RenderAnswer>;
  log(m: string): void;
}

/** How long an answer is waited for: the doer may first wait for the document to reach it (device-work.ts, RUN_SYNC_MS). */
export const ANSWER_MS = 45_000;
/**
 * How long what was asked of a device whose link closed waits for it to connect again (1000 A11): a link is replaced
 * by closing the old one first (node.ts, linkUp), and the device still runs what it was asked. Asked again on its new
 * link, where the doer joins it to the run it has; not back by then, answered as not done, and the next device asked.
 */
export const BACK_WITHIN_MS = 10_000;
/** How long work asked here is known by its id, so that what is asked again (a link replaced) is joined, not done twice. */
const KNOWN_MS = 2 * ANSWER_MS;
/** The most work known by its id at once. */
const MOST_KNOWN = 500;
/** The most work one device may have asked here and not yet answered (taken, or refused), of every kind together. */
const MOST_ASKED = 8;
/** The longest a path asked about may be. */
export const MOST_PATH = 4096;
/** What a device is told that asks what this one cannot read, or a kind of work it knows nothing of. */
const NOT_UNDERSTOOD = 'That is not work this device understands.';

export class Work {
  /** Asked of other devices, not yet answered: by id. */
  private readonly asked = new Map<string, { key: string; kind: string; ask: WorkAsk; done: (a: WorkAnswer) => void; timer: NodeJS.Timeout }>();
  /** Devices whose link closed with something asked of them, until they are back or BACK_WITHIN_MS is up (1000 A11). */
  private readonly away = new Map<string, NodeJS.Timeout>();
  /** Work asked here under its asker's id, by device, kind and id (1000 A11): what each came to, joined where asked again. */
  private readonly known = new Map<string, { at: number; answer: Promise<WorkAnswer> }>();
  /** What this device asked other devices for by message, by document: whom to tell when it is to stop. */
  private readonly askedFor = new Map<string, Set<string>>();
  /** How much other devices have asked here and is not yet answered, by device. */
  private readonly answering = new Map<string, number>();

  constructor(private readonly ctx: WorkContext, private readonly o: { backWithinMs?: number } = {}) {}

  /** Ask `link`'s device to do some work of a kind; its answer, or why not (gone, or no answer in time). */
  ask(link: PeerLink, kind: string, ask: WorkAsk, ms = ANSWER_MS): Promise<WorkAnswer> {
    const id = randomBytes(12).toString('hex');
    return new Promise<WorkAnswer>((resolve) => {
      const timer = setTimeout(() => this.answered(id, { ok: false, why: 'The other device did not answer in time.' }), ms);
      timer.unref();
      this.asked.set(id, { key: link.key, kind, ask, done: resolve, timer });
      if (!this.askedFor.has(ask.path)) this.askedFor.set(ask.path, new Set());
      this.askedFor.get(ask.path)!.add(link.key);
      link.send({ type: 'work', id, [kind]: ask });
    });
  }

  /** Stop what is done for a document on every device this one asked for some of it. */
  stopAsked(path: string, links: (key: string) => PeerLink | undefined): void {
    for (const key of this.askedFor.get(path) ?? []) links(key)?.send({ type: 'work-stop', path });
  }

  /** A device went away: what was asked of it is answered, as not done. */
  gone(key: string): void {
    clearTimeout(this.away.get(key));
    this.away.delete(key);
    for (const [id, a] of this.asked) if (a.key === key) this.answered(id, { ok: false, why: 'The other device went offline.' });
  }

  /**
   * A device's link closed, and it has no other (1000 A11): what was asked of it waits for it to connect again (back),
   * as a link replaced closes first; gone, if it is not back within BACK_WITHIN_MS. The guard is the device's, not the
   * link's, which is never there by the time its successor is.
   */
  lost(key: string): void {
    if (this.away.has(key) || ![...this.asked.values()].some((a) => a.key === key)) return;
    const timer = setTimeout(() => this.gone(key), this.o.backWithinMs ?? BACK_WITHIN_MS);
    timer.unref();
    this.away.set(key, timer);
  }

  /**
   * A device let in again (1000 A11): what was asked of it while its link closed is asked again on the new one, under
   * the same ids (the work's own, made by this device), so the doer joins what it has rather than starting another.
   */
  back(link: PeerLink): void {
    const timer = this.away.get(link.key);
    if (!timer) return;
    clearTimeout(timer);
    this.away.delete(link.key);
    for (const [id, a] of this.asked) if (a.key === link.key) link.send({ type: 'work', id, [a.kind]: a.ask });
  }

  private answered(id: string, answer: WorkAnswer): void {
    const a = this.asked.get(id);
    if (!a) return;
    clearTimeout(a.timer);
    this.asked.delete(id);
    a.done(answer);
  }

  /** The kind of work of a name that is asked by message, where this device's host has it. */
  private kind(name: string): MessageWork | undefined {
    return this.ctx.kinds.filter(byMessage).find((k) => k.kind === name);
  }

  /** A message about work, from a device of this workspace let in (node.ts). */
  received(link: PeerLink, m: Extract<ControlMessage, { type: 'work' | 'worked' | 'work-stop' }>): void {
    // Of its shape (messages.ts, as it came): what it says is checked here for what it may ask.
    if (m.type === 'worked') {
      const a = this.asked.get(m.id);
      // Only the device asked answers.
      if (!a || a.key !== link.key) return;
      this.answered(m.id, m.ok && m.record ? { ok: true, record: m.record as Record<string, unknown> } : { ok: false, why: m.why?.slice(0, 2000) ?? this.kind(a.kind)?.words.undone ?? 'The other device did not do it.' });
      return;
    }
    if (m.type === 'work-stop') {
      // Stopped by a device whose person may read the document: as anyone with it open may stop its runs (0011).
      if (this.ctx.mayRead(link.key, m.path)) for (const k of this.ctx.kinds) if (byMessage(k)) k.stop?.(m.path);
      return;
    }
    void this.serveOnce(link, m).then(
      (answer) => link.send({ type: 'worked', id: m.id, ...answer }),
      (e: Error) => link.send({ type: 'worked', id: m.id, ok: false, why: e.message }),
    );
  }

  /**
   * Work asked of this device by message, of the kind it is said under, once for each id (1000 A11): what its asker asks
   * again under its id (its link replaced while this device took it) is joined to what it came to, not done again; what
   * was refused may be asked again. Without an id (a run of a release before 0368's step 5) it is served each time.
   */
  private serveOnce(link: PeerLink, m: Extract<ControlMessage, { type: 'work' }>): Promise<WorkAnswer> {
    const kind = this.ctx.kinds.filter(byMessage).find((k) => Object.hasOwn(m, k.kind));
    const ask = kind?.read(m[kind.kind]);
    if (!kind || !ask) return Promise.resolve({ ok: false, why: NOT_UNDERSTOOD });
    if (!ask.id) return this.serve(link, m.id, kind, ask);
    const key = `${link.key} ${kind.kind} ${ask.id}`;
    const now = Date.now();
    for (const [k, r] of this.known) {
      if (now - r.at < KNOWN_MS && this.known.size < MOST_KNOWN) break;
      this.known.delete(k);
    }
    const was = this.known.get(key);
    if (was) {
      this.ctx.log(`peers: ${kind.kind} ${ask.id} asked again by ${link.key.slice(0, 8)}…: joined to the one it has here`);
      return was.answer;
    }
    const answer = this.serve(link, m.id, kind, ask);
    const entry = { at: now, answer };
    this.known.set(key, entry);
    // Refused, or failed: asked again, served again.
    const forget = () => {
      if (this.known.get(key) === entry) this.known.delete(key);
    };
    answer.then((a) => !a.ok && forget(), forget);
    return answer;
  }

  /**
   * Ask `link`'s device to render a document (0368, step 4): its progress told as it goes; what it made, or why not.
   * Aborted (`signal`): the stream closed, which the doer takes as no longer wanted.
   */
  askRender(link: PeerLink, ask: RenderAsk, progress: (m: string) => void, signal: AbortSignal): Promise<RenderAnswer> {
    return new Promise<RenderAnswer>((resolve) => {
      let settled = false;
      const settle = (a: RenderAnswer) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', aborted);
        resolve(a);
      };
      const aborted = () => {
        stream?.destroy();
        settle({ ok: false, message: 'The render was stopped.', log: '', output: null });
      };
      let stream: Duplex | null = null;
      if (signal.aborted) return aborted();
      signal.addEventListener('abort', aborted, { once: true });
      stream = link.openWork({ kind: 'render', ...ask });
      const s = stream;
      const reader = answerReader(progress, (a) => {
        settle(a);
        s.destroy();
      });
      s.on('data', (b: Buffer) => reader.take(b));
      for (const e of ['end', 'error', 'close']) s.on(e, () => settle(reader.ended()));
    });
  }

  /** A render asked of this device over a stream (node.ts), answered on it. */
  receivedStream(link: PeerLink, v: Record<string, unknown>, stream: Duplex): void {
    const line = (o: object) => {
      if (!stream.destroyed) stream.write(`${JSON.stringify(o)}\n`);
    };
    const stop = new AbortController();
    let answered = false;
    // Closed before it was answered: no longer wanted.
    stream.on('close', () => {
      if (!answered) stop.abort();
    });
    stream.on('error', () => undefined);
    // Nothing more is read from the asker: its request was all.
    stream.resume();
    const end = () => {
      answered = true;
      if (!stream.destroyed) stream.end();
    };
    void this.serveRender(link, v, (m) => line({ progress: m.slice(0, 2000) }), stop.signal).then(
      (a) => {
        if ('refused' in a) line({ refused: a.refused.slice(0, 2000) });
        else {
          line({ done: true, ok: a.ok, message: a.message.slice(0, 20_000), log: a.log.slice(-200_000), size: a.output?.length ?? 0 });
          if (a.output?.length && !stream.destroyed) stream.write(a.output);
        }
        end();
      },
      (e: Error) => {
        line({ refused: e.message.slice(0, 2000) });
        end();
      },
    );
  }

  /** A render asked of this device: whether it renders for that device, then the host's to do. */
  private async serveRender(link: PeerLink, v: Record<string, unknown>, progress: (m: string) => void, signal: AbortSignal): Promise<RenderAnswer> {
    const ask = readRenderAsk(v);
    if (!ask) return { refused: NOT_UNDERSTOOD };
    const asker = await this.ctx.asker(link.key);
    if (!asker?.person) return { refused: 'This device renders only for people in the workspace.' };
    const mine = asker.person === this.ctx.myPerson();
    const allows = (f: OfferedFor) => f === 'members' || (f === 'own' && mine);
    const plain = allows(this.ctx.renderFor());
    const withCode = allows(this.ctx.runFor());
    if (!plain && !withCode) return { refused: 'This device does not render for other devices.' };
    if (!this.ctx.mayRead(link.key, ask.path)) return { refused: 'You may not read that document.' };
    const now = this.answering.get(link.key) ?? 0;
    if (now >= MOST_ASKED) return { refused: 'This device has enough of your work waiting: try again once it is done.' };
    this.answering.set(link.key, now + 1);
    try {
      this.ctx.log(`peers: rendering ${ask.path} to ${ask.format} for ${asker.name} (${link.key.slice(0, 8)}…)`);
      // With code only for those it runs code for: a render that needs code is refused for the others, saying so.
      return await this.ctx.render(asker, ask, withCode, progress, signal);
    } finally {
      const left = (this.answering.get(link.key) ?? 1) - 1;
      if (left > 0) this.answering.set(link.key, left);
      else this.answering.delete(link.key);
    }
  }

  /** Work asked of this device: whether it does it for that device, then its kind's to do. */
  private async serve(link: PeerLink, id: string, kind: MessageWork, ask: WorkAsk): Promise<WorkAnswer> {
    const refused = (why: string): WorkAnswer => ({ ok: false, why });
    const asker = await this.ctx.asker(link.key);
    // A person's device in this workspace: a server asks for nothing (0099: it authors nothing).
    if (!asker?.person) return refused(kind.words.people);
    const forWhom = kind.forWhom();
    if (forWhom === 'nobody') return refused(kind.words.nobody);
    if (forWhom === 'own' && asker.person !== this.ctx.myPerson()) return refused(kind.words.own);
    if (!this.ctx.mayRead(link.key, ask.path)) return refused('You may not read that document.');
    const now = this.answering.get(link.key) ?? 0;
    if (now >= MOST_ASKED) return refused(kind.words.enough);
    this.answering.set(link.key, now + 1);
    try {
      this.ctx.log(`peers: ${kind.doing(ask)} for ${asker.name} (${link.key.slice(0, 8)}…), asked ${id.slice(0, 8)}`);
      return await kind.do(asker, ask, { write: () => this.ctx.mayWrite(link.key, ask.path) });
    } finally {
      const left = (this.answering.get(link.key) ?? 1) - 1;
      if (left > 0) this.answering.set(link.key, left);
      else this.answering.delete(link.key);
    }
  }
}

/**
 * The doer's answer read as it comes (0368): its lines of JSON (progress, told; refused; done, with the file's size),
 * then the file's bytes. `answered` once it is all there; `ended` says what it came to where the stream ended first.
 */
export function answerReader(progress: (m: string) => void, answered: (a: RenderAnswer) => void): { take(b: Buffer): void; ended(): RenderAnswer } {
  let head = Buffer.alloc(0);
  let done: { ok: boolean; message: string; log: string; size: number } | null = null;
  const body: Buffer[] = [];
  let got = 0;
  let over: RenderAnswer | null = null;
  const finish = (a: RenderAnswer) => {
    if (over) return;
    over = a;
    answered(a);
  };
  const lost = (): RenderAnswer => ({ refused: 'The other device stopped answering.' });
  const bodyIn = (b: Buffer) => {
    if (!done || over) return;
    const piece = b.subarray(0, done.size - got);
    body.push(piece);
    got += piece.length;
    if (got >= done.size) finish({ ok: done.ok, message: done.message, log: done.log, output: Buffer.concat(body) });
  };
  return {
    take(b: Buffer) {
      if (over) return;
      if (done) return bodyIn(b);
      head = Buffer.concat([head, b]);
      for (;;) {
        const nl = head.indexOf(10);
        if (nl < 0) {
          if (head.length > MOST_LINE) finish(lost());
          return;
        }
        const text = head.subarray(0, nl).toString('utf8');
        head = head.subarray(nl + 1);
        let m: Record<string, unknown>;
        try {
          m = JSON.parse(text) as Record<string, unknown>;
        } catch {
          return finish(lost());
        }
        if (!m || typeof m !== 'object') return finish(lost());
        if (typeof m.progress === 'string') progress(m.progress.slice(0, 2000));
        else if (typeof m.refused === 'string') return finish({ refused: m.refused.slice(0, 2000) });
        else if (m.done === true) {
          const size = typeof m.size === 'number' && Number.isInteger(m.size) && m.size >= 0 && m.size <= MOST_OUTPUT ? m.size : -1;
          if (size < 0) return finish(lost());
          const message = typeof m.message === 'string' ? m.message.slice(0, 20_000) : '';
          const log = typeof m.log === 'string' ? m.log.slice(-200_000) : '';
          if (!size) return finish({ ok: false, message: message || 'The other device made nothing.', log, output: null });
          done = { ok: m.ok === true, message, log, size };
          const rest = head;
          head = Buffer.alloc(0);
          if (rest.length) bodyIn(rest);
          return;
        }
      }
    },
    ended: () => over ?? lost(),
  };
}
