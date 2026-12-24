// The policy's properties, over histories made at random (docs/wiki/Policy-in-full.md; decisions 0072, 0078).
//
// Several devices make operations, each on the policy as it knows it, and pass
// what they hold to one another now and then, so operations are made at the
// same time as others, by people being taken out, made admins, given the
// workspace, and so on. Among them, adversaries (0078): strangers with no
// identity, someone with an identity never let in, people taken out going on as
// if they were not, operations made on an old view of the policy (back-dated:
// naming old heads), naming parents no one holds, grants and joins replayed by
// someone else, a rival genesis, and every kind of clash. Servers (0099): keys
// no identity vouched for, joining by links for a server (the owner's or
// anyone's), acting as if they could, granted, dropped, named in audiences.
// A second key of Bo's, acting as any of his, on old views too.
// Whatever happens,
// every device that holds the same operations must come to the same policy, and
// that policy must keep the rules docs/wiki/Policy-in-full.md sets out.
//
// The seeds are fixed (KURAA_FUZZ_SEED changes them), so a failure is found again.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import crypto from 'hypercore-crypto';
import { clashWords } from '../src/peers/clashes.js';
import { WORKSPACE, type Policy, type Role } from '../src/peers/policy.js';
import { boundGrantMessage, genesisStateHolds, makeOp, stateText, type JoinRole, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { evaluateInOrder, judgeNext, judgingAt, judgingFrom, linearOrder, policyNow, stateSaid, type PolicyContext } from '../src/peers/judging.js';
import { evaluate, handoverOp, joinOp } from './policyOf.js';

/** A grant as signed before links were let in by (`kuraa-grant/2`, 0071): no longer read (0163). */
const grantBefore = (workspace: string, genesis: string | null, link: string, group: string, role: JoinRole, once: boolean, expires: number, issuer: string) =>
  Buffer.from(['kuraa-grant/2', workspace, genesis ?? '', link, group, role, once ? 'once' : 'anyone', String(expires), issuer].join('\0'));

const WS = 'cd'.repeat(16);
const ISSUER = 'ee'.repeat(32);
/** People with identities: Ada (the owner), Bo, Cy, Dee, Fay; then Eve, who has one but is never let in by anyone in. */
/** Each with a signing key and an identity, whose key its ID is here (no log of key events: the judging asks only whether a key is the identity's). */
const people = Array.from({ length: 6 }, () => {
  const identity = crypto.keyPair();
  return { key: crypto.keyPair(), identity, id: identity.publicKey.toString('hex') };
});
const HONEST = 5;
const EVE = 5;
/** Keys no identity vouched for: strangers. */
const strangers = Array.from({ length: 2 }, () => crypto.keyPair());
const strangerKeys = new Set(strangers.map((k) => k.publicKey.toString('hex')));
/** Servers (0099): keys no identity vouched for, that join by links for a server. */
const servers = Array.from({ length: 2 }, () => crypto.keyPair());
const serverIds = servers.map((k) => k.publicKey.toString('hex'));
/** A second key of Bo's. */
const boServerDevice = crypto.keyPair();
const BO_SERVER_DEVICE = boServerDevice.publicKey.toString('hex');
const hexOf = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const byKey = new Map([...people.map((p) => [p.key.publicKey.toString('hex'), p.id] as const), [BO_SERVER_DEVICE, people[1]!.id] as const]);
const personOf = (k: string) => byKey.get(k) ?? null;
const ids = people.map((p) => p.id);
const [ada, bo, cy, dee] = people as [typeof people[0], typeof people[0], typeof people[0], typeof people[0]];
const GROUPS = [WORKSPACE, 'team'];
const PATHS = ['', 'chapters/', 'chapters/one.md'];
const SPACES = ['11'.repeat(16), '22'.repeat(16)];
const LINKS = ['0123456789abcdef', 'fedcba9876543210'];

/** What a device does next: make an operation (on what it holds now, or on an old view of it), take what another holds, or an adversary's move. */
type Step =
  | { k: 'op'; device: number; by: number; op: OpSpec; back: number }
  | { k: 'sync'; from: number; to: number }
  | { k: 'stranger'; device: number; who: number; op: OpSpec }
  | { k: 'forged'; device: number; by: number; op: OpSpec }
  | { k: 'replay'; device: number; by: number; pick: number }
  | { k: 'rival'; device: number; by: number }
  | { k: 'server'; device: number; which: number; op: OpSpec; letIn: number | null }
  | { k: 'out-and-back'; device: number; which: number; back: boolean; link: number }
  // Bo's second key: an operation signed by it, as by any of his.
  | { k: 'serverDevice'; device: number; op: OpSpec; back: number };

type OpSpec =
  | { t: 'grant'; group: number; who: number; role: Role }
  | { t: 'nest' }
  | { t: 'revoke'; group: number; who: number }
  | { t: 'leave'; group: number }
  | { t: 'owner'; who: number; n: number }
  | { t: 'perm'; path: number; write: number[]; read: number[] }
  | { t: 'space'; id: number; audience: number[] }
  | { t: 'join'; group: number; role: JoinRole; granter: number; link: number; once: boolean; admitted: boolean }
  | { t: 'drop'; whose: number }
  | { t: 'unlink'; link: number; group: number }
  | { t: 'admit'; link: number; who: number }
  | { t: 'admit-server'; link: number; which: number }
  | { t: 'drop-server'; which: number }
  | { t: 'out-server'; which: number }
  | { t: 'grant-server'; which: number; group: number }
  | { t: 'space-server'; id: number; audience: number[]; which: number };

const honest = fc.integer({ min: 0, max: HONEST - 1 });
const anyone = fc.integer({ min: 0, max: people.length - 1 });
const role = fc.constantFrom<Role>('admin', 'member');
const joinRole = fc.constantFrom<JoinRole>('admin', 'member', 'server');
const group = fc.integer({ min: 0, max: GROUPS.length - 1 });
const which = fc.integer({ min: 0, max: servers.length - 1 });
const link = fc.integer({ min: 0, max: 3 });
const opSpec: fc.Arbitrary<OpSpec> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ t: fc.constant('grant' as const), group, who: honest, role }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('nest' as const) }) },
  { weight: 4, arbitrary: fc.record({ t: fc.constant('revoke' as const), group, who: honest }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('leave' as const), group }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('owner' as const), who: honest, n: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('perm' as const), path: fc.integer({ min: 0, max: PATHS.length - 1 }), write: fc.uniqueArray(honest, { maxLength: 2 }), read: fc.uniqueArray(honest, { maxLength: 2 }) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('space' as const), id: fc.integer({ min: 0, max: SPACES.length - 1 }), audience: fc.uniqueArray(honest, { minLength: 1, maxLength: 3 }) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('join' as const), group, role: joinRole, granter: anyone, link: fc.integer({ min: 0, max: LINKS.length - 1 }), once: fc.boolean(), admitted: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('drop' as const), whose: honest }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('unlink' as const), link: fc.integer({ min: 0, max: LINKS.length + 3 }), group }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('admit' as const), link: fc.integer({ min: 0, max: LINKS.length - 1 }), who: anyone }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('admit-server' as const), link, which }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('drop-server' as const), which }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('out-server' as const), which }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('grant-server' as const), which, group }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('space-server' as const), id: fc.integer({ min: 0, max: SPACES.length - 1 }), audience: fc.uniqueArray(honest, { maxLength: 2 }), which }) },
);
/** What a server does: its join, by a link for a server (anyone's grant, admitted or not), or anything else, as if it could. */
const serverSpec: fc.Arbitrary<OpSpec> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ t: fc.constant('join' as const), group: fc.constant(0), role: fc.constant<JoinRole>('server'), granter: fc.oneof({ weight: 3, arbitrary: fc.constant(0) }, { weight: 1, arbitrary: anyone }), link, once: fc.oneof({ weight: 4, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }), admitted: fc.oneof({ weight: 4, arbitrary: fc.constant(true) }, { weight: 1, arbitrary: fc.constant(false) }) }) },
  { weight: 1, arbitrary: opSpec },
);
/** Who lets a server in just before it joins, as a device does in the app (anyone, Eve too); or no one. */
const letIn = fc.option(anyone, { freq: 4 });
const DEVICES = 3;
const device = fc.integer({ min: 0, max: DEVICES - 1 });
/** How many of a device's past views back an operation is made on (0: what it holds now). */
const back = fc.oneof({ weight: 4, arbitrary: fc.constant(0) }, { weight: 1, arbitrary: fc.integer({ min: 1, max: 6 }) });
const honestStep: fc.Arbitrary<Step> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ k: fc.constant('op' as const), device, by: honest, op: opSpec, back: fc.constant(0) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('sync' as const), from: device, to: device }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('server' as const), device, which, op: serverSpec, letIn }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('out-and-back' as const), device, which, back: fc.boolean(), link }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('serverDevice' as const), device, op: opSpec, back: fc.constant(0) }) },
);
const adversarialStep: fc.Arbitrary<Step> = fc.oneof(
  { weight: 6, arbitrary: fc.record({ k: fc.constant('op' as const), device, by: anyone, op: opSpec, back }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('sync' as const), from: device, to: device }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('stranger' as const), device, who: fc.integer({ min: 0, max: strangers.length - 1 }), op: opSpec }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('forged' as const), device, by: anyone, op: opSpec }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('replay' as const), device, by: anyone, pick: fc.nat() }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('rival' as const), device, by: anyone }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('server' as const), device, which, op: serverSpec, letIn }) },
  // Bo's second key acting on an old view.
  { weight: 1, arbitrary: fc.record({ k: fc.constant('serverDevice' as const), device, op: opSpec, back }) },
);

