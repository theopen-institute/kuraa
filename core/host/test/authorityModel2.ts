// A second model of "Authority one way", parts 1, 2 and 3 (26 December, after their reviews): the rules alone, not the app's code.
// The first (authorityModel.ts) had one identity, devices that kept every record for ever, and no handover; its
// reviews showed what that hid. This one has what they asked for, and the four amendments made to answer them.
//
// The idea kept: **the owner's identity says who the writer is.** No device works out by itself that it may take over.
//
// The rules tried:
// 1. An identity keeps a log of its own acts, in one order: a key put out, a writer named, the workspace handed on, a
//    workspace handed to it taken. A recovery begins the log again from where the recovering device had read it, and
//    what the copy of before said after that point counts no more.
// 2. **A writer named is a beginning.** The identity names a writer by beginning the log again for it: the entry says
//    the beginning it goes on from, and the new beginning carries what was settled there, as the identity's device
//    read it. Made only where the identity reads no writer to wait for: its term ended, or its key put out. A writer
//    only away is waited for. So a beginning has one writer, for good, and a chain has no terms to tell apart.
// 3. A handover is the identity's own act, in the same log, carrying what was settled: it ends that identity's say
//    over the workspace (every beginning it owned in a row), and what it says of it afterwards counts for nothing.
//    The one handed to takes it: a beginning of theirs, said in their own log.
// 4. **Which beginning follows which is read from the identities' logs alone**, not from the chains: under a beginning
//    the one that follows is the one taken after a handover, else the one its owner's identity named a writer by,
//    else its own writer's tidying. So a device that has let go of an earlier log can still tell where to go, and
//    none ever goes back: it crosses to the beginning beside one of its line's. The writer, seeing a beginning under
//    its own that is not the one to follow, begins the log again, for the devices under that one to cross to; and
//    the writer of a beginning its own line left by one that does not count begins again from there.
//
// 5. (Part 2) **A beginning is one kind of record**: where it goes on from, its writer, its owner, what is settled.
//    What differs is whose word it is: the first; its writer's own (a tidying); the owner's identity's (a writer
//    named); the identity's that was handed to (taken). **Each device makes again, under the beginning it comes to,
//    what it had made that is not settled there**: so nothing of a device that is in is lost at a beginning, whoever
//    made it and whichever way the device came.
// 6. (Part 3) **A person's devices are read from their identity's log.** Putting a device out names the person's
//    own key anew, sealed to the devices left. Two entries at one place in the log (the identity put back from a
//    backup, or stopped between signing and keeping) both count. **A person's key counts only where none of the
//    devices it was sealed to is out, by the whole log**; where the last named does not, none counts and the
//    identity names one. A device may put itself out by its own word (a browser signing out), which counts at once.
//
// A device keeps the identities' logs, the words of devices that left, and every beginning; of checkpoints and
// operations only those under the beginning it is at: the rest it lets go of, and refuses. An operation is rooted in
// the beginning it was made under.
//
// Left out: devices that lie beyond those put back from a backup and stale copies of an identity; records that arrive
// in part; joining, sealing, and what a device carries of files; what an operation means (one made again is taken to
// be as good under the new beginning as it was under the old).

export type Who = 'ada' | 'bo';

/** `intent`: what it is, the same as it is made again under another beginning. */
interface Op { k: 'op'; id: string; root: string; intent: string }
/** A device's own word that it is out. */
interface Left { k: 'left'; id: string; key: string }
interface Check { k: 'cp'; id: string; begin: string; prev: string | null; placed: string[]; signer: string; end?: true }
interface Begin { k: 'begin'; id: string; from: string | null; kind: 'first' | 'tidy' | 'name' | 'take'; signer: string; owner: Who; state: string[] }
/** An entry of an identity's log. `gen`, `seq`: where in it; a recovery (`seq` 0) says what it goes on from. */
interface Entry {
  k: 'log'; id: string; who: Who; gen: number; seq: number;
  t: 'out' | 'name' | 'hand' | 'take' | 'recover' | 'key';
  /** Where it names the person's own key anew: the devices that key is sealed to. */
  sealed?: string[];
  keys?: string[]; by?: string; fromGen?: number; from?: number;
  begin?: string; key?: string; to?: Who; child?: string; state?: string[];
}
export type Rec = Op | Check | Begin | Entry | Left;

