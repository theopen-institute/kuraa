// The lead of a room's session (0246), as a rule, over histories made at random: devices of one session, links between
// them cut and mended, holders leaving (naming the next) and coming back, messages on their way while links change;
// every device working out who holds the lead from what the others say they see (leadership.ts), as peers/rooms.ts
// does, with no network and no git; holders that stop writing, some handing the lead on when passed over, some not.
// Whatever happens: never two holders of one session; never one passed over chosen next while another is not; and once
// every link is mended and nothing more happens, every device (but a holder that writes nothing and will not hand on,
// left alone in its session) in one session, one of them holding the lead, every device naming it.
//
// The seeds are fixed (KURAA_LEAD_SEED changes them), so a failure is found again.
import { describe, expect, it } from 'vitest';
import { first, holderAmong, rank, readView, together, type View } from '../src/peers/leadership.js';

describe('the rule alone', () => {
  const v = (sees: string[], holds = false, seq = 1): View => ({ seq, sees, holds });
  const yes = () => true;

  it('counts as together those a path of links each end says reaches', () => {
    // A–B–C, D said by C alone (D does not say it sees C), E a reader between C and F.
    const views = new Map([
      ['b', v(['a', 'c'])],
      ['c', v(['b', 'd', 'e'])],
      ['d', v([])],
      ['e', v(['c', 'f'])],
      ['f', v(['e'])],
    ]);
    expect([...together('a', ['b'], views, (k) => k !== 'e')].sort()).toEqual(['a', 'b', 'c']);
    // This device's own links are as they are, whatever the views say.
    expect([...together('a', ['b', 'd'], views, yes)].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('orders by the session, not the key; those passed over last', () => {
    const keys = ['0'.repeat(64), 'f'.repeat(64), '7'.repeat(64)];
    const firsts = new Set(['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'].map((s) => first(s, keys)));
    expect(firsts.size).toBeGreaterThan(1);
    const f = first('s1', keys)!;
    expect(first('s1', keys, new Set([f]))).not.toBe(f);
    expect(rank('s1', keys[0]!)).not.toBe(rank('s2', keys[0]!));
  });

  it('knows the holder from its view; reads views only as they should be', () => {
    expect(holderAmong('a', false, new Set(['a', 'b', 'c']), new Map([['c', v([], true)]]))).toBe('c');
    expect(holderAmong('a', true, new Set(['a']), new Map())).toBe('a');
    expect(readView({ seq: 1, sees: ['x'], holds: true })).toBeNull();
    expect(readView({ seq: 'a', sees: [], holds: true })).toBeNull();
    expect(readView({ seq: 2, sees: Array(65).fill('a'.repeat(64)) })).toBeNull();
    expect(readView({ seq: 2, sees: ['a'.repeat(64), 'a'.repeat(64)], holds: 1 })).toEqual({ seq: 2, sees: ['a'.repeat(64)], holds: false });
  });
});

/** A seeded random number generator (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Msg =
  | { op: 'view'; session: string; device: string; view: View }
  | { op: 'views'; session: string; views: [string, View][] }
  | { op: 'lead'; session: string; id: number; from: string; to: string }
  | { op: 'pass'; session: string; id: number; over: string; to: string }
  | { op: 'open'; session: string | null; was?: string }
  /** Whom a device knows to hold the lead of its session, to every device linked (meeting goes only to a session led). */
  | { op: 'led'; session: string | null; leader: string | null };

interface Device {
  key: string;
  /** In a session (null: the document not open here). */
  session: string | null;
  holds: boolean;
  granted: boolean;
  handedTo: string | null;
  views: Map<string, View>;
  said: string;
  seq: number;
  lost: number | null;
  orphan: boolean;
  forks: Map<string, { from: string; to: string }>;
  leader: string | null;
  seen: Set<number>;
  /** What each linked device last said it is in. */
  theirs: Map<string, string | null>;
  /** Whom each linked device last said leads its session, and what it last said of its own. */
  theirLeader: Map<string, string | null>;
  led: string;
  /** Found here to write nothing while leading: last in order (0246). */
  passedOver: Set<string>;
  goingOn: boolean;
  /** Passed the holder over, and waits for it to hand on until then. */
  passing: number | null;
  /** Holding the lead, it writes nothing from then on; honest: it hands the lead on when passed over. */
  stalled: { since: number; honest: boolean } | null;
}

const REJOIN = 600;
const STALL = 1000;
const HANDOVER = 2000;
const TICK = 10;

/** One history: `n` devices, events at random for `ms`, then every link mended and a while of nothing. */
function history(seed: number, n: number, ms: number): { twoHolders: string[]; passedFirst: string[]; end: { sessions: number; holders: string[]; named: (string | null)[] }; said: string } {
  const random = rng(seed);
  const keys = Array.from({ length: n }, (_, i) => (i.toString(16) + seed.toString(16)).padEnd(64, String((i * 7 + seed) % 10)));
  const devices = new Map<string, Device>(keys.map((key) => [key, { key, session: null, holds: false, granted: false, handedTo: null, views: new Map(), said: '', seq: 0, lost: null, orphan: false, forks: new Map(), leader: null, seen: new Set(), theirs: new Map(), theirLeader: new Map(), led: '', passedOver: new Set(), goingOn: false, passing: null, stalled: null }]));
  const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const up = new Set<string>();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (random() < 0.7) up.add(pair(keys[i]!, keys[j]!));
  // Each direction of a link delivers in order, after a while; a link cut loses what is on its way.
  const queues = new Map<string, { at: number; m: Msg }[]>();
  let now = 0;
  let sessions = 0;
  let leadIds = 0;
  const twoHolders: string[] = [];
  const passedFirst: string[] = [];
  /** The first of `candidates` in order (leadership.ts), checked: one passed over only where every one is. */
  const choose = (d: Device, session: string, candidates: Iterable<string>) => {
    const all = [...candidates];
    const next = first(session, all, d.passedOver);
    if (next && d.passedOver.has(next) && all.some((k) => !d.passedOver.has(k))) passedFirst.push(`${d.key.slice(0, 4)} chose ${next.slice(0, 4)} at ${now}`);
    return next;
  };
  const linked = (a: string) => keys.filter((b) => b !== a && up.has(pair(a, b)));
  const send = (from: string, to: string, m: Msg) => {
    if (!up.has(pair(from, to))) return;
    const q = queues.get(`${from}>${to}`) ?? [];
    queues.set(`${from}>${to}`, q);
    q.push({ at: Math.max(q.at(-1)?.at ?? 0, now + 1 + Math.floor(random() * 60)), m });
  };
  const inSession = (d: Device) => linked(d.key).filter((k) => d.session !== null && d.theirs.get(k) === d.session);
  const renew = (d: Device, session: string | null) => {
    d.session = session;
    d.holds = false;
    d.granted = false;
    d.handedTo = null;
    d.views = new Map();
    d.said = '';
    d.lost = null;
    d.orphan = false;
    d.forks = new Map();
    d.leader = null;
    d.goingOn = false;
    d.passing = null;
    d.stalled = null;
    for (const k of linked(d.key)) send(d.key, k, { op: 'open', session });
  };
  const takeView = (d: Device, from: string, device: string, view: View) => {
    if (device === d.key) return;
    const had = d.views.get(device);
    if (had && had.seq >= view.seq) return;
    d.views.set(device, view);
    for (const k of inSession(d)) if (k !== from && k !== device) send(d.key, k, { op: 'view', session: d.session!, device, view });
  };
  const withOf = (d: Device) => together(d.key, inSession(d), d.views, () => true);
  const goOn = (d: Device) => {
    if (!(d.orphan || d.goingOn) || !d.session) return;
    const candidates = new Map<string, string | null>([...withOf(d)].map((k) => [k, null]));
    for (const [by, f] of d.forks) if (f.from === d.session && up.has(pair(d.key, by)) && d.theirs.get(by) === f.to) candidates.set(by, f.to);
    const next = choose(d, d.session, candidates.keys());
    const was = d.session;
    if (next === d.key) {
      renew(d, `s${++sessions}`);
      d.holds = true;
      for (const k of linked(d.key)) send(d.key, k, { op: 'open', session: d.session, was });
    } else if (next && candidates.get(next)) {
      renew(d, candidates.get(next)!);
      for (const k of linked(d.key)) send(d.key, k, { op: 'open', session: d.session, was });
    }
  };
  const review = (d: Device) => {
    if (!d.session) return;
    if (d.granted) {
      d.holds = true;
      d.granted = false;
    }
    if (d.holds) d.handedTo = null;
    const w = withOf(d);
    const holder = holderAmong(d.key, d.holds, w, d.views);
    if (holder && d.handedTo === holder) d.handedTo = null;
    d.leader = holder ?? (d.handedTo && w.has(d.handedTo) ? d.handedTo : null);
    if (!d.holds) d.stalled = null;
    if (d.leader && !d.passedOver.has(d.leader)) d.goingOn = false;
    // The holder writes nothing, found after a while (the room owes it for STALL).
    const h = d.leader && d.leader !== d.key ? devices.get(d.leader)! : null;
    if (h?.stalled && h.holds && h.session === d.session && now - h.stalled.since >= STALL && !d.goingOn && d.passing === null) {
      d.passedOver.add(h.key);
      const next = choose(d, d.session, [...w].filter((k) => k !== h.key));
      if (next === d.key) {
        const id = ++leadIds;
        d.seen.add(id);
        for (const k of inSession(d)) send(d.key, k, { op: 'pass', session: d.session, id, over: h.key, to: d.key });
        d.passing = now + HANDOVER;
      } else d.goingOn = true;
    }
    if (d.passing !== null && now >= d.passing) {
      d.passing = null;
      if (!d.holds) d.goingOn = true;
    }
    const sees = inSession(d).sort();
    const said = JSON.stringify([sees, d.holds]);
    if (said !== d.said) {
      d.said = said;
      d.seq++;
      for (const k of inSession(d)) send(d.key, k, { op: 'view', session: d.session, device: d.key, view: { seq: d.seq, sees, holds: d.holds } });
    }
    const led = JSON.stringify([d.session, d.leader]);
    if (led !== d.led) {
      d.led = led;
      for (const k of linked(d.key)) send(d.key, k, { op: 'led', session: d.session, leader: d.leader });
    }
    const without = d.orphan || (d.goingOn && !!d.leader && d.passedOver.has(d.leader) && !d.holds);
    if (d.leader && !without) {
      d.lost = null;
      d.orphan = false;
    } else if (without) goOn(d);
    else if (d.lost === null) d.lost = now + REJOIN;
    if (d.lost !== null && now >= d.lost) {
      d.lost = null;
      d.orphan = true;
      goOn(d);
    }
  };
  /** The lead handed on, to the first in order of the others with it. */
  const handOn = (d: Device) => {
    const to = choose(d, d.session!, [...withOf(d)].filter((k) => k !== d.key));
    d.holds = false;
    d.stalled = null;
    if (!to) return;
    const id = ++leadIds;
    d.seen.add(id);
    d.handedTo = to;
    for (const k of inSession(d)) send(d.key, k, { op: 'lead', session: d.session!, id, from: d.key, to });
  };
  const leave = (d: Device) => {
    if (!d.session) return;
    if (d.holds) handOn(d);
    d.seq++;
    for (const k of inSession(d)) send(d.key, k, { op: 'view', session: d.session, device: d.key, view: { seq: d.seq, sees: [], holds: false } });
    renew(d, null);
  };
  const open = (d: Device) => {
    if (d.session) return;
    // Joins a session a linked device is in (the lowest id), else starts one.
    const there = linked(d.key).map((k) => d.theirs.get(k)).filter((s): s is string => !!s).sort();
    if (there.length) renew(d, there[0]!);
    else {
      renew(d, `s${++sessions}`);
      d.holds = true;
    }
  };
  const deliver = (to: Device, from: string, m: Msg) => {
    if (m.op === 'led') {
      if (to.theirs.get(from) === m.session) to.theirLeader.set(from, m.leader);
      return;
    }
    if (m.op === 'open') {
      to.theirs.set(from, m.session);
      to.theirLeader.set(from, null);
      if (m.was && m.was === to.session && m.session !== to.session && m.session) {
        to.forks.set(from, { from: m.was, to: m.session });
        if (to.orphan) goOn(to);
      }
      // One come into this session hears what is known of it.
      if (to.session && m.session === to.session && !m.was) {
        send(to.key, from, { op: 'views', session: to.session, views: [...to.views, [to.key, { seq: to.seq, sees: inSession(to).sort(), holds: to.holds }]] });
      }
      return;
    }
    if (!to.session || m.session !== to.session || to.theirs.get(from) !== to.session) return;
    if (m.op === 'view') takeView(to, from, m.device, m.view);
    else if (m.op === 'views') for (const [k, view] of m.views) takeView(to, from, k, view);
    else if (m.op === 'pass') {
      if (to.seen.has(m.id)) return;
      to.seen.add(m.id);
      for (const k of inSession(to)) if (k !== from) send(to.key, k, m);
      // Passed over: handed on, if to the one it would name itself; unless it pays no heed.
      if (m.over !== to.key || !to.holds || (to.stalled && !to.stalled.honest)) return;
      if (first(to.session, [...withOf(to)].filter((k) => k !== to.key), to.passedOver) === m.to) {
        handOn(to);
        to.seq++;
        to.said = '';
      }
    } else {
      if (to.seen.has(m.id)) return;
      to.seen.add(m.id);
      for (const k of inSession(to)) if (k !== from && k !== m.from) send(to.key, k, m);
      const v = to.views.get(m.from);
      if (v) to.views.set(m.from, { ...v, holds: false });
      if (!to.holds) {
        if (m.to === to.key) to.granted = true;
        else to.handedTo = m.to;
      }
    }
  };
  /** Two sessions meeting (0077): a device beside one with a lower id moves to it, the holder handing on as it leaves. */
  const meet = (d: Device) => {
    if (!d.session || (d.stalled && !d.stalled.honest)) return;
    // Only to a session whose holder brings in what it is given (as rooms.ts moves only once the other holds its commit).
    const lower = linked(d.key).filter((k) => d.theirLeader.get(k) && !devices.get(d.theirLeader.get(k)!)?.stalled).map((k) => d.theirs.get(k)).filter((s): s is string => !!s && s < d.session!).sort()[0];
    if (lower && random() < 0.2) {
      leave(d);
      renew(d, lower);
    }
  };
  const check = () => {
    const holding = new Map<string, string[]>();
    for (const d of devices.values()) if (d.session && d.holds) holding.set(d.session, [...(holding.get(d.session) ?? []), d.key]);
    for (const [s, hs] of holding) if (hs.length > 1) twoHolders.push(`${s} at ${now}: ${hs.map((h) => h.slice(0, 4)).join(', ')}`);
  };
  const step = (events: boolean) => {
    now += TICK;
    for (const [dir, q] of queues) {
      const [from, to] = dir.split('>') as [string, string];
      if (!up.has(pair(from, to))) {
        q.length = 0;
        continue;
      }
      while (q.length && q[0]!.at <= now) deliver(devices.get(to)!, from, q.shift()!.m);
    }
    if (events && random() < 0.05) {
      const r = random();
      const [a, b] = [keys[Math.floor(random() * n)]!, keys[Math.floor(random() * n)]!];
      const d = devices.get(a)!;
      if (r < 0.3 && a !== b) {
        up.delete(pair(a, b));
        for (const x of [a, b]) devices.get(x)!.theirs.delete(x === a ? b : a);
      } else if (r < 0.6 && a !== b && !up.has(pair(a, b))) {
        up.add(pair(a, b));
        send(a, b, { op: 'open', session: d.session });
        send(b, a, { op: 'open', session: devices.get(b)!.session });
        d.led = devices.get(b)!.led = '';
      } else if (r < 0.75) leave(d);
      else if (r < 0.95) open(d);
      else {
        // A holder stops writing (half of them hand the lead on when passed over).
        const h = [...devices.values()].find((x) => x.holds && !x.stalled);
        if (h) h.stalled = { since: now, honest: random() < 0.5 };
      }
    }
    for (const d of devices.values()) {
      review(d);
      meet(d);
    }
    check();
  };
  // Everyone opens the document, one after another.
  for (const d of devices.values()) {
    for (const k of linked(d.key)) send(d.key, k, { op: 'open', session: null });
    open(d);
    for (let i = 0; i < 10; i++) step(false);
  }
  for (let t = 0; t < ms; t += TICK) step(true);
  // Every link mended, everyone in the document, and a while of nothing else.
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const [a, b] = [keys[i]!, keys[j]!];
      if (up.has(pair(a, b))) continue;
      up.add(pair(a, b));
      send(a, b, { op: 'open', session: devices.get(a)!.session });
      send(b, a, { op: 'open', session: devices.get(b)!.session });
      devices.get(a)!.led = devices.get(b)!.led = '';
    }
  }
  for (const d of devices.values()) {
    open(d);
    // A holder that could not write and would hand on (its git busy, say) can again.
    if (d.stalled?.honest) d.stalled = null;
  }
  for (let t = 0; t < 30_000; t += TICK) step(false);
  // Left out: a holder that writes nothing and will not hand on, alone in its session.
  const all = [...devices.values()].filter((d) => !(d.holds && d.stalled && !d.stalled.honest));
  return {
    twoHolders,
    passedFirst,
    end: { sessions: new Set(all.map((d) => d.session)).size, holders: all.filter((d) => d.holds).map((d) => d.key), named: all.map((d) => d.leader) },
    said: all.map((d) => `${d.key.slice(0, 4)} ${d.session} holds=${d.holds} granted=${d.granted} handedTo=${d.handedTo?.slice(0, 4)} leader=${d.leader?.slice(0, 4)} orphan=${d.orphan} lost=${d.lost} with=${[...withOf(d)].map((k) => k.slice(0, 4))} forks=${[...d.forks].map(([k, f]) => `${k.slice(0, 4)}:${f.from}>${f.to}`)} views=${[...d.views].map(([k, v]) => `${k.slice(0, 4)}:${v.holds}:${v.sees.map((x) => x.slice(0, 4))}`).join(' ')} theirs=${[...d.theirs].map(([k, t]) => `${k.slice(0, 4)}:${t}:${d.theirLeader.get(k)?.slice(0, 4)}`)} passed=${[...d.passedOver].map((k) => k.slice(0, 4))} stalled=${JSON.stringify(d.stalled)} goingOn=${d.goingOn}`).join('\n'),
  };
}

describe('the lead of a session over histories made at random (0246)', () => {
  const SEED = Number(process.env.KURAA_LEAD_SEED ?? 1);
  // 200 histories in four tests of 50: all at once took 50–60 s on a busy runner, at the edge of a test's minute.
  const ranges = [0, 50, 100, 150].map((at) => [SEED + at, SEED + at + 49] as const);
  it.each(ranges)('never two holders of one session, nor one passed over next; once all are linked and nothing happens, one holder all name (seeds %i…%i)', (first, last) => {
    for (let seed = first; seed <= last; seed++) {
      const n = 3 + (seed % 4);
      const { twoHolders, passedFirst, end, said } = history(seed, n, 8000);
      expect(twoHolders, `seed ${seed}`).toEqual([]);
      expect(passedFirst, `seed ${seed}`).toEqual([]);
      expect(end.sessions, `seed ${seed}: sessions at the end\n${said}`).toBe(1);
      expect(end.holders, `seed ${seed}: holders at the end\n${said}`).toHaveLength(1);
      expect(new Set(end.named), `seed ${seed}: named at the end\n${said}`).toEqual(new Set(end.holders));
    }
  });
});