const byFirst = <T>(a: [string, T], b: [string, T]) => (a[0] < b[0] ? -1 : 1);

/** The workspace's genesis, Ada its owner, pinned: Bo and Cy admins, Dee a member, Bo an admin of the team. */
function begin(): { entries: PolicyEntry[]; ctx: PolicyContext } {
  const ws: [string, Role][] = [[ada.id, 'admin'], [bo.id, 'admin'], [cy.id, 'admin'], [dee.id, 'member']];
  const groups: [string, [string, Role][]][] = [[WORKSPACE, ws.sort(byFirst)], ['team', [[bo.id, 'admin']]]];
  const genesis = makeOp(WS, { t: 'genesis', state: { ...firstState(ada.id), groups: groups.sort(byFirst) } }, [], ada.key);
  return { entries: [genesis], ctx: { workspace: WS, pin: genesis.id, personOf, identityKey: (person, key) => person === key } };
}

const headsOf = (held: Map<string, PolicyEntry>) => {
  const named = new Set([...held.values()].flatMap((e) => e.parents));
  return [...held.keys()].filter((id) => !named.has(id));
};

/** Links for servers: admitted (admit-server) and joined by (a server's join) alike. */
const SERVER_LINKS = ['a0a0a0a0a0a0a0a0', 'b1b1b1b1b1b1b1b1', 'c2c2c2c2c2c2c2c2', 'd3d3d3d3d3d3d3d3'];

