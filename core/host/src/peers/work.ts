// Work sent to a device that can do it (0368): asking a device of the workspace that offers it to do some work for this
// one, and answering such asking. The kinds of work are the host's (WorkKind; 1000 M4: Kuraa's runs and renders are
// run-work.ts and render-work.ts): this module says who may ask, about which document, and how much at once, hands what
// is asked to its kind, and names none. Over the control channel, on links let in: `work` (asked: what is asked, under its
// kind's name), `worked` (taken, with the record of it there, or not, and why), `work-stop` (stop what was asked for a
// document), `work-unwanted` (what was asked under this id is no longer wanted: its asker gave up waiting, and may have
// asked another device; 1000 A11). Work asked over a stream is told so by its stream closing.
//
// What is asked is named, never code to run as such: the device doing it runs only what its own copy of the document
// holds, after the workspace's rules have judged that copy (its kind's to see to). Whether this device works for the
// asking one at all (its operator's choice, `forWhom`), whether that device's person may read the document, and how much
// one device may have waiting here, are this module's to say; the work itself is its kind's.
//
// Work that makes a file (0368's step 4) is asked over a stream of its own (link.ts, `kuraa/work/1`), as what it makes
// may be far larger than a message: the request, with its `kind`, then the doer's answer as lines of JSON (its progress;
// refused, and why; or done, with what it said and the file's size), then the file's bytes.
import type { Duplex } from 'node:stream';
import { randomBytes } from '../base/crypto.js';
import type { ControlMessage, PeerLink } from './link.js';
import type { Offer, OfferedFor, OfferReader } from './offers.js';

/** What work asked over a stream came to: refused (another device may be asked), or done, well or not, with what it said and the file it made. */
export type WorkMade =
  | { refused: string }
  | { ok: boolean; message: string; log: string; output: Buffer | null };

/** The largest file taken from another device: as large as a render kept here. */
const MOST_OUTPUT = 256 * 1024 * 1024;
/** The longest line of a doer's answer: its log (200,000 characters) and what it said, as JSON. */
const MOST_LINE = 4 * 1024 * 1024;

/** Work asked of another device, of any kind: about a document. */
export interface WorkAsk {
  path: string;
  /** The id its asker knows it by: asked again under it (a link replaced), it is joined to what it came to, not done twice (1000 A11). */
  id?: string;
}

/** What asking came to: the record of it as it was taken there, or why not. */
export type WorkAnswer = { ok: true; record: Record<string, unknown> } | { ok: false; why: string; /** Its asker's person stopped it: no other device is asked. */ stopped?: true };

/** Who asked, as this device knows them: their device's key, their person's (null: none, a server), their name. */
export interface Asker {
  key: string;
  person: string | null;
  name: string;
}

/** What an asker may of the work asked, beside having it done: for its kind to do it by. */
export interface AskerMay {
  /** Whether what is for these is for them too: the members, or this device's person's own where they are. */
  have(offered: OfferedFor): boolean;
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
  /** Not done there, the device asked not saying why; or, over a stream, stopped from here. */
  undone: string;
}

/** A kind of work done for the workspace's other devices. */
export interface AskedWork<A extends WorkAsk = WorkAsk> extends OfferReader {
  /** What this device offers of it now, whomever it is for; none where it can do none. */
  offers(): Promise<readonly Offer[]>;
  readonly words: WorkWords;
  /** Work asked, as this device reads what another said: bounded, of the right shape; null where it is not. */
  read(v: unknown): A | null;
  /** Whom this device does it for (its operator's choice). */
  forWhom(): OfferedFor;
  /** What is done, for the log: `running r in notes.Rmd`. */
  doing(ask: A): string;
}

/** A kind asked by a message, and answered by one: a record of it, small, what comes of it reaching the asker otherwise. */
export interface MessageWork<A extends WorkAsk = WorkAsk> extends AskedWork<A> {
  readonly by: 'message';
  /**
   * Do it, for a device this one does it for, whose person may read the document. `signal` is aborted once that device no
   * longer wants it (1000 A11), as it is taken or after, its answer never having reached it: what can be stopped of it
   * is, and what cannot leaves nothing behind, as another device may have been asked for the same.
   */
  do(asker: Asker, ask: A, may: AskerMay, signal: AbortSignal): Promise<WorkAnswer>;
  /** Stop what is done of it for a document. */
  stop?(path: string): void;
}

