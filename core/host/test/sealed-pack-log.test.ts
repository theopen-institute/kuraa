// A space's sealed pack logs, against their threats (0073, steps 3 and 4; 0792, A3): devices here are SealedPacks and
// their keyrings (spaceKeyring.ts) on git repositories of their own, joined by links in this process (each message
// checked as a link checks it, their Hypercores replicated over Noise as on a connection), each with its own view of the
// workspace's policy, so that a reader taken out can go on as if it were not. A pack appended and read by another
// reader; refused to one who does not read; an epoch after someone stops reading, which they cannot open, and their
// later packs not taken in; a block changed, moved, or under another epoch; a log cut short, and a pack that is not what
// its envelope says; a carrier that keeps a log whole and opens none of it.
import { afterEach, describe, expect, it } from 'vitest';
import { duplexPair } from 'node:stream';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import fc from 'fast-check';
import Corestore, { type Core } from 'corestore';
import NoiseSecretStream from '@hyperswarm/secret-stream';
import { STATE_FOLDERS } from '../src/base/stateFolder.js';
import { makeOp, spaceIdFor, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import type { Policy } from '../src/peers/policy.js';
import type { Identity } from '../src/peers/identity.js';
import type { PeerLink } from '../src/peers/link.js';
import { checkMessage } from '../src/peers/messages.js';
import { SpaceKeyring } from '../src/peers/spaceKeyring.js';
import { bindLog, BLOCK, NoKey, SEALED_SPACES, SealedPacks, SpaceSealing } from '../src/peers/sealedPacks.js';
import type { SealedRefs } from '../src/peers/sealedRefs.js';
import type { BoxPair } from '../src/peers/spaceKeys.js';
import { letGoListFor } from '../src/peers/letGo.js';
import { makeEpochKey, type EpochKey } from '../src/signer.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { evaluate } from './policyOf.js';
import { xwingMake } from '../src/signerCore.js';

const WS = 'ab'.repeat(16);

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@x' } }).trim();
const refOr = (dir: string, ref: string) => {
  try {
    return git(dir, 'rev-parse', '--verify', '-q', ref);
  } catch {
    return '';
  }
};
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** Whether `ok` comes to hold within `ms`: for what must not happen, given the time it would take if it did. */
async function within(ms: number, ok: () => boolean | Promise<boolean>): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ok()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return ok();
}