/** `signer`: the key signing it, for its join's proof; `server`: the server making it, for its join's link. */
function toOp(spec: OpSpec, by: number, ctx: PolicyContext, signer: string, server?: number): PolicyOp {
  switch (spec.t) {
    case 'grant': return { t: 'grant', group: GROUPS[spec.group]!, who: ids[spec.who]!, role: spec.role };
    case 'nest': return { t: 'grant', group: 'team', who: 'group:readers', role: 'member' };
    case 'revoke': return { t: 'revoke', group: GROUPS[spec.group]!, who: ids[spec.who]! };
    case 'leave': return { t: 'revoke', group: GROUPS[spec.group]!, who: ids[by]! };
    // By its giver's identity's own act (0979), the `n`th handover as its maker supposes: one by a device's key alone counts for nothing.
    case 'owner': return handoverOp(WS, ctx.pin!, people[by]!.identity, signer, ids[spec.who]!, spec.n);
    case 'perm': {
      const write = spec.write.map((i) => ids[i]!).sort();
      const read = spec.read.map((i) => ids[i]!).sort();
      return { t: 'perm', path: PATHS[spec.path]!, ...(write.length ? { write } : {}), ...(read.length && PATHS[spec.path]!.endsWith('/') ? { read } : {}) };
    }
    case 'space': return { t: 'space', id: SPACES[spec.id]!, audience: spec.audience.map((i) => ids[i]!).sort() };
    case 'drop': return { t: 'drop', key: people[spec.whose]!.key.publicKey.toString('hex') };
    // A person's link, or a server's (whose joins are for the workspace).
    case 'unlink': return spec.link < LINKS.length ? { t: 'unlink', link: LINKS[spec.link]!, group: GROUPS[spec.group]! } : { t: 'unlink', link: SERVER_LINKS[spec.link - LINKS.length]!, group: WORKSPACE };
    case 'admit': return { t: 'admit', link: LINKS[spec.link]!, key: people[spec.who]!.key.publicKey.toString('hex') };
    case 'admit-server': return { t: 'admit', link: SERVER_LINKS[spec.link]!, key: serverIds[spec.which]! };
    case 'drop-server': return { t: 'drop', key: serverIds[spec.which]! };
    case 'out-server': return { t: 'revoke', group: WORKSPACE, who: serverIds[spec.which]! };
    case 'grant-server': return { t: 'grant', group: GROUPS[spec.group]!, who: serverIds[spec.which]!, role: 'member' };
    case 'space-server': return { t: 'space', id: SPACES[spec.id]!, audience: [...spec.audience.map((i) => ids[i]!), serverIds[spec.which]!].sort() };
    case 'join': {
      const g = spec.role === 'server' ? WORKSPACE : GROUPS[spec.group]!;
      // A server's link: of its own (shared with admit-server's); a person's join by a link for a server, one of the people's.
      const link = server !== undefined ? SERVER_LINKS[spec.link]! : LINKS[spec.link % LINKS.length]!;
      // A link of its own key (0121, counting only for whom a device in let in), or a grant from before (no longer read: 0163).
      const granter = people[spec.granter]!.key;
      if (spec.admitted) return joinOp(WS, ctx.pin!, { signer, granter, link, group: g, role: spec.role, once: spec.once, issuer: ISSUER });
      const grant = crypto.sign(grantBefore(WS, ctx.pin, link, g, spec.role, spec.once, 0, ISSUER), granter.secretKey).toString('hex');
      return { t: 'join', group: g, role: spec.role, link, once: spec.once, granter: granter.publicKey.toString('hex'), grant, expires: 0, issuer: ISSUER };
    }
  }
}