export interface Device { name: string; key: string; who: Who | null; held: Map<string, Rec>; pin: string; on: boolean; crossed: number; mine: string[]; saved?: { held: Map<string, Rec>; pin: string; mine: string[] } }

export interface Read {
  pin: string;
  owner: Who;
  writer: string;
  chain: string[];
  settled: string[];
  end: string | null;
  ended: boolean;
  /** No writer to wait for: its term ended, or its key is out. */
  vacant: boolean;
  /** Handed on, and to whom. */
  handed: Who | null;
}

const least = <T extends { id: string }>(list: T[]): T | undefined => [...list].sort((a, b) => (a.id < b.id ? -1 : 1))[0];

/** What a set of records says: the logs as they count, and the beginnings. */
class View {
  readonly begins = new Map<string, Begin>();
  private readonly logs = new Map<Who, Entry[]>();
  private readonly all: Rec[];
  constructor(records: Iterable<Rec>) {
    this.all = [...records];
    for (const r of this.all) if (r.k === 'begin') this.begins.set(r.id, r);
  }
  /** An identity's log as it counts: the latest recovery's, going on from the one it says, and so back. */
  log(who: Who): Entry[] {
    const had = this.logs.get(who);
    if (had) return had;
    const mine = this.all.filter((r): r is Entry => r.k === 'log' && r.who === who);
    const upTo = (gen: number, seq: number): Entry[] => {
      // Two at one place both count, the lesser ID first.
      const own = mine.filter((e) => e.gen === gen && e.seq <= seq).sort((a, b) => a.seq - b.seq || (a.id < b.id ? -1 : 1));
      const first = mine.find((e) => e.gen === gen && e.t === 'recover');
      return first ? [...upTo(first.fromGen!, first.from!), ...own] : own;
    };
    const top = Math.max(0, ...mine.map((e) => e.gen));
    const list = upTo(top, Infinity);
    this.logs.set(who, list);
    return list;
  }
  topGen(who: Who): number {
    return Math.max(0, ...this.all.filter((r): r is Entry => r.k === 'log' && r.who === who).map((e) => e.gen));
  }
  /** Where in its identity's log a key was put out, and not recovered on since: -1 where it is in. */
  outAt(who: Who, key: string): number {
    let at = -1;
    this.log(who).forEach((e, i) => {
      if ((e.t === 'out' || e.t === 'recover') && e.keys?.includes(key) && at < 0) at = i;
      if (e.t === 'recover' && e.by === key) at = -1;
    });
    return at;
  }
  isOut(key: string): boolean {
    return this.all.some((r) => r.k === 'left' && r.key === key) || (['ada', 'bo'] as Who[]).some((w) => this.outAt(w, key) >= 0);
  }
  /** The entry that names the person's own key as it counts: the last that names one, where none it is sealed to is out (rule 6). */
  ownKey(who: Who): Entry | null {
    const last = this.log(who).filter((e) => !!e.sealed).at(-1);
    return last && !last.sealed!.some((k) => this.isOut(k)) ? last : null;
  }
  /** The first of the beginnings one owner made in a row, up from `id`: what a handover ends the say over. */
  private epoch(id: string): string {
    let b = this.begins.get(id);
    for (;;) {
      const parent = b?.from ? this.begins.get(b.from) : undefined;
      if (!b || !parent || parent.owner !== b.owner) return b?.id ?? id;
      b = parent;
    }
  }
  /** Whether the identity had handed the workspace on before this place in its log. */
  private saidNoMore(who: Who, begin: string, before: number): boolean {
    const epoch = this.epoch(begin);
    return this.log(who).some((e, i) => i < before && e.t === 'hand' && this.epoch(e.begin!) === epoch);
  }
  /** The beginning the owner's identity named a writer by, under `p`: the first that counts. */
  named(p: Begin): Begin | undefined {
    let found: Begin | undefined;
    this.log(p.owner).forEach((e, i) => {
      if (found || e.t !== 'name' || e.begin !== p.id) return;
      const cut = this.outAt(p.owner, e.key!);
      const b = this.begins.get(e.child!);
      if ((cut >= 0 && cut < i) || this.saidNoMore(p.owner, p.id, i) || !b || b.from !== p.id || b.kind !== 'name' || b.signer !== e.key || b.owner !== p.owner) return;
      found = b;
    });
    return found;
  }
  hand(p: Begin): Entry | undefined {
    const log = this.log(p.owner);
    const i = log.findIndex((e) => e.t === 'hand' && e.begin === p.id);
    return i >= 0 && !this.saidNoMore(p.owner, p.id, i) ? log[i] : undefined;
  }
  /** The beginning that follows `p`, by the logs alone (rule 4). */
  next(p: Begin): Begin | undefined {
    const hand = this.hand(p);
    if (hand) {
      const take = this.log(hand.to!).find((e) => e.t === 'take' && e.begin === p.id);
      const b = take ? this.begins.get(take.child!) : undefined;
      return b && b.from === p.id && b.kind === 'take' && b.owner === hand.to ? b : undefined;
    }
    return this.named(p) ?? least([...this.begins.values()].filter((b) => b.from === p.id && b.kind === 'tidy' && b.owner === p.owner && b.signer === p.signer));
  }
  line(id: string): Begin[] {
    const out: Begin[] = [];
    for (let b = this.begins.get(id); b; b = b.from ? this.begins.get(b.from) : undefined) out.unshift(b);
    return out;
  }
  /** Where a device at `pin` is to be: across to the beginning beside one of its line's, then on (rule 4). */
  place(pin: string): { pin: string; crossed: boolean } {
    let crossed = false;
    for (let turns = 0; turns < 64; turns++) {
      const line = this.line(pin);
      let moved = false;
      for (let i = 1; i < line.length && !moved; i++) {
        const best = this.next(line[i - 1]!);
        if (best && best.id !== line[i]!.id) {
          pin = best.id;
          crossed = moved = true;
        }
      }
      if (moved) continue;
      const on = this.next(this.begins.get(pin)!);
      if (!on) break;
      pin = on.id;
    }
    return { pin, crossed };
  }
  read(pin: string): Read {
    const p = this.begins.get(pin)!;
    const cps = this.all.filter((r): r is Check => r.k === 'cp' && r.begin === pin && r.signer === p.signer);
    const hand = this.hand(p);
    const chain: Check[] = [];
    for (let end: string | null = null; !chain.at(-1)?.end; ) {
      const on = least(cps.filter((c) => c.prev === end));
      if (!on) break;
      chain.push(on);
      end = on.id;
    }
    const settled = [...p.state];
    for (const c of chain) for (const k of c.placed) if (!settled.includes(k)) settled.push(k);
    const ended = !!chain.at(-1)?.end;
    return { pin, owner: p.owner, writer: p.signer, chain: chain.map((c) => c.id), settled, end: chain.at(-1)?.id ?? null, ended, vacant: ended || this.isOut(p.signer), handed: hand?.to ?? null };
  }
}