/** A kind asked over a stream of its own, and answered on it: its progress, then the file it makes. */
export interface StreamWork<A extends WorkAsk = WorkAsk> extends AskedWork<A> {
  readonly by: 'stream';
  /** Do it, as MessageWork.do; `signal` aborted once it is no longer wanted. */
  do(asker: Asker, ask: A, may: AskerMay, progress: (m: string) => void, signal: AbortSignal): Promise<WorkMade>;
}

/** A kind of work between devices, as a host gives it: offered, asked for and done under its name (`kind`). */
export type WorkKind = MessageWork | StreamWork;

/** What the work module reaches of its peers and host (workElsewhere.ts builds it). */
export interface WorkContext {
  /** The kinds of work this device's host does and asks for. */
  kinds: readonly WorkKind[];
  /** This device's person's key; null: none (a server). */
  myPerson(): string | null;
  /** Who a device of the workspace is, as this device knows it; null: no one here, or out. */
  asker(key: string): Promise<Asker | null>;
  /** Whether a device's person may read a document (0066). */
  mayRead(key: string, path: string): boolean;
  /** Whether a device's person may change a document (0066). */
  mayWrite(key: string, path: string): boolean;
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

/** Work this device was asked by message (1000 A11). */
interface Taken {
  /** Aborted once its asker no longer wants it. */
  stop: AbortController;
  /** The link it was last answered on, as taken; null until then. */
  answeredOn: PeerLink | null;
}

/** Under what work asked of this device is kept: who asked, and the ask's id. */
const askedBy = (link: PeerLink, id: string) => `${link.key} ${id}`;

export class Work {
  /** Asked of other devices, not yet answered: by id, with the link it was last asked on. */
  private readonly asked = new Map<string, { key: string; link: PeerLink; kind: string; ask: WorkAsk; done: (a: WorkAnswer) => void; timer: NodeJS.Timeout }>();
  /** Devices whose link closed with something asked of them, until they are back or BACK_WITHIN_MS is up (1000 A11). */
  private readonly away = new Map<string, NodeJS.Timeout>();
  /**
   * What this device gave up asking other devices for (1000 A11): by device, each ask's id, with when the device was told
   * (null: not yet, there being no link to it). Told again as it is let in, where its link went soon after.
   */
  private readonly unwanted = new Map<string, Map<string, number | null>>();
  /** Work asked here under its asker's id, by device, kind and id (1000 A11): what each came to, joined where asked again. */
  private readonly known = new Map<string, { at: number; answer: Promise<WorkAnswer>; taken: Taken }>();
  /** Work asked here by message, by device and the ask's id (askedBy): to stop where its asker no longer wants it. */
  private readonly taken = new Map<string, Taken>();
  /** What this device asked other devices for by message, by document: whom to tell when it is to stop, and the asks' ids. */
  private readonly askedFor = new Map<string, Map<string, Set<string>>>();
  /** How much other devices have asked here and is not yet answered, by device. */
  private readonly answering = new Map<string, number>();

  constructor(private readonly ctx: WorkContext, private readonly o: { backWithinMs?: number } = {}) {}

  /** Ask `link`'s device to do some work of a kind; its answer, or why not (gone, or no answer in time: it is told to stop, 1000 A11). */
  ask(link: PeerLink, kind: string, ask: WorkAsk, ms = ANSWER_MS): Promise<WorkAnswer> {
    const id = randomBytes(12).toString('hex');
    return new Promise<WorkAnswer>((resolve) => {
      const timer = setTimeout(() => this.giveUp(id, { ok: false, why: 'The other device did not answer in time.' }), ms);
      timer.unref();
      this.asked.set(id, { key: link.key, link, kind, ask, done: resolve, timer });
      let devices = this.askedFor.get(ask.path);
      if (!devices) this.askedFor.set(ask.path, (devices = new Map()));
      const ids = devices.get(link.key) ?? new Set();
      devices.set(link.key, ids.add(id));
      if (ids.size > MOST_KNOWN) ids.delete(ids.values().next().value!);
      link.send({ type: 'work', id, [kind]: ask });
    });
  }

