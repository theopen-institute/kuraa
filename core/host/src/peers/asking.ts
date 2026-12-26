// What two devices ask of each other on a connection (1040): a channel of the connection's own, no workspace's, on which
// each end names the workspaces it wants a link for there, by their tags (link.ts, linkTag), and is answered yes, or
// not at all. A link is made at both ends on a yes, on channels named for the tag.
//
// One rule, whatever number of workspaces are on the connection: a workspace asks where it looks for the device (it
// dials it, or found it on its topic), and answers when asked, and only who may ask (1040's sixth decision): a device
// in the workspace, one that was, or one that shows what lets it in (its key of before, an invite link a member
// signed). Anyone else hears nothing, as does whoever asks for a workspace this device has not: a tag is made from
// the workspace's id and both keys, which someone removed knows, and yes must not be told from no. So an ask not
// answered within SILENT_MS counts as no, and a connection no workspace holds is closed once both ends have said what
// they want and what this end asked is answered or has waited that long.
import Protomux, { type Channel, type Message } from 'protomux';
import c from 'compact-encoding';
import type { SwarmConnection } from 'hyperswarm';

/** The channel's name: the connection's, with no workspace's tag. */
export const ASKING = 'kuraa/ask/1';

// TRANSITION(1040, until 0.40): a Kuraa of before answered on its own name, to be told why the two do not sync.
/** The name a Kuraa of before 1040 opens for its one workspace (link.ts, CONTROL): answered, to say why the two do not sync. */
const BEFORE = 'kuraa/control/1';

/** How long the other end has to say what it wants, where no workspace holds the connection: one that says nothing is none of ours. */
export const SILENT_MS = 10_000;

/** The most tags in one ask, and the most asks kept from the other end to answer later (a workspace opened since). */
const TAGS_MOST = 4;
const ASKED_MOST = 256;

/**
 * What is said on it. `ask`: the workspaces wanted, each a list of tags, the most wanted first (a fork's device asks as
 * its own workspace's, then as one of the workspace it came from: which of the two a device holds is not told by its
 * key), with what each shows to be answered (`shown`, beside it); `first` on the one each end sends as the connection
 * opens, with none where it wants none. `yes`: the tag a link is made on.
 */
type Said = { ask: string[][]; shown?: (Shown | null)[]; first?: true } | { yes: string; of: string };

/**
 * What a device shows with an ask, where its key alone may not be known in the workspace: that it knows the workspace's
 * secret (topics.ts, belongsFor), its key of before (keyBefore.ts), or the invite link it joins or joined by, as a hello
 * shows them (hellos.ts).
 */
export interface Shown {
  belongs?: unknown;
  was?: unknown;
  link?: string;
  signer?: string;
  linkProof?: string;
  holderProof?: string;
}

/** A workspace's node, as a connection with a device asks it. */
export interface Asker {
  /** Its tags on a connection with a device, the most wanted first: its own, then that of the workspace it was forked from. Its own is the one it answers to. */
  tags(key: string): string[];
  /** Whether it wants no link with the device: turned away, or linked another way already. */
  refuses(key: string): boolean;
  closing(): boolean;
  /** What it shows a device it asks (Shown); nothing where its key is all it has. */
  shows(key: string): Promise<Shown | undefined>;
  /** Whether a device, showing this, may be told the workspace is held here (1040's sixth decision). */
  mayAsk(key: string, shown: Shown | undefined): Promise<boolean>;
  /**
   * A link for this workspace on the connection, on the channels of `tag`; `letGo`, called once that link is gone.
   * `before`: asked for by the name of before 1040, with no tag.
   */
  connected(conn: SwarmConnection, tag: string, letGo: () => void, before?: boolean): void;
}

const isTag = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);

/** One connection's asking: who holds it, what was asked each way, and when it is no one's. */
export class Asking {
  /** The workspaces with a link on the connection. */
  readonly holds = new Set<Asker>();
  /** What this end asked and is not answered yet: by the ask's first tag. */
  private readonly pending = new Map<string, Asker>();
  /** What this end asked and was not answered in time: a yes that comes later (the workspace opened there since: added) makes the link here too. */
  private readonly refused = new Map<string, Asker>();
  /** What the other end asked for and was not answered: answered yes if a workspace that has it comes (added). */
  private readonly asked = new Map<string, { tags: string[]; shown: Shown | undefined }>();
  /** Asks being weighed (mayAsk): the connection is no one's only once none is. */
  private answering = 0;
  private readonly waits = new Set<NodeJS.Timeout>();
  private spoke = false;
  private started = false;
  private done = false;
  private silent: NodeJS.Timeout | null = null;
  private readonly channel: Channel | null;
  private readonly say: Message<unknown> | null;