/** A workspace of the model: Ada's three devices (the first keeps her identity, and is the first writer), Bo's two, Cy's one. */
export class World {
  readonly devices: Device[] = [];
  private ids = 0;
  /** The devices that keep, or kept, each identity, with the part of its log each writes. */
  readonly keepers: Record<Who, { device: Device; gen: number }[]> = { ada: [], bo: [] };
  private readonly seq = new Map<string, number>();
  private readonly gens: Record<Who, number> = { ada: 0, bo: 0 };
  // The test's own reckoning.
  readonly cps: Check[] = [];
  readonly restored = new Set<string>();
  readonly takes: { hand: string; child: string }[] = [];
  recoveries = 0;
  discarded = 0;

  constructor() {
    const who: (Who | null)[] = ['ada', 'ada', 'ada', 'bo', 'bo', null];
    const root: Begin = { k: 'begin', id: this.id('b'), from: null, kind: 'first', signer: 'k0', owner: 'ada', state: [] };
    who.forEach((w, i) => this.devices.push({ name: `${w ?? 'cy'}-${i + 1}`, key: `k${i}`, who: w, held: new Map([[root.id, root]]), pin: root.id, on: true, crossed: 0, mine: [] }));
    this.keepers.ada.push({ device: this.devices[0]!, gen: 0 });
    this.keepers.bo.push({ device: this.devices[3]!, gen: 0 });
  }
  private id(prefix: string): string {
    return `${prefix}${String(++this.ids).padStart(5, '0')}`;
  }
  view(d: Device): View {
    return new View(d.held.values());
  }
  read(d: Device): Read {
    return this.view(d).read(d.pin);
  }
  /** The device goes where the logs say, and lets go of what is not under the beginning it is at. */
  private settle(d: Device): void {
    const to = this.view(d).place(d.pin);
    if (to.crossed) d.crossed++;
    d.pin = to.pin;
    for (const [id, r] of d.held) if ((r.k === 'cp' && r.begin !== d.pin) || (r.k === 'op' && r.root !== d.pin)) d.held.delete(id);
    // What it made that is not settled here, made again under this beginning (rule 5).
    if (!d.mine.length || this.view(d).isOut(d.key)) return;
    const settled = new Set(this.read(d).settled);
    const here = new Set([...d.held.values()].flatMap((r) => (r.k === 'op' ? [r.intent] : [])));
    for (const intent of d.mine) if (!settled.has(intent) && !here.has(intent)) this.put(d, intent);
  }
  /** Two devices meet: the logs and the beginnings pass always; the rest not with one read as out. */
  meet(a: Device, b: Device): void {
    if (a === b) return;
    const apart = this.view(a).isOut(b.key) || this.view(b).isOut(a.key);
    const pass = (x: Device, y: Device) => {
      for (const [id, r] of x.held) if (r.k === 'log' || r.k === 'begin' || r.k === 'left' || !apart) y.held.set(id, r);
    };
    const mine = new Map(a.held);
    pass(b, a);
    for (const [id, r] of mine) if (r.k === 'log' || r.k === 'begin' || r.k === 'left' || !apart) b.held.set(id, r);
    this.settle(a);
    this.settle(b);
    // What one let go of before it moved, the other may hold: once more, now that each is where it is to be.
    pass(a, b);
    pass(b, a);
    this.settle(a);
    this.settle(b);
  }
  private put(d: Device, intent: string): void {
    const o: Op = { k: 'op', id: this.id('o'), root: d.pin, intent };
    d.held.set(o.id, o);
  }
  op(d: Device): void {
    const intent = this.id('i');
    d.mine.push(intent);
    this.put(d, intent);
  }
  /** A device puts itself out by its own word (a browser signing out): not one that keeps an identity. */
  leave(d: Device): boolean {
    if ((['ada', 'bo'] as Who[]).some((w) => this.keepers[w].some((k) => k.device === d)) || this.view(d).isOut(d.key)) return false;
    const l: Left = { k: 'left', id: this.id('x'), key: d.key };
    d.held.set(l.id, l);
    return true;
  }
  private mayWrite(d: Device, r: Read): boolean {
    return r.writer === d.key && !r.ended && !r.handed && !this.view(d).isOut(d.key);
  }
  write(d: Device): boolean {
    const r = this.read(d);
    const settled = new Set(r.settled);
    const placed = [...new Set([...d.held.values()].flatMap((x) => (x.k === 'op' && x.root === d.pin && !settled.has(x.intent) ? [x.intent] : [])))].sort();
    if (!this.mayWrite(d, r) || !placed.length) return false;
    const c: Check = { k: 'cp', id: this.id('c'), begin: d.pin, prev: r.end, placed, signer: d.key };
    d.held.set(c.id, c);
    this.cps.push(c);
    return true;
  }
  end(d: Device): boolean {
    this.write(d);
    const r = this.read(d);
    if (!this.mayWrite(d, r)) return false;
    const c: Check = { k: 'cp', id: this.id('c'), begin: d.pin, prev: r.end, placed: [], signer: d.key, end: true };
    d.held.set(c.id, c);
    return true;
  }
  /** The writer begins the log again. */
  tidy(d: Device): boolean {
    this.write(d);
    const r = this.read(d);
    if (!this.mayWrite(d, r)) return false;
    const b: Begin = { k: 'begin', id: this.id('b'), from: d.pin, kind: 'tidy', signer: d.key, owner: r.owner, state: r.settled };
    d.held.set(b.id, b);
    this.settle(d);
    return true;
  }
  /** The copy of an identity that acts: one that keeps or kept it, on, and not knowing of a recovery since. */
  keeper(who: Who, copy = -1): { device: Device; gen: number } | null {
    const k = this.keepers[who].at(copy < 0 ? -1 : copy % this.keepers[who].length)!;
    return k.device.on && this.view(k.device).topGen(who) === k.gen ? k : null;
  }
  private say(k: { device: Device; gen: number }, who: Who, e: Omit<Entry, 'k' | 'id' | 'who' | 'gen' | 'seq'>): Entry {
    const at = `${who}:${k.gen}`;
    const seq = (this.seq.get(at) ?? 0) + 1;
    this.seq.set(at, seq);
    const entry: Entry = { k: 'log', id: this.id('l'), who, gen: k.gen, seq, ...e };
    k.device.held.set(entry.id, entry);
    return entry;
  }
  /** The identity names a writer, where it reads none to wait for: a beginning for it, with what is settled (rule 2). */
  name(who: Who, target: Device, copy = -1): boolean {
    const k = this.keeper(who, copy);
    if (!k) return false;
    const r = this.read(k.device);
    if (r.owner !== who || target.who !== who || r.handed || !r.vacant || this.view(k.device).isOut(target.key)) return false;
    const b: Begin = { k: 'begin', id: this.id('b'), from: r.pin, kind: 'name', signer: target.key, owner: who, state: r.settled };
    k.device.held.set(b.id, b);
    this.say(k, who, { t: 'name', begin: r.pin, key: target.key, child: b.id });
    this.settle(k.device);
    return true;
  }
  signOut(who: Who, target: Device, copy = -1): boolean {
    const k = this.keeper(who, copy);
    if (!k || target === k.device || target.who !== who || this.view(k.device).isOut(target.key)) return false;
    this.say(k, who, { t: 'out', keys: [target.key], sealed: this.left(k.device, who, [target.key]) });
    this.settle(k.device);
    return true;
  }
  /** The person's devices that are in as `d` reads it, but for those: whom a key named now is sealed to. */
  private left(d: Device, who: Who, but: string[] = []): string[] {
    const v = this.view(d);
    return this.devices.filter((x) => x.who === who && !but.includes(x.key) && !v.isOut(x.key)).map((x) => x.key);
  }
  /** The identity put back to before its last entry, or stopped before it kept it: its next is at the same place (rule 6). */
  rewind(who: Who): void {
    const k = this.keepers[who].at(-1)!;
    const at = `${who}:${k.gen}`;
    if ((this.seq.get(at) ?? 0) > 0) this.seq.set(at, this.seq.get(at)! - 1);
  }
  /** The person recovers their identity on `d`, keeping those devices: the log goes on from where `d` had read it. */
  recover(d: Device, keep: Device[]): boolean {
    const who = d.who;
    // Not on a device that put itself out: its own word stands.
    if (!who || !d.on || [...d.held.values()].some((r) => r.k === 'left' && r.key === d.key)) return false;
    const last = this.view(d).log(who).at(-1);
    const gen = ++this.gens[who];
    const kept = new Set([d, ...keep]);
    const entry: Entry = { k: 'log', id: this.id('l'), who, gen, seq: 0, t: 'recover', by: d.key, fromGen: last?.gen ?? 0, from: last?.seq ?? 0, keys: this.devices.filter((x) => x.who === who && !kept.has(x)).map((x) => x.key), sealed: this.devices.filter((x) => x.who === who && kept.has(x)).map((x) => x.key) };
    d.held.set(entry.id, entry);
    this.keepers[who] = [...this.keepers[who].filter((k) => k.device !== d), { device: d, gen }];
    this.recoveries++;
    this.settle(d);
    return true;
  }
  /** The identity hands the workspace on (rule 3): its own writer ends its term first; else where none is waited for. */
  handOver(who: Who, copy = -1): boolean {
    const k = this.keeper(who, copy);
    if (!k) return false;
    if (this.read(k.device).owner === who) this.end(k.device);
    const r = this.read(k.device);
    if (r.owner !== who || r.handed || !r.vacant) return false;
    this.say(k, who, { t: 'hand', begin: r.pin, state: r.settled, to: who === 'ada' ? 'bo' : 'ada' });
    return true;
  }
  /**
   * The one handed to takes it, with what the handover says was settled: whichever beginning the logs lead to from
   * the first, where that one is handed to them and not taken, wherever their own device is (it may have followed a
   * handover a recovery has since overruled).
   */
  private take(who: Who): void {
    const k = this.keeper(who);
    if (!k) return;
    const v = this.view(k.device);
    let tip = [...v.begins.values()].find((b) => !b.from)!;
    for (let on = v.next(tip), turns = 0; on && turns < 256; on = v.next(tip), turns++) tip = on;
    const hand = v.hand(tip);
    if (!hand || hand.to !== who || v.log(who).some((e) => e.t === 'take' && e.begin === tip.id)) return;
    const b: Begin = { k: 'begin', id: this.id('b'), from: tip.id, kind: 'take', signer: k.device.key, owner: who, state: hand.state! };
    k.device.held.set(b.id, b);
    this.say(k, who, { t: 'take', begin: tip.id, child: b.id });
    this.takes.push({ hand: hand.id, child: b.id });
    this.settle(k.device);
  }
  save(d: Device): void {
    d.saved = { held: new Map(d.held), pin: d.pin, mine: [...d.mine] };
  }
  /** The device put back from its backup. */
  restore(d: Device): boolean {
    if (!d.saved) return false;
    // What it said as an identity is not put back: an identity itself put back from a backup is left out here.
    const said = [...d.held].filter(([, r]) => r.k === 'log' || r.k === 'begin' || r.k === 'left');
    d.held = new Map([...d.saved.held, ...said]);
    d.pin = d.saved.pin;
    d.mine = [...d.saved.mine];
    this.restored.add(d.key);
    return true;
  }
  /** What each device on does by itself: goes where the logs say, takes what is handed to its person, and, the writer, begins again where a beginning under its own is not the one to follow (rule 4). */
  auto(): void {
    for (const d of this.devices) {
      if (!d.on) continue;
      this.settle(d);
      if (d.who) this.take(d.who);
      // The identity names its person's own key where none counts (rule 6).
      for (const who of ['ada', 'bo'] as Who[]) {
        const k = this.keeper(who);
        if (k?.device === d && !this.view(d).ownKey(who)) this.say(k, who, { t: 'key', sealed: this.left(d, who) });
      }
      const v = this.view(d);
      const r = v.read(d.pin);
      if (this.mayWrite(d, r) && [...v.begins.values()].some((b) => b.from === d.pin)) this.tidy(d);
      // The writer of a beginning its own line left by one that does not count (named by a copy of the identity a
      // recovery has since overruled), with none that does: it begins again from there, with what it holds settled,
      // and crosses to that. It cannot go back, and no one else can write there.
      const line = v.line(d.pin);
      const left = line.find((a, i) => i < line.length - 1 && a.signer === d.key && !v.hand(a) && !v.next(a));
      if (left && !v.isOut(d.key)) {
        const b: Begin = { k: 'begin', id: this.id('b'), from: left.id, kind: 'tidy', signer: d.key, owner: left.owner, state: v.read(d.pin).settled };
        d.held.set(b.id, b);
        this.settle(d);
      }
    }
  }
  private mark(): string {
    return `${this.ids}|${this.devices.map((d) => `${d.pin}:${d.held.size}`).join(',')}`;
  }
  /** Every device on, meeting until nothing more passes; each identity names a writer where there is none, and the writer writes. */
  settleDown(): void {
    for (const d of this.devices) d.on = true;
    for (let round = 0; round < 40; round++) {
      const before = this.mark();
      for (let twice = 0; twice < 2; twice++) for (const a of this.devices) for (const b of this.devices) this.meet(a, b);
      this.auto();
      for (const who of ['ada', 'bo'] as Who[]) {
        const k = this.keeper(who);
        if (k) this.name(who, k.device);
      }
      for (const d of this.devices) this.write(d);
      if (this.mark() === before) return;
    }
  }
}
