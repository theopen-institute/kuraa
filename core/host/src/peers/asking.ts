// What two devices ask of each other on a connection (1037): a channel of the connection's own, no workspace's, on which
// each end names the workspaces it wants a link for there, by their tags (link.ts, linkTag), and is answered yes or no.
// A link is made at both ends on a yes, on channels named for the tag. So nothing is read from silence: a workspace the
// other end has not is said so, not guessed from a channel that closed or a hello that did not come, and a connection
// no workspace holds is closed once both ends have said what they want and been answered, not after a wait.
//
// One rule, whatever number of workspaces are on the connection: a workspace asks where it looks for the device (it
// dials it, or found it on its topic), and answers when asked. A device is told of no workspace it did not ask for by
// its tag, which only a device that knows the workspace's id and both keys can make.
import Protomux, { type Channel, type Message } from 'protomux';
import c from 'compact-encoding';
import type { SwarmConnection } from 'hyperswarm';

/** The channel's name: the connection's, with no workspace's tag. */
export const ASKING = 'kuraa/ask/1';

// TRANSITION(1037, until 0.40): a Kuraa of before answered on its own name, to be told why the two do not sync.
/** The name a Kuraa of before 1037 opens for its one workspace (link.ts, CONTROL): answered, to say why the two do not sync. */
const BEFORE = 'kuraa/control/1';

/** How long the other end has to say what it wants, where no workspace holds the connection: one that says nothing is none of ours. */
export const SILENT_MS = 10_000;

/** The most tags in one ask, and the most asks kept from the other end to answer later (a workspace opened since). */
const TAGS_MOST = 4;
const ASKED_MOST = 256;

/**
 * What is said on it. `ask`: the workspaces wanted, each a list of tags, the most wanted first (a fork's device asks as
 * its own workspace's, then as one of the workspace it came from: which of the two a device holds is not told by its
 * key); `first` on the one each end sends as the connection opens, with none where it wants none. `yes`: the tag a
 * link is made on. `no`: none of an ask's tags is held here now (named by its first).
 */
type Said = { ask: string[][]; first?: true } | { yes: string; of: string } | { no: string };

/** A workspace's node, as a connection with a device asks it. */
export interface Asker {
  /** Its tags on a connection with a device, the most wanted first: its own, then that of the workspace it was forked from. Its own is the one it answers to. */
  tags(key: string): string[];
  /** Whether it wants no link with the device: turned away, or linked another way already. */
  refuses(key: string): boolean;
  closing(): boolean;
  /**
   * A link for this workspace on the connection, on the channels of `tag`; `letGo`, called once that link is gone.
   * `before`: asked for by the name of before 1037, with no tag.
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
  /** What this end asked and was answered no: a yes that comes later (the workspace opened there since: added) makes the link here too. */
  private readonly refused = new Map<string, Asker>();
  /** What the other end asked for that no workspace here had: answered yes if one comes (added). */
  private readonly asked = new Map<string, string[]>();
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
    if (before) mux.pair({ protocol: BEFORE }, () => this.give(before(), '', true));
    conn.on('close', () => this.end());
  }

  /** The connection open: this end says what it wants on it, `wanting` those that look for the device. */
  start(wanting: Iterable<Asker>): void {
    if (this.started || this.done) return;
    this.started = true;
    this.channel?.open();
    const ask: string[][] = [];
    for (const a of wanting) {
      const tags = this.wanted(a);
      if (tags) ask.push(tags);
    }
    this.send({ ask, first: true });
    this.silent = setTimeout(() => {
      this.silent = null;
      if (!this.spoke && !this.holds.size) this.end(true);
    }, SILENT_MS);
    this.silent.unref?.();
  }

  /** A workspace asks for the device on the connection there is (it dials it now, or lost the link it had another way). */
  ask(a: Asker): void {
    if (this.done || !this.started || this.holds.has(a)) return;
    const tags = this.wanted(a);
    if (tags) this.send({ ask: [tags] });
  }

  /** A workspace new here (opened since the connection was made): what the other end asked for it is answered now. */
  added(a: Asker): void {
    if (this.done || a.refuses(this.key) || a.closing()) return;
    const own = a.tags(this.key)[0];
    for (const [first, tags] of this.asked) {
      if (!own || !tags.includes(own)) continue;
      this.asked.delete(first);
      this.send({ yes: own, of: first });
      this.give(a, own);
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
    this.refused.delete(tags[0]!);
    this.pending.set(tags[0]!, a);
    return tags;
  }

  private send(m: Said): void {
    if (!this.done) this.say?.send(m);
  }

  private heard(m: unknown): void {
    if (this.done || !m || typeof m !== 'object') return;
    const said = m as Partial<{ ask: unknown; first: unknown; yes: unknown; of: unknown; no: unknown }>;
    if (Array.isArray(said.ask)) {
      this.spoke = true;
      for (const tags of said.ask.slice(0, ASKED_MOST)) {
        if (!Array.isArray(tags) || !tags.length || tags.length > TAGS_MOST || !tags.every(isTag)) continue;
        this.answer(tags);
      }
    } else if (isTag(said.yes) && isTag(said.of)) {
      // Only what this end asked: a yes to nothing asked makes no link.
      const a = this.pending.get(said.of) ?? this.refused.get(said.of);
      this.pending.delete(said.of);
      this.refused.delete(said.of);
      if (a && a.tags(this.key).includes(said.yes)) this.give(a, said.yes);
    } else if (isTag(said.no)) {
      // Kept as refused for now: the other end answers yes if the workspace opens there while the connection lasts.
      const a = this.pending.get(said.no);
      this.pending.delete(said.no);
      if (a) this.refused.set(said.no, a);
    }
    this.settle();
  }

  /** An ask answered: yes on the first of its tags a workspace here answers to and would take, else no, and kept for one that comes. */
  private answer(tags: string[]): void {
    for (const tag of tags) {
      for (const a of this.askers()) {
        if (a.tags(this.key)[0] !== tag || a.refuses(this.key) || a.closing()) continue;
        this.send({ yes: tag, of: tags[0]! });
        return this.give(a, tag);
      }
    }
    if (this.asked.size < ASKED_MOST) this.asked.set(tags[0]!, tags);
    this.send({ no: tags[0]! });
  }

  /** A link for a workspace on the connection, unless it has one there. */
  private give(a: Asker | undefined, tag: string, before = false): void {
    const gone = this.conn as unknown as { destroyed?: boolean; destroying?: boolean };
    if (!a || this.done || this.holds.has(a) || a.closing() || a.refuses(this.key) || gone.destroyed || gone.destroying) return;
    this.holds.add(a);
    let let_ = false;
    a.connected(this.conn, tag, () => {
      if (let_) return;
      let_ = true;
      this.holds.delete(a);
      this.settle();
    }, before);
  }

  /** No one's: no workspace holds it, the other end has said what it wants, and all this end asked is answered. */
  private settle(): void {
    if (this.done || !this.started || this.holds.size || this.pending.size || !this.spoke) return;
    this.end(true);
  }

  private end(idle = false): void {
    if (this.done) return;
    this.done = true;
    if (this.silent) clearTimeout(this.silent);
    this.silent = null;
    this.pending.clear();
    this.refused.clear();
    this.asked.clear();
    if (idle) this.idle();
  }
}