  /**
   * `askers`: the workspaces' nodes this connection may be for, as they are when asked. `idle`: the connection is no
   * one's (closed by whoever made this). `before`: who answers a Kuraa of before on the old name, if anyone.
   */
  constructor(private readonly conn: SwarmConnection, private readonly key: string, private readonly askers: () => Iterable<Asker>, private readonly idle: () => void, private readonly before?: () => Asker | undefined) {
    const mux = Protomux.from(conn);
    this.channel = mux.createChannel({ protocol: ASKING, onclose: () => this.settle() });
    this.say = this.channel?.addMessage({ encoding: c.json, onmessage: (m: unknown) => this.heard(m) }) ?? null;
    // A Kuraa of before asks by the old name, showing nothing: answered by the first workspace here that would tell
    // its key the workspace is held (mayAsk: a device on its records), as any ask is, and by none otherwise. Before
    // the review of 26 December the first workspace answered anyone, a stranger too, with a link and its hello.
    if (before) mux.pair({ protocol: BEFORE }, () => void this.weighing(() => this.answerBefore()));
    conn.on('close', () => this.end());
  }

  /** The connection open: this end says what it wants on it, `wanting` those that look for the device. */
  start(wanting: Iterable<Asker>): void {
    if (this.started || this.done) return;
    this.started = true;
    this.channel?.open();
    this.sayAsk([...wanting], true);
    this.silent = setTimeout(() => {
      this.silent = null;
      if (!this.spoke && !this.holds.size) this.end(true);
    }, SILENT_MS);
    this.silent.unref?.();
  }

  /** A workspace asks for the device on the connection there is (it dials it now, or lost the link it had another way). */
  ask(a: Asker): void {
    if (this.done || !this.started || this.holds.has(a)) return;
    this.sayAsk([a]);
  }

  /** What these workspaces want said, each with what it shows; the first of a connection said even where none wants any. */
  private sayAsk(wanting: Asker[], first = false): void {
    const wanted = wanting.flatMap((a) => {
      const tags = this.wanted(a);
      return tags ? [{ a, tags }] : [];
    });
    if (!wanted.length && !first) return;
    void Promise.all(wanted.map(({ a }) => a.shows(this.key).catch(() => undefined))).then((shown) =>
      this.send({ ask: wanted.map((w) => w.tags), ...(shown.some(Boolean) ? { shown: shown.map((s) => s ?? null) } : {}), ...(first ? { first: true as const } : {}) }));
  }

  /** A workspace new here (opened since the connection was made): what the other end asked for it is answered now. */
  added(a: Asker): void {
    if (this.done || a.refuses(this.key) || a.closing()) return;
    const own = a.tags(this.key)[0];
    for (const [first, { tags, shown }] of this.asked) {
      if (!own || !tags.includes(own)) continue;
      void this.weighing(async () => {
        if (!(await this.may(a, shown)) || !this.asked.delete(first)) return;
        this.send({ yes: own, of: first });
        this.give(a, own);
      });
    }
  }

  private async answerBefore(): Promise<void> {
    for (const a of [...this.askers()]) {
      if (a.refuses(this.key) || a.closing() || !(await this.may(a, undefined))) continue;
      return this.give(a, '', true);
    }
  }

  /** Whether a workspace here answers the device, showing this (Asker.mayAsk). */
  private async may(a: Asker, shown: Shown | undefined): Promise<boolean> {
    return !this.done && (await a.mayAsk(this.key, shown).catch(() => false)) && !this.done;
  }

  /** An ask weighed and answered, the connection kept meanwhile: it is no one's only once that is done. */
  private async weighing(answer: () => Promise<void>): Promise<void> {
    this.answering++;
    try {
      await answer();
    } finally {
      this.answering--;
      this.settle();
    }
  }

  /** A workspace gone from here (its node closing): it holds the connection no longer, and waits for no answer. */
  gone(a: Asker): void {
    this.holds.delete(a);
    for (const [first, who] of this.pending) if (who === a) this.pending.delete(first);
    for (const [first, who] of this.refused) if (who === a) this.refused.delete(first);
    this.settle();
  }