  /**
   * Stop what is done for a document on every device this one asked for some of it: what no device has taken yet too,
   * which another would else be asked for next, or this one take a moment after (1000 A11). A device not connected now
   * is told as it is let in again: of what it was asked, by id, never of the document, where others may run by then.
   */
  stopAsked(path: string, links: (key: string) => PeerLink | undefined): void {
    for (const [id, a] of this.asked) if (a.ask.path === path) this.giveUp(id, { ok: false, why: 'It was stopped.', stopped: true });
    for (const [key, ids] of this.askedFor.get(path) ?? []) {
      const link = links(key);
      if (link) link.send({ type: 'work-stop', path });
      else for (const id of ids) this.unwant(key, id);
      ids.clear();
    }
  }

  /** What was asked is waited for no more: answered here, as not done, and its device told, so that it does not go on with it (1000 A11). */
  private giveUp(id: string, answer: WorkAnswer): void {
    const a = this.asked.get(id);
    if (!a) return;
    this.answered(id, answer);
    this.unwant(a.key, id, this.away.has(a.key) ? undefined : a.link);
  }

  /** Tell a device that what it was asked under an id is no longer wanted: on `link`, or, without one open, as it is let in again (back). */
  private unwant(key: string, id: string, link?: PeerLink): void {
    let ids = this.unwanted.get(key);
    if (!ids) this.unwanted.set(key, (ids = new Map()));
    const now = link && !link.closed;
    ids.set(id, now ? Date.now() : null);
    if (ids.size > MOST_KNOWN) ids.delete(ids.keys().next().value!);
    if (now) link.send({ type: 'work-unwanted', id });
  }

