// A model of "Authority one way", parts 1 and 2, as amended after its review (26 December): not the app's code, but
// the rules alone, small enough to play at random. What it has: records passed between devices, an owner's identity
// kept on one device, a writer the identity names, checkpoints, and the log begun again (tidied) by its writer.
//
// The rules tried:
// 1. A beginning says its first writer. After it, the owner's identity names each writer: "the n-th writer under this
//    beginning is this key, going on from this checkpoint".
// 2. A naming counts only where there is no writer to wait for at the checkpoint it goes on from: the writer before
//    ended its term there (a checkpoint that says so), or the identity had signed that writer's key out before the
//    naming (its own order: no clock, and no reading of the workspace's policy). A writer that is only away is waited
//    for (1013): it is not named over.
// 3. A checkpoint counts where the writer at that point signed it, each after the one before. What a writer signed
//    out wrote after the checkpoint its successor goes on from counts no more: what it placed is placed again.
// 4. The writer begins the log again (a tidying): a beginning that goes on from the chain's end, carrying what is
//    settled, its first writer the one that made it.
// 5. Between a naming and a tidying that go on from the same point (`tie`), either the naming counts ('naming': the
//    tidying is void, and a device that had gone on under it comes back), or the tidying does ('tidy': the naming is
//    void under it, and the identity names again there, the old writer's key being out in every beginning).
//
// Left out, and so not tried: a handover and a claim (a beginning by another owner), two copies of an identity acting
// at one place, devices that lie, and records that arrive in part.

export type Tie = 'naming' | 'tidy';

interface Op { k: 'op'; id: string }
interface Check { k: 'cp'; id: string; begin: string; prev: string | null; placed: string[]; signer: string; end?: true }
interface Naming { k: 'name'; id: string; begin: string; n: number; key: string; after: string | null; ev: number; gen: number }
/** The identity's word that a key is out: signed out, or (a recovery) every key but those kept. */
interface Out { k: 'out'; id: string; ev: number; gen: number; keys: string[] }
interface Begin { k: 'begin'; id: string; from: string | null; at: string | null; signer: string; n: number; state: string[] }
export type Rec = Op | Check | Naming | Out | Begin;

export interface Read {
  begin: string;
  chain: string[];
  settled: string[];
  writer: string;
  n: number;
  /** The writer ended its term at the chain's end. */
  ended: boolean;
  /** No writer to wait for at the chain's end: it ended its term there, or its key is out. */
  vacant: boolean;
  end: string | null;
  /** The keys the identity has put out, each with when (its own order). */
  outs: Map<string, number>;
  /** Every checkpoint that counts, under this beginning and those it goes on from. */
  counted: string[];
  /** The beginnings gone on through, the first to this one. */
  line: string[];
}

/** What a device reads from the records it holds. */
export function read(records: Iterable<Rec>, tie: Tie): Read {
  const all = [...records];
  const outs = new Map<string, number>();
  for (const r of all.filter((x): x is Out => x.k === 'out').sort((a, b) => a.ev - b.ev)) for (const k of r.keys) if (!outs.has(k)) outs.set(k, r.ev);
  const least = <T extends { id: string }>(list: T[]): T | undefined => [...list].sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  let b = all.find((r): r is Begin => r.k === 'begin' && r.from === null)!;
  const counted: string[] = [];
  const line: string[] = [];
  for (;;) {
    line.push(b.id);
    const begin = b;
    const cps = all.filter((r): r is Check => r.k === 'cp' && r.begin === begin.id);
    const names = all.filter((r): r is Naming => r.k === 'name' && r.begin === begin.id);
    /** The chain under this beginning, namings past the `upTo`-th writer left unread. */
    const chainOf = (upTo: number) => {
      const chain: Check[] = [];
      const settled = [...begin.state];
      let writer = begin.signer;
      let n = begin.n;
      // The writer has ended its term, and none is named since.
      let ended = false;
      for (;;) {
        const last = chain[chain.length - 1];
        const end = last?.id ?? null;
        const vacantHere = (ev: number) => ended || (outs.get(writer) ?? Infinity) < ev;
        const naming = n < upTo ? [...names.filter((x) => x.n === n + 1 && x.after === end && vacantHere(x.ev) && !((outs.get(x.key) ?? Infinity) < x.ev))].sort((x, y) => y.gen - x.gen || x.ev - y.ev || (x.id < y.id ? -1 : 1))[0] : undefined;
        if (naming) {
          writer = naming.key;
          n++;
          ended = false;
          continue;
        }
        const next: Check | undefined = ended ? undefined : least(cps.filter((c) => c.prev === end && c.signer === writer));
        if (!next) return { chain, settled, writer, n, end, ended, vacant: ended || outs.has(writer) };
        chain.push(next);
        ended = !!next.end;
        for (const p of next.placed) if (!settled.includes(p)) settled.push(p);
      }
    };
    const full = chainOf(Infinity);
    // A tidying that goes on from the chain's end, by the writer there, carrying what is settled.
    const under = (t: Begin) => (tie === 'naming' ? full : chainOf(t.n));
    const tidies = all.filter((r): r is Begin => r.k === 'begin' && r.from === begin.id).filter((t) => {
      const c = under(t);
      return t.at === c.end && t.signer === c.writer && t.n === c.n && JSON.stringify(t.state) === JSON.stringify(c.settled);
    });
    const next = least(tidies);
    counted.push(...(next ? under(next) : full).chain.map((c) => c.id));
    if (!next) return { begin: begin.id, chain: full.chain.map((c) => c.id), settled: full.settled, writer: full.writer, n: full.n, ended: full.ended, vacant: full.vacant, end: full.end, outs, counted, line };
    b = next;
  }
}