  /** The tags a workspace asks with, noted as waited for; none where it would not take the link or asks already. */
  private wanted(a: Asker): string[] | null {
    if (a.refuses(this.key) || a.closing() || this.holds.has(a)) return null;
    const tags = a.tags(this.key).slice(0, TAGS_MOST);
    if (!tags.length || this.pending.has(tags[0]!)) return null;
    const first = tags[0]!;
    this.refused.delete(first);
    this.pending.set(first, a);
    // Not answered in time: as a no, which no one says (a yes later still makes the link).
    const wait = setTimeout(() => {
      this.waits.delete(wait);
      if (this.pending.get(first) !== a) return;
      this.pending.delete(first);
      this.refused.set(first, a);
      this.settle();
    }, SILENT_MS);
    wait.unref?.();
    this.waits.add(wait);
    return tags;
  }

  private send(m: Said): void {
    if (!this.done) this.say?.send(m);
  }

  private heard(m: unknown): void {
    if (this.done || !m || typeof m !== 'object') return;
    const said = m as Partial<{ ask: unknown; shown: unknown; first: unknown; yes: unknown; of: unknown }>;
    if (Array.isArray(said.ask)) {
      this.spoke = true;
      const shown: unknown[] = Array.isArray(said.shown) ? said.shown : [];
      said.ask.slice(0, ASKED_MOST).forEach((tags: unknown, i) => {
        if (!Array.isArray(tags) || !tags.length || tags.length > TAGS_MOST || !tags.every(isTag)) return;
        const s = shown[i];
        void this.weighing(() => this.answer(tags, s && typeof s === 'object' ? (s as Shown) : undefined));
      });
    } else if (isTag(said.yes) && isTag(said.of)) {
      // Only what this end asked: a yes to nothing asked makes no link.
      const a = this.pending.get(said.of) ?? this.refused.get(said.of);
      this.pending.delete(said.of);
      this.refused.delete(said.of);
      if (a && a.tags(this.key).includes(said.yes)) this.give(a, said.yes);
    }
    this.settle();
  }

  /**
   * An ask answered: yes on the first of its tags a workspace here answers to, would take, and tells this device of
   * (mayAsk); else nothing, the same whether no workspace here has it or the device may not ask, and kept for a
   * workspace that comes.
   */
  private async answer(tags: string[], shown: Shown | undefined): Promise<void> {
    for (const tag of tags) {
      for (const a of [...this.askers()]) {
        if (a.tags(this.key)[0] !== tag || a.refuses(this.key) || a.closing()) continue;
        if (!(await this.may(a, shown))) continue;
        this.send({ yes: tag, of: tags[0]! });
        return this.give(a, tag);
      }
    }
    if (this.asked.size < ASKED_MOST) this.asked.set(tags[0]!, { tags, shown });
  }

  /** A link for a workspace on the connection, unless it has one there. */
  private give(a: Asker | undefined, tag: string, before = false): void {
    const gone = this.conn as unknown as { destroyed?: boolean; destroying?: boolean };
    if (!a || this.done || this.holds.has(a) || a.closing() || a.refuses(this.key) || gone.destroyed || gone.destroying) return;
    this.holds.add(a);
    let let_ = false;
    const letGo = () => {
      if (let_) return;
      let_ = true;
      this.holds.delete(a);
      this.settle();
    };
    // A link that cannot be made (its channels are there already: two folders of one workspace under one key, an
    // origin and its fork, both answered yes for one tag; or the connection closing) is none, not an exception thrown
    // inside the connection's handler, which nothing catches.
    try {
      a.connected(this.conn, tag, letGo, before);
    } catch {
      letGo();
    }
  }

  /** No one's: no workspace holds it, the other end has said what it wants, and all this end asked is answered. */
  private settle(): void {
    if (this.done || !this.started || this.holds.size || this.pending.size || this.answering || !this.spoke) return;
    this.end(true);
  }

  private end(idle = false): void {
    if (this.done) return;
    this.done = true;
    if (this.silent) clearTimeout(this.silent);
    this.silent = null;
    for (const w of this.waits) clearTimeout(w);
    this.waits.clear();
    this.pending.clear();
    this.refused.clear();
    this.asked.clear();
    if (idle) this.idle();
  }
}