/** Play the steps: each device holds what it made and what it took (and what it held before, to make operations on an old view); returns every device's operations. */
function play(steps: Step[]) {
  const { entries, ctx } = begin();
  const devices = Array.from({ length: DEVICES }, () => new Map(entries.map((e) => [e.id, e])));
  const views = Array.from({ length: DEVICES }, () => [headsOf(devices[0]!)]);
  const forged = new Set<string>();
  const made: PolicyEntry[] = [];
  const put = (d: number, e: PolicyEntry) => {
    devices[d]!.set(e.id, e);
    views[d]!.push(headsOf(devices[d]!));
    made.push(e);
  };
  for (const s of steps) {
    if (s.k === 'sync') {
      for (const [id, e] of devices[s.from]!) devices[s.to]!.set(id, e);
      views[s.to]!.push(headsOf(devices[s.to]!));
      continue;
    }
    const held = devices[s.device]!;
    const heads = headsOf(held);
    if (s.k === 'op') {
      const view = views[s.device]!;
      const parents = s.back ? view[Math.max(0, view.length - 1 - s.back)]! : heads;
      // No one in lets Eve in: her joins carry grants she signed herself, and no one admits her key.
      const spec = s.by === EVE && s.op.t === 'join' ? { ...s.op, granter: EVE } : s.op.t === 'admit' && s.op.who === EVE ? { ...s.op, who: s.by === EVE ? 0 : s.by } : s.op;
      put(s.device, makeOp(WS, toOp(spec, s.by, ctx, hexOf(people[s.by]!.key)), parents, people[s.by]!.key));
    } else if (s.k === 'serverDevice') {
      const view = views[s.device]!;
      const parents = s.back ? view[Math.max(0, view.length - 1 - s.back)]! : heads;
      put(s.device, makeOp(WS, toOp(s.op, 1, ctx, BO_SERVER_DEVICE), parents, boServerDevice));
    } else if (s.k === 'stranger') {
      put(s.device, makeOp(WS, toOp(s.op, 0, ctx, hexOf(strangers[s.who]!)), heads, strangers[s.who]!));
    } else if (s.k === 'forged') {
      // Naming a parent no one holds: it waits, for ever.
      const e = makeOp(WS, toOp(s.op, s.by, ctx, hexOf(people[s.by]!.key)), [...heads, crypto.randomBytes(32).toString('hex')], people[s.by]!.key);
      forged.add(e.id);
      put(s.device, e);
    } else if (s.k === 'replay') {
      // Someone else's grant or join, made again as their own, after what this device holds. (A join by a grant
      // from before links were let in by, for anyone, can be made again by whoever holds the policy until it is
      // unlinked, as 0075 says: Eve, who holds none of it, replays only grants and handovers.)
      const pick = made.filter((e) => ((e.op.t === 'grant' || e.op.t === 'owner') && e.op.who !== ids[EVE]) || (e.op.t === 'join' && s.by !== EVE));
      const e = pick[s.pick % Math.max(1, pick.length)];
      if (e) put(s.device, makeOp(WS, e.op, heads, people[s.by]!.key));
    } else if (s.k === 'rival') {
      // A genesis of someone's own, and an operation on it and on the workspace's heads both.
      const g = makeOp(WS, { t: 'genesis', state: firstState(ids[s.by]!) }, [], people[s.by]!.key);
      put(s.device, g);
      put(s.device, makeOp(WS, { t: 'grant', group: WORKSPACE, who: ids[s.by]!, role: 'admin' }, [g.id, ...heads], people[s.by]!.key));
    } else if (s.k === 'server') {
      const op = toOp(s.op, 0, ctx, serverIds[s.which]!, s.which);
      let parents = heads;
      if (op.t === 'join' && s.letIn !== null) {
        const admit = makeOp(WS, { t: 'admit', link: op.link, key: serverIds[s.which]! }, heads, people[s.letIn]!.key);
        put(s.device, admit);
        parents = [admit.id];
      }
      put(s.device, makeOp(WS, op, parents, servers[s.which]!));
    } else if (s.k === 'out-and-back') {
      // As the owner does in the app (0099): takes a server out; and, at times, invites it back by a new link, which a
      // device lets it in by and it joins by. Ada, the owner at first: once she has handed the role on, hers count not.
      const key = serverIds[s.which]!;
      const out = makeOp(WS, { t: 'revoke', group: WORKSPACE, who: key }, heads, ada.key);
      put(s.device, out);
      if (s.back) {
        const spec: OpSpec = { t: 'join', group: 0, role: 'server', granter: 0, link: s.link, once: true, admitted: true };
        const join = toOp(spec, 0, ctx, key, s.which);
        const admit = makeOp(WS, { t: 'admit', link: (join as Extract<PolicyOp, { t: 'join' }>).link, key }, [out.id], ada.key);
        put(s.device, admit);
        put(s.device, makeOp(WS, join, [admit.id], servers[s.which]!));
      }
    }
  }
  const all = new Map<string, PolicyEntry>();
  for (const d of devices) for (const [id, e] of d) all.set(id, e);
  return { ctx, devices: devices.map((d) => [...d.values()]), all: [...all.values()], forged };
}