  /** A device went away: what was asked of it is answered, as not done, and it is told so if it comes back. */
  gone(key: string): void {
    for (const [id, a] of this.asked) {
      if (a.key !== key) continue;
      this.answered(id, { ok: false, why: 'The other device went offline.' });
      this.unwant(key, id);
    }
    clearTimeout(this.away.get(key));
    this.away.delete(key);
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
   * the same ids (the work's own, made by this device), so the doer joins what it has rather than starting another. And
   * told first what is no longer wanted of what it was asked before, which it may not have heard.
   */
  back(link: PeerLink): void {
    const ids = this.unwanted.get(link.key);
    this.unwanted.delete(link.key);
    // Told longer ago, on a link that has stood since: it heard.
    for (const [id, at] of ids ?? []) if (at === null || Date.now() - at < KNOWN_MS) this.unwant(link.key, id, link);
    const timer = this.away.get(link.key);
    if (!timer) return;
    clearTimeout(timer);
    this.away.delete(link.key);
    for (const [id, a] of this.asked) {
      if (a.key !== link.key) continue;
      a.link = link;
      link.send({ type: 'work', id, [a.kind]: a.ask });
    }
  }

  private answered(id: string, answer: WorkAnswer): void {
    const a = this.asked.get(id);
    if (!a) return;
    clearTimeout(a.timer);
    this.asked.delete(id);
    a.done(answer);
  }

  /** A message about work, from a device of this workspace let in (node.ts). */
  received(link: PeerLink, m: Extract<ControlMessage, { type: 'work' | 'worked' | 'work-stop' | 'work-unwanted' }>): void {
    // Of its shape (messages.ts, as it came): what it says is checked here for what it may ask.
    if (m.type === 'worked') {
      const a = this.asked.get(m.id);
      // Only the device asked answers.
      if (!a || a.key !== link.key) return;
      this.answered(m.id, m.ok && m.record ? { ok: true, record: m.record as Record<string, unknown> } : { ok: false, why: m.why?.slice(0, 2000) ?? this.ctx.kinds.find((k) => k.kind === a.kind)?.words.undone ?? 'The other device did not do it.' });
      return;
    }
    if (m.type === 'work-stop') {
      // Stopped by a device whose person may read the document: as anyone with it open may stop its runs (0011).
      if (this.ctx.mayRead(link.key, m.path)) for (const k of this.ctx.kinds) if (k.by === 'message') k.stop?.(m.path);
      return;
    }
    if (m.type === 'work-unwanted') return this.noLongerWanted(link, m.id);
    const key = askedBy(link, m.id);
    const taken: Taken = this.taken.get(key) ?? { stop: new AbortController(), answeredOn: null };
    this.taken.set(key, taken);
    if (this.taken.size > MOST_KNOWN) this.taken.delete(this.taken.keys().next().value!);
    const answer = (a: WorkAnswer) => {
      // No longer wanted: thrown away, whatever it came to.
      if (taken.stop.signal.aborted) return;
      if (!a.ok) this.taken.delete(key);
      else if (!link.closed) taken.answeredOn = link;
      link.send({ type: 'worked', id: m.id, ...a });
    };
    void this.serveOnce(link, m, taken).then(answer, (e: Error) => answer({ ok: false, why: e.message }));
  }

  /**
   * What this device was asked under an id is no longer wanted by the device that asked it (1000 A11), which alone may
   * say so (ids are kept by who asked): stopped, by its kind. Not where the answer went on this same link: the two
   * crossed, and the asker had it. An answer that went on a link closed since may never have come: stopped.
   */
  private noLongerWanted(link: PeerLink, id: string): void {
    const taken = this.taken.get(askedBy(link, id));
    this.taken.delete(askedBy(link, id));
    if (!taken || taken.answeredOn === link) return;
    this.ctx.log(`peers: what ${link.key.slice(0, 8)}… asked (${id.slice(0, 8)}) is no longer wanted: stopped`);
    // Asked again under the work's own id, it is done anew, not joined to what stops.
    for (const [k, r] of this.known) if (r.taken === taken) this.known.delete(k);
    taken.stop.abort();
  }

  /**
   * Work asked of this device by message, of the kind it is said under, once for each id (1000 A11): what its asker asks
   * again under its id (its link replaced while this device took it) is joined to what it came to, not done again; what
   * was refused may be asked again. Without an id (a run of a release before 0368's step 5) it is served each time.
   */
  private serveOnce(link: PeerLink, m: Extract<ControlMessage, { type: 'work' }>, taken: Taken): Promise<WorkAnswer> {
    const kind = this.ctx.kinds.find((k): k is MessageWork => k.by === 'message' && Object.hasOwn(m, k.kind));
    const ask = kind?.read(m[kind.kind]);
    if (!kind || !ask) return Promise.resolve({ ok: false, why: NOT_UNDERSTOOD });
    const serve = () => this.serve<WorkAnswer>(link, kind, ask, `, asked ${m.id.slice(0, 8)}`, (why) => ({ ok: false, why }), (asker, may) => kind.do(asker, ask, may, taken.stop.signal));
    if (!ask.id) return serve();
    const key = `${link.key} ${kind.kind} ${ask.id}`;
    const now = Date.now();
    for (const [k, r] of this.known) {
      if (now - r.at < KNOWN_MS && this.known.size < MOST_KNOWN) break;
      this.known.delete(k);
    }
    const was = this.known.get(key);
    if (was) {
      this.ctx.log(`peers: ${kind.kind} ${ask.id} asked again by ${link.key.slice(0, 8)}…: joined to the one it has here`);
      // Asked under another id than before (its asker started again, say): that one's to stop from now on.
      const before = was.taken;
      if (before !== taken) {
        for (const [k, t] of this.taken) if (t === before) this.taken.delete(k);
        taken.stop.signal.addEventListener('abort', () => before.stop.abort(), { once: true });
        was.taken = taken;
      }
      return was.answer;
    }
    const answer = serve();
    const entry = { at: now, answer, taken };
    this.known.set(key, entry);
    // Refused, or failed: asked again, served again.
    const forget = () => {
      if (this.known.get(key) === entry) this.known.delete(key);
    };
    answer.then((a) => !a.ok && forget(), forget);
    return answer;
  }

  /**
   * Ask `link`'s device for work of a kind that makes a file (0368, step 4): its progress told as it goes; what it made, or why not.
   * Aborted (`signal`): the stream closed, which the doer takes as no longer wanted.
   */
  askStream(link: PeerLink, kind: string, ask: WorkAsk, progress: (m: string) => void, signal: AbortSignal): Promise<WorkMade> {
    return new Promise<WorkMade>((resolve) => {
      let settled = false;
      const settle = (a: WorkMade) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', aborted);
        resolve(a);
      };
      const aborted = () => {
        stream?.destroy();
        settle({ ok: false, message: this.ctx.kinds.find((k) => k.kind === kind)?.words.undone ?? 'It was stopped.', log: '', output: null });
      };
      let stream: Duplex | null = null;
      if (signal.aborted) return aborted();
      signal.addEventListener('abort', aborted, { once: true });
      stream = link.openWork({ kind, ...ask });
      const s = stream;
      const reader = answerReader(progress, (a) => {
        settle(a);
        s.destroy();
      });
      s.on('data', (b: Buffer) => reader.take(b));
      for (const e of ['end', 'error', 'close']) s.on(e, () => settle(reader.ended()));
    });
  }

  /** Work asked of this device over a stream (node.ts), answered on it. */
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
    void this.serveStream(link, v, (m) => line({ progress: m.slice(0, 2000) }), stop.signal).then(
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

  /** Work asked of this device over a stream, of the kind it names. */
  private serveStream(link: PeerLink, v: Record<string, unknown>, progress: (m: string) => void, signal: AbortSignal): Promise<WorkMade> {
    const kind = this.ctx.kinds.find((k): k is StreamWork => k.by === 'stream' && k.kind === v.kind);
    const ask = kind?.read(v);
    if (!kind || !ask) return Promise.resolve({ refused: NOT_UNDERSTOOD });
    return this.serve<WorkMade>(link, kind, ask, '', (why) => ({ refused: why }), (asker, may) => kind.do(asker, ask, may, progress, signal));
  }

  /** Work asked of this device: whether it does it for that device (refused, and why, where not), then its kind's to do. */
  private async serve<T>(link: PeerLink, kind: WorkKind, ask: WorkAsk, asked: string, refused: (why: string) => T, done: (asker: Asker, may: AskerMay) => Promise<T>): Promise<T> {
    const asker = await this.ctx.asker(link.key);
    // A person's device in this workspace: a server asks for nothing (0099: it authors nothing).
    if (!asker?.person) return refused(kind.words.people);
    const mine = asker.person === this.ctx.myPerson();
    const have = (f: OfferedFor) => f === 'members' || (f === 'own' && mine);
    const forWhom = kind.forWhom();
    if (!have(forWhom)) return refused(forWhom === 'own' ? kind.words.own : kind.words.nobody);
    if (!this.ctx.mayRead(link.key, ask.path)) return refused('You may not read that document.');
    const now = this.answering.get(link.key) ?? 0;
    if (now >= MOST_ASKED) return refused(kind.words.enough);
    this.answering.set(link.key, now + 1);
    try {
      this.ctx.log(`peers: ${kind.doing(ask)} for ${asker.name} (${link.key.slice(0, 8)}…)${asked}`);
      return await done(asker, { have, write: () => this.ctx.mayWrite(link.key, ask.path) });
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
export function answerReader(progress: (m: string) => void, answered: (a: WorkMade) => void): { take(b: Buffer): void; ended(): WorkMade } {
  let head = Buffer.alloc(0);
  let done: { ok: boolean; message: string; log: string; size: number } | null = null;
  const body: Buffer[] = [];
  let got = 0;
  let over: WorkMade | null = null;
  const finish = (a: WorkMade) => {
    if (over) return;
    over = a;
    answered(a);
  };
  const lost = (): WorkMade => ({ refused: 'The other device stopped answering.' });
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