async function until(ok: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > end) throw new Error(`waited ${ms} ms for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

/** Whether any file under a folder holds these bytes. */
function holds(dir: string, needle: Buffer): boolean {
  return readdirSync(dir).some((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? holds(p, needle) : readFileSync(p).includes(needle);
  });
}

const box = (): BoxPair => {
  const publicKey = Buffer.alloc(32);
  const secretKey = Buffer.alloc(32);
  sodium.crypto_box_keypair(publicKey, secretKey);
  return { publicKey, secretKey };
};

/** A person: an identity's ID and key, and a backup key. */
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex'), backup: box() });
const ada = person();
const bo = person();
const cy = person();
/** The space: Ada's, made with a nonce as every one is (0932). */
const NONCE = '5e'.repeat(16);
const SPACE = spaceIdFor(WS, ada.id, NONCE);

/**
 * The policy: Ada the owner, Bo and Cy members, and the space read by `readers`; `sealed`, the workspace sealed (0757).
 * Not, the space is sealed on its own (0938): carriers keep what is sealed alone.
 */
function policyWith(readers: (typeof ada)[], o: { sealed?: boolean } = {}): Policy {
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => [ada, bo, cy].find((p) => hex(p.key) === k)?.id ?? null;
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf });
  const add = (op: PolicyOp) => entries.push(makeOp(WS, op, op.t === 'genesis' ? [] : evaluate(entries, ctx()).heads, ada.key));
  add({ t: 'genesis', state: firstState(ada.id) });
  add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' });
  add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' });
  if (!o.sealed) add({ t: 'private-sealed', on: true });
  add({ t: 'space', id: SPACE, audience: readers.map((p) => p.id), nonce: NONCE });
  if (o.sealed) add({ t: 'sealed' });
  return evaluate(entries, ctx());
}

interface Device {
  name: string;
  of: typeof ada | null;
  /** Its device key: what its links are known by, kept as its signing key changes (rotated: 0859). */
  key: string;
  signing: { publicKey: Buffer; secretKey: Buffer };
  box: BoxPair;
  /** Its X-Wing key, which its lockboxes are sealed to (0871). */
  xwing: BoxPair;
  dir: string;
  ring: SpaceKeyring;
  packs: SealedPacks;
  links: FakeLink[];
  /** The policy as this device knows it: the world's, unless it holds an older view (one taken out, going on). */
  view: Policy | null;
  carrier: boolean;
  /** How many times blocks of a log it carries came, as it says them (0849). */
  carriedTaken: number;
  /** Its chains (0868, step 7), as the logs ask of them: none, and it writes logs. */
  chains: Chains | null;
}

/** A device's chains, as its logs are let go of by: the number of each here, what its own hold, whose are read here, and what was put on them. */
interface Chains {
  numbers: Record<string, number>;
  holds: Set<string>;
  read: Record<string, string>;
  /** The past versions a chain here holds a copy of. */
  versions: Set<string>;
  put: { refs: Record<string, string>; data: Record<string, string> }[];
}
const chainsWith = (o: Partial<Chains> = {}): Chains => ({ numbers: {}, holds: new Set(), read: {}, versions: new Set(), put: [], ...o });

const world = { policy: policyWith([ada, bo]), devices: [] as Device[], /** Signing keys cut since (0830), whose person each was. */ once: new Map<string, string>() };
const dirs: string[] = [];
const streams: NoiseSecretStream[] = [];
const closing: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  // Messages between this test's devices delivered no more: those on their way, and any said as they close.
  net.test++;
  await net.queue;
  net.error = null;
  for (const s of streams.splice(0)) s.destroy();
  await Promise.allSettled(closing.splice(0).map((c) => c()));
  for (const d of world.devices.splice(0)) await d.packs.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  world.policy = policyWith([ada, bo]);
  world.once.clear();
});

/** Who each signing key is, and what each device's keys are sealed to: its X-Wing key, as its identity named it (0871). */
const sealing = () => {
  const people = new Map<string, { boxes: string[]; xwings: string[]; seals: string[]; backup: string | null }>();
  const personOfKey = new Map<string, string>();
  const sealOfKey = new Map<string, string>();
  const boxOfKey = new Map<string, string>();
  for (const d of world.devices) {
    if (!d.of) continue;
    personOfKey.set(hex(d.signing), d.of.id);
    boxOfKey.set(hex(d.signing), hex(d.box));
    sealOfKey.set(hex(d.signing), hex(d.xwing));
    const e = people.get(d.of.id) ?? { boxes: [], xwings: [], seals: [], backup: hex(d.of.backup) };
    e.boxes.push(hex(d.box));
    e.xwings.push(hex(d.xwing));
    e.seals.push(hex(d.xwing));
    people.set(d.of.id, e);
  }
  return { people, personOfKey, onceOfKey: new Map(world.once), sealOfKey, boxOfKey };
};

/** A link from one device to another: each message checked as a link checks it, and taken by the other in turn. */
class FakeLink {
  accepted = true;
  closed = false;
  readonly test = net.test;
  constructor(readonly from: Device, readonly to: Device, readonly conn: NoiseSecretStream, readonly key = to.key) {}
  send(m: unknown) {
    const checked = checkMessage(JSON.parse(JSON.stringify(m)));
    if (!('m' in checked)) throw new Error(`not a message: ${JSON.stringify(checked)}`);
    const back = this.to.links.find((l) => l.to === this.from);
    if (!back) return;
    const msg = checked.m as { type: string };
    if (msg.type === 'space-keys') deliver(this.test, () => this.to.ring.take(back as unknown as PeerLink, msg as Parameters<SpaceKeyring['take']>[1]));
    if (msg.type === 'pack-logs') deliver(this.test, () => this.to.packs.take(back as unknown as PeerLink, msg as Parameters<SealedPacks['take']>[1]));
  }
}

/**
 * The messages between the devices, delivered as they come, one at a time and in order, as a link takes them: also
 * those that come of work a delivery starts and does not wait for (a log read, then its snapshot said), which come
 * tens of milliseconds later on a slow runner. (Delivered only within settle, one that came as it ended was left over,
 * taken for an exchange without end: CI, libgit2 2/2, 2026-12-15.) `test`: whose links they go over, so that none
 * reaches the devices of a test after its own.
 */
const net = { queue: Promise.resolve(), delivered: 0, error: null as Error | null, test: 0 };
function deliver(test: number, take: () => Promise<void>) {
  net.queue = net.queue
    .then(async () => {
      if (test !== net.test) return;
      net.delivered++;
      await take();
    })
    .catch((e: Error) => void (net.error ??= e));
}

/** More deliveries in one settling than any here comes to (a handful): an exchange between the devices without end. */
const MOST_DELIVERED = 1000;

/** Every message delivered, and those they bring about, until none has come for five rounds. */
async function settle() {
  const from = net.delivered;
  let seen = from;
  for (let quiet = 0; quiet < 5; ) {
    await new Promise((r) => setTimeout(r, 5));
    await net.queue;
    if (net.error) throw net.error;
    expect(net.delivered - from, 'messages between the devices without end').toBeLessThan(MOST_DELIVERED);
    if (net.delivered === seen) quiet++;
    else [seen, quiet] = [net.delivered, 0];
  }
}

function device(name: string, of: typeof ada | null, o: { carrier?: boolean } = {}): Device {
  const dir = mkdtempSync(join(tmpdir(), `kuraa-pack-log-${name}-`));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  const state = join(dir, '.git', 'kuraa');
  for (const f of STATE_FOLDERS) mkdirSync(join(state, f), { recursive: true });
  const signing = crypto.keyPair();
  const d = { name, of, key: hex(signing), signing, box: box(), xwing: xwingMake(), dir, links: [] as FakeLink[], view: null, carrier: !!o.carrier, carriedTaken: 0, chains: null } as unknown as Device;
  const identity = { policy: async () => d.view ?? world.policy, sealing: async () => sealing(), withheldReaders: async () => new Map() } as unknown as Identity;
  const personOfDevice = (k: string) => world.devices.find((x) => x.key === k)?.of?.id ?? null;
  d.ring = new SpaceKeyring({
    stateDir: () => state,
    workspace: () => WS,
    identity,
    personOfDevice,
    listeningOut: () => false,
    links: () => d.links as unknown as PeerLink[],
    signingKeyNow: async () => d.signing,
    box: async () => d.box,
    xwing: async () => d.xwing,
    personKeys: async () => [],
    sealed: () => false,
    sealedSpace: () => false,
    carries: () => false,
    changed: () => d.packs.retry(),
    log: () => undefined,
  });
  const repo = repositoryAt(dir);
  d.packs = new SealedPacks({
    stateDir: () => state,
    workspace: () => WS,
    git: () => repo,
    identity,
    keyring: d.ring,
    personOfDevice,
    links: () => d.links as unknown as PeerLink[],
    listeningOut: () => false,
    signingKeyNow: async () => d.signing,
    closing: () => false,
    log: () => undefined,
    taken: () => undefined,
    carrier: () => d.carrier,
    isCarrier: (k) => !!world.devices.find((x) => x.key === k)?.carrier,
    sealed: () => false,
    carriesForOthers: () => false,
    signingKeyOf: async (k) => {
      const x = world.devices.find((y) => y.key === k);
      return x ? hex(x.signing) : k;
    },
    myKey: () => d.key,
    carriedTaken: () => void d.carriedTaken++,
    lookWait: () => 60_000,
    refs: () => {
      const c = d.chains;
      return c && ({
        numbers: async () => c.numbers,
        offered: async () => c.numbers,
        ownChain: async (space: string) => (c.numbers[`${space}/${d.key}`] === undefined ? null : { seq: c.numbers[`${space}/${d.key}`]!, holds: async (oid: string) => c.holds.has(oid) }),
        readBySigner: (space: string, by: string) => c.read[`${space}/${by}`] ?? null,
        holdsVersion: async (oid: string) => c.versions.has(oid),
        chainRead: (by: string, space: string) => !!c.read[`${space}/${by}`],
        append: async (_: string, refs: Record<string, string>, data: Record<string, string>) => void c.put.push({ refs, data }),
      } as unknown as SealedRefs);
    },
  });
  world.devices.push(d);
  return d;
}

/** Two devices joined both ways over Noise, as being let in does: each says what it holds. */
async function join2(a: Device, b: Device) {
  await settle();
  const [x, y] = duplexPair();
  const nx = new NoiseSecretStream(true, x);
  const ny = new NoiseSecretStream(false, y);
  nx.on('error', () => undefined);
  ny.on('error', () => undefined);
  streams.push(nx, ny);
  await Promise.all([nx.opened, ny.opened]);
  const ab = new FakeLink(a, b, nx);
  const ba = new FakeLink(b, a, ny);
  a.links.push(ab);
  b.links.push(ba);
  for (const [d, l] of [[a, ab], [b, ba]] as const) {
    d.packs.carry(l as unknown as PeerLink);
    await d.ring.say(l as unknown as PeerLink);
    await d.packs.say(l as unknown as PeerLink);
  }
  await settle();
}

/** A commit on the device's branch, its space moved to it: what its next pack carries. */
function commit(d: Device, file: string, content: string | Buffer): string {
  writeFileSync(join(d.dir, file), content);
  git(d.dir, 'add', file);
  git(d.dir, 'commit', '-q', '-m', file);
  const oid = git(d.dir, 'rev-parse', 'HEAD');
  git(d.dir, 'update-ref', `refs/spaces/${SPACE}/heads/main`, oid);
  return oid;
}

/** Where a device took another's pack of the space in. */
const sealedRef = (of: Device) => `${SEALED_SPACES}${hex(of.signing)}/${SPACE}/heads/main`;

/** The log a device keeps of the space, as its own state says. */
const ownLog = (d: Device): string => (JSON.parse(readFileSync(join(d.dir, '.git', 'kuraa', 'history', 'pack-logs.json'), 'utf8')) as { mine: Record<string, { binding: { core: string } }> }).mine[SPACE]!.binding.core;

/** A block of a log a device holds, as it is sealed: its own log, or another's it reads. */
async function rawBlock(d: Device, log: string, index: number): Promise<Buffer> {
  const { cores, mineOpen } = d.packs as unknown as { cores: Map<string, Core>; mineOpen: Map<string, { core: Core }> };
  const core = cores.get(log) ?? [...mineOpen.values()].map((o) => o.core).find((c) => c.key?.toString('hex') === log);
  return Buffer.from((await core!.get(index, { raw: true, wait: false }))!);
}

/** The epoch a block of a log is sealed under, as its padding says (read raw: as a carrier holds it). */
async function epochOf(d: Device, log: string, index: number): Promise<string> {
  return (await rawBlock(d, log, index)).subarray(0, 32).toString('hex');
}

/** Moves of the space packed, and every message they bring about delivered. */
async function moved(d: Device) {
  await d.packs.spacesMoved();
  await settle();
}

describe('a sealed pack log (0073, step 3; 0792, A3)', () => {
  it('is appended by a reader and read by another, and is sealed where it is kept', async () => {
    const a = device('ada', ada);
    const b = device('bo', bo);
    await join2(a, b);
    const first = commit(a, 'plan.md', '# The plan\n\nThe surprise party is on Friday.\n');
    await moved(a);
    await until(() => refOr(b.dir, sealedRef(a)) === first, 20_000, 'Ada’s pack taken in on Bo’s device');
    expect(git(b.dir, 'show', `${sealedRef(a)}:plan.md`)).toContain('surprise party');
    // A second pack builds on the first, and is taken in too.
    const second = commit(a, 'plan.md', '# The plan\n\nFriday, with cake.\n');
    await moved(a);
    await until(() => refOr(b.dir, sealedRef(a)) === second, 20_000, 'Ada’s second pack');
    // Nothing of the space in the logs' stores as written: no commit, no branch's name, no content.
    for (const d of [a, b]) {
      const store = join(d.dir, '.git', 'kuraa', 'history', 'pack-logs');
      expect(holds(store, Buffer.from(first))).toBe(false);
      expect(holds(store, Buffer.from('"refs"'))).toBe(false);
      expect(holds(store, Buffer.from('surprise party'))).toBe(false);
    }
  }, 60_000);

  it('is said to no one who does not read its space, and opens for none of them', async () => {
    const a = device('ada', ada);
    const c = device('cy', cy);
    await join2(a, c);
    commit(a, 'plan.md', 'for Ada and Bo alone\n');
    await moved(a);
    // Cy's device was told of no log, and took nothing in.
    expect(git(c.dir, 'for-each-ref', SEALED_SPACES)).toBe('');
    // Told of it all the same (by someone who passes it on wrongly): not followed, as Cy does not read the space.
    const log = ownLog(a);
    const binding = bindLog(WS, SPACE, log, a.signing);
    await c.packs.take(c.links[0] as unknown as PeerLink, { type: 'pack-logs', logs: [binding] });
    await settle();
    expect(await c.packs.held(log)).toBeNull();
    // And its blocks, had they come, open for no key here: Cy's keyring has no lockbox for him.
    const sealing = new SpaceSealing((epoch) => c.ring.open(SPACE, epoch));
    await expect(sealing.decrypt(0, await rawBlock(a, log, 0), { key: Buffer.from(log, 'hex') })).rejects.toBeInstanceOf(NoKey);
    expect(git(c.dir, 'for-each-ref', SEALED_SPACES)).toBe('');
  }, 60_000);

  it('is sealed under a new epoch once a reader is taken out, which they cannot open; and what they write after is not taken in', async () => {
    const a = device('ada', ada);
    const b = device('bo', bo);
    await join2(a, b);
    const first = commit(a, 'plan.md', 'before\n');
    await moved(a);
    await until(() => refOr(b.dir, sealedRef(a)) === first, 20_000, 'Ada’s first pack on Bo’s device');
    const bosFirst = commit(b, 'bo.md', 'Bo, while he reads\n');
    await moved(b);
    await until(() => refOr(a.dir, sealedRef(b)) === bosFirst, 20_000, 'Bo’s first pack on Ada’s device');
    const log = ownLog(a);
    const before = await epochOf(a, log, 0);

    // Bo taken out of the space. His device goes on as if he were not (its view of the policy is the one before).
    b.view = world.policy;
    world.policy = policyWith([ada]);
    const after = commit(a, 'plan.md', 'after Bo was taken out\n');
    await moved(a);
    const length = (await a.packs.held(log))!.length;
    expect(length).toBeGreaterThan(2);
    // The pack after is under an epoch of its own, which nothing Bo holds opens.
    const latest = await epochOf(a, log, length - 1);
    expect(latest).not.toBe(before);
    expect(await b.ring.open(SPACE, latest)).toBeNull();
    expect(await b.ring.open(SPACE, before)).not.toBeNull();
    // Bo's device read what was there before, not what came after (as it would within this, had it opened).
    b.packs.retry();
    expect(await within(3000, () => refOr(b.dir, sealedRef(a)) === after)).toBe(false);
    expect(refOr(b.dir, sealedRef(a))).toBe(first);

    // Bo writes on, sealing under the epoch he still holds: Ada's device does not take it in.
    const bosAfter = commit(b, 'bo.md', 'Bo, after he was taken out\n');
    await moved(b);
    a.packs.retry();
    expect(await within(3000, () => refOr(a.dir, sealedRef(b)) === bosAfter)).toBe(false);
    expect(refOr(a.dir, sealedRef(b))).toBe(bosFirst);
  }, 90_000);

  it('waits where it is cut short, takes nothing that is not what its envelope says, and goes on once the rest comes', async () => {
    const a = device('ada', ada);
    const b = device('bo', bo);
    await join2(a, b);
    // Ada's first pack, so both hold the space's epoch.
    const first = commit(a, 'plan.md', 'first\n');
    await moved(a);
    await until(() => refOr(b.dir, sealedRef(a)) === first, 20_000, 'Ada’s first pack');
    const epoch = await epochOf(a, ownLog(a), 0);
    // A log of Ada's made by hand (as a faulty device might write one), sealed under that epoch, said to Bo's device.
    const store = new Corestore(mkdtempSync(join(tmpdir(), 'kuraa-pack-log-hand-')));
    closing.push(() => store.close());
    const sealing = new SpaceSealing(async () => epoch as EpochKey);
    sealing.current = { epoch, key: epoch as EpochKey };
    const core = store.get({ name: 'by-hand', encryption: sealing });
    await core.ready();
    const [x, y] = duplexPair();
    const nx = new NoiseSecretStream(true, x);
    const ny = new NoiseSecretStream(false, y);
    nx.on('error', () => undefined);
    ny.on('error', () => undefined);
    streams.push(nx, ny);
    store.replicate(nx);
    const toBo = { key: hex(a.signing), accepted: true, closed: false, conn: ny, send: () => undefined } as unknown as PeerLink;
    b.packs.carry(toBo);
    const binding = bindLog(WS, SPACE, core.key!.toString('hex'), a.signing);

    // A pack's envelope saying two blocks follow, and one of them: waited on, nothing taken.
    const blob = Buffer.alloc(BLOCK + 10, 1);
    const tree = git(a.dir, 'rev-parse', 'HEAD');
    const envelope = (refs: Record<string, string>, bytes: number) => Buffer.from(JSON.stringify({ v: 1, kind: 'pack', refs, builds: [], blocks: Math.ceil(bytes / BLOCK), bytes }));
    await core.append([envelope({ main: tree }, blob.length), blob.subarray(0, BLOCK)]);
    await b.packs.take(toBo, { type: 'pack-logs', logs: [binding] });
    await until(async () => ((await b.packs.held(binding.core))?.length ?? 0) === 2, 20_000, 'the cut log on Bo’s device');
    await new Promise((r) => setTimeout(r, 300));
    const state = () => (JSON.parse(readFileSync(join(b.dir, '.git', 'kuraa', 'history', 'pack-logs.json'), 'utf8')) as { theirs: Record<string, { taken: number }> }).theirs[binding.core]!;
    expect(state().taken).toBe(0);
    // The rest comes, and it is no pack of what the envelope says (bytes of nothing): refused, nothing moved.
    await core.append([blob.subarray(BLOCK)]);
    await until(async () => ((await b.packs.held(binding.core))?.length ?? 0) === 3, 20_000, 'the rest on Bo’s device');
    await new Promise((r) => setTimeout(r, 500));
    expect(state().taken).toBe(0);
    expect(refOr(b.dir, sealedRef(a))).toBe(first);
  }, 60_000);

  it('is kept whole by a carrier, which opens none of it', async () => {
    const a = device('ada', ada);
    const s = device('server', null, { carrier: true });
    await join2(a, s);
    commit(a, 'plan.md', 'carried, never read by the server\n');
    await moved(a);
    const log = ownLog(a);
    const length = (await a.packs.held(log))!.length;
    await until(async () => ((await s.packs.carriedHeld(log))?.held.length ?? 0) === length, 20_000, 'the log carried whole');
    expect(git(s.dir, 'for-each-ref', SEALED_SPACES)).toBe('');
    expect(holds(join(s.dir, '.git', 'kuraa', 'history', 'pack-logs'), Buffer.from('carried, never read'))).toBe(false);
    expect(await s.ring.open(SPACE, await epochOf(a, log, 0))).toBeNull();
  }, 60_000);
});

describe('a log bound to a signing key cut since (0859)', () => {
  it('is kept by its carriers, and the device\'s packs go to a new log bound to its key now, carried and taken in', async () => {
    const a = device('ada', ada);
    const b = device('bo', bo);
    const s = device('server', null, { carrier: true });
    await join2(a, s);
    await join2(b, s);
    await join2(a, b);
    const first = commit(a, 'plan.md', 'before the key was rotated\n');
    await moved(a);
    const before = ownLog(a);
    await until(() => refOr(b.dir, sealedRef(a)) === first, 20_000, 'Ada’s first pack taken in on Bo’s device');

    // Ada's recovery key rotated (0806): her device signs with a new key, the old one cut, hers once.
    world.once.set(hex(a.signing), ada.id);
    a.signing = crypto.keyPair();
    for (const d of [a, b, s]) d.packs.sayAll();
    await settle();
    const second = commit(a, 'plan.md', 'after the key was rotated\n');
    await moved(a);
    const after = ownLog(a);
    expect(after).not.toBe(before);
    const mine = (JSON.parse(readFileSync(join(a.dir, '.git', 'kuraa', 'history', 'pack-logs.json'), 'utf8')) as { mine: Record<string, { binding: { by: string }; former?: { core: string }[] }> }).mine[SPACE]!;
    expect(mine.binding.by).toBe(hex(a.signing));
    expect(mine.former?.map((f) => f.core)).toEqual([before]);
    // The new log carried whole by the server, the old one kept there too (what she wrote while the key was hers).
    const length = (await a.packs.held(after))!.length;
    await until(async () => ((await s.packs.carriedHeld(after))?.held.length ?? 0) === length, 20_000, 'the new log carried whole');
    expect(await s.packs.carriedHeld(before)).not.toBeNull();
    // Bo takes the work after the rotation in, under Ada's key now.
    await until(() => refOr(b.dir, sealedRef(a)) === second, 20_000, 'Ada’s pack after the rotation taken in on Bo’s device');
    // Ada's device takes none of her old log in as another's.
    expect(git(a.dir, 'for-each-ref', SEALED_SPACES)).toBe('');

    // A third pack goes to the new log, as any after it.
    commit(a, 'plan.md', 'and later\n');
    await moved(a);
    expect(ownLog(a)).toBe(after);
  }, 60_000);

  it('keeps a large file’s past version in the old log readable after the rotation (0859, 0756)', async () => {
    const a = device('ada', ada);
    const s = device('server', null, { carrier: true });
    await join2(a, s);
    // A file over LARGE_FILE_BYTES that does not pack smaller: its place in Ada's log kept (0756), as a let-go list's is.
    const photo = Buffer.from(Array.from({ length: 1536 * 1024 }, (_, i) => ((i * 2654435761) >>> 24) ^ ((i >> 3) & 0xff)));
    commit(a, 'photo.bin', photo);
    const oid = git(a.dir, 'rev-parse', 'HEAD:photo.bin');
    await moved(a);
    const before = ownLog(a);
    type Mine = { large?: Record<string, { at: number; entry: [number, number] }> };
    const large = (JSON.parse(readFileSync(join(a.dir, '.git', 'kuraa', 'history', 'pack-logs.json'), 'utf8')) as { mine: Record<string, Mine> }).mine[SPACE]!.large?.[oid];
    expect(large).toBeDefined();
    const place = { log: before, ...large! };
    const length = (await a.packs.held(before))!.length;
    await until(async () => ((await s.packs.carriedHeld(before))?.held.length ?? 0) === length, 20_000, 'the log carried whole');
    // Ada's recovery key rotated: her next pack goes to a new log, the old one hers as a former log.
    world.once.set(hex(a.signing), ada.id);
    a.signing = crypto.keyPair();
    for (const d of [a, s]) d.packs.sayAll();
    await settle();
    commit(a, 'plan.md', 'after the key was rotated\n');
    await moved(a);
    expect(ownLog(a)).not.toBe(before);
    // The device reads the version from the old log, by its key, checked against its id.
    expect((await a.packs.versionFrom(place, oid))?.equals(photo)).toBe(true);
  }, 60_000);
});

describe('pack logs let go of, their work on chains (0868, step 7, part 5)', () => {
  type Kept = Record<'mine' | 'theirs' | 'carried' | 'gone', Record<string, { taken?: number; length?: number; word?: true }> | undefined>;
  const kept = (d: Device) => JSON.parse(readFileSync(join(d.dir, '.git', 'kuraa', 'history', 'pack-logs.json'), 'utf8')) as Kept;
  const logsOf = (d: Device) => (['mine', 'theirs', 'carried'] as const).flatMap((k) => Object.keys(kept(d)[k] ?? {}));
  const whyOf = (d: Device) => [...(d.packs as unknown as { keptWhy: Map<string, string> }).keptWhy.values()];
  const own = (d: Device) => `${SPACE}/${d.key}`;
  const look = async (...ds: Device[]) => {
    for (const d of ds) {
      await d.packs.letGoOfLogs();
      await settle();
    }
  };
  /** Ada's log of one change, read by Bo (or his, read by her) and carried by a server; none of them with a chain yet. */
  async function three(writer = ada, reader = bo) {
    const [a, b, s] = [device('writer', writer), device('reader', reader), device('server', null, { carrier: true })];
    await join2(a, s);
    await join2(b, s);
    await join2(a, b);
    const at = commit(a, 'plan.md', 'on Friday\n');
    await moved(a);
    const log = ownLog(a);
    await until(() => refOr(b.dir, sealedRef(a)) === at, 20_000, 'Ada’s pack taken in on Bo’s device');
    const length = (await a.packs.held(log))!.length;
    await until(async () => ((await s.packs.carriedHeld(log))?.held.length ?? 0) === length, 20_000, 'the log carried whole');
    for (const d of [a, b, s]) d.chains = chainsWith();
    return { a, b, s, at, log, length };
  }

  it('goes from a reader by its own chain, and from a carrier only by a reader’s word, where it holds that chain as far', async () => {
    const { b, s, at, log, length } = await three();
    await look(b, s);
    expect([logsOf(b), logsOf(s)]).toEqual([[log], [log]]);
    expect(whyOf(b)).toEqual(['this device has no newer copy of its space yet']);
    // A chain of Bo's that does not hold it yet.
    b.chains!.numbers[own(b)] = 3;
    await look(b, s);
    expect(whyOf(b)).toEqual(['work in it is not in this device’s newer copy yet']);
    expect(logsOf(s)).toEqual([log]);
    // It holds it: his goes, and he says so; the server keeps its own until his chain is there as far as he says.
    b.chains!.holds.add(at);
    await look(b, s);
    expect(logsOf(b)).toEqual([]);
    expect(kept(b).gone![log]).toMatchObject({ chain: b.key, seq: 3, length });
    expect(logsOf(s)).toEqual([log]);
    s.chains!.numbers[own(b)] = 2;
    await look(s);
    expect(logsOf(s)).toEqual([log]);
    s.chains!.numbers[own(b)] = 3;
    await look(s);
    expect(logsOf(s)).toEqual([]);
    expect(kept(s).gone![log]).toMatchObject({ chain: b.key, word: true });
    // Its blocks gone from the store.
    const store = (s.packs as unknown as { store: Corestore }).store;
    const core = store.get({ key: Buffer.from(log, 'hex') });
    await core.ready();
    expect(await core.has(0)).toBe(false);
    await core.close();
  }, 60_000);

  it('is not taken back as another device says it still, but for one said longer, read from where it was', async () => {
    const { a, b, at, log, length } = await three();
    b.chains = chainsWith({ numbers: { [own(b)]: 1 }, holds: new Set([at]) });
    await look(b);
    expect(logsOf(b)).toEqual([]);
    // Ada, with no chain, says hers still.
    a.packs.sayAll();
    await settle();
    expect(logsOf(b)).toEqual([]);
    // One more pack in it after all.
    a.chains = null;
    const later = commit(a, 'plan.md', 'on Saturday\n');
    await moved(a);
    a.packs.sayAll();
    await settle();
    await until(() => refOr(b.dir, sealedRef(a)) === later, 20_000, 'the rest of it taken in');
    // Said read a moment after its branch is set.
    await until(() => (kept(b).theirs![log]!.taken ?? 0) > length, 20_000, 'the log said read past where it was');
    await look(b);
    expect(logsOf(b)).toEqual([log]);
    b.chains.holds.add(later);
    await look(b);
    expect(logsOf(b)).toEqual([]);
  }, 60_000);

  it('goes at once where its own device’s chain is read here, whatever is left of it to read', async () => {
    const { a, b, log } = await three();
    b.chains = chainsWith({ numbers: { [own(a)]: 5 }, read: { [`${SPACE}/${hex(a.signing)}`]: a.key } });
    await look(b);
    expect(logsOf(b)).toEqual([]);
    expect(kept(b).gone![log]).toMatchObject({ chain: a.key, seq: 5 });
  }, 60_000);

  it('goes from the device that wrote it once its own chain holds it, and stays while a past version is to be had back from it alone', async () => {
    const { a, at, log } = await three();
    a.chains = chainsWith({ numbers: { [own(a)]: 1 }, holds: new Set([at]) });
    const list = letGoListFor(await repositoryAt(a.dir).gitDir());
    const oid = git(a.dir, 'rev-parse', 'HEAD:plan.md');
    await list.add(new Map([[oid, { type: 'blob', size: 10, space: SPACE, commit: at, path: 'plan.md', sealed: { log, at: 0, entry: [1, 2] } }]]));
    await look(a);
    expect(logsOf(a)).toEqual([SPACE]);
    expect(whyOf(a)).toEqual(['a past version is still to be fetched from it']);
    // On a chain here too, which it is had back from: it waits for the log no more.
    a.chains!.versions.add(oid);
    await look(a);
    expect(logsOf(a)).toEqual([]);
  }, 60_000);

  it('is not let go of on the word of one who does not read its space, nor on one that says it shorter than it is', async () => {
    const { b, s, log, length } = await three();
    const c = device('cy', cy);
    await join2(c, s);
    s.chains!.numbers[own(b)] = 9;
    s.chains!.numbers[own(c)] = 9;
    const say = (d: Device, held: unknown) => d.links.find((l) => l.to === s)!.send({ type: 'pack-logs', logs: [], held: [held] });
    say(c, { core: log, chain: c.key, seq: 1 });
    say(b, { core: log, chain: b.key, seq: 1, length: length - 1 });
    say(b, { core: log, chain: 'no key', seq: 1 });
    await settle();
    await look(s);
    expect(logsOf(s)).toEqual([log]);
    say(b, { core: log, chain: b.key, seq: 1, length });
    await settle();
    await look(s);
    expect(logsOf(s)).toEqual([]);
  }, 60_000);

  it('stays with its carrier when its signer reads the space no more, however long, until a reader says it is held', async () => {
    const { a, b, s, at, log } = await three(bo, ada);
    world.policy = policyWith([ada]);
    for (const d of [a, b, s]) d.packs.sayAll();
    await settle();
    await look(s);
    expect(logsOf(s)).toEqual([log]);
    b.chains = chainsWith({ numbers: { [own(b)]: 1 }, holds: new Set([at]) });
    s.chains!.numbers[own(b)] = 1;
    await look(b, s);
    expect([whyOf(b), whyOf(s)]).toEqual([[], []]);
    expect([logsOf(b), logsOf(s)]).toEqual([[], []]);
  }, 60_000);

  it('has the shelves of a device with no chain put on another’s, till that device has one or is out', async () => {
    world.policy = policyWith([ada, bo], { sealed: true });
    const everyone = world.policy.everyone!;
    const [a, b] = [device('ada', ada), device('bo', bo)];
    const at = commit(a, 'notes.md', 'hers\n');
    // What a log of Bo's left, as taken in: his shelf, and one of a device the workspace has no more.
    git(a.dir, 'update-ref', `${SEALED_SPACES}${hex(b.signing)}/${everyone}/data/kuraa.presence/${b.key}`, at);
    git(a.dir, 'update-ref', `${SEALED_SPACES}${hex(b.signing)}/${everyone}/data/kuraa.presence/${'9'.repeat(64)}`, at);
    const last = () => a.chains!.put.filter((p) => p.refs.main).at(-1)!.data;
    a.chains = chainsWith();
    await a.packs.spacesMoved();
    expect(last()).toEqual({ [`kuraa.presence/${b.key}`]: at });
    a.chains.numbers[`${everyone}/${b.key}`] = 1;
    await a.packs.spacesMoved();
    expect(last()).toEqual({});
  }, 60_000);

  it('goes from the last device to hold it, which hears of it from no one: opened and read as it is looked at', async () => {
    const { b, at, log } = await three();
    b.chains = chainsWith({ numbers: { [own(b)]: 1 }, holds: new Set([at]) });
    await b.packs.close();
    // Kuraa started again on Bo's device, linked to no other (the trial on a copy, 2026-12-28).
    b.links = [];
    b.packs = new SealedPacks((b.packs as unknown as { ctx: ConstructorParameters<typeof SealedPacks>[0] }).ctx);
    await until(async () => {
      await b.packs.letGoOfLogs();
      return logsOf(b).length === 0;
    }, 20_000, 'the log read here and let go of');
    expect(kept(b).gone![log]).toMatchObject({ chain: b.key, seq: 1 });
  }, 60_000);

  it('goes from the device that wrote it by that device’s own chain under its key before, though a shelf under that key is on no chain of its key now', async () => {
    const { a, at, log } = await three();
    const before = 'b'.repeat(64);
    // Its last pack carried its shelf, under its device key before (1040), which its identity knows still as its person's.
    const state = (await (a.packs as unknown as { load(): Promise<{ mine: Record<string, { data?: Record<string, string> }> }> }).load());
    state.mine[SPACE]!.data = { [`code/${a.key}`]: commit(a, 'shelf.json', '{}\n') };
    a.chains = chainsWith({ numbers: { [own(a)]: 1 }, holds: new Set([at]) });
    await look(a);
    expect(whyOf(a)).toEqual(['a device’s data in it is not in this device’s newer copy yet']);
    a.chains = chainsWith({ numbers: { [own(a)]: 1, [`${SPACE}/${before}`]: 6 }, holds: new Set([at]), read: { [`${SPACE}/${hex(a.signing)}`]: before } });
    await look(a);
    expect(logsOf(a)).toEqual([]);
    expect(kept(a).gone![log]).toMatchObject({ chain: before, seq: 6 });
  }, 60_000);

  it('leaves no folder once the last is gone and Kuraa starts again, and says none kept in Health before a week', async () => {
    const { b, at } = await three();
    await look(b);
    expect(await b.packs.logsKept()).toEqual([]);
    b.chains = chainsWith({ numbers: { [own(b)]: 1 }, holds: new Set([at]) });
    await look(b);
    const folder = join(b.dir, '.git', 'kuraa', 'history', 'pack-logs');
    expect(readdirSync(folder).length).toBeGreaterThan(0);
    await b.packs.close();
    const again = new SealedPacks((b.packs as unknown as { ctx: ConstructorParameters<typeof SealedPacks>[0] }).ctx);
    await again.letGoOfLogs();
    expect(readdirSync(join(folder, '..'))).not.toContain('pack-logs');
    await again.close();
  }, 60_000);

  it('keeps the folder where what was kept of the logs cannot be read, or is not there', async () => {
    const { b } = await three();
    await look(b);
    const folder = join(b.dir, '.git', 'kuraa', 'history', 'pack-logs');
    const file = join(folder, '..', 'pack-logs.json');
    expect(readdirSync(folder).length).toBeGreaterThan(0);
    await b.packs.close();
    const ctx = (b.packs as unknown as { ctx: ConstructorParameters<typeof SealedPacks>[0] }).ctx;
    // Not JSON: set aside, and taken for none listed; the blocks stay, at this start and at each after.
    writeFileSync(file, '{"mine":');
    for (let i = 0; i < 2; i++) {
      const again = new SealedPacks(ctx);
      await again.letGoOfLogs();
      await again.close();
      expect(readdirSync(folder).length).toBeGreaterThan(0);
    }
    expect(readdirSync(join(folder, '..')).some((n) => n.startsWith('pack-logs.json.unreadable-'))).toBe(true);
    // Not there at all.
    for (const n of readdirSync(join(folder, '..'))) if (n.startsWith('pack-logs.json')) rmSync(join(folder, '..', n));
    const again = new SealedPacks(ctx);
    await again.letGoOfLogs();
    await again.close();
    expect(readdirSync(folder).length).toBeGreaterThan(0);
  }, 60_000);
});

describe('a sealed block (0073: Hypercore\'s padding, the log and index its associated data)', () => {
  it('opens only as it was sealed: where it was written, under its epoch, unchanged', async () => {
    const epoch = makeEpochKey(WS, SPACE);
    const other = makeEpochKey(WS, SPACE);
    const opens = new SpaceSealing(async (e) => (e === epoch || e === other ? (e as EpochKey) : null));
    opens.current = { epoch, key: epoch };
    const pad = opens.padding();
    const log = { key: crypto.randomBytes(32) };
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ minLength: 0, maxLength: 300 }), fc.nat({ max: 1_000_000 }), fc.nat(), async (body, index, flip) => {
        const block = Buffer.concat([Buffer.alloc(pad), Buffer.from(body)]);
        opens.encrypt(index, block, 0, log);
        const copy = () => Buffer.from(block);
        // Where it was written: opened, the body as it was.
        const b = copy();
        await opens.decrypt(index, b, log);
        expect(b.subarray(pad).equals(Buffer.from(body))).toBe(true);
        // At another index, or in another log: not.
        await expect(opens.decrypt(index + 1, copy(), log)).rejects.toThrow(/does not open/);
        await expect(opens.decrypt(index, copy(), { key: crypto.randomBytes(32) })).rejects.toThrow(/does not open/);
        // Said to be under another epoch this device holds: not; under one it holds not: no key.
        const moved = copy();
        Buffer.from(other, 'hex').copy(moved, 0);
        await expect(opens.decrypt(index, moved, log)).rejects.toThrow(/does not open/);
        const unknown = copy();
        unknown[0]! ^= 1;
        await expect(opens.decrypt(index, unknown, log)).rejects.toBeInstanceOf(NoKey);
        // Any byte past the epoch's name changed (its nonce, its tag, its body): not.
        const changed = copy();
        const at = 32 + (flip % (changed.length - 32));
        changed[at]! ^= 1 + (flip % 255);
        await expect(opens.decrypt(index, changed, log)).rejects.toThrow(/does not open/);
      }),
      { numRuns: 200, seed: 792 },
    );
  });
});