/** Everything a policy says, in a form two can be compared by. */
function summary(p: Policy) {
  const sorted = <T>(xs: T[]) => [...xs].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  return {
    groups: sorted([...p.groups].map(([g, m]) => [g, sorted([...m])])),
    owner: p.owner,
    perms: sorted([...p.perms]),
    spaces: sorted([...p.spaces]),
    applied: p.applied,
    heads: p.heads,
    out: sorted([...p.out.people]),
    clashes: p.clashes,
    counted: [...p.counted].sort(),
    usedLinks: [...p.usedBy.keys()].sort(),
    dropped: sorted([...p.out.keys]),
    servers: [...p.servers].sort(),
  };
}

/** Each operation's past: every operation it descends from. */
function pasts(entries: PolicyEntry[]): Map<string, Set<string>> {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out = new Map<string, Set<string>>();
  const past = (id: string): Set<string> => {
    const had = out.get(id);
    if (had) return had;
    const s = new Set<string>();
    for (const p of byId.get(id)?.parents ?? []) {
      s.add(p);
      for (const x of past(p)) s.add(x);
    }
    out.set(id, s);
    return s;
  };
  for (const e of entries) past(e.id);
  return out;
}

const isPerson = (w: string) => /^[0-9a-f]{64}$/.test(w);

const shuffled = <T>(xs: T[], seed: number) => {
  const a = [...xs];
  let s = seed >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 300);
const STEPS = Number(process.env.KURAA_FUZZ_STEPS ?? 24);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 78);

// 0504, its spike: the policy in one order (Autobase's), each operation judged by all before it in the order. Over the
// same histories, in any order Autobase might settle on (parents first, ties at random): the rules that say what the
// policy is hold as before; those of operations at the same time (restrictive wins) say instead "after it in the
// order"; and nothing later changes how an operation before it was judged, which is what settling needs.

/** An order of `entries` Autobase might settle on: each after its parents (those held), ties broken by `seed`. */
function causalOrder(entries: PolicyEntry[], seed: number): PolicyEntry[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const done = new Set<string>();
  const out: PolicyEntry[] = [];
  let s = seed >>> 0 || 1;
  const next = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), s);
  const ready = (e: PolicyEntry) => e.parents.every((p) => done.has(p) || !byId.has(p));
  const left = [...entries];
  while (left.length) {
    const can = left.filter(ready);
    // Parents no one holds (forged): what is left, in any order (each left out by the policy, its parents not before it).
    const from = can.length ? can : left;
    const pick = from[next() % from.length]!;
    out.push(pick);
    done.add(pick.id);
    left.splice(left.indexOf(pick), 1);
  }
  return out;
}