export interface Device { name: string; key: string; owners: boolean; held: Map<string, Rec>; on: boolean }

/** A workspace of the model: the owner's devices (the first keeps the identity, and is the first writer) and others'. */
export class World {
  readonly devices: Device[] = [];
  /** The device that keeps the owner's identity. */
  holder: Device;
  private ids = 0;
  private ev = 0;
  private gen = 0;
  /** The keys the identity has truly put out, for the test's own reckoning. */
  readonly out = new Set<string>();

  constructor(readonly tie: Tie, owners = 3, others = 2) {
    for (let i = 0; i < owners + others; i++) this.devices.push({ name: i < owners ? `ada-${i + 1}` : `other-${i - owners + 1}`, key: `k${i}`, owners: i < owners, held: new Map(), on: true });
    this.holder = this.devices[0]!;
    const first: Begin = { k: 'begin', id: this.id('b'), from: null, at: null, signer: this.holder.key, n: 1, state: [] };
    for (const d of this.devices) d.held.set(first.id, first);
  }

  private id(prefix: string): string {
    return `${prefix}${String(++this.ids).padStart(5, '0')}`;
  }
  private make(d: Device, r: Rec): Rec {
    d.held.set(r.id, r);
    return r;
  }
  read(d: Device): Read {
    return read(d.held.values(), this.tie);
  }
  /** As connections go: neither with one it reads as out. */
  meet(a: Device, b: Device): void {
    if (a === b || this.read(a).outs.has(b.key) || this.read(b).outs.has(a.key)) return;
    for (const [id, r] of a.held) b.held.set(id, r);
    for (const [id, r] of b.held) a.held.set(id, r);
  }
  op(d: Device): void {
    this.make(d, { k: 'op', id: this.id('o') });
  }
  private unplaced(d: Device, r: Read): string[] {
    const settled = new Set(r.settled);
    return [...d.held.values()].filter((x) => x.k === 'op' && !settled.has(x.id)).map((x) => x.id).sort();
  }
  /** The next checkpoint, where this device is the writer and something waits. Whether one was written. */
  write(d: Device): boolean {
    const r = this.read(d);
    const placed = this.unplaced(d, r);
    if (r.writer !== d.key || r.ended || !placed.length) return false;
    this.make(d, { k: 'cp', id: this.id('c'), begin: r.begin, prev: r.end, placed, signer: d.key });
    return true;
  }
  /** The writer ends its term: all that waits placed, then a checkpoint that says so. */
  end(d: Device): boolean {
    this.write(d);
    const r = this.read(d);
    if (r.writer !== d.key || r.ended) return false;
    this.make(d, { k: 'cp', id: this.id('c'), begin: r.begin, prev: r.end, placed: [], signer: d.key, end: true });
    return true;
  }
  /** The writer begins the log again, with all it holds placed. */
  tidy(d: Device): boolean {
    this.write(d);
    const r = this.read(d);
    if (r.writer !== d.key || r.ended) return false;
    this.make(d, { k: 'begin', id: this.id('b'), from: r.begin, at: r.end, signer: d.key, n: r.n, state: r.settled });
    return true;
  }
  /** The identity names the next writer, where there is none to wait for. Whether it did. */
  name(target: Device): boolean {
    const h = this.holder;
    const r = this.read(h);
    if (!h.on || !target.owners || !r.vacant || r.outs.has(target.key)) return false;
    this.make(h, { k: 'name', id: this.id('n'), begin: r.begin, n: r.n + 1, key: target.key, after: r.end, ev: ++this.ev, gen: this.gen });
    return true;
  }
  /** The identity signs one of its devices out, from the device that keeps it. */
  signOut(target: Device): boolean {
    const h = this.holder;
    if (!h.on || target === h || !target.owners || this.out.has(target.key)) return false;
    this.make(h, { k: 'out', id: this.id('x'), keys: [target.key], ev: ++this.ev, gen: this.gen });
    this.out.add(target.key);
    return true;
  }
  /** The owner recovers their identity on `d`, keeping those devices: every other of theirs is out, and `d` keeps it now. */
  recover(d: Device, keep: Device[]): boolean {
    if (!d.on || !d.owners || this.out.has(d.key)) return false;
    const kept = new Set([d, ...keep.filter((x) => x.owners && !this.out.has(x.key))]);
    this.gen++;
    this.holder = d;
    const left = this.devices.filter((x) => x.owners && !kept.has(x)).map((x) => x.key);
    this.make(d, { k: 'out', id: this.id('x'), keys: left, ev: ++this.ev, gen: this.gen });
    for (const k of left) this.out.add(k);
    return true;
  }
  /** Every device on, meeting until nothing more passes; the writer writes, and the identity names one where there is none. */
  settleDown(): void {
    for (const d of this.devices) d.on = true;
    for (let round = 0; round < 12; round++) {
      const before = this.devices.reduce((sum, d) => sum + d.held.size, 0);
      for (let twice = 0; twice < 2; twice++) for (const a of this.devices) for (const b of this.devices) this.meet(a, b);
      if (this.read(this.holder).vacant) this.name(this.holder);
      for (const d of this.devices) this.write(d);
      if (this.devices.reduce((sum, d) => sum + d.held.size, 0) === before) return;
    }
  }
}