/** The rules of docs/wiki/Policy-in-full.md as they read in one order (0504): what breaks them. */
function brokenInOrder(p: Policy, order: PolicyEntry[], forged: Set<string>): string[] {
  const out: string[] = [];
  const ws = p.groups.get(WORKSPACE)!;
  const at = new Map(order.map((e, i) => [e.id, i]));
  const byId = new Map(order.map((e) => [e.id, e]));
  if (!p.owner) out.push('no owner');
  if (p.owner && ws.get(p.owner) !== 'admin') out.push('the owner is not an admin');
  if (![...ws].some(([w, r]) => isPerson(w) && r === 'admin')) out.push('the workspace has no admin');
  for (const [g, members] of p.groups) for (const w of members.keys()) {
    if (isPerson(w) && !ws.has(w)) out.push(`${w.slice(0, 6)} is in ${g} but not the workspace`);
    if (w === ids[EVE]) out.push(`Eve, never let in, is in ${g}`);
  }
  const counted = [...p.counted].map((id) => byId.get(id)!).filter((e) => e.op.t !== 'genesis');
  for (const e of counted) {
    const serverJoin = e.op.t === 'join' && e.op.role === 'server';
    const serverAdmit = e.op.t === 'admit' && serverIds.includes(e.signer);
    const serverSelfDrop = e.op.t === 'drop' && e.op.key === e.signer && serverIds.includes(e.signer);
    if (!personOf(e.signer) && !serverJoin && !serverAdmit && !serverSelfDrop) out.push('an operation signed by no one counted');
    if (strangerKeys.has(e.signer)) out.push('a stranger’s operation counted');
    if (personOf(e.signer) && serverJoin) out.push('a server’s join signed by a person’s key counted');
    if (forged.has(e.id)) out.push('an operation naming a parent no one holds counted');
    if (personOf(e.signer) === ids[EVE]) out.push('an operation of Eve’s counted');
  }
  const applied = p.applied.map((id) => byId.get(id)!).filter((e) => e.op.t !== 'genesis');
  const after = (a: PolicyEntry, b: PolicyEntry) => at.get(a.id)! > at.get(b.id)!;
  // Of someone out of the workspace: nothing after their last removal in the order (but their leaving).
  for (const e of applied) {
    const who = personOf(e.signer);
    if (!who || ws.has(who) || (e.op.t === 'revoke' && e.op.who === who)) continue;
    const removals = applied.filter((r) => r.op.t === 'revoke' && r.op.group === WORKSPACE && r.op.who === who);
    if (!removals.some((r) => after(r, e))) out.push(`${e.op.t} by ${who.slice(0, 6)}, out of the workspace, counted after their removal`);
  }
  // Of a dropped key: nothing after the drop in the order. By a link unlinked: no join after the unlink.
  for (const d of applied) if (d.op.t === 'drop') for (const e of applied) if (e !== d && e.signer === d.op.key && after(e, d)) out.push(`${e.op.t} signed by a dropped key counted after the drop`);
  for (const j of applied) {
    const op = j.op;
    if (op.t !== 'join') continue;
    for (const u of applied) if (u.op.t === 'unlink' && u.op.link === op.link && u.op.group === op.group && after(j, u)) out.push('a join counted after its link was unlinked');
    const admitted = !!op.linkKey && crypto.verify(boundGrantMessage(WS, p.geneses[0]!, op.link, op.group, op.role, op.once, op.expires, op.issuer, op.linkKey, op.reads ?? ''), Buffer.from(op.grant, 'hex'), Buffer.from(op.granter, 'hex'));
    if (!admitted) out.push('a join counted by a grant not of a link of its own key');
    else if (!applied.some((a) => a.op.t === 'admit' && a.op.link === op.link && a.op.key === j.signer && after(j, a))) out.push('a join counted with no one letting its maker in before it');
  }
  for (const r of applied) {
    if (r.op.t !== 'revoke' || !serverIds.includes(r.op.who)) continue;
    const who = r.op.who;
    const rejoined = applied.some((j) => j.signer === who && j.op.t === 'join' && j.op.role === 'server' && after(j, r));
    if (p.servers.has(who) && !rejoined) out.push('a server taken out is back with no join of its own after');
    if (!p.servers.has(who) && !p.out.people.has(who)) out.push('a server taken out with no cutoff on record');
  }
  for (const sv of p.servers) {
    for (const [g, members] of p.groups) if (members.has(sv)) out.push(`a server is in ${g}`);
    if (p.out.keys.has(sv)) out.push('a dropped key is a server');
    if (personOf(sv)) out.push('a person’s key is a server');
    for (const path of PATHS) if (p.mayWrite(sv, `${path}x.md`)) out.push('a server may change a file');
    for (const sp of SPACES) if (p.mayRead(sv, sp) !== p.spaces.has(sp)) out.push('a server does not read a space, or reads one not made');
  }
  for (const sp of SPACES) if (p.spaces.has(sp) && !p.mayRead(p.owner, sp)) out.push('the owner does not read a space');
  // Every one judged that did not count is on record, refused.
  const lost = new Set(p.clashes.map((c) => c.lost));
  for (const id of p.judged) if (!p.counted.has(id) && !lost.has(id)) out.push(`${byId.get(id)!.op.t} did not count, with no clash on record`);
  for (const c of p.clashes) if (p.counted.has(c.lost)) out.push('a refused operation counted');
  for (const c of p.clashes) if (!c.refused) out.push('a refused operation says not why');
  return out;
}

describe('the policy in one order (0504, its spike)', () => {
  for (const [name, step] of [['honest', honestStep], ['with adversaries', fc.oneof(honestStep, adversarialStep)]] as const) {
    describe(name, () => {
      it('keeps its rules, read in the order, on every device and in any order Autobase might settle on', () => {
        fc.assert(fc.property(fc.array(step, { maxLength: STEPS }), fc.integer(), (steps, seed) => {
          const { ctx, devices, all, forged } = play(steps);
          for (const held of [...devices, all]) {
            const order = causalOrder(held, seed);
            expect(brokenInOrder(evaluateInOrder(order, ctx), order, forged)).toEqual([]);
          }
        }), { numRuns: RUNS, seed: SEED + 3 });
      });

      it('never changes how one before was judged, whatever comes after it (settled stays settled)', () => {
        fc.assert(fc.property(fc.array(step, { maxLength: STEPS }), fc.integer(), (steps, seed) => {
          const { ctx, all } = play(steps);
          const order = causalOrder(all, seed);
          const whole = evaluateInOrder(order, ctx);
          for (let k = 1; k < order.length; k++) {
            const part = evaluateInOrder(order.slice(0, k), ctx);
            const ids = new Set(order.slice(0, k).map((e) => e.id));
            expect([...part.counted].sort()).toEqual([...whole.counted].filter((id) => ids.has(id)).sort());
            expect(part.applied).toEqual(whole.applied.filter((id) => ids.has(id)));
            expect(part.clashes).toEqual(whole.clashes.filter((c) => ids.has(c.lost)));
          }
        }), { numRuns: RUNS, seed: SEED + 4 });
      });

      it('taken up from its state said in full at any place, goes on as if it had read all before (1013)', () => {
        fc.assert(fc.property(fc.array(step, { maxLength: STEPS }), fc.integer(), (steps, seed) => {
          const { ctx, all } = play(steps);
          const order = causalOrder(all, seed);
          const genesis = order.find((e) => e.op.t === 'genesis' && e.id === ctx.pin);
          if (!genesis || genesis.op.t !== 'genesis') return;
          const whole = judgingFrom(genesis.id, genesis.op.state, ctx);
          for (const e of order) judgeNext(whole, e);
          for (let k = 0; k <= order.length; k += Math.max(1, Math.floor(order.length / 6))) {
            const before = judgingFrom(genesis.id, genesis.op.state, ctx);
            for (const e of order.slice(0, k)) judgeNext(before, e);
            const after = judgingAt(genesis.id, stateSaid(before), ctx);
            for (const e of order.slice(k)) judgeNext(after, e);
            expect(stateSaid(after)).toBe(stateSaid(whole));
            const [p, q] = [policyNow(after), policyNow(whole)];
            expect({ ...summary(p), clashes: 0 }).toEqual({ ...summary(q), clashes: 0 });
            expect([...p.counted].sort()).toEqual([...q.counted].sort());
          }
        }), { numRuns: RUNS, seed: SEED + 6 });
      });

      it('begun again from the state it says at any place, stands as it stood, but for its links and which operations there were (1020)', () => {
        // What a new genesis does not carry: the links (each names its genesis, and ends with it), and the operations.
        const LEFT = ['applied', 'known', 'heads', 'usedLinks', 'unlinked', 'admittedByPerson', 'admitters', 'shares', 'others', 'strangers'];
        const lasting = (said: string) => Object.fromEntries(Object.entries(JSON.parse(said) as Record<string, unknown>).filter(([k]) => !LEFT.includes(k)));
        const NEXT = 'ab'.repeat(32);
        fc.assert(fc.property(fc.array(step, { maxLength: STEPS }), fc.integer(), (steps, seed) => {
          const { ctx, all } = play(steps);
          const order = causalOrder(all, seed);
          const genesis = order.find((e) => e.op.t === 'genesis' && e.id === ctx.pin);
          if (!genesis || genesis.op.t !== 'genesis') return;
          for (let k = 0; k <= order.length; k += Math.max(1, Math.floor(order.length / 6))) {
            const before = judgingFrom(genesis.id, genesis.op.state, ctx);
            for (const e of order.slice(0, k)) judgeNext(before, e);
            const was = policyNow(before);
            const state = was.state!(genesis.id);
            // Said one way, and read as a genesis's state is.
            expect(JSON.parse(stateText(state))).toEqual(state);
            expect(genesisStateHolds(state)).toBe(true);
            const again = judgingFrom(NEXT, state, { ...ctx, pin: NEXT });
            expect(lasting(stateSaid(again))).toEqual(lasting(stateSaid(before)));
            const now = policyNow(again);
            const { applied: _a, heads: _h, counted: _c, usedLinks: _u, clashes: _x, ...lastingNow } = summary(now);
            const { applied: _a2, heads: _h2, counted: _c2, usedLinks: _u2, clashes: _x2, ...lastingWas } = summary(was);
            expect(lastingNow).toEqual(lastingWas);
            // And says the same state again.
            expect(now.state!(genesis.id)).toEqual(state);
          }
        }), { numRuns: RUNS, seed: SEED + 7 });
      });

      it('is the same from the same order, any operation repeated', () => {
        fc.assert(fc.property(fc.array(step, { maxLength: STEPS }), fc.integer(), (steps, seed) => {
          const { ctx, all } = play(steps);
          const order = causalOrder(all, seed);
          expect(summary(evaluateInOrder([...order, ...order.slice(0, 5)], ctx))).toEqual(summary(evaluateInOrder(order, ctx)));
        }), { numRuns: RUNS, seed: SEED + 5 });
      });
    });
  }

  it('keeps a refused change on record, and says nothing of one whose effect holds anyway (0883)', async () => {
    // Cy and Bo, both admins, take Dee out at the same time: the base puts Cy's first, so Bo's finds Dee out already.
    const { entries, ctx } = begin();
    const head = entries[entries.length - 1]!.id;
    const cyOut = makeOp(WS, { t: 'revoke', group: WORKSPACE, who: dee.id }, [head], cy.key);
    const boOut = makeOp(WS, { t: 'revoke', group: WORKSPACE, who: dee.id }, [head], bo.key);
    const policy = evaluateInOrder([...entries, cyOut, boOut], ctx);
    expect(policy.clashes).toEqual([{ lost: boOut.id, refused: 'alreadyOut' }]);
    const byId = new Map([...entries, cyOut, boOut].map((e) => [e.id, e]));
    const names = new Map([[cy.id, 'Cy'], [dee.id, 'Dee']]);
    // Dee is out, as Bo's would have had it: nothing to say, nor to make again (0883), though the clash stays on record.
    expect(await clashWords(policy, byId, async (k) => personOf(k), names, bo.id, (p) => p)).toEqual([]);
  });
});

// 0616: where there is no base's order (a device joining, a base not yet opened), the same rule in the order every
// device places what its base's order lacks in: parents first, then by ID (linearOrder). Restrictive wins (0078) is
// gone there too: two made at the same time are ordered, and the later refused where it may no longer be made.
describe('the policy with no base, in the order parents first then by ID (0616)', () => {
  // The histories are worth testing: many operations count, many are made at the same time as others, and many refused.
  it('makes histories with much made at the same time, and refusals', () => {
    let applied = 0;
    let withConcurrent = 0;
    let withServer = 0;
    let serverOut = 0;
    let serverBack = 0;
    const whys = new Set<string>();
    const samples = fc.sample(fc.array(fc.oneof(honestStep, adversarialStep), { minLength: 10, maxLength: 24 }), { numRuns: 500, seed: 7 });
    for (const steps of samples) {
      const { ctx, all } = play(steps);
      const p = evaluate(all, ctx);
      const past = pasts(all);
      const counted = p.applied.slice(1);
      applied += counted.length;
      if (counted.some((a) => counted.some((b) => a !== b && !past.get(a)!.has(b) && !past.get(b)!.has(a)))) withConcurrent++;
      for (const c of p.clashes) whys.add(c.refused ?? 'refused');
      if (p.servers.size) withServer++;
      const ops = all.filter((e) => p.applied.includes(e.id));
      if (ops.some((r) => r.op.t === 'revoke' && serverIds.includes(r.op.who))) serverOut++;
      if (ops.some((j) => j.op.t === 'join' && j.op.role === 'server' && ops.some((r) => r.op.t === 'revoke' && r.op.who === j.signer && past.get(j.id)!.has(r.id)))) serverBack++;
    }
    expect(applied / samples.length).toBeGreaterThan(2);
    expect(withConcurrent / samples.length).toBeGreaterThan(0.2);
    // Servers come in (0099), in enough histories to judge what they may do.
    expect(withServer / samples.length).toBeGreaterThan(0.1);
    // Taken out, and some invited back (0099).
    expect(serverOut).toBeGreaterThan(0);
    expect(serverBack).toBeGreaterThan(0);
    for (const why of ['droppedKey', 'notIn', 'notAdmin', 'alreadyOut', 'unlinked']) expect(whys).toContain(why);
  });

  for (const [name, step] of [['honest', honestStep], ['with adversaries', fc.oneof(honestStep, adversarialStep)]] as const) {
    describe(name, () => {
      it('is the same from the same operations, in any order they came in, with any repeated', () => {
        fc.assert(fc.property(fc.array(step, { maxLength: STEPS }), fc.integer(), (steps, seed) => {
          const { ctx, all } = play(steps);
          const once = summary(evaluate(all, ctx));
          expect(summary(evaluate(shuffled(all, seed), ctx))).toEqual(once);
          expect(summary(evaluate([...all, ...shuffled(all, seed ^ 0x5bd1e995).slice(0, 5)], ctx))).toEqual(once);
        }), { numRuns: RUNS, seed: SEED });
      });

      it('keeps its rules, read in that order, on every device whatever each holds', () => {
        fc.assert(fc.property(fc.array(step, { maxLength: STEPS }), (steps) => {
          const { ctx, devices, all, forged } = play(steps);
          for (const held of [...devices, all]) expect(brokenInOrder(evaluate(held, ctx), linearOrder(held), forged)).toEqual([]);
        }), { numRuns: RUNS, seed: SEED + 1 });
      });
    });
  }
});
