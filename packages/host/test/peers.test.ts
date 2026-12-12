// Devices of one workspace, on a local DHT: joining by invite link, git between
// them both ways, work done apart merged the same way on each, people on two
// devices editing one document live, and every member with the same say (0038).
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { rmarkdown } from '@kuraa-writer/format-rmarkdown';
import { standardTypes } from '@kuraa-writer/formats';
import { mergeLines, type DocumentType, type FormatType } from '@kuraa-writer/kernel';
import { searchFeature } from '@kuraa-writer/search';
import { codeFeature, outputTimings } from '@kuraa-writer/code';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { commitSigner } from '../src/signing.js';
import { revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage } from '../src/peers/records.js';
import { createPerson, identityKeyOf, type Person } from '../src/peers/person.js';
import { joinWorkspace as joinWorkspaceAs, startHost, type RunningHost } from './kuraa-host.js';
import { ANOTHER_COPY_HERE, type PeerOptions } from '../src/peers/peers.js';
import type { RunOptions } from '../src/runner.js';
import { runsSaid } from '../src/run-messages.js';
import type { HostTimings } from '../src/host.js';
import type { RunRecord } from '@kuraa-writer/run-kit';
import { hashText } from '@kuraa-writer/kernel';
import { Identity } from '../src/peers/identity.js';
import { decodeLink, holderProofFor, linkProofFor, withoutSecret } from '../src/peers/invite.js';
import { topicsFor, weekOf, weeklyKeyPair } from '../src/peers/topics.js';
import { peerCommand } from '../src/peers/cli.js';
import type { PeerNode } from '../src/peers/node.js';
import { setKuraaVersion } from '../src/peers/versions.js';
import { MIN_PROTOCOL, PROTOCOL, PeerLink, type ControlMessage } from '../src/peers/link.js';
import { digestOf, type RecordParts } from '../src/peers/gossip.js';
import { dialTcp } from '../src/peers/tcp.js';
import type { SwarmConnection } from 'hyperswarm';
import type { JoinProgress } from '../src/peers/join.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { ThreadedRepository } from '../src/repositoryThreaded.js';
import { libgit } from '@kuraa-writer/git-native';
import type { HostFeature } from '@kuraa-writer/host-kit';
import { marksFeature, readMarks } from '@kuraa-writer/feature-example';
import { withBackups } from './backupStore.js';
import { GitProgram } from '../src/gitProgram.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { standardManifests } from '@kuraa-writer/features';
import { manifestOf } from './manifest-of.js';

/** A 1×1 PNG: an image to add (0109). */
const PIXEL = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d5e5a90000000049454e44ae426082', 'hex');
const NOTES = '---\ntitle: Field notes\n---\n\n# Day one\n\nThe tide was out.\n\nWe counted crabs.\n\n# Day two\n\nIt rained.\n';
/** An R Markdown document with a chunk of code (`{echo count}`): what a device runs for another is a chunk its type can run (0368). */
const counts = (code: string) => `# Counts\n\n\`\`\`{echo count}\n${code}\n\`\`\`\n`;
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const ADA = { name: 'Ada', email: 'ada@example.org', color: '#d33' };
const BO = { name: 'Bo', email: 'bo@example.org', color: '#33d' };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

let testnet: Testnet;
const dirs: string[] = [];
const hosts: RunningHost[] = [];
const clients: HeadlessClient[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const c of clients.splice(0)) c.destroy();
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  // No fetch outlives its host: git's helper exits once the host closes its connection.
  const left = (d: string[]) => execFileSync('ps', ['-eo', 'command'], { encoding: 'utf8' }).split('\n').filter((l) => l.includes('git-remote-kuraa.mjs') && d.some((x) => l.includes(x)));
  const these = [...dirs];
  await until(() => left(these).length === 0, 5000, 'no helper left running').catch(() => expect(left(these)).toEqual([]));
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** How much longer to wait on a slow computer (KURAA_TEST_SLOW=2: twice as long). */
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-peer-a-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

/** Each device's signing key: as if each were someone on a computer of their own (0035). */
const signingKeys = new Map<string, { publicKey: Buffer; secretKey: Buffer }>();
const signingKeyFor = (dir: string) => {
  if (!signingKeys.has(dir)) signingKeys.set(dir, crypto.keyPair());
  return signingKeys.get(dir)!;
};

/**
 * Each device's person, made the first time it is asked for, as the app makes
 * one for whoever runs it: a device is in a workspace only as someone (0072).
 */
const people = new Map<string, Person>();
const NAMES = new Map([['bee', 'Bo'], ['cee', 'Cy'], ['dee', 'Dee']]);
async function personFor(dir: string, name?: string): Promise<Person> {
  let p = people.get(dir);
  if (!p) {
    const home = mkdtempSync(join(tmpdir(), 'kuraa-peer-person-'));
    dirs.push(home);
    p = await createPerson(name ?? 'Ada', join(home, 'person.json'));
    people.set(dir, p);
  }
  return p;
}

/**
 * A device of someone the owner puts in the workspace (0072), told to a host's
 * device as its records: its own key (above or below the given key, if asked),
 * the key it signs with, and its person's vouch for it. Its key.
 */
async function deviceOfSomeone(owner: RunningHost, name: string, o: { above?: string; below?: string } = {}): Promise<string> {
  let device = crypto.keyPair();
  const hexOf = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
  while ((o.above && hexOf(device) <= o.above) || (o.below && hexOf(device) >= o.below)) device = crypto.keyPair();
  const person = await personFor(`device:${hexOf(device)}`, name);
  const key = crypto.keyPair();
  const ws = (await owner.host.peers!.node.identity.workspace())!.id;
  const m = vouchMessage(hexOf(key), person.id, name);
  await owner.host.peers!.node.identity.takeRecords([
    ...person.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: person.id, event: e }, device)),
    signRecord({ kind: 'signs', workspace: ws, subject: hexOf(key), proof: sign(signsMessage(hexOf(device)), key), name }, device),
    signRecord({ kind: 'vouch', workspace: ws, subject: hexOf(key), person: person.id, personKey: hexOf(person), name, proof: sign(m, identityKeyOf(person)), keyProof: sign(m, key) }, device),
  ]);
  await owner.host.peers!.setRole(person.id, 'member');
  return hexOf(device);
}

/** Join as the device's person, with its signing key (each made on first use). */
async function joinWorkspace(o: Parameters<typeof joinWorkspaceAs>[0]) {
  const person = o.person ?? (await personFor(o.dir, NAMES.get(o.name ?? '') ?? o.name));
  return joinWorkspaceAs({ ...o, person, signing: o.signing ?? signingKeyFor(o.dir) });
}

type Net = Pick<PeerOptions, 'direct' | 'computer' | 'tunnelAfterMs' | 'lan' | 'peerPort' | 'publicAddress' | 'dhtPort'>;

async function start(dir: string, extra: { types?: FormatType[]; person?: Person; invites?: object; run?: RunOptions; node?: PeerNode; dialMs?: number; lookupsMs?: number[]; bootstrap?: unknown[]; net?: Net; timings?: Partial<HostTimings>; features?: HostFeature[]; manifests?: readonly unknown[] } = {}): Promise<RunningHost> {
  const { person, node, dialMs, lookupsMs, bootstrap, net, timings, ...rest } = extra;
  const h = await startHost({ manifests: standardManifests, features: [searchFeature], ...rest, dir, timings: { ...FAST, ...timings }, peers: { bootstrap: (bootstrap ?? testnet.bootstrap) as never, signing: signingKeyFor(dir), person: person ?? (await personFor(dir)), node, dialMs, lookupsMs, ...net }, log: process.env.PEER_LOG ? (m) => console.log(`[${dir.slice(-6)}] ${m}`) : undefined });
  hosts.push(h);
  return h;
}

/** A host's device's swarm: none while it looks for no one (out of its workspace, 0138). */
const swarmOf = (h: RunningHost) => (h.host.peers!.node as unknown as { swarm: unknown }).swarm;

/** An invite link for one person, made on a host's device. */
const inviteFrom = (h: RunningHost) => h.host.peers!.inviteLink({ hours: 24, once: true });

/** Two paired devices: Ada's (the first) and Bo's (joined by an invite link). */
async function pair(first: Parameters<typeof start>[1] = {}, second: Parameters<typeof start>[1] = {}): Promise<{ a: RunningHost; b: RunningHost; dirA: string; dirB: string }> {
  const dirA = repo();
  const a = await start(dirA, first);
  const invitation = await inviteFrom(a);
  const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
  dirs.push(parent);
  const dirB = join(parent, 'notes');
  await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, log: process.env.PEER_LOG ? (m) => console.log(`[join] ${m}`) : undefined });
  git(dirB, 'config', 'user.name', 'Bo');
  git(dirB, 'config', 'user.email', 'bo@example.org');
  const b = await start(dirB, second);
  await until(async () => (await a.host.peers!.status()).devices.some((d) => d.online) && (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'both online');
  return { a, b, dirA, dirB };
}

const api = (h: RunningHost, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

/** The room each client was given. */
const roomOf = new WeakMap<HeadlessClient, string>();

async function connect(h: RunningHost, user = ADA, path = 'notes.md'): Promise<HeadlessClient> {
  const { room } = (await (await api(h, `/api/rooms?path=${encodeURIComponent(path)}`)).json()) as { room: string };
  const schema = path.endsWith('.Rmd') ? rmarkdown.schema : pandocMarkdown.schema;
  const c = connectHeadless({ url: h.url.replace(/^http/, 'ws') + '/collab', room, token: h.token, user, schema });
  clients.push(c);
  roomOf.set(c, room);
  await c.ready;
  return c;
}

/** A room replaced by another device's session of it (0077): followed, as the app does (Editor.vue, on reseeded). */
async function follow(c: HeadlessClient, h: RunningHost, user: typeof ADA): Promise<HeadlessClient> {
  if (!c.messages.some((m) => m.type === 'reseeded')) return c;
  c.destroy();
  return connect(h, user);
}

/**
 * People on two devices in one session of the document, before they type. Two devices that open it at
 * once can each start a session, not yet knowing of the other's (on a slow computer, often); when they
 * meet, one gives way (0077) and its clients are told to follow, as the app does. Returns the clients,
 * each in the session its device has now.
 */
async function together(...people: { c: HeadlessClient; h: RunningHost; user: typeof ADA }[]): Promise<HeadlessClient[]> {
  await until(async () => {
    for (const p of people) p.c = await follow(p.c, p.h, p.user);
    const rooms = people.map((p) => p.h.host.liveRooms()[0]);
    return rooms.every((r) => r && r.session === rooms[0]!.session) && people.every((p, i) => roomOf.get(p.c) === rooms[i]!.name);
  }, 20_000, 'one session on both devices');
  return people.map((p) => p.c);
}

function insertAt(doc: PMNode, anchor: string, text: string): PMNode {
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isTextblock && node.textContent.includes(anchor)) pos = p + 1 + node.textContent.indexOf(anchor);
    return pos < 0;
  });
  return new Transform(doc).insert(pos, pandocMarkdown.schema.text(text)).doc;
}

const head = (dir: string) => git(dir, 'rev-parse', 'HEAD');
/** The file as it is now; none while git replaces it (it takes a file away before writing the new one). */
const file = (dir: string) => {
  try {
    return readFileSync(join(dir, 'notes.md'), 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw e;
  }
};

describe('devices of one workspace', () => {
  it('say which release each runs, shown beside it, and this one’s own (0155)', async () => {
    setKuraaVersion('0.99.1');
    try {
      const { a, b } = await pair();
      const st = await a.host.peers!.status();
      expect(st.device.release).toBe('0.99.1');
      expect(st.devices.find((d) => d.key === b.host.peers!.node.myKey)?.release).toBe('0.99.1');
    } finally {
      setKuraaVersion(null);
    }
    // Not a release (pnpm dev, tests): none said, none shown.
    const { a } = await pair();
    expect((await a.host.peers!.status()).devices.every((d) => d.release === null)).toBe(true);
  });

  it('say what each offers to do, said again when it changes and remembered while it is away (0368)', async () => {
    const { a, b } = await pair();
    const bKey = b.host.peers!.node.myKey;
    const runsR = { work: 'run' as const, engines: [{ id: 'r', label: 'R', handles: ['r'] }], environment: { id: 'podman', label: 'in a Podman container' }, for: 'nobody' as const };
    b.host.peers!.node.sayOffers([runsR]);
    const offersOfB = async () => (await a.host.peers!.status()).devices.find((d) => d.key === bKey)?.offers;
    await until(async () => (await offersOfB())?.some((o) => o.work === 'run') ?? false, 15_000, 'b’s offer to run R heard');
    // Who could run R, where this device cannot: b, online, named.
    const could = await a.host.peers!.offering((o) => o.some((x) => x.work === 'run' && x.engines.some((e) => e.handles.includes('r'))));
    expect(could.map((d) => [d.key, d.online])).toEqual([[bKey, true]]);
    expect(await a.host.whoRuns(['r'])).toMatch(/can run R, and is online\.$/);
    // Withdrawn (Podman stopped): said again, and heard.
    b.host.peers!.node.sayOffers([]);
    await until(async () => (await offersOfB())?.length === 0, 15_000, 'b’s offer withdrawn');
    expect(await a.host.whoRuns(['r'])).toBeNull();
    // Offered again, then b goes away: what it last said is remembered, with when.
    b.host.peers!.node.sayOffers([runsR]);
    await until(async () => (await offersOfB())?.length === 1, 15_000, 'b’s offer heard again');
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    await until(async () => !(await a.host.peers!.status()).devices.find((d) => d.key === bKey)?.online, 15_000, 'b offline');
    expect(await offersOfB()).toEqual([runsR]);
    expect(await a.host.whoRuns(['r'])).toMatch(/can run R; it was last online a moment ago\.$/);
  });

  it('say whether each has this one’s latest work, and when it last had it, kept while it is away (0551)', async () => {
    const { a, b, dirA, dirB } = await pair();
    const bKey = b.host.peers!.node.myKey;
    const bOnA = async () => (await a.host.peers!.status()).devices.find((d) => d.key === bKey);
    await until(async () => (await bOnA())?.holdsMine === true, 15_000, 'bee holding Ada’s work');
    expect((await bOnA())?.lastSynced).toBeGreaterThan(0);
    // Bee away: Ada’s work done meanwhile is not on it, and it last synced before that.
    await b.host.peers!.node.suspend();
    await until(async () => !(await bOnA())?.online, 15_000, 'bee offline on Ada’s device');
    const away = (await bOnA())!.lastSynced!;
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });
    const written = Date.now();
    expect((await bOnA())?.lastSynced).toBe(away);
    expect((await bOnA())?.holdsMine).toBeUndefined();
    // Kept between runs, beside when it was last seen.
    await until(() => { try { return JSON.parse(readFileSync(join(dirA, '.git', 'kuraa', 'hints.json'), 'utf8')).synced?.[bKey] === away; } catch { return false; } }, 5_000, 'when bee last synced, kept');
    // Back: it takes Ada’s work in, and has synced since it was written.
    await b.host.peers!.node.resume();
    await until(() => existsSync(join(dirB, 'while-away.md')), 20_000, 'Ada’s work on bee');
    await until(async () => { const d = await bOnA(); return d?.online === true && d.holdsMine === true && (d.lastSynced ?? 0) >= written; }, 15_000, 'bee synced again');
  });

  it('pair by invite link, and bring each other’s commits in', async () => {
    const { a, b, dirA, dirB } = await pair();
    // The joined copy has the workspace, and each knows the other as a remote.
    expect(file(dirB)).toBe(NOTES);
    expect(git(dirB, 'remote', 'get-url', git(dirB, 'remote'))).toMatch(/^kuraa:\/\/[0-9a-f]{64}$/);
    expect(git(dirA, 'config', 'kuraa.workspace')).toBe(git(dirB, 'config', 'kuraa.workspace'));
    const status = await (await api(a, '/api/peers')).json();
    expect(status).toMatchObject({ enabled: true, devices: [{ name: 'bee', online: true }] });

    // A file made on one appears on the other, both ways.
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) });
    await until(() => { try { return readFileSync(join(dirB, 'from-ada.md'), 'utf8') === '# From Ada\n'; } catch { return false; } }, 15_000, 'Ada’s file on Bo’s device');
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => { try { return readFileSync(join(dirA, 'from-bo.md'), 'utf8') === '# From Bo\n'; } catch { return false; } }, 15_000, 'Bo’s file on Ada’s device');
    await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
    // Each was signed with the key of whoever made it, on that computer, and the other device can tell whose (attribution only).
    const made = (path: string) => git(dirB, 'log', '-1', '--format=%H', '--', path);
    expect(await commitSigner(b.host.git, made('from-ada.md'))).toBe(signingKeys.get(dirA)!.publicKey.toString('hex'));
    expect(await commitSigner(b.host.git, made('from-bo.md'))).toBe(signingKeys.get(dirB)!.publicKey.toString('hex'));
    // Pulling only: neither device wrote to the other's repository.
    expect(git(dirA, 'status', '--porcelain')).toBe('');
    expect(git(dirB, 'status', '--porcelain')).toBe('');
  });

  it('a file copied into the folder outside the app reaches the other device, never opened (0373)', async () => {
    const { dirA, dirB } = await pair();
    mkdirSync(join(dirA, 'sources'));
    writeFileSync(join(dirA, 'sources', 'smith-2020.pdf'), '%PDF-1.4 copied in with the file browser');
    await until(() => { try { return readFileSync(join(dirB, 'sources', 'smith-2020.pdf'), 'utf8').includes('file browser'); } catch { return false; } }, 20_000, 'the copied file on Bo’s device');
    expect(git(dirA, 'status', '--porcelain')).toBe('');
  });

  it('fetch by packs of Kuraa\'s own where both serve them, as by default: no git upload-pack runs (0227, 0283)', async () => {
    const before = process.env.KURAA_PEER_PACKS;
    delete process.env.KURAA_PEER_PACKS;
    const served = vi.spyOn(GitProgram.prototype, 'serveFetch');
    const packed = [vi.spyOn(LibgitRepository.prototype, 'writePack')];
    try {
      const { a, b, dirA, dirB } = await pair();
      // Paired now: each has said it serves packs. (Joining, the first fetch may have been git's.)
      served.mockClear();
      for (const p of packed) p.mockClear();
      await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'by-pack.md', content: '# By pack\n' }) });
      await until(() => { try { return readFileSync(join(dirB, 'by-pack.md'), 'utf8') === '# By pack\n'; } catch { return false; } }, 15_000, 'Ada’s file on Bo’s device, by pack');
      await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'back.md', content: '# Back\n' }) });
      await until(() => { try { return readFileSync(join(dirA, 'back.md'), 'utf8') === '# Back\n'; } catch { return false; } }, 15_000, 'Bo’s file on Ada’s device, by pack');
      await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
      expect(served).not.toHaveBeenCalled();
      // A pack made here, where it is seen: on libgit2's own thread (0266) it is made there, out of a spy's sight, and
      // only that no upload-pack ran, the files having come, shows it.
      if (!(a.host.git instanceof ThreadedRepository)) expect(packed.reduce((n, p) => n + p.mock.calls.length, 0)).toBeGreaterThan(0);
    } finally {
      served.mockRestore();
      for (const p of packed) p.mockRestore();
      if (before === undefined) delete process.env.KURAA_PEER_PACKS;
      else process.env.KURAA_PEER_PACKS = before;
    }
  });

  it.skipIf(!libgit())('take the work of a device with no git program (a phone), by packs, though this one fetches by git (0263)', async () => {
    // Bo's device has libgit2 alone, as a phone (0260): it serves no git, and says so; Ada's has the git program beside
    // libgit2, and fetches by git's protocol where it may (KURAA_PEER_PACKS=0). Joined, each takes the other's file.
    const before = { git: process.env.KURAA_GIT, packs: process.env.KURAA_PEER_PACKS };
    process.env.KURAA_PEER_PACKS = '0';
    const served = vi.spyOn(GitProgram.prototype, 'serveFetch');
    try {
      const dirA = repo();
      process.env.KURAA_GIT = 'libgit2';
      const a = await start(dirA);
      const invitation = await inviteFrom(a);
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-phone-'));
      dirs.push(parent);
      const dirB = join(parent, 'notes');
      process.env.KURAA_GIT = 'libgit2-alone';
      // Its own person and key from the start, as an app's (the host started with the same: start).
      await joinWorkspaceAs({ dir: dirB, invitation, name: 'phone', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: await personFor(dirB), signing: signingKeyFor(dirB), log: process.env.PEER_LOG ? (m) => console.log(`[join] ${m}`) : undefined });
      git(dirB, 'config', 'user.name', 'Bo');
      git(dirB, 'config', 'user.email', 'bo@example.org');
      const b = await start(dirB);
      expect((b.host.git as { program?: unknown }).program).toBe(null);
      expect((a.host.git as { program?: unknown }).program).toBeInstanceOf(GitProgram);
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.online) && (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'both online');
      await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-phone.md', content: '# From the phone\n' }) });
      await until(() => { try { return readFileSync(join(dirA, 'from-phone.md'), 'utf8') === '# From the phone\n'; } catch { return false; } }, 15_000, 'the phone’s file on Ada’s computer');
      await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) });
      await until(() => { try { return readFileSync(join(dirB, 'from-ada.md'), 'utf8') === '# From Ada\n'; } catch { return false; } }, 15_000, 'Ada’s file on the phone');
      await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
      // The phone never served git's protocol: it has none to serve.
      expect(served.mock.contexts.some((r) => (r as GitProgram).dir === dirB)).toBe(false);
    } finally {
      served.mockRestore();
      if (before.git === undefined) delete process.env.KURAA_GIT;
      else process.env.KURAA_GIT = before.git;
      if (before.packs === undefined) delete process.env.KURAA_PEER_PACKS;
      else process.env.KURAA_PEER_PACKS = before.packs;
    }
  });

  it('merge work done apart the same way on both devices', async () => {
    const { b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    // Apart: each changes a different paragraph, and both change one sentence differently.
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.').replace('It rained.', 'It rained all day.'));
    git(dirA, 'commit', '-q', '-am', 'Ada, apart');
    writeFileSync(join(dirB, 'notes.md'), NOTES.replace('We counted crabs.', 'We counted 41 crabs.').replace('It rained.', 'It poured.'));
    git(dirB, 'commit', '-q', '-am', 'Bo, apart');
    await start(dirB);
    await until(() => head(dirA) === head(dirB) && git(dirA, 'log', '-1', '--format=%an') === 'Kuraa', 20_000, 'one merge, on both');
    const merged = file(dirA);
    expect(file(dirB)).toBe(merged);
    expect(merged).toContain('The tide was far out.');
    expect(merged).toContain('We counted 41 crabs.');
    expect(merged).toContain(':::: {.conflict}');
    expect(merged).toMatch(/It rained all day\.[\s\S]*It poured\.|It poured\.[\s\S]*It rained all day\./);
  });

  it('bring in a commit naming policy no one holds, once the device it came from says it does not hold it either', async () => {
    const { b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    // A commit saying it was made under a policy operation that does not exist: waited for, it would never come.
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.'));
    git(dirA, 'commit', '-q', '-am', `Ada, apart\n\nKuraa-Policy: ${'ee'.repeat(32)}`);
    await start(dirB);
    await until(() => head(dirB) === head(dirA), 20_000, 'the commit brought in');
    expect(file(dirB)).toContain('The tide was far out.');
  });

  it('make one history with a device that merges differently (another version), the lower key merging', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.'));
    git(dirA, 'commit', '-q', '-am', 'Ada, apart');
    writeFileSync(join(dirB, 'notes.md'), NOTES.replace('It rained.', 'It poured.'));
    git(dirB, 'commit', '-q', '-am', 'Bo, apart');
    // Bo's device now has a type of its own that merges: it merges differently.
    const text = standardTypes.find((t) => t.id === 'text') as DocumentType;
    const odd: DocumentType = { ...text, id: 'odd', match: (p) => p.endsWith('.odd'), merge: (base, x, y, sides) => mergeLines(base, x, y, sides) };
    const b2 = await start(dirB, { types: [...standardTypes, odd] });
    await until(() => head(dirA) === head(dirB), 20_000, 'the same commit on both');
    expect(git(dirA, 'rev-list', '--merges', '--count', 'HEAD')).toBe('1');
    expect(file(dirA)).toContain('The tide was far out.');
    expect(file(dirA)).toContain('It poured.');
    expect((await a.host.peers!.status()).devices[0]).toMatchObject({ name: 'bee', otherVersion: true });
    expect((await b2.host.peers!.status()).devices[0]).toMatchObject({ otherVersion: true });
  });

  it('let people on two devices edit one document live, with one device committing', async () => {
    const { a, b, dirA, dirB } = await pair();
    const [ada, bo] = await together({ c: await connect(a, ADA), h: a, user: ADA }, { c: await connect(b, BO), h: b, user: BO }) as [HeadlessClient, HeadlessClient];
    ada.write(insertAt(ada.read(), 'The tide', 'Ada: '));
    bo.write(insertAt(bo.read(), 'It rained', 'Bo: '));
    await until(() => ada.read().textContent.includes('Bo: ') && bo.read().textContent.includes('Ada: '), 15_000, 'each sees the other’s edit');
    expect(ada.read().eq(bo.read())).toBe(true);
    // No text twice: the rooms started from the same blob.
    expect(ada.read().textContent.match(/The tide/g)).toHaveLength(1);
    // People on the other device are in the room.
    await until(() => ada.peers().some((p) => p.name === 'Bo') && bo.peers().some((p) => p.name === 'Ada'), 15_000, 'presence across devices');
    // Both files and both branches end the same, from commits one device made.
    const expected = NOTES.replace('The tide', 'Ada: The tide').replace('It rained', 'Bo: It rained');
    await until(() => file(dirA) === expected && file(dirB) === expected && head(dirA) === head(dirB) && git(dirA, 'status', '--porcelain') === '' && git(dirB, 'status', '--porcelain') === '', 20_000, 'committed and the same on both');
    // One device committed the edits of both, crediting both.
    const authors = git(dirA, 'log', '--format=%an', 'HEAD~1..HEAD');
    const body = git(dirA, 'log', '-1', '--format=%B');
    expect(['Ada', 'Bo']).toContain(authors);
    expect(body).toMatch(/^Edit Field notes: Day one, Day two \((Ada, Bo|Bo, Ada)\)/);
    // Whoever edited on the other device is credited as the records say who that device is (by name: no address
    // is checked since 0078), not as its messages say: with no address, as its record has none (Co-authored-by: Name <>).
    const committer = git(dirA, 'log', '-1', '--format=%an');
    const other = committer === 'Ada' ? 'Bo' : 'Ada';
    expect(body).toContain(`Co-authored-by: ${committer} <${committer.toLowerCase()}@example.org>`);
    expect(body).toContain(`Co-authored-by: ${other} <>`);
    expect(body).toContain('Kuraa-Kind: autosave');
  });
});

describe('annotations are their authors’ own (0082)', () => {
  it('someone who may not change a document marks it: live on the other device, committed as theirs, taken there despite the rule', async () => {
    const { a, b, dirA, dirB } = await pair({ features: [marksFeature], manifests: [manifestOf('marks', { may: ['workspace.delete', 'notify'], provides: { 'marks.notes': '1.0' } })] }, { features: [marksFeature], manifests: [manifestOf('marks', { may: ['workspace.delete', 'notify'], provides: { 'marks.notes': '1.0' } })] });
    const adaId = (await personFor(dirA)).id;
    const boId = (await personFor(dirB)).id;
    // Only Ada may change the document; marks on for the workspace.
    await a.host.peers!.setRule('notes.md', [adaId]);
    expect((await api(a, '/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by: ADA }) })).status).toBe(200);
    await until(() => existsSync(join(dirB, '.kuraa/features.json')), 20_000, 'marks on, on Bo’s device too');
    await until(async () => ((await (await api(b, '/api/access?path=notes.md')).json()) as { canWrite: boolean }).canWrite === false, 20_000, 'the rule on Bo’s device');
    const [ada, bo] = await together({ c: await connect(a, ADA), h: a, user: ADA }, { c: await connect(b, BO), h: b, user: BO }) as [HeadlessClient, HeadlessClient];
    await until(() => bo.feature('marks', boId).people().includes(boId) || Object.keys(bo.feature('marks', boId).entries()).length === 0, 10_000, 'Bo’s map');
    // Bo marks a passage.
    const doc = bo.read();
    let at = -1;
    doc.descendants((n, pos) => {
      if (at < 0 && n.isText && n.text!.includes('tide')) at = pos + n.text!.indexOf('tide');
      return at < 0;
    });
    const f = bo.feature('marks', boId);
    await until(() => (bo.read().textContent.length > 0), 5000, 'the document');
    f.update({ set: { b1: { from: f.anchorAt(at, 1), to: f.anchorAt(at + 4, -1), quote: 'tide', by: 'Bo', color: '#33d' } } });
    // Ada sees it live: Bo's own map, from his device.
    await until(() => Object.keys(ada.feature('marks', boId).entries()).length === 1, 15_000, 'Bo’s mark live on Ada’s device');
    // Bo's device writes his own file, signed as his; Ada's device takes it, the rule on the document notwithstanding.
    const own = `notes.md.marks/@${boId}.json`;
    await until(() => existsSync(join(dirB, own)) && git(dirB, 'status', '--porcelain') === '', 20_000, 'Bo’s file committed on his device');
    await until(() => existsSync(join(dirA, own)), 30_000, 'Bo’s file on Ada’s device');
    expect(readMarks(readFileSync(join(dirA, own), 'utf8')).map((m) => m.quote)).toEqual(['tide']);
    expect(git(dirA, 'log', '--format=%B', '-n', '20')).not.toContain('Kuraa-Refused');
    // Bo's edit to the document itself is not taken on Ada's device.
    bo.write(insertAt(bo.read(), 'The tide', 'Bo was here: '));
    await new Promise((r) => setTimeout(r, 1500));
    expect(ada.read().textContent).not.toContain('Bo was here');
  });
});

describe('a personal backup (0115)', () => {
  it('judges what its backup holds as work from its person’s own device, and every other device judges it alike', async () => {
    // Ada's settings keep her backups; Bo's device keeps none of hers.
    const { a, b, dirA, dirB } = await pair(withBackups());
    const adaId = (await personFor(dirA)).id;
    const boId = (await personFor(dirB)).id;
    // Only Ada may change the notes; only Bo may make other.md.
    await a.host.peers!.setRule('notes.md', [adaId]);
    await a.host.peers!.setRule('other.md', [boId]);
    await until(async () => ((await (await api(b, '/api/access?path=notes.md')).json()) as { canWrite: boolean }).canWrite === false, 20_000, 'the rules on Bo’s device');
    // Ada's backup: an empty repository, everything pushed to it.
    const bare = mkdtempSync(join(tmpdir(), 'kuraa-backup-'));
    dirs.push(bare);
    git(bare, 'init', '-q', '--bare', '-b', 'main');
    await a.host.backups!.add('sync-git.git', bare);
    expect((await a.host.syncNow()).ok).toBe(true);
    // Something no device of the workspace made reaches it: unsigned, as plain git makes it, pushed there directly.
    const elsewhere = mkdtempSync(join(tmpdir(), 'kuraa-elsewhere-'));
    dirs.push(elsewhere);
    git(elsewhere, 'clone', '-q', bare, '.');
    git(elsewhere, 'config', 'user.name', 'Someone');
    git(elsewhere, 'config', 'user.email', 'someone@example.org');
    writeFileSync(join(elsewhere, 'notes.md'), `${NOTES}\nAdded at the backup.\n`);
    writeFileSync(join(elsewhere, 'other.md'), 'Not Ada’s to make.\n');
    git(elsewhere, 'add', '-A');
    git(elsewhere, 'commit', '-q', '-m', 'At the backup');
    git(elsewhere, 'push', '-q', 'origin', 'main');
    // Ada's device brings it in as hers: the notes taken, other.md (Bo's alone) kept out, on record.
    await a.host.syncNow();
    await until(() => file(dirA).includes('Added at the backup.'), 15_000, 'the backup’s change on Ada’s device');
    expect(existsSync(join(dirA, 'other.md'))).toBe(false);
    expect(git(dirA, 'log', '-1', '--format=%B')).toMatch(/Kuraa-Refused: [0-9a-f]+ other\.md/);
    // Bo's device, taking it from Ada's, judges it the same: the same files, the same history.
    await until(() => head(dirB) === head(dirA), 30_000, 'Bo’s device at Ada’s commit');
    expect(file(dirB)).toContain('Added at the backup.');
    expect(existsSync(join(dirB, 'other.md'))).toBe(false);
  });
});

describe('run outputs between devices (0058)', () => {
  const ECHO = join(import.meta.dirname, 'fixtures/echo-engine');
  const ENVS = join(import.meta.dirname, 'fixtures/environments');
  // Runs are shared by the code component (0319), with search as every device here has it.
  const SHARING = [searchFeature, codeFeature];
  const runsOn = async (h: RunningHost, path = 'notes.md') => ((await (await api(h, `/api/runs?path=${encodeURIComponent(path)}`)).json()) as { runs: RunRecord[] }).runs;

  it('show a chunk run on one device on the other, outside the branches, and clear it on both from either', async () => {
    const { a, b, dirA, dirB } = await pair({ run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] }, features: SHARING }, { features: SHARING });
    const res = await api(a, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'notes.md', engine: 'echo', code: 'crabs', chunk: { label: 'count', index: 0, codeHash: hashText('crabs') }, by: ADA }) });
    expect(res.status).toBe(202);
    const { id } = (await res.json()) as RunRecord;
    await until(async () => (await runsOn(a)).some((r) => r.id === id), 15_000, 'the run done on Ada’s device');
    // Bo's device, which runs no code, shows it, saying where it ran; a person with the document open there is told.
    const bo = await connect(b, BO);
    const told = bo.messages;
    await until(async () => (await runsOn(b)).some((r) => r.id === id), 20_000, 'Ada’s run on Bo’s device');
    const shown = (await runsOn(b)).find((r) => r.id === id)!;
    expect(shown).toMatchObject({ by: { name: 'Ada' }, device: git(dirB, 'remote'), chunk: { label: 'count' }, state: 'done' });
    expect(shown.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo crabs') });
    await until(() => runsSaid(told).some((m) => m.type === 'run' && m.run.id === id), 5000, 'Bo told of the run');
    // Its own ref on each device: not a branch, never checked out, and the working trees untouched.
    const adaKey = (await a.host.peers!.status()).device.key;
    expect(git(dirB, 'for-each-ref', '--format=%(refname)', 'refs/kuraa/data/code/')).toBe(`refs/kuraa/data/code/${adaKey}`);
    expect(git(dirB, 'rev-parse', `refs/kuraa/data/code/${adaKey}`)).toBe(git(dirA, 'rev-parse', `refs/kuraa/data/code/${adaKey}`));
    expect(git(dirB, 'branch', '-a', '--format=%(refname)').split('\n').every((r) => r.startsWith('refs/heads/') || r.startsWith('refs/remotes/'))).toBe(true);
    expect(git(dirA, 'status', '--porcelain')).toBe('');
    expect(git(dirB, 'status', '--porcelain')).toBe('');
    // Cleared on Bo's device: gone there at once, and from Ada's once it hears.
    expect((await api(b, '/api/runs/clear', { method: 'POST', body: JSON.stringify({ path: 'notes.md', chunk: shown.chunk }) })).status).toBe(200);
    expect((await runsOn(b)).some((r) => r.id === id)).toBe(false);
    await until(() => runsSaid(told).some((m) => m.type === 'runs-removed' && m.ids.includes(id)), 5000, 'Bo told it is gone');
    await until(async () => !(await runsOn(a)).some((r) => r.id === id), 20_000, 'gone from Ada’s device too');
  });

  it('show a run on a device with its document open as it goes, before any publish, and clear it there at once (0062)', async () => {
    // Ada's device publishes nothing by git within the test: whatever reaches Bo's comes as it happened.
    outputTimings.publishMs = 600_000;
    onTestFinished(() => void delete outputTimings.publishMs);
    const { a, b, dirA } = await pair({ run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] }, features: SHARING }, { features: SHARING });
    const bo = await connect(b, BO);
    await until(() => a.host.peerRooms!.devicesWith('notes.md').length === 1, 15_000, 'Ada’s device to know Bo’s has the document open');
    const res = await api(a, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'notes.md', engine: 'echo', code: 'gulls', chunk: { label: 'birds', index: 0, codeHash: hashText('gulls') }, by: ADA }) });
    const { id } = (await res.json()) as RunRecord;
    const told = (state: string) => runsSaid(bo.messages).find((m) => m.type === 'run' && m.run.id === id && m.run.state === state) as { run: RunRecord } | undefined;
    await until(() => !!told('done'), 5000, 'Bo told the run is done');
    // Told it was under way, saying where, then done, with its output.
    expect(told('queued')?.run ?? told('running')?.run).toMatchObject({ device: expect.any(String), by: { name: 'Ada' } });
    expect(told('done')!.run).toMatchObject({ device: expect.any(String), chunk: { label: 'birds' } });
    expect(told('done')!.run.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo gulls') });
    expect((await runsOn(b)).find((r) => r.id === id)).toMatchObject({ state: 'done' });
    expect(git(dirA, 'for-each-ref', 'refs/kuraa/data/code/')).toBe('');
    // Cleared on Ada's device: gone from Bo's at once, with nothing published.
    expect((await api(a, '/api/runs/clear', { method: 'POST', body: JSON.stringify({ path: 'notes.md', chunk: told('done')!.run.chunk }) })).status).toBe(200);
    await until(() => runsSaid(bo.messages).some((m) => m.type === 'runs-removed' && m.ids.includes(id)), 5000, 'Bo told it is gone');
    expect((await runsOn(b)).some((r) => r.id === id)).toBe(false);
  });

  it('render a document on a device that renders for the members, from one that renders nothing, kept there as its own (0368)', async () => {
    const PAPER = join(import.meta.dirname, 'fixtures/render-engine');
    const { a, b } = await pair({ run: { engines: ['paper'], environment: 'fake', components: [PAPER, ENVS], runFor: 'members' } }, { run: { engines: [], components: [] } });
    const adaKey = (await a.host.peers!.status()).device.key;
    await until(async () => (await b.host.peers!.renderingFor('.md', 'html')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offer to render heard');
    // Bo's device renders nothing itself: the formats Ada's would make for it are offered.
    const info = (await (await api(b, '/api/renders?path=notes.md')).json()) as { formats: string[]; unavailable: string | null };
    expect(info.formats).toEqual(expect.arrayContaining(['html', 'docx']));
    expect(info.unavailable).toBeNull();
    const asked = await api(b, '/api/renders', { method: 'POST', body: JSON.stringify({ path: 'notes.md', format: 'html', by: BO }) });
    expect(asked.status).toBe(202);
    type State = { state: string; message: string; output: { size: number } | null };
    const state = async () => ((await (await api(b, '/api/renders?path=notes.md')).json()) as { renders: (State & { format: string })[] }).renders.find((r) => r.format === 'html');
    await until(async () => (await state())?.state !== 'rendering', 20_000, 'the render done');
    const done = (await state())!;
    expect(done).toMatchObject({ state: 'done', message: expect.stringContaining('Rendered on') });
    // Kept on Bo's device as if made there.
    const file = await api(b, '/api/renders/file?path=notes.md&format=html');
    expect(file.status).toBe(200);
    expect(await file.text()).toContain('The tide was out.');
  });

  it('keep a chunk run waiting for a device that runs code for this one while it is away, and send it once it is back (0368)', async () => {
    const RUNS = { run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS], runFor: 'members' as const }, features: SHARING };
    const { a, b, dirA, dirB } = await pair(RUNS, { features: SHARING });
    const adaKey = (await a.host.peers!.status()).device.key;
    await until(async () => (await b.host.peers!.runningFor('echo')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offer to run echo heard');
    // Ada's device goes away.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    await until(async () => !(await b.host.peers!.status()).devices.find((d) => d.key === adaKey)?.online, 15_000, 'Ada’s device offline');
    // Bo runs a chunk: it waits on his device, shown as waiting for Ada's.
    writeFileSync(join(dirB, 'counts.Rmd'), counts('shrimps'));
    await connect(b, BO, 'counts.Rmd');
    const res = await api(b, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'counts.Rmd', engine: 'echo', code: 'shrimps', chunk: { label: 'count', index: 0, codeHash: hashText('shrimps') }, by: BO }) });
    expect(res.status).toBe(202);
    const waiting = (await res.json()) as RunRecord;
    expect(waiting).toMatchObject({ state: 'queued', waiting: true, device: expect.any(String), by: { name: 'Bo' } });
    const pending = async () => ((await (await api(b, '/api/runs?path=counts.Rmd')).json()) as { pending: RunRecord[] }).pending;
    expect((await pending()).map((r) => r.id)).toContain(waiting.id);
    // Asked from Bo's device: its pages' to stop, though loaded since.
    expect(((await (await api(b, '/api/runs?path=counts.Rmd')).json()) as { asked: string[] }).asked).toContain(waiting.id);
    // Ada's device back: the run is sent, run there under the same id, and shown on Bo's as done.
    await start(dirA, RUNS);
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === waiting.id && r.state === 'done'), 40_000, 'the run that waited done');
    expect((await runsOn(b, 'counts.Rmd')).find((r) => r.id === waiting.id)!.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo shrimps') });
    expect((await pending()).some((r) => r.id === waiting.id && r.waiting)).toBe(false);
  });

  it('run a chunk on a device that runs code for the members, from one that runs none, only as the document has it (0368)', async () => {
    const { a, b, dirB } = await pair({ run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS], runFor: 'members' }, features: SHARING }, { features: SHARING });
    const adaKey = (await a.host.peers!.status()).device.key;
    // Bo's device hears that Ada's would run echo for it.
    await until(async () => (await b.host.peers!.runningFor('echo')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offer to run echo heard');
    const ask = (code: string) => api(b, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'counts.Rmd', engine: 'echo', code, chunk: { label: 'count', index: 0, codeHash: hashText(code) }, by: BO }) });
    // The chunk written on Bo's device, the document open there (a run is asked from an open document, whose edits are
    // committed before it is asked).
    writeFileSync(join(dirB, 'counts.Rmd'), counts('crabs'));
    await connect(b, BO, 'counts.Rmd');
    // Code the document does not have: not run there, saying why.
    const refused = await ask('rm -rf ~');
    expect(refused.status).toBe(403);
    expect(await refused.text()).toMatch(/does not have that code/);
    // Its chunk: asked, run on Ada's, and shown on Bo's as Ada's device's run, by Bo.
    const res = await ask('crabs');
    expect(res.status).toBe(202);
    const record = (await res.json()) as RunRecord;
    expect(record).toMatchObject({ device: expect.any(String), by: { name: 'Bo' }, chunk: { label: 'count' } });
    // Asked from Bo's device, so said to be, to a page of it loaded later; Ada's, which runs it, asked for none.
    const askedOf = async (h: RunningHost) => ((await (await api(h, '/api/runs?path=counts.Rmd')).json()) as { asked: string[] }).asked;
    expect(await askedOf(b)).toEqual([record.id]);
    expect(await askedOf(a)).toEqual([]);
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === record.id && r.state === 'done'), 20_000, 'the run done, on Bo’s device');
    const shown = (await runsOn(b, 'counts.Rmd')).find((r) => r.id === record.id)!;
    expect(shown.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo crabs') });
    expect(shown.device).toBeTruthy();
  });

  it('saving battery, send a run and a render first to a device that offers them, though this one could make them (0389)', async () => {
    const PAPER = join(import.meta.dirname, 'fixtures/render-engine');
    const both = (runFor: 'members' | 'nobody') => ({ run: { engines: ['echo', 'paper'], environment: 'fake', components: [ECHO, PAPER, ENVS], runFor }, features: SHARING });
    const { a, b, dirB } = await pair(both('members'), both('nobody'));
    const adaKey = (await a.host.peers!.status()).device.key;
    await until(async () => (await b.host.peers!.runningFor('echo')).some((d) => d.key === adaKey && d.online) && (await b.host.peers!.renderingFor('.md', 'html')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offers heard');
    writeFileSync(join(dirB, 'counts.Rmd'), counts('crabs'));
    await connect(b, BO, 'counts.Rmd');
    const ask = async () => (await (await api(b, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'counts.Rmd', engine: 'echo', code: 'crabs', chunk: { label: 'count', index: 0, codeHash: hashText('crabs') }, by: BO }) })).json()) as RunRecord;
    // Spending: run here, as ever.
    const here = await ask();
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === here.id && r.state === 'done'), 20_000, 'the run here done');
    // Saving battery: Ada's device, which offers to, asked first.
    b.host.budget.setChoices({ saveBattery: 'always', saveData: 'system' });
    const there = await ask();
    expect(there.device).toBeTruthy();
    expect(there.device).not.toBe(here.device);
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === there.id && r.state === 'done'), 20_000, 'the run there done');
    // And a render, which Bo's device could make itself, made on Ada's.
    expect((await api(b, '/api/renders', { method: 'POST', body: JSON.stringify({ path: 'notes.md', format: 'html', by: BO }) })).status).toBe(202);
    type State = { state: string; message: string; format: string };
    const state = async () => ((await (await api(b, '/api/renders?path=notes.md')).json()) as { renders: State[] }).renders.find((r) => r.format === 'html');
    await until(async () => (await state())?.state === 'done' || (await state())?.state === 'failed', 20_000, 'the render done');
    expect(await state()).toMatchObject({ state: 'done', message: expect.stringContaining('Rendered on') });
  });
});

describe('joining, and staying connected', () => {
  it('go on with the connection the join made: the device that let it in sees it once, and it is online at once', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const invitation = await inviteFrom(a);
    // Each time Ada's device lets a device in, it is a new connection.
    const events = a.host.peers!.node.events;
    const was = events.accepted!;
    const accepted: string[] = [];
    events.accepted = (link) => {
      accepted.push(link.key);
      was(link);
    };
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    const steps: JoinProgress['step'][] = [];
    const joined = await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, keep: true, progress: (p) => steps.push(p.step) });
    expect(steps[0]).toBe('looking');
    expect(steps.at(-1)).toBe('copying');
    const node = joined.node!;
    // Still connected, as the join left it.
    expect([...node.links.values()].some((l) => l.accepted && !l.closed)).toBe(true);
    git(dirB, 'config', 'user.name', 'Bo');
    git(dirB, 'config', 'user.email', 'bo@example.org');
    const b = await start(dirB, { node });
    expect(b.host.peers!.node).toBe(node);
    expect((await b.host.peers!.status()).devices.find((d) => d.key === a.host.peers!.node.myKey)?.online).toBe(true);
    // It now says how it merges (the join's hello did not), so neither takes the other for another version.
    await until(() => !a.host.peers!.node.mergesDiffer(node.myKey), 5000, 'Ada’s device knows how bee merges');
    // A full device: its work reaches Ada's, and Ada's reaches it.
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bee.md', content: '# Bee\n' }) });
    await until(() => existsSync(join(dirA, 'from-bee.md')), 15_000, 'bee’s work on Ada’s device');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# Ada\n' }) });
    await until(() => existsSync(join(dirB, 'from-ada.md')), 15_000, 'Ada’s work on bee');
    // Let in once, on one connection, never connected anew.
    expect(accepted.filter((k) => k === node.myKey)).toHaveLength(1);
  });

  /** Ada's device, and bee's joined to it, both online. */
  async function joinedPair(o: { dialMs?: number; lookupsMs?: number[] } = {}) {
    const dirA = repo();
    const a = await start(dirA, o);
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const joined = await joinWorkspace({ dir: join(parent, 'notes'), invitation, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, keep: true });
    const b = await start(join(parent, 'notes'), { node: joined.node });
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'bee' && d.online), 10_000, 'bee online on Ada’s device');
    return { a, b };
  }

  /** Watch a node's swarm: whom it dials, and lets be. */
  function watchSwarm(node: PeerNode) {
    const swarm = (node as unknown as { swarm: { joinPeer(key: Buffer): void; leavePeer(key: Buffer): void } }).swarm;
    const dial = swarm.joinPeer.bind(swarm);
    const leave = swarm.leavePeer.bind(swarm);
    const seen = { dialled: [] as string[], left: [] as string[] };
    swarm.joinPeer = (key) => {
      seen.dialled.push(key.toString('hex'));
      dial(key);
    };
    swarm.leavePeer = (key) => {
      seen.left.push(key.toString('hex'));
      leave(key);
    };
    return seen;
  }

  it('tell each other whom they are connected to: a device reached through another is online through it, and of two, the lower key dials', async () => {
    const { a, b } = await joinedPair({ dialMs: 300 });
    const node = a.host.peers!.node;
    const bee = b.host.peers!.node.myKey;
    // Two devices of people in the workspace that Ada's device cannot reach: one with a key above its own, one below.
    // (Ada's host may be writing .git/config at the same moment: git.ts waits its turn.)
    const above = await deviceOfSomeone(a, 'above', { above: node.myKey });
    const below = await deviceOfSomeone(a, 'below', { below: node.myKey });
    const seen = watchSwarm(node);
    // Bee says it is connected to both.
    await new Promise((r) => setTimeout(r, 400));
    b.host.peers!.node.links.get(node.myKey)!.send({ type: 'present', keys: [above, below] });
    await until(async () => (await a.host.peers!.status()).devices.find((d) => d.name === 'above')?.through.length === 1, 5000, 'above online through bee');
    const devices = (await a.host.peers!.status()).devices;
    expect(devices.find((d) => d.name === 'above')).toMatchObject({ online: false, through: [bee] });
    expect(devices.find((d) => d.name === 'below')).toMatchObject({ online: false, through: [bee] });
    expect(devices.find((d) => d.name === 'bee')).toMatchObject({ online: true, through: [] });
    // Ada's device dials the one above it, for a while, then lets it be; the one below dials Ada's.
    expect(seen.dialled).toContain(above);
    expect(seen.dialled).not.toContain(below);
    await until(() => seen.left.includes(above), 3000, 'above let be');
    // Bee no longer connected to them: no longer online through it.
    b.host.peers!.node.links.get(node.myKey)!.send({ type: 'present', keys: [] });
    await until(async () => (await a.host.peers!.status()).devices.find((d) => d.name === 'above')?.through.length === 0, 5000, 'above offline');
  });

  it('look the workspace up again while a device is missing, less and less often, then at the last interval, and not while every device is here', async () => {
    const { a, b } = await joinedPair({ lookupsMs: [50, 100, 200, 1500] });
    const node = a.host.peers!.node;
    // Each lookup looks up every topic it is on as a client: this week's and last week's.
    const topics = [...(node as unknown as { discoveries: Map<string, { d: { refresh(): Promise<void> }; client: boolean }> }).discoveries.values()].filter((t) => t.client);
    expect(topics).toHaveLength(2);
    let refreshes = 0;
    for (const { d } of topics) {
      const refresh = d.refresh.bind(d);
      d.refresh = () => {
        refreshes++;
        return refresh();
      };
    }
    const lookups = () => refreshes / topics.length;
    // Everyone here: the schedule starts (as after a network change) and finds nothing to look for.
    (node as unknown as { lookAgain(): void }).lookAgain();
    await new Promise((r) => setTimeout(r, 600));
    expect(lookups()).toBe(0);
    // Bee goes: looked up three times, as the schedule says; then at the last interval, for as long as it is missing (0071).
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    await until(() => lookups() === 3, 5000, 'three lookups');
    await new Promise((r) => setTimeout(r, 600));
    expect(lookups()).toBe(3);
    await until(() => lookups() === 4, 5000, 'a fourth lookup');
    await until(() => lookups() === 5, 5000, 'and a fifth, as long after');
  });

  it('let go of each other while one is in the background (a phone), and sync again once it is back (0291)', async () => {
    const { a, b, dirA, dirB } = await pair();
    const online = async (h: RunningHost) => (await h.host.peers!.status()).devices.some((d) => d.online);
    // Bee goes to the background: its links closed, its swarm and DHT node suspended; Ada's device sees it go.
    await b.host.peers!.node.suspend();
    await until(async () => !(await online(a)), 15_000, 'bee offline on Ada’s device');
    // Work done meanwhile on each stays where it was done.
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-here.md', content: '# Here\n' }) });
    await new Promise((r) => setTimeout(r, 1000));
    expect(existsSync(join(dirA, 'while-away.md'))).toBe(false);
    expect(existsSync(join(dirB, 'while-here.md'))).toBe(false);
    // Back: both online again, and each has the other's work.
    await b.host.peers!.node.resume();
    await until(async () => (await online(a)) && (await online(b)), 20_000, 'both online again');
    await until(() => existsSync(join(dirA, 'while-away.md')) && existsSync(join(dirB, 'while-here.md')), 15_000, 'each one’s work on the other');
    await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
  });

  it('woken in the background for a round, is done only once each has the other’s work (0327)', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.host.peers!.node.suspend();
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-here.md', content: '# Here\n' }) });
    await b.host.serial(() => b.host.commitAll());
    await a.host.serial(() => a.host.commitAll());
    // The round: Bee back, and waited on until it says it is done, with no waiting of the test's own after.
    await b.host.peers!.node.resume();
    const round = await b.host.peers!.node.settle(Date.now() + 30_000);
    expect(round).toMatchObject({ met: 1, settled: true });
    // Ada's device dialled again at once, not at the first lookup of the schedule (15 s on).
    expect(round.metMs).toBeLessThan(5000);
    expect(existsSync(join(dirA, 'while-away.md'))).toBe(true);
    expect(existsSync(join(dirB, 'while-here.md'))).toBe(true);
    expect(head(dirA)).toBe(head(dirB));
  });

  it('tells a device let in on a new connection of a commit made after its hello there went, before the device was let in', async () => {
    const { a, b, dirA, dirB } = await pair();
    const aNode = a.host.peers!.node as unknown as {
      hearing: { hello(link: PeerLink, h: unknown): Promise<void> };
      broadcastRefs(heads: Record<string, string>, data: Record<string, string>): Promise<void>;
    };
    const bNode = b.host.peers!.node;
    const dial = (key: string) => (bNode as unknown as { dial(key: string): void }).dial(key);
    const aKey = a.host.peers!.node.myKey;
    const bKey = bNode.myKey;
    // Connected once more first, so that each has all the other says on a new connection (records, the workspace's base):
    // what Ada's device would say again of itself as they come, its branches with it, is said by then, as between two
    // devices long in step (your settings' on two computers, 0376), where a commit's word lost was never said again.
    const was = a.host.peers!.node.links.get(bKey);
    bNode.links.get(aKey)!.close();
    dial(aKey);
    await until(() => { const l = a.host.peers!.node.links.get(bKey); return !!l && l !== was && l.accepted && !!bNode.links.get(aKey)?.accepted; }, 15_000, 'connected again');
    await until(async () => digestOf(await a.host.peers!.node.identity.records()) === digestOf(await bNode.identity.records()), 15_000, 'the same records on both');
    const first = a.host.peers!.node.links.get(bKey)!;
    // Ada's device takes Bee's hello on a new connection only when let: its own hello there has gone (heads and all).
    let letIn!: () => void;
    const held = new Promise<void>((r) => (letIn = r));
    let holding: PeerLink | null = null;
    const hello = aNode.hearing.hello.bind(aNode.hearing);
    aNode.hearing.hello = async (link, h) => {
      if (link !== first) {
        holding = link;
        await held;
      }
      return hello(link, h);
    };
    bNode.links.get(aKey)!.close();
    dial(aKey);
    await until(() => !!holding && a.host.peers!.node.links.get(bKey) === holding, 15_000, 'Bee’s hello on a new connection, held');
    // A commit meanwhile, its branches said to every device let in: not yet Bee, on this connection.
    let late: string | null = null;
    let said!: () => void;
    const broadcast = new Promise<void>((r) => (said = r));
    const broadcastRefs = aNode.broadcastRefs.bind(aNode);
    aNode.broadcastRefs = async (heads, data) => {
      await broadcastRefs(heads, data);
      if (late && Object.values(heads).includes(late)) said();
    };
    writeFileSync(join(dirA, 'late.md'), '# Late\n');
    late = await a.host.serial(() => a.host.commitPaths(['late.md'], 'Late'));
    await broadcast;
    expect(a.host.peers!.node.links.get(bKey)?.accepted).toBe(false);
    // Let in: told where Ada's branches are now, so it fetches the commit its hello there came before (before, it took
    // itself to be up to date with Ada's device, and waited for a next commit to hear of it).
    letIn();
    await until(() => head(dirB) === late, 15_000, 'the commit on Bee’s device');
  });
});

describe('someone who lost their identity (0686)', () => {
  it('an admin gives a new identity of theirs their place: groups, roles, permissions and spaces; the old one out; shown as continuing it', async () => {
    const dir = repo();
    mkdirSync(join(dir, 'field'));
    writeFileSync(join(dir, 'field', 'day.md'), '# Day\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Field');
    const a = await start(dir);
    const peers = a.host.peers!;
    const ada = (await peers.node.me())!.id;
    const old = (await personFor(`device:${await deviceOfSomeone(a, 'Bo')}`)).id;
    const next = (await personFor(`device:${await deviceOfSomeone(a, 'Bo')}`)).id;
    await peers.setGroupRole('field', old, 'admin');
    await peers.setPermissions('field/', { write: [old, 'admins'], read: [old, 'admins'] });
    // The owner's own place is not given this way; nor someone's to themselves.
    await expect(peers.recognise(ada, next)).rejects.toThrow('founds the workspace again');
    await expect(peers.recognise(old, old)).rejects.toThrow('their own place');
    expect(await peers.recognise(old, next)).toEqual({ spacesLeft: 0 });
    const { policy } = await peers.node.policy();
    expect(policy.role(old)).toBeNull();
    expect(policy.role(next)).toBe('member');
    expect(policy.role(next, 'field')).toBe('admin');
    expect(policy.mayWrite(next, 'field/day.md')).toBe(true);
    expect(policy.mayWrite(old, 'field/day.md')).toBe(false);
    const read = policy.readFor('field/day.md')!;
    expect(policy.mayRead(next, read.space ?? null)).toBe(true);
    expect(read.audience).not.toContain(old);
    const shown = (await peers.people()).people.find((p) => p.id === next);
    expect(shown?.continues).toEqual({ id: old, name: 'Bo' });
  });
});

describe('a workspace founded again (0688)', () => {
  it('a member founds it again in the lost owner’s place; another goes on there by a link, their places given back; the old workspace holds both out', async () => {
    const { a, b } = await pair();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    const cy = (await c.host.peers!.node.me())!.id;
    await until(async () => (await a.host.peers!.node.policy()).policy.role(cy) !== null, 15_000, 'Cy in');
    await a.host.peers!.setRole(cy, 'admin');
    await a.host.peers!.setGroupRole('field', cy, 'member');
    await until(async () => (await b.host.peers!.node.policy()).policy.role(cy, 'field') === 'member', 15_000, 'Bo sees Cy in field');
    // The owner does not found it again; Bo, a member, does.
    await expect(a.host.foundAgain()).rejects.toThrow('owner');
    await b.host.foundAgain();
    const founded = (await b.host.peers!.node.policy()).policy;
    expect(founded.owner).toBe(bo);
    expect(founded.role(cy)).toBeNull();
    // Cy goes on there, by Bo's link: this copy, not a new one.
    const link = await b.host.peers!.inviteLink({ hours: 24, once: false });
    await c.host.goOnIn(link);
    await until(async () => {
      const p = (await c.host.peers!.node.policy()).policy;
      return p.owner === bo && p.role(cy) === 'admin' && p.role(cy, 'field') === 'member';
    }, 30_000, 'Cy’s places given back, as Cy’s copy sees it');
    expect(git(dirC, 'config', 'kuraa.genesis')).toBe(git(b.host.dir, 'config', 'kuraa.genesis'));
    // The old workspace: as it was, Bo and Cy out of it, nothing of the new one counted there.
    const old = (await a.host.peers!.node.policy()).policy;
    expect(old.owner).toBe(ada);
    expect(old.role(bo)).toBeNull();
    expect(old.role(cy)).toBeNull();
    expect(git(a.host.dir, 'config', 'kuraa.genesis')).not.toBe(git(b.host.dir, 'config', 'kuraa.genesis'));
  }, 120_000);
});

describe('equal members, and forks', () => {
  it('let only admins invite and remove: a link puts its holder in as a member unless it says admin (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    // A workspace made now: its genesis names Ada its admin, and is pinned.
    expect((await a.host.peers!.people()).people).toEqual([{ id: ada.id, role: 'owner', name: 'Ada', devices: [a.host.peers!.node.myKey], you: true, changes: true }]);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    expect(git(dirB, 'config', 'kuraa.genesis')).toBe(git(dirA, 'config', 'kuraa.genesis'));
    const b = await start(dirB, { person: bo });
    const role = async (h: RunningHost, id: string) => (await h.host.peers!.people()).people.find((p) => p.id === id)?.role ?? null;
    await until(async () => (await role(a, bo.id)) === 'member' && (await role(b, bo.id)) === 'member', 15_000, 'Bo a member on both');
    // A member may not invite, nor remove a device, nor make himself an admin.
    await expect(b.host.peers!.inviteLink({ hours: 1, once: true })).rejects.toThrow('Only an admin');
    await expect(b.host.peers!.removeDevice(a.host.peers!.node.myKey)).rejects.toThrow('Only an admin');
    await expect(b.host.peers!.setRole(bo.id, 'admin')).rejects.toThrow('owner');
    expect((await api(b, `/api/peers/devices/${a.host.peers!.node.myKey}`, { method: 'DELETE' })).status).toBe(403);
    // Ada, the owner, makes him an admin: then he may invite, but only as members (admins are the owner's to make: 0070).
    expect((await a.host.peers!.people()).people.find((p) => p.id === ada.id)?.role).toBe('owner');
    await a.host.peers!.setRole(bo.id, 'admin');
    await until(async () => (await role(b, bo.id)) === 'admin', 15_000, 'Bo an admin on his device');
    expect(decodeLink(await b.host.peers!.inviteLink({ hours: 1, once: true })).grant).toMatchObject({ group: 'workspace', role: 'member' });
    await expect(b.host.peers!.inviteLink({ hours: 1, once: true, role: 'admin' })).rejects.toThrow('owner');
    await expect(b.host.peers!.setRole(ada.id, 'member')).rejects.toThrow('owner');
    await expect(b.host.peers!.removePerson(ada.id)).rejects.toThrow('owner');
    // The owner stays: she cannot take herself out; she takes Bo out, with his device.
    await expect(a.host.peers!.removePerson(ada.id)).rejects.toThrow('owner');
    await a.host.peers!.removePerson(bo.id);
    expect(await role(a, bo.id)).toBeNull();
    await until(async () => (await b.host.peers!.status()).removed, 15_000, 'Bo’s device removed');
  });

  // 0659: someone taken out held the link for anyone they joined by, whole, and could join again by it from a new
  // device (or as someone new), welcomed with the secret made anew to keep them out. Revoked as they are taken out, and
  // unlinked in the policy; the others stay open, unless the admin asks to close them all (0676), revoked and unlinked too.
  it.each([false, true])('revoke the link a person taken out joined by, and the others where asked (%s) (0659, 0676)', async (closeLinks) => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    const theirs = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const other = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: theirs, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    const role = async (h: RunningHost, id: string) => (await h.host.peers!.people()).people.find((p) => p.id === id)?.role ?? null;
    await until(async () => (await role(a, bo.id)) === 'member', 15_000, 'Bo a member');
    const state = async (code: string) => (await a.host.peers!.links()).find((l) => l.id === decodeLink(code).id)?.state;
    expect(await state(theirs)).toBe('active');
    await a.host.peers!.removePerson(bo.id, { closeLinks });
    // The link Bo joined by: revoked on record and unlinked, so no device lets anyone in by it, whoever holds it.
    expect(await state(theirs)).toBe('revoked');
    expect((await a.host.peers!.node.identity.policy()).unlinked.has(decodeLink(theirs).id)).toBe(true);
    expect(await a.host.peers!.node.identity.refuseGrant(decodeLink(theirs))).toBe('the link was revoked');
    // The one he did not join by: open, unless asked to close every one (0676).
    expect(await state(other)).toBe(closeLinks ? 'revoked' : 'active');
    expect(await a.host.peers!.node.identity.refuseGrant(decodeLink(other))).toBe(closeLinks ? 'the link was revoked' : null);
    expect((await a.host.peers!.node.identity.policy()).unlinked.has(decodeLink(other).id)).toBe(closeLinks);
    await until(async () => (await b.host.peers!.status()).removed, 15_000, 'Bo’s device removed');
  });

  // The audit of 2026-12: someone taken out kept the link their device had to the device that took them out, and a
  // device that paid no heed to being out went on fetching from it and hearing its rooms.
  it('let go of the link of someone taken out, even if their device pays no heed: nothing more is fetched by it (0072)', async () => {
    const { a, b, dirB } = await pair();
    const aKey = a.host.peers!.node.myKey;
    const bKey = b.host.peers!.node.myKey;
    const bo = (await personFor(dirB)).id;
    await until(() => !!a.host.peers!.node.links.get(bKey)?.accepted && !!b.host.peers!.node.links.get(aKey)?.accepted, 15_000, 'the two linked');
    const remote = git(dirB, 'remote');
    expect(await b.host.peers!.node.fetch(remote)).toBe(true);
    // Bo's device takes none of the records it is sent: it does not hear it is out, and keeps its link.
    (b.host.peers!.node as unknown as { takeRecords: () => Promise<void> }).takeRecords = async () => undefined;
    await a.host.peers!.removePerson(bo);
    // At once, while it is told: nothing served it.
    expect(await b.host.peers!.node.fetch(remote)).toBe(false);
    // Then let go of, and not let in again.
    await until(() => !a.host.peers!.node.links.get(bKey)?.accepted, 5_000, 'Bo’s link let go of');
    await new Promise((r) => setTimeout(r, 3000));
    expect(a.host.peers!.node.links.get(bKey)?.accepted ?? false).toBe(false);
    expect(await b.host.peers!.node.fetch(remote)).toBe(false);
  }, 60_000);

  it('let someone only read, by their invite or an admin’s tick, through an ordinary group and rule (0508)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    expect((await a.host.peers!.people()).changers).toBe('everyone');
    // A link for someone who only reads: those in the workspace now (Ada) chosen first, the link into the workspace alone.
    const reading = await a.host.peers!.inviteLink({ hours: 24, once: true, changes: false });
    expect(decodeLink(reading).grant?.group).toBe('workspace');
    const chosen = await a.host.peers!.people();
    expect(chosen).toMatchObject({ changers: 'chosen', changersGroup: 'can-change' });
    expect(chosen.people.find((p) => p.id === ada.id)?.changes).toBe(true);
    expect((await a.host.peers!.rules()).permissions).toContainEqual({ path: '', private: false, write: ['admins', 'group:can-change'], read: null });
    // A link for someone who may change it puts them among the chosen; an admin's is never one who only reads.
    expect(decodeLink(await a.host.peers!.inviteLink({ hours: 24, once: true })).grant?.group).toBe('can-change');
    await expect(a.host.peers!.inviteLink({ hours: 24, once: true, role: 'admin', changes: false })).rejects.toThrow('An admin can always change');

    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: reading, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === bo.id), 15_000, 'Bo in the workspace');
    expect((await a.host.peers!.people()).people.find((p) => p.id === bo.id)?.changes).toBe(false);
    // On Bo's device: read only, told so with whom to ask; no file marked for it.
    await until(async () => !(await b.host.peers!.access('notes.md')).canWrite, 15_000, 'read only on Bo’s device');
    expect((await b.host.peers!.access('notes.md')).onlyReading).toEqual(['Ada']);
    // Nor may he make a file, at the top or in a folder; Ada may.
    expect(await b.host.peers!.mayMake('')).toBe(false);
    expect(await b.host.peers!.mayMake('chapters')).toBe(false);
    expect(await a.host.peers!.mayMake('')).toBe(true);
    expect((await b.host.peers!.marks(['notes.md'])).files.get('notes.md')).toBeUndefined();
    await expect(b.host.peers!.setChanges(bo.id, true)).rejects.toThrow();
    await expect(a.host.peers!.setChanges(ada.id, false)).rejects.toThrow('An admin can always change');

    // Ticked: Bo may change it.
    await a.host.peers!.setChanges(bo.id, true);
    await until(async () => (await b.host.peers!.access('notes.md')).canWrite, 15_000, 'Bo may change it');
    expect(await b.host.peers!.mayMake('')).toBe(true);
    // Everyone again: the rule gone, the group emptied (not shown among the groups).
    await a.host.peers!.setChangers('everyone');
    expect((await a.host.peers!.people()).changers).toBe('everyone');
    expect((await a.host.peers!.rules()).groups.find((g) => g.name === 'can-change')?.entries ?? []).toEqual([]);
    // Chosen again: the emptied group serves, everyone in it at once, so no one's say changed.
    await a.host.peers!.setChangers('chosen');
    const again = await a.host.peers!.people();
    expect(again).toMatchObject({ changers: 'chosen', changersGroup: 'can-change' });
    expect(again.people.every((p) => p.changes)).toBe(true);
    // A Default permission of another shape: shown as set, and neither switch nor link changes it.
    await a.host.peers!.setRule('', [ada.id]);
    expect((await a.host.peers!.people()).changers).toBe('set');
    await expect(a.host.peers!.setChanges(bo.id, false)).rejects.toThrow('Default permission');
    await expect(a.host.peers!.inviteLink({ hours: 24, once: true, changes: false })).rejects.toThrow('Default permission');
  }, 90_000);

  it('keep what someone may not change as it was (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    mkdirSync(join(dirA, 'chapters'));
    writeFileSync(join(dirA, 'chapters', 'one.md'), '# One\n\nAda’s.\n');
    git(dirA, 'add', '-A');
    git(dirA, 'commit', '-q', '-m', 'Chapter one');
    const a = await start(dirA, { person: ada });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === bo.id), 15_000, 'Bo in the workspace');
    // Only Ada may change chapters/.
    await a.host.peers!.setRule('chapters/', [ada.id]);
    await until(async () => !(await b.host.peers!.access('chapters/one.md')).canWrite, 15_000, 'the rule on Bo’s device');
    expect((await b.host.peers!.access('chapters/one.md')).rule).toEqual({ path: 'chapters/', by: ['Ada'], who: [ada.id] });
    expect((await b.host.peers!.access('notes.md')).canWrite).toBe(true);
    await expect(b.host.peers!.setRule('', [bo.id])).rejects.toThrow('Only an admin');

    // Bo adds a chapter anyway, and a note where anyone may.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'chapters/two.md', content: '# Two\n\nBo’s.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'bo.md', content: '# Bo’s note\n' }) })).status).toBe(201);
    // His note comes in; his chapter does not: Ada's copy keeps chapters/ as it was, and the merge says why.
    await until(() => existsSync(join(dirA, 'bo.md')), 20_000, 'Bo’s note on Ada’s device');
    await until(() => /Kept chapters\/two\.md as it was: not Bo to change/.test(git(dirA, 'log', '-1', '--merges', '--format=%B')), 20_000, 'Bo’s chapter kept out');
    expect(existsSync(join(dirA, 'chapters', 'two.md'))).toBe(false);
    // Ada's merge reaches Bo's device: his copy has the chapter no longer either.
    await until(() => !existsSync(join(dirB, 'chapters', 'two.md')), 20_000, 'Bo’s copy in step');
    // Nothing is offered in its place: what he may not change, he reads (0072).
    expect((await b.host.peers!.access('chapters/one.md'))).not.toHaveProperty('suggestions');
    // But his chapter is not lost: in the file's history, as changes not kept, on both devices; and he is told.
    const history = async (h: RunningHost) => ((await (await api(h, `/api/history?path=${encodeURIComponent('chapters/two.md')}`)).json()) as { commits: { hash: string; kind: string }[] }).commits;
    const [notKept] = await history(a);
    expect(notKept).toMatchObject({ kind: 'not-kept' });
    expect(await (await api(a, `/api/history/${notKept!.hash}?path=${encodeURIComponent('chapters/two.md')}`)).text()).toBe('# Two\n\nBo’s.\n');
    expect((await history(b)).map((c) => c.kind)).toContain('not-kept');
    expect((await b.host.peers!.access('chapters/two.md')).notKept.map((n) => n.commit)).toEqual([notKept!.hash]);
    expect((await a.host.peers!.access('chapters/two.md')).notKept).toEqual([]);
  });

  it('take live edits only from those who may change the document; theirs reach everyone (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const adaP = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const boP = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: adaP });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: boP, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: boP });
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === boP.id), 15_000, 'Bo in the workspace');
    await a.host.peers!.setRule('notes.md', [adaP.id]);
    await until(async () => !(await b.host.peers!.access('notes.md')).canWrite, 15_000, 'the rule on Bo’s device');
    const [ca, cb] = await Promise.all([connect(a, ADA), connect(b, BO)]);
    const [ada, bo] = await together({ c: ca, h: a, user: ADA }, { c: cb, h: b, user: BO }) as [HeadlessClient, HeadlessClient];
    ada.write(insertAt(ada.read(), 'The tide', 'Ada: '));
    await until(() => bo.read().textContent.includes('Ada: '), 15_000, 'Ada’s edit on Bo’s device');
    // Bo types anyway (as an app that let him would): his room has it, Ada's does not take it.
    bo.write(insertAt(bo.read(), 'It rained', 'Bo: '));
    await new Promise((r) => setTimeout(r, 1500));
    expect(ada.read().textContent).not.toContain('Bo: ');
    // Ada's device commits the room: hers to change.
    await until(() => file(dirA).includes('Ada: The tide') && git(dirA, 'status', '--porcelain') === '', 20_000, 'Ada’s edit committed');
    expect(file(dirA)).not.toContain('Bo: ');
  });

  it('give a file read only by some to them alone: never to anyone else, not even its objects (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const cy = await createPerson('Cy', join(people, 'cy', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    const join_ = async (who: typeof bo, name: string) => {
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      signingKeys.set(dir, crypto.keyPair());
      await joinWorkspace({ dir, invitation: await inviteFrom(a), name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: who, signing: signingKeys.get(dir) });
      return { dir, h: await start(dir, { person: who }) };
    };
    const { dir: dirB, h: b } = await join_(bo, 'bee');
    const { dir: dirC, h: c } = await join_(cy, 'cee');
    await until(async () => (await a.host.peers!.people()).people.length === 3, 15_000, 'all three in');

    // Ada writes a plan, and gives it to herself and Bo alone.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    // With an image of its own (0109), everyone's while the plan is.
    const addImage = (name: string) => api(a, `/api/images?doc=plan.md&name=${name}`, { method: 'POST', body: new Uint8Array(PIXEL) });
    expect(await (await addImage('venue.png')).json()).toMatchObject({ path: 'plan.md.files/venue.png' });
    await until(() => existsSync(join(dirC, 'plan.md')), 20_000, 'the plan, first everyone’s, on Cy’s device');
    const res = await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada.id, bo.id] }) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { readers: { words: string } }).readers.words).toBe('You and Bo');
    // Off the workspace's own branch, into a space of its own; plain git sees nothing out of place.
    expect(git(dirA, 'ls-tree', '--name-only', 'HEAD')).not.toContain('plan.md');
    expect(git(dirA, 'status', '--porcelain')).toBe('');
    expect(git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/')).toMatch(/^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/);
    // Its own files went with it (0109); one added now goes straight there, never on the workspace's own branch.
    expect(await (await addImage('cake.png')).json()).toMatchObject({ path: 'plan.md.files/cake.png' });
    const space = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    expect(git(dirA, 'ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('plan.md.files');
    expect(git(dirA, 'ls-tree', '-r', '--name-only', space).split('\n').sort()).toEqual(['plan.md', 'plan.md.files/cake.png', 'plan.md.files/venue.png']);
    expect(git(dirA, 'status', '--porcelain')).toBe('');

    // Bo's device has it, read from the space; the file list says who reads it.
    const treeOf = async (h: RunningHost) => ((await (await api(h, '/api/tree')).json()) as { files: { path: string; readers?: string }[] }).files;
    await until(async () => (await treeOf(b)).some((f) => f.path === 'plan.md' && f.readers), 20_000, 'the plan in a space on Bo’s device');
    expect(readFileSync(join(dirB, 'plan.md'), 'utf8')).toContain('Friday');
    await until(() => existsSync(join(dirB, 'plan.md.files/cake.png')), 20_000, 'the plan’s image on Bo’s device');
    const treeB = { files: await treeOf(b) };
    expect(treeB.files.find((f) => f.path === 'plan.md')?.readers).toBe('You and Ada');
    expect(((await (await api(b, '/api/features/search/search?q=surprise')).json()) as { files: { path: string }[] }).files.map((f) => f.path)).toContain('plan.md');
    // Bo changes it: it comes back to Ada, in the space.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Bo brings cake.\n');
    await b.host.serial(() => b.host.commitPaths(['plan.md'], 'Cake'));
    await until(() => readFileSync(join(dirA, 'plan.md'), 'utf8').includes('cake'), 20_000, 'Bo’s change on Ada’s device');
    expect(git(dirA, 'status', '--porcelain')).toBe('');

    // Code run for a document everyone reads does not see the plan; code run for the plan sees everything.
    expect(await a.host.hiddenFrom('notes.md')).toEqual(['plan.md', 'plan.md.files/cake.png', 'plan.md.files/venue.png']);
    expect(await a.host.hiddenFrom('plan.md')).toEqual([]);

    // Cy's device: the old version, from when everyone read it, is still in the history it has; the space, nothing of it.
    await until(async () => (await c.host.peers!.status()).devices.filter((d) => d.online).length === 2, 15_000, 'Cy connected');
    await c.host.peers!.syncAll();
    await new Promise((r) => setTimeout(r, 1500));
    await c.host.peers!.syncAll();
    expect(git(dirC, 'for-each-ref', 'refs/spaces/', 'refs/kuraa/peer-spaces/')).toBe('');
    const cakeBlob = git(dirA, 'rev-parse', `${git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/')}:plan.md`);
    expect(() => git(dirC, 'cat-file', '-e', cakeBlob)).toThrow();
    const treeC = (await (await api(c, '/api/tree')).json()) as { files: { path: string }[] };
    expect(treeC.files.map((f) => f.path)).not.toContain('plan.md');
    expect(((await (await api(c, '/api/features/search/search?q=cake')).json()) as { files: { path: string }[] }).files).toEqual([]);
    // Its file went from Cy's working tree with the workspace's branch, and its own files with it; the later image never came.
    await until(() => !existsSync(join(dirC, 'plan.md')), 20_000, 'the plan gone from Cy’s copy');
    await until(() => !existsSync(join(dirC, 'plan.md.files/venue.png')), 20_000, 'the plan’s first image gone from Cy’s copy');
    expect(existsSync(join(dirC, 'plan.md.files/cake.png'))).toBe(false);
  });

  it('let a person remove their own computer, admin or not; no one else’s (0068)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    // Bo, a member, on two computers.
    const joinAs = async (name: string) => {
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      signingKeys.set(dir, crypto.keyPair());
      await joinWorkspace({ dir, invitation: await inviteFrom(a), name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dir) });
      return start(dir, { person: bo });
    };
    const laptop = await joinAs('laptop');
    const desk = await joinAs('desk');
    const deskKey = desk.host.peers!.node.myKey;
    await until(async () => (await laptop.host.peers!.people()).people.find((p) => p.id === bo.id)?.devices.includes(deskKey) ?? false, 20_000, 'Bo’s desk known as his on his laptop');
    // Not Ada's computer: not his to remove.
    await expect(laptop.host.peers!.removeDevice(a.host.peers!.node.myKey)).rejects.toThrow('whoever it is');
    // His desk, lost: removed from his laptop, and Ada's device takes it.
    await laptop.host.peers!.removeDevice(deskKey);
    await until(async () => (await a.host.peers!.node.identity.removed()).includes(deskKey), 20_000, 'Ada’s device took the removal');
    await until(async () => (await desk.host.peers!.status()).removed, 20_000, 'the desk knows');
  });

  describe('a device of yours removed, signing in again (0433)', () => {
    /** Ada on two computers in one workspace: her laptop (the first) and her phone, each with a signing key of its own. */
    async function adaTwice() {
      const home = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
      dirs.push(home);
      const ada = await createPerson('Ada', join(home, 'ada', 'person.json'));
      const dirA = repo();
      const a = await start(dirA, { person: ada });
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
      dirs.push(parent);
      const dirB = join(parent, 'notes');
      await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'phone', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: ada });
      const b = await start(dirB, { person: ada });
      const phone = b.host.peers!.node.myKey;
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === phone && d.online), 20_000, 'the phone online on the laptop');
      // Removed on the laptop, as Account's Remove… does: the phone's key revoked by Ada's identity (in tests the
      // identity is given, so Peers.revokeOwn, which reads it from its file, is done here by hand).
      const old = signingKeyFor(dirB).publicKey.toString('hex');
      const node = a.host.peers!.node;
      await node.identity.revokeKey(ada.id, ada.publicKey.toString('hex'), old, crypto.sign(revokeKeyMessage(old), identityKeyOf(ada).secretKey).toString('hex'), await node.branchTips());
      await node.membersChanged();
      await until(async () => (await b.host.peers!.status()).removed, 20_000, 'the phone takes its removal');
      return { ada, a, b, dirA, dirB, phone, old };
    }

    /** The phone signed in again: a new signing key, and its copy started again (as Host.comeBack does). */
    async function signInAgain(b: RunningHost, dirB: string, ada: Person): Promise<RunningHost> {
      signingKeys.set(dirB, crypto.keyPair());
      await b.close();
      hosts.splice(hosts.indexOf(b), 1);
      return start(dirB, { person: ada });
    }

    it('takes it back once it signs with a new key, and what it changes reaches the others', async () => {
      const { ada, a, b, dirA, dirB, phone, old } = await adaTwice();
      expect(await b.host.peers!.status()).toMatchObject({ removed: true, mayComeBack: true, mayStartAfresh: false });
      expect((await a.host.peers!.status()).devices.some((d) => d.key === phone)).toBe(false);
      const again = await signInAgain(b, dirB, ada);
      expect(signingKeyFor(dirB).publicKey.toString('hex')).not.toBe(old);
      expect((await again.host.peers!.status()).removed).toBe(false);
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === phone && d.online), 30_000, 'the laptop takes the phone back');
      expect(await a.host.peers!.node.identity.removed()).not.toContain(phone);
      // Its old key stays revoked on the laptop.
      expect((await a.host.peers!.node.identity.cutKeys()).has(old)).toBe(true);
      expect((await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'back.md', content: '# Back\n' }) })).status).toBe(201);
      await until(() => existsSync(join(dirA, 'back.md')), 30_000, 'the phone’s new document on the laptop');
    });

    it('never takes it back that way once its workspace has a new secret (It may be in someone else’s hands)', async () => {
      const { ada, a, b, dirB, phone, old } = await adaTwice();
      expect(await a.host.peers!.secretAnewFor(old)).toBe(true);
      const again = await signInAgain(b, dirB, ada);
      // It starts, signing with a new key, and looks for the laptop by the secret it knew: the laptop turns it away.
      expect((await again.host.peers!.status()).removed).toBe(false);
      await new Promise((r) => setTimeout(r, 8000 * SLOW));
      expect((await a.host.peers!.status()).devices.some((d) => d.key === phone && d.online)).toBe(false);
      expect(await a.host.peers!.node.identity.removed()).toContain(phone);
    });
  });

  it('never let one copy on a computer block the other; a copy blocked so starts afresh, a workspace of its own (0138)', async () => {
    // Ada's workspace, and a second copy of it on the same computer: her person, the computer's one signing key.
    const dirA = repo();
    const a = await start(dirA);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, signingKeyFor(dirA));
    people.set(dirB, await personFor(dirA));
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'second-copy', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const b = await start(dirB);
    const aKey = a.host.peers!.node.myKey;
    const bKey = b.host.peers!.node.myKey;
    // Each let in by the other, not the second by the first alone: the first may not have let the second in yet on the
    // connection the second says things on (its hello not yet taken, or the connection one of two made at once, the
    // other kept), and what the second says there before is dropped (inbox.ts). The drop of the computer's key below is
    // said once, and from then on the second turns the first away (refuse) and lets its link go a second on (letGo):
    // missed, the first was never out, and the wait for it ran its whole 40 s (CI, 0.26.3 to 0.27.1: 42 s with the retry).
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.key === aKey && d.online) && (await a.host.peers!.status()).devices.some((d) => d.key === bKey && d.online), 15_000, 'the copies meet');
    // Said to be another copy here, and never removed from the other: that would block this computer too.
    expect((await b.host.peers!.status()).devices.find((d) => d.key === aKey)?.thisComputer).toBe(true);
    await expect(b.host.peers!.removeDevice(aKey)).rejects.toMatchObject({ status: 409, message: ANOTHER_COPY_HERE });
    expect((await a.host.peers!.status()).removed).toBe(false);

    // As a kuraa from before let it: the computer's key dropped from one copy. Both are out, for good.
    const key = signingKeyFor(dirA);
    await b.host.peers!.node.identity.dropKey(key.publicKey.toString('hex'), [], key);
    await b.host.peers!.node.membersChanged();
    await until(async () => (await a.host.peers!.status()).removed, 20_000, 'the first copy takes its removal');
    expect((await b.host.peers!.status()).removed).toBe(true);
    // Started again, it does not look for anyone; it may start afresh.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    const again = await start(dirA);
    const status = await again.host.peers!.status();
    expect(status).toMatchObject({ removed: true, mayStartAfresh: true });
    expect(swarmOf(again)).toBeFalsy();

    // Started afresh: a workspace of its own, Ada its owner, syncing again; its files and history as they were.
    const commit = head(dirA);
    expect((await api(again, '/api/peers/afresh', { method: 'POST' })).status).toBe(200);
    const fresh = await again.host.peers!.status();
    expect(fresh).toMatchObject({ removed: false, mayStartAfresh: false });
    expect(fresh.people.people).toEqual([expect.objectContaining({ id: (await personFor(dirA)).id, role: 'owner', you: true })]);
    expect(swarmOf(again)).toBeTruthy();
    expect(head(dirA)).toBe(commit);
    expect(file(dirA)).toBe(NOTES);
    expect((await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'afresh.md', content: '# Afresh\n' }) })).status).toBe(201);
    // The other copy, still out, is never let in.
    expect(fresh.devices.some((d) => d.online)).toBe(false);
    expect((await api(again, '/api/peers/afresh', { method: 'POST' })).status).toBe(409);
  });

  it('keep permissions on files and folders: a private folder’s new files in its space, never public; rules go with renames (0069)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    await until(async () => (await a.host.peers!.people()).people.length === 2, 15_000, 'Bo in');

    // Ada: plans/ is read by her and Bo, and changed by her alone.
    await a.host.peers!.setPermissions('plans/', { read: [ada.id, bo.id], write: [ada.id] });
    const policy = await a.host.peers!.node.identity.policy();
    // Private: named by its hash, though Ada's overview names it.
    expect([...policy.perms.keys()]).toEqual([expect.stringMatching(/^h:[0-9a-f]{64}$/)]);
    expect((await a.host.peers!.permissions('plans/')).own).toEqual({ write: [ada.id], read: [ada.id, bo.id].sort() });
    // A new file in it goes into the space at once: never onto the workspace's branch.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plans/party.md', content: '# Party\n' }) })).status).toBe(201);
    expect(git(dirA, 'log', '--all', '--format=%H', '--', 'plans/party.md').split('\n').filter(Boolean).every((c) => !git(dirA, 'branch', '--contains', c))).toBe(true);
    expect(a.host.spaceOf('plans/party.md')).not.toBeNull();
    expect((await a.host.peers!.rules()).permissions).toEqual([{ path: 'plans/', private: true, write: [ada.id], read: [ada.id, bo.id].sort() }]);
    await until(() => existsSync(join(dirB, 'plans', 'party.md')), 20_000, 'the plan on Bo’s device');

    // Renamed, it stays in its space.
    expect((await api(a, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'plans/party.md', to: 'plans/fiesta.md' }) })).status).toBe(200);
    expect(a.host.spaceOf('plans/fiesta.md')).not.toBeNull();
    expect(git(dirA, 'ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('plans/');
    await until(() => existsSync(join(dirB, 'plans', 'fiesta.md')) && !existsSync(join(dirB, 'plans', 'party.md')), 20_000, 'renamed on Bo’s device');

    // A file with a permission of its own: Bo may not move it (it would be left behind); Ada's move takes it along.
    await a.host.peers!.setPermissions('notes.md', { write: [ada.id] });
    await until(async () => !!(await b.host.peers!.node.identity.policy()).permAt('notes.md'), 15_000, 'the permission on Bo’s device');
    const refused = await api(b, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'field.md' }) });
    expect(refused.status).toBe(403);
    expect((await refused.json()).error).toMatch(/only an admin can move it/);
    expect((await api(a, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'field.md' }) })).status).toBe(200);
    const after = await a.host.peers!.node.identity.policy();
    expect(after.permAt('notes.md')).toBeNull();
    expect(after.permAt('field.md')?.perm).toEqual({ write: [ada.id] });

    // A file moved into plans/ reads as plans/ says: into its space.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'budget.md', content: '# Budget\n' }) })).status).toBe(201);
    expect((await api(a, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'budget.md', to: 'plans/budget.md' }) })).status).toBe(200);
    expect(a.host.spaceOf('plans/budget.md')).toBe(a.host.spaceOf('plans/fiesta.md'));

    // Everything in the workspace (''), through the dialog's routes: read, and given who changes it.
    expect((await api(a, '/api/permissions?path=')).status).toBe(200);
    const everything = await api(a, '/api/permissions', { method: 'POST', body: JSON.stringify({ path: '', write: [ada.id] }) });
    expect(everything.status).toBe(200);
    expect((await everything.json()).own).toMatchObject({ write: [ada.id] });
  });

  it('take a member’s work, and name it by the person whose it is', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const bo = await createPerson('Bo', join(people, 'bo.json'));
    const dirA = repo();
    const a = await start(dirA);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo });
    const b = await start(dirB, { person: bo });
    // A member's work comes in, with no rule to pass.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'chapters/bo.md', content: '# Bo’s\n' }) })).status).toBe(201);
    // In Ada's history, not only on her disk (a slow computer may show the file a moment before the branch moves).
    const brought = () => git(dirA, 'log', '-1', '--format=%H', '--', 'chapters/bo.md');
    await until(() => existsSync(join(dirA, 'chapters', 'bo.md')) && brought() !== '', 15_000, 'Bo’s work on Ada’s device');
    // Signed with Bo's key on his computer, which his identity vouched for: Ada's device names him (by his identity's ID).
    const signer = await commitSigner(a.host.git, brought());
    expect(signer).toBe(signingKeys.get(dirB)!.publicKey.toString('hex'));
    await until(async () => (await a.host.peers!.status()).devices[0]?.person === 'Bo', 15_000, 'Bo named on Ada’s device');
    expect(await a.host.peers!.node.identity.personOf(signer!)).toEqual({ key: bo.id, name: 'Bo' });
  });

  it('spread a new member through the others; the owner removes a computer, a member no one else’s (0070, 0072)', async () => {
    const { a, b, dirA, dirB } = await pair();
    // Ada, the owner, makes Bo an admin; a third device joins by Bo's link (not hers); Ada's learns of it from Bo's.
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(b), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC, { invites: {} });
    await until(() => git(dirA, 'remote').split('\n').includes('cee'), 15_000, 'Ada’s device knows cee through bee');
    await until(async () => (await c.host.peers!.status()).devices.filter((d) => d.online).length === 2, 15_000, 'cee meets both');
    // The newest member renames its device; it may not remove anyone else's.
    expect((await api(c, '/api/peers/name', { method: 'POST', body: JSON.stringify({ name: 'Cy’s laptop' }) })).status).toBe(200);
    expect((await c.host.peers!.status()).device.name).toBe('Cy’s laptop');
    // The others call it so too, as Cy wrote it: not by its remote's name there (cee, or cy-s-laptop).
    const cyDevice = (await c.host.peers!.status()).device.key;
    await until(async () => (await a.host.peers!.status()).devices.find((d) => d.key === cyDevice)?.name === 'Cy’s laptop', 15_000, 'Cy’s laptop so named on Ada’s device');
    expect(git(dirA, 'remote').split('\n')).toContain('cee');
    const adaKey = (await a.host.peers!.status()).device.key;
    expect((await api(c, `/api/peers/devices/${adaKey}`, { method: 'DELETE' })).status).toBe(403);
    // Ada, the owner, removes Cy's computer: its key dropped here, and every device turns it away.
    const cyKey = (await c.host.peers!.status()).device.key;
    await a.host.peers!.removeDevice(cyKey);
    // Remotes and their addresses in one read: listed, then asked one by one, Cy's could go in between (CI, 0.23.0).
    await until(() => !git(dirB, 'remote', '-v').includes(`kuraa://${cyKey}`), 20_000, 'Bo’s device forgets Cy’s');
    await until(async () => (await c.host.peers!.status()).removed, 20_000, 'Cy’s device knows it is out');
    await until(async () => !(await c.host.peers!.status()).devices.some((d) => d.online), 20_000, 'Cy’s device is turned away');
    // Cy is still in the workspace: only that computer is out. The others were not removed; it keeps its copy.
    expect((await a.host.peers!.people()).people.some((p) => p.name === 'Cy')).toBe(true);
    expect((await b.host.peers!.status()).removed).toBe(false);
    expect(file(dirC)).toBe(NOTES);
    // Removing a device that is not a member, or this one, is refused.
    await expect(a.host.peers!.removeDevice('0'.repeat(64))).rejects.toThrow('No such device');
    await expect(a.host.peers!.removeDevice(adaKey)).rejects.toThrow('This is this device');
  });

  // 0136: since 0121 a link is shown without its key's secret half, and its holder proves it holds it; a device that had
  // joined showed the link and no longer the proof, so only the device that let it in, and those that heard, knew it.
  it('let in a device that joined through another, gone offline before the rest heard of it', async () => {
    const { a, b, dirA, dirB } = await pair();
    // Bo's device is off while Ada invites Joe and lets him in; then hers is off too.
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'joe', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    expect(git(dirB, 'remote').split('\n')).not.toContain('joe');
    // Joe and Bo meet: Bo's device, which has not heard of Joe, lets him in by the link he holds, as Ada's did.
    const said: string[] = [];
    const again = await startHost({ manifests: standardManifests, features: [searchFeature], dir: dirB, timings: FAST, peers: { bootstrap: testnet.bootstrap as never, signing: signingKeyFor(dirB), person: await personFor(dirB) }, log: (m) => said.push(m) });
    hosts.push(again);
    const c = await start(dirC);
    const joeKey = (await c.host.peers!.status()).device.key;
    await until(async () => (await again.host.peers!.status()).devices.some((d) => d.key === joeKey && d.online), 30_000, `Joe’s device online on Bo’s (${said.filter((m) => m.startsWith('peers:')).join(' | ')})`);
    await until(async () => (await c.host.peers!.status()).devices.some((d) => d.online), 15_000, 'Bo’s device online on Joe’s');
    // In the workspace there as a person, and work goes both ways.
    await until(async () => (await again.host.peers!.people()).people.some((p) => p.name === 'joe' || p.name === 'Joe'), 15_000, 'Joe a person of the workspace on Bo’s device');
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-joe.md', content: '# From Joe\n' }) });
    await until(() => existsSync(join(dirB, 'from-joe.md')), 20_000, 'Joe’s file on Bo’s device');
    await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => existsSync(join(dirC, 'from-bo.md')), 20_000, 'Bo’s file on Joe’s device');
    // Once Bo's device has said it holds Joe's join, Joe's shows it the proof no longer (it would be welcomed again each time).
    const joined = decodeLink((await c.host.peers!.node.identity.joinedLink())!);
    const boKey = (await again.host.peers!.status()).device.key;
    await until(() => c.host.peers!.node.identity.holdsJoin(boKey, joined.id, signingKeyFor(dirC).publicKey.toString('hex')), 20_000, 'Bo’s device said to hold Joe’s join');
    // Ada's device back: one workspace, all three in it.
    const back = await start(dirA);
    await until(() => existsSync(join(dirA, 'from-joe.md')) && existsSync(join(dirA, 'from-bo.md')), 30_000, 'both files on Ada’s device');
    await until(async () => (await back.host.peers!.status()).devices.filter((d) => d.online).length === 2, 20_000, 'Ada’s device meets both');
  }, 120_000);

  // 0670: a device that let another in by a link it did not make is held back there (it may be out since the link was
  // made, with the records of before) until another device of the workspace shows it in still: in the honest case the
  // hold ends as the link's maker comes back, and work flows again.
  it('hold back a device that let this one in by a link it did not make, until the link’s maker shows it in (0670)', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const joinBy = async (tag: string, name: string) => {
      const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${tag}-`));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      await joinWorkspace({ dir, invitation: link, name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
      git(dir, 'config', 'user.name', name);
      git(dir, 'config', 'user.email', `${name}@example.org`);
      return dir;
    };
    const dirB = await joinBy('b', 'bee');
    const b = await start(dirB);
    const bKey = b.host.peers!.node.myKey;
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === bKey && d.online), 15_000, 'Bo’s device online on Ada’s');
    // Ada's device away: Joe joins by the same link, let in by Bo's.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    const dirC = await joinBy('c', 'joe');
    const c = await start(dirC);
    // Held as the join said, across the joining node's close and the host's start.
    expect(c.host.peers!.node.heldBack(bKey)).toBe(true);
    expect(existsSync(join(dirC, '.git', 'kuraa', 'held-back.json'))).toBe(true);
    await until(async () => (await c.host.peers!.status()).devices.some((d) => d.key === bKey && d.online), 15_000, 'Bo’s device online on Joe’s');
    // Held back: Joe's work does not reach Bo's device.
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'held.md', content: '# Held\n' }) });
    await new Promise((r) => setTimeout(r, 4000 * SLOW));
    expect(existsSync(join(dirB, 'held.md'))).toBe(false);
    expect(c.host.peers!.node.heldBack(bKey)).toBe(true);
    // Ada's device back: it shows Bo's in, as Joe's now holds the records it holds; the hold ends, and work flows.
    const back = await start(dirA);
    await until(() => !c.host.peers!.node.heldBack(bKey), 30_000, 'Bo’s device no longer held back on Joe’s');
    expect(existsSync(join(dirC, '.git', 'kuraa', 'held-back.json'))).toBe(false);
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'after.md', content: '# After\n' }) });
    await until(() => existsSync(join(dirB, 'after.md')), 30_000, 'Joe’s file on Bo’s device');
    expect(back).toBeTruthy();
  }, 120_000);

  // 0136: what a device sent was kept unchecked, git's own checks of what it is handed being off unless asked for.
  it('keep nothing of a fetch that brings an object git would not make (a folder named .git in a tree), and go on with what is sound', async () => {
    const { a, b, dirA, dirB } = await pair();
    const remote = git(dirB, 'remote');
    // On Ada's device, by hand: a tree holding an entry named .git, in a commit on a branch of its own.
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dirA, input: 'x\n', encoding: 'utf8' }).trim();
    const tree = execFileSync('git', ['hash-object', '-t', 'tree', '-w', '--stdin', '--literally'], { cwd: dirA, input: Buffer.concat([Buffer.from('100644 .git\0'), Buffer.from(blob, 'hex')]) }).toString().trim();
    const commit = git(dirA, 'commit-tree', tree, '-m', 'odd');
    git(dirA, 'update-ref', 'refs/heads/odd', commit);
    expect(await b.host.peers!.node.fetch(remote)).toBe(false);
    expect(() => git(dirB, 'cat-file', '-e', tree)).toThrow();
    expect(git(dirB, 'for-each-ref', `refs/remotes/${remote}/odd`)).toBe('');
    // The branch gone, work comes as before.
    git(dirA, 'update-ref', '-d', 'refs/heads/odd');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'sound.md', content: '# Sound\n' }) });
    await until(() => existsSync(join(dirB, 'sound.md')), 20_000, 'Ada’s file on Bo’s device');
    // What old histories made by other programs hold (a time zone written oddly) is taken as it was.
    const who = 'Ada <ada@example.org> 1100000000 +051800';
    const old = execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--stdin', '--literally'], { cwd: dirA, input: `tree ${git(dirA, 'rev-parse', 'HEAD^{tree}')}\nauthor ${who}\ncommitter ${who}\n\nold\n`, encoding: 'utf8' }).trim();
    git(dirA, 'update-ref', 'refs/heads/old', old);
    expect(await b.host.peers!.node.fetch(remote)).toBe(true);
    expect(git(dirB, 'rev-parse', `refs/remotes/${remote}/old`)).toBe(old);
  }, 60_000);

  it('let a fork and its origin fetch from each other, but never merge on their own', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    const origin = git(dirA, 'config', 'kuraa.workspace');
    await peerCommand(['fork', '--dir', dirB]);
    expect(git(dirB, 'config', 'kuraa.forkedfrom')).toBe(`${origin}@${head(dirB)}`);
    const b2 = await start(dirB);
    await until(async () => (await b2.host.peers!.status()).devices.some((d) => d.online && d.related), 15_000, 'the fork meets its origin');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'origin-only.md', content: '# Origin\n' }) });
    // Fetched into the fork's remote branch, but not merged.
    // Until it is fetched, git says it has no such commit: a probe, so its complaint is not shown.
    const fetched = () => execFileSync('git', ['branch', '-r', '--contains', head(dirA)], { cwd: dirB, encoding: 'utf8', stdio: 'pipe' }).trim() !== '';
    await until(() => { try { return fetched(); } catch { return false; } }, 15_000, 'the fork fetches the origin');
    expect(() => readFileSync(join(dirB, 'origin-only.md'))).toThrow();
    expect(head(dirB)).not.toBe(head(dirA));
  });

  it('join two devices that had the same document open apart, without losing or doubling text', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.'));
    git(dirA, 'commit', '-q', '-am', 'Ada, apart');
    writeFileSync(join(dirB, 'notes.md'), NOTES.replace('It rained.', 'It poured.'));
    git(dirB, 'commit', '-q', '-am', 'Bo, apart');
    const ada = await connect(a, ADA);
    ada.write(insertAt(ada.read(), 'We counted', 'Live: '));
    const b2 = await start(dirB);
    const want = (t: string) => t.includes('The tide was far out.') && t.includes('It poured.') && t.includes('Live: We counted');
    // Either room may be replaced by the other's: follow it, as the app does.
    let one = ada;
    let two = await connect(b2, BO);
    await until(async () => {
      one = await follow(one, a, ADA);
      two = await follow(two, b2, BO);
      return want(one.read().textContent) && want(two.read().textContent) && one.read().eq(two.read());
    }, 25_000, 'both rooms hold everything').catch((e: Error) => {
      if (process.env.PEER_LOG) console.log('ADA ROOM', pandocMarkdown.serialize(one.read()), '\nBO ROOM', pandocMarkdown.serialize(two.read()), '\nFILE A', file(dirA), '\nFILE B', file(dirB));
      throw e;
    });
    expect(one.read().textContent.match(/We counted/g)).toHaveLength(1);
    await until(() => file(dirA) === file(dirB) && head(dirA) === head(dirB) && git(dirA, 'status', '--porcelain') === '' && git(dirB, 'status', '--porcelain') === '', 25_000, 'files and branches the same');
    expect(want(file(dirA))).toBe(true);
  });
});

describe('a shared room and a third device', () => {
  it('takes a commit from a device not in the room into the room once', async () => {
    const { a, b, dirA, dirB } = await pair();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    git(dirC, 'config', 'user.name', 'Cy');
    git(dirC, 'config', 'user.email', 'cy@example.org');
    // Cee edits apart (its host not running); Ada and Bo have the document open together.
    writeFileSync(join(dirC, 'notes.md'), NOTES.replace('We counted crabs.', 'We counted many crabs.'));
    git(dirC, 'commit', '-q', '-am', 'Cy, apart');
    let ada = await connect(a, ADA);
    let bo = await connect(b, BO);
    ada.write(insertAt(ada.read(), 'It rained', 'Ada: '));
    // Opened at once on both, the two may start a session each; one gives way to the other (0077): followed.
    await until(async () => {
      bo = await follow(bo, b, BO);
      return bo.read().textContent.includes('Ada: ');
    }, 15_000, 'the shared room');
    await start(dirC);
    const want = (t: string) => t.includes('We counted many crabs.') && t.includes('Ada: It rained');
    await until(async () => {
      ada = await follow(ada, a, ADA);
      bo = await follow(bo, b, BO);
      return want(ada.read().textContent) && want(bo.read().textContent);
    }, 25_000, 'Cy’s edit in the room');
    expect(ada.read().textContent.match(/many/g)).toHaveLength(1);
    expect(ada.read().eq(bo.read())).toBe(true);
    await until(() => want(file(dirA)) && file(dirA) === file(dirB) && file(dirB) === file(dirC) && head(dirA) === head(dirB) && head(dirB) === head(dirC), 25_000, 'all three the same');
    expect(file(dirA).match(/many/g)).toHaveLength(1);
  });
});

// A room kept warm on one device while the other goes on (0075): sessions.test.ts (0077).

describe('invite links', () => {
  async function joinBy(link: string, name: string, timeoutMs = 20_000 * SLOW): Promise<string> {
    const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${name}-`));
    dirs.push(parent);
    const dir = join(parent, 'notes');
    await joinWorkspace({ dir, invitation: link, name, bootstrap: testnet.bootstrap as never, timeoutMs, log: process.env.PEER_LOG ? (m) => console.log(`[join ${name}] ${m}`) : undefined });
    git(dir, 'config', 'user.name', name);
    git(dir, 'config', 'user.email', `${name}@example.org`);
    return dir;
  }

  it('for anyone: let several people join as full devices, through any device, with the one that made it away', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    // Used once while Ada's device is there…
    const dirB = await joinBy(link, 'bee');
    expect(file(dirB)).toBe(NOTES);
    const b = await start(dirB);
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'bee' && d.online), 15_000, 'bee paired');
    // …and again with it gone: Bo's device lets the next one in.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    const dirC = await joinBy(link, 'cee');
    expect(file(dirC)).toBe(NOTES);
    const c = await start(dirC);
    // A full device: its work reaches the others, and theirs reaches it. Not bee at first, which let it in by a link it
    // did not make (0670): held back on cee until another device shows it in still.
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-cee.md', content: '# Cee\n' }) });
    // Ada's device, back, takes cee in too (cee shows its link; bee vouches for it).
    const a2 = await start(dirA);
    await until(() => git(dirA, 'remote').split('\n').includes('cee'), 20_000, 'Ada’s device pairs with cee');
    await until(() => { try { return readFileSync(join(dirA, 'from-cee.md'), 'utf8') === '# Cee\n'; } catch { return false; } }, 20_000, 'cee’s work on Ada’s device');
    // Ada's device shows bee in: bee no longer held back, and cee's work reaches it too.
    await until(() => { try { return readFileSync(join(dirB, 'from-cee.md'), 'utf8') === '# Cee\n'; } catch { return false; } }, 20_000, 'cee’s work on bee');
    void b;
    void a2;
  });

  it('let a device join only through one the link’s maker vouches for, not through anyone who knows the workspace’s secret', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const l = decodeLink(link);
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    // Mallory has the workspace's secret (an old link, say) and a copy, and a device that takes the link.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-m-'));
    dirs.push(parent);
    const dirM = join(parent, 'notes');
    execFileSync('git', ['clone', '-q', dirA, dirM]);
    const mallory = new Identity(repositoryAt(dirM), join(dirM, '.git', 'kuraa'));
    await mallory.adopt({ id: l.workspace.id, secret: git(dirA, 'config', 'kuraa.secret'), forkedFrom: null });
    await mallory.addRemote(l.issuer.key, l.issuer.name);
    await start(dirM);
    // The device joining hears from her, but does not join through her.
    await expect(joinBy(link, 'late', 6000)).rejects.toThrow('Could not reach');
  });

  it('for one person: let one device in, then no one else, wherever they try', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await inviteFrom(a);
    expect(decodeLink(link).once).toBe(true);
    const dirB = await joinBy(link, 'bee');
    const b = await start(dirB);
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'bee paired');
    expect((await a.host.peers!.links()).map((l) => l.state)).toEqual(['used']);
    // Used up on every device: Bo's device learns it too, and lets no one else in by it.
    await until(async () => (await b.host.peers!.node.identity.revokedLinks()).includes(decodeLink(link).id), 15_000, 'Bo’s device learns it was used');
    await expect(joinBy(link, 'late', 20_000)).rejects.toThrow('Could not join: the link was used, or revoked');
  });

  // The audit of 2026-12: a device joining whose connection was replaced while it was let in had its link for one person
  // used up, and was let in on the next one silently: it waited for a welcome that never came, then could not join again.
  // 0615: a welcome held every record in one message, and one over 16 MiB (some 25,000 records) closed the link it went
  // on, so a workspace past that could no longer be joined. Here, one record a message (two after the welcome): the
  // welcome's alone do not show the device welcoming to be in, so the device joining takes them all together.
  it('welcome a device joining with the records in parts, taken together', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const node = a.host.peers!.node;
    (node as unknown as { gossiping: { parts: RecordParts } }).gossiping.parts = { most: 2, bytes: 1024 * 1024, welcome: 1 };
    const link = await inviteFrom(a);
    const sent = vi.spyOn(PeerLink.prototype, 'send');
    onTestFinished(() => sent.mockRestore());
    const dir = await joinBy(link, 'bee');
    expect(file(dir)).toBe(NOTES);
    const at = sent.mock.calls.findIndex(([m]) => m.type === 'welcome');
    const welcome = sent.mock.calls[at]![0] as Extract<ControlMessage, { type: 'welcome' }>;
    expect(welcome.records).toHaveLength(1);
    expect(welcome.parts).toBeGreaterThan(1);
    // Its parts: the records messages sent on its link right after it.
    const parts = sent.mock.calls.map(([m], i) => ({ m, on: sent.mock.contexts[i] })).slice(at + 1).filter((x) => x.on === sent.mock.contexts[at]).slice(0, welcome.parts);
    expect(parts.map((x) => x.m.type)).toEqual(Array(welcome.parts).fill('records'));
    const ws = (await node.identity.workspace())!.id;
    expect((await node.identity.devicesIn(welcome.records, ws)).has(node.myKey)).toBe(false);
    // All the device welcoming held, held by the one that joined.
    // Or a later one of what a device says of itself (its `ack`, made again as it took the join): only the latest is kept.
    const kept = JSON.parse(readFileSync(join(dir, '.git', 'kuraa', 'records.json'), 'utf8')) as { sig: string; kind: string; by: string }[];
    const held = new Set([...kept.map((r) => r.sig), ...kept.filter((r) => r.kind === 'ack').map((r) => `ack:${r.by}`)]);
    const welcomed = [welcome, ...parts.map((x) => x.m)].flatMap((m) => (m as { records: { sig: string; kind: string; by: string }[] }).records);
    expect(welcomed.length).toBeGreaterThan(3);
    expect(welcomed.filter((r) => !held.has(r.sig) && !(r.kind === 'ack' && held.has(`ack:${r.by}`)))).toEqual([]);
  });

  it('for one person: welcome a device joining on the connection it has, its first gone while it was let in', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    // Only what it is told is looked at here: the app's part (fetching, rooms) is not.
    node.events = {};
    const ticket = await inviteFrom(a);
    const l = decodeLink(ticket);
    const signing = crypto.keyPair();
    const signer = signing.publicKey.toString('hex');
    const key = crypto.keyPair().publicKey.toString('hex');
    const hello = { type: 'hello', workspace: l.workspace.id, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, name: 'joiner', link: withoutSecret(ticket), signer, linkProof: linkProofFor(l, signer)!, holderProof: holderProofFor(l, signing, key)! } as ControlMessage;
    const connection = () => {
      const said: ControlMessage[] = [];
      const link = { key, accepted: false, closed: false, belongs: false, proved: false, said: Promise.resolve(), hello: null, present: new Set(), send: (m: ControlMessage) => void (link.closed || said.push(m)), queue: (fn: () => Promise<void>) => void fn(), close: () => void (link.closed = true) };
      return { link, said, message: (m: ControlMessage) => (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, m) };
    };
    // Its hello taken, and its connection gone at once.
    const first = connection();
    const heard = first.message(hello);
    first.link.closed = true;
    await heard;
    expect(first.link.accepted).toBe(false);
    // On the one it has now: welcomed.
    const second = connection();
    await second.message(hello);
    expect(second.said.map((m) => m.type)).toContain('welcome');
    expect(second.link.accepted).toBe(true);
    // Gone again once let in, before its join came: welcomed again on the next.
    second.link.closed = true;
    const third = connection();
    await third.message(hello);
    expect(third.said.map((m) => m.type)).toContain('welcome');
    expect(third.said.map((m) => m.type)).not.toContain('bye');
  });

  // 0654: a joining device shows the link's key's word for its signing key to whomever it reaches on the link's topic
  // (a device removed, a stranger announcing there). Shown again from a key of another's, it lets no one in: the
  // signing key's own word names the device it joins from. Nor is a hello without that word (an older Kuraa's) taken.
  it('for one person: let no one in by a joining device’s proof shown again from another device', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    node.events = {};
    const ticket = await inviteFrom(a);
    const l = decodeLink(ticket);
    const signing = crypto.keyPair();
    const signer = signing.publicKey.toString('hex');
    const joiner = crypto.keyPair().publicKey.toString('hex');
    const hello = { type: 'hello', workspace: l.workspace.id, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, name: 'joiner', link: withoutSecret(ticket), signer, linkProof: linkProofFor(l, signer)!, holderProof: holderProofFor(l, signing, joiner)! } as ControlMessage;
    const connection = (key: string) => {
      const said: ControlMessage[] = [];
      const link = { key, accepted: false, closed: false, belongs: false, proved: false, said: Promise.resolve(), hello: null, present: new Set(), send: (m: ControlMessage) => void (link.closed || said.push(m)), queue: (fn: () => Promise<void>) => void fn(), close: () => void (link.closed = true) };
      return { link, said, message: (m: ControlMessage) => (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, m) };
    };
    // The same hello from another device: turned away, nothing given, and the link for one person not used up.
    const thief = connection(crypto.keyPair().publicKey.toString('hex'));
    await thief.message(hello);
    expect(thief.said.map((m) => m.type)).not.toContain('welcome');
    expect(thief.said.map((m) => m.type)).toContain('bye');
    expect(thief.link.accepted).toBe(false);
    // Without the signing key's word, as an older Kuraa joins: turned away, told to update.
    const { holderProof: _, ...older } = hello as Extract<ControlMessage, { type: 'hello' }>;
    const old = connection(crypto.keyPair().publicKey.toString('hex'));
    await old.message(older as ControlMessage);
    expect(old.said.find((m) => m.type === 'bye')).toMatchObject({ reason: expect.stringContaining('update it') });
    expect(old.link.accepted).toBe(false);
    // The device it was made for: welcomed, the link still there for it.
    const own = connection(joiner);
    await own.message(hello);
    expect(own.said.map((m) => m.type)).toContain('welcome');
    expect(own.link.accepted).toBe(true);
  });

  it('stop working once revoked (on every device) or expired, whichever admin made them', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const dirB = await joinBy(link, 'bee');
    const b = await start(dirB);
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'bee paired');
    // Revoked on Ada's device: Bo's device learns it, and no one gets in by it, there or here.
    const { id } = decodeLink(link);
    await a.host.peers!.revokeLink(id);
    await until(() => { try { return git(dirB, 'config', '--get-all', 'kuraa.revokedlinks') === id; } catch { return false; } }, 15_000, 'Bo’s device learns of the revocation');
    expect((await a.host.peers!.links()).map((l) => l.state)).toEqual(['revoked']);
    await expect(joinBy(link, 'late', 20_000)).rejects.toThrow('Could not join: the link was revoked');
    // Expired: refused before looking.
    const expired = await a.host.peers!.inviteLink({ hours: -1, once: false });
    await expect(joinBy(expired, 'later', 4000)).rejects.toThrow('This invite link has expired');
    // A link another admin made lets people in like any other.
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    const fromBo = await b.host.peers!.inviteLink({ hours: 24, once: false });
    expect(file(await joinBy(fromBo, 'welcome'))).toBe(NOTES);
  });
});

// 0136: a device's first hello, sent before it hears anything, gave whoever connected its name, and to one it did not
// know its person's name and identity and every policy operation its key signed. Anyone who knows a device's key can
// connect: it is in clear on the local network, seen by DHT nodes, known to whoever was a member once.
describe('what a device says to whoever connects', () => {
  const freePort = () => new Promise<number>((resolve) => {
    const srv = createServer().listen(0, () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });

  // 0674: and its workspace's ID, which never changes: whoever saw the keys of its devices could tie them together.
  it('tells one that knows only its key nothing of who it is or which workspace, nor more for a code made up to show it knows the secret', async () => {
    const port = await freePort();
    const dirA = repo();
    const a = await start(dirA, { net: { peerPort: port, publicAddress: '127.0.0.1' } });
    const ada = await personFor(dirA);
    const { device } = await a.host.peers!.status();
    const ws = (await a.host.peers!.node.identity.workspace())!.id;
    // A stranger dials Ada's device by its key, as anyone who has seen it can.
    const said: ControlMessage[] = [];
    const link = new PeerLink(dialTcp('127.0.0.1', port, device.key, crypto.keyPair()) as unknown as SwarmConnection, () => undefined);
    link.onMessage((m) => said.push(m));
    await until(() => said.some((m) => m.type === 'hello'), 10_000, 'Ada’s device’s hello');
    const hello = said.find((m) => m.type === 'hello') as Extract<ControlMessage, { type: 'hello' }>;
    expect(hello.workspace).toBe('');
    expect(hello.digest).toBe('');
    for (const k of ['forkedFrom', 'name', 'version', 'proof', 'heads', 'spaces', 'data', 'tcp', 'dht', 'relay', 'relays', 'link', 'signer']) expect(hello).not.toHaveProperty(k);
    // A code it made up, and no proof: turned away, told nothing more.
    link.send({ type: 'hello', workspace: ws, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, belongs: crypto.randomBytes(32).toString('hex'), name: 'eve' });
    await until(() => said.some((m) => m.type === 'bye'), 10_000, 'the stranger turned away');
    expect(said.filter((m) => m.type === 'hello')).toHaveLength(1);
    const all = JSON.stringify(said);
    for (const s of [ws, ada.id, ada.publicKey.toString('hex'), 'Ada', device.name]) expect(all).not.toContain(s);
    link.close();
  });

  it('lets in a device of someone given a place, whose records it has not had, by what that one shows once it has shown it knows the secret', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    // Ada gives Bo a place; Bo's device has the workspace as Ada's had it (copied, secret and all), and a key of its own.
    const bo = await personFor(dirB, 'Bo');
    await a.host.peers!.setRole(bo.id, 'member');
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    cpSync(dirA, dirB, { recursive: true });
    rmSync(join(dirB, '.git', 'kuraa', 'device.json'));
    git(dirB, 'config', 'kuraa.devicename', 'bee');
    const again = await start(dirA);
    const b = await start(dirB);
    const boKey = (await b.host.peers!.status()).device.key;
    // Bo's device knows Ada's, which does not know it: Ada's says so, with a code from the secret; Bo's answers with
    // what shows it is in, and is let in by it.
    await until(async () => (await again.host.peers!.status()).devices.some((d) => d.key === boKey && d.online), 30_000, 'Bo’s device online on Ada’s');
    await until(async () => (await again.host.peers!.people()).people.some((p) => p.name === 'Bo'), 15_000, 'Bo a person of the workspace on Ada’s device');
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => existsSync(join(dirA, 'from-bo.md')), 20_000, 'Bo’s file on Ada’s device');
  }, 90_000);

  // The audit of 2026-12: each hello a stranger sent in the moment before its link closed was heard, and each turned
  // away again (tens of thousands of them, as fast as they came).
  it('hears one hello from a device turned away, however many it sends', async () => {
    const port = await freePort();
    const a = await start(repo(), { net: { peerPort: port, publicAddress: '127.0.0.1' } });
    const { device } = await a.host.peers!.status();
    const said: ControlMessage[] = [];
    const link = new PeerLink(dialTcp('127.0.0.1', port, device.key, crypto.keyPair()) as unknown as SwarmConnection, () => undefined);
    link.onMessage((m) => said.push(m));
    await until(() => said.some((m) => m.type === 'hello'), 10_000, 'Ada’s device’s hello');
    const hello = { type: 'hello', workspace: 'ff'.repeat(16), forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL } as ControlMessage;
    for (let i = 0; i < 20_000; i++) link.send(hello);
    await until(() => link.closed, 10_000, 'the stranger let go of');
    expect(said.filter((m) => m.type === 'bye')).toHaveLength(1);
  });

  // The audit of 2026-12: a want saying it holds nothing was answered with every record, each time it was sent.
  it('answers a device asking for records again and again a few times at once, then the rest together, once', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    const ws = (await node.identity.workspace())!.id;
    const sent: ControlMessage[] = [];
    const link = { key: 'b'.repeat(64), accepted: true, closed: false, said: Promise.resolve(), hello: { workspace: ws }, send: (m: ControlMessage) => sent.push(m), queue: (fn: () => Promise<void>) => void fn() };
    const message = (m: ControlMessage) => (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, m);
    const records = () => sent.filter((m) => m.type === 'records').length;
    await Promise.all(Array.from({ length: 50 }, () => message({ type: 'want', have: [] })));
    expect(records()).toBe(8);
    expect((sent.find((m) => m.type === 'records') as { records: unknown[] }).records.length).toBeGreaterThan(0);
    // What it asked meanwhile, answered once, in a moment.
    await until(() => records() === 9, 5000, 'the rest answered');
    await new Promise((r) => setTimeout(r, 1500));
    expect(records()).toBe(9);
  });
});

describe('finding each other, and what it costs (0050)', () => {
  /** DHT bootstrap servers that answer nothing: no internet, as far as the DHT goes. */
  const nowhere = [{ host: '127.0.0.1', port: 9 }];

  it('find each other on the local network with no DHT to reach: join, and sync', async () => {
    const dirA = repo();
    const a = await start(dirA, { bootstrap: nowhere });
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-lan-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: nowhere as never, timeoutMs: 20_000 * SLOW });
    expect(file(dirB)).toBe(NOTES);
    const b = await start(dirB, { bootstrap: nowhere });
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.online) && (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'both online');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) });
    await until(() => { try { return readFileSync(join(dirB, 'from-ada.md'), 'utf8') === '# From Ada\n'; } catch { return false; } }, 15_000, 'Ada’s file on Bo’s device');
  });

  it('let go of the local network and the TCP listener in the background, and find each other there again once back (0360)', async () => {
    const dirA = repo();
    const a = await start(dirA, { bootstrap: nowhere });
    const invitation = await inviteFrom(a);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-lan-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation, name: 'bee', bootstrap: nowhere as never, timeoutMs: 20_000 * SLOW });
    const b = await start(dirB, { bootstrap: nowhere });
    const online = async (h: RunningHost) => (await h.host.peers!.status()).devices.some((d) => d.online);
    await until(async () => (await online(a)) && (await online(b)), 15_000, 'both online');
    const local = () => (b.host.peers!.node as unknown as { local: { tcp: unknown; lan: unknown } }).local;
    expect(local().tcp).not.toBeNull();
    expect(local().lan).not.toBeNull();

    // Away: its listener's share and its socket on the local network let go of, as its links are.
    await b.host.peers!.node.suspend();
    expect(local().tcp).toBeNull();
    expect(local().lan).toBeNull();
    await until(async () => !(await online(a)), 15_000, 'bee offline on Ada’s device');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });

    // Back: listening and said on the local network again, the only way the two can reach each other here; synced.
    await b.host.peers!.node.resume();
    expect(local().tcp).not.toBeNull();
    expect(local().lan).not.toBeNull();
    await until(async () => (await online(a)) && (await online(b)), 20_000, 'both online again');
    await until(() => existsSync(join(dirB, 'while-away.md')), 15_000, 'Ada’s work on Bo’s device');
  });

  it('carry no secret in a link: members announce its topic while it lets people in, and not after', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const l = decodeLink(link);
    const secret = git(dirA, 'config', 'kuraa.secret');
    expect(l.workspace.secret).toBeNull();
    expect(Buffer.from(link.slice('kuraa-invite:'.length), 'base64url').toString()).not.toContain(secret);
    const on = () => [...(a.host.peers!.node as unknown as { discoveries: Map<string, unknown> }).discoveries.keys()];
    expect(on()).toContain(l.topic);
    // The device joining gets the secret from the device that lets it in.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    await joinWorkspace({ dir: join(parent, 'notes'), invitation: link, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    expect(git(join(parent, 'notes'), 'config', 'kuraa.secret')).toBe(secret);
    await a.host.peers!.revokeLink(l.id);
    expect(on()).not.toContain(l.topic);
  });

  it('make the secret anew when a device is removed: the members get it, the removed device does not', async () => {
    const { a, b, dirA, dirB } = await pair();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC);
    await until(async () => (await c.host.peers!.status()).devices.filter((d) => d.online).length === 2, 15_000, 'cee online with both');
    const old = git(dirA, 'config', 'kuraa.secret');
    await a.host.peers!.removeDevice(c.host.peers!.node.myKey);
    const now = git(dirA, 'config', 'kuraa.secret');
    expect(now).not.toBe(old);
    await until(() => git(dirB, 'config', 'kuraa.secret') === now, 15_000, 'Bo’s device has the new secret');
    // Cee learned it was removed, and nothing of the new secret.
    await until(() => { try { return git(dirC, 'config', '--get-all', 'kuraa.removed').includes(c.host.peers!.node.myKey) || !existsSync(join(dirC, '.git', 'kuraa', 'peer.json')); } catch { return !existsSync(join(dirC, '.git', 'kuraa', 'peer.json')); } }, 15_000, 'cee told it was removed');
    expect(git(dirC, 'config', 'kuraa.secret')).toBe(old);
    expect(readFileSync(join(dirC, '.git', 'kuraa', 'records.json'), 'utf8')).not.toContain(now);
    // And Bo's device finds Ada's by the new secret's topics.
    const topics = (h: RunningHost) => [...(h.host.peers!.node as unknown as { discoveries: Map<string, { client: boolean }> }).discoveries].filter(([, t]) => t.client).map(([k]) => k).sort();
    await until(() => topics(b).join() === topics(a).join(), 5000, 'Bo’s device on the new topics');
    expect(topics(a)).toEqual(topicsFor(now).map((t) => t.toString('hex')).sort());
  });

  it('meet on the DHT under keys of the week only members work out, known by their device keys, and again under new ones with a new secret (0677)', async () => {
    const { a, b, dirA, dirB } = await pair({ net: { lan: false } }, { net: { lan: false } });
    const under = (h: RunningHost) => (swarmOf(h) as { keyPair: { publicKey: Buffer } }).keyPair.publicKey.toString('hex');
    const weekly = (h: RunningHost, secret: string) => weeklyKeyPair(secret, h.host.peers!.node.myKey, weekOf()).publicKey.toString('hex');
    const secret = git(dirA, 'config', 'kuraa.secret');
    expect(under(a)).toBe(weekly(a, secret));
    expect(under(b)).toBe(weekly(b, secret));
    expect(under(a)).not.toBe(a.host.peers!.node.myKey);
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === b.host.peers!.node.myKey && d.online), 20_000, 'Bo’s device online on Ada’s, by its device key');
    await a.host.peers!.node.newSecret();
    const now = git(dirA, 'config', 'kuraa.secret');
    await until(() => git(dirB, 'config', 'kuraa.secret') === now, 15_000, 'Bo’s device has the new secret');
    await until(() => under(a) === weekly(a, now) && under(b) === weekly(b, now), 15_000, 'both under the new secret’s keys of the week');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'after.md', content: '# After\n' }) });
    await until(() => existsSync(join(dirB, 'after.md')), 30_000, 'Ada’s file on Bo’s device, met again under the new keys');
  }, 90_000);

  it('fetch from a device only for commits this one lacks', async () => {
    const { a, b, dirA, dirB } = await pair();
    const count = (h: RunningHost) => {
      const node = h.host.peers!.node;
      const fetch = node.fetch.bind(node);
      const seen = { n: 0 };
      node.fetch = (remote: string) => {
        seen.n++;
        return fetch(remote);
      };
      return seen;
    };
    const fromA = count(a);
    const fromB = count(b);
    // Ada commits: Bo's device fetches it once; its branch moves, and it says so, but Ada's device has
    // that commit already, and fetches nothing.
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'one.md', content: '# One\n' }) });
    await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
    await new Promise((r) => setTimeout(r, 1000));
    expect(fromB.n).toBe(1);
    expect(fromA.n).toBe(0);
    // And it knows where Bo's branch is, as a fetch would have told it.
    expect(git(dirA, 'rev-parse', `refs/remotes/bee/main`)).toBe(head(dirB));
  });

  it('say which records they hold as a hash, and offer the members a relay', async () => {
    const { a, b } = await pair();
    const link = b.host.peers!.node.links.get(a.host.peers!.node.myKey)!;
    expect(link.hello).not.toHaveProperty('records');
    expect(link.hello!.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(link.hello!.relay).toBe(a.host.peers!.node.relayOffered);
    expect(link.hello!.relay).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('weekly topics', () => {
  it('change each week, and two devices a little apart in time share one', () => {
    const secret = 'ab'.repeat(32);
    const week = 7 * 24 * 3600_000;
    const t = 100 * week + 1000;
    const [now, last] = topicsFor(secret, t).map((b) => b.toString('hex'));
    expect(topicsFor(secret, t + week)[1]!.toString('hex')).toBe(now);
    expect(last).not.toBe(now);
    // A device whose clock is a day behind, across a week's start, still shares one.
    const behind = topicsFor(secret, t - 2000).map((b) => b.toString('hex'));
    expect(behind.some((x) => x === now || x === last)).toBe(true);
  });
});

describe('another version of kuraa', () => {
  it('say when a device runs a newer or older kuraa, and do not sync with it until one is updated', async () => {
    const { a, b } = await pair();
    const { versionNews } = await import('../src/peers/versions.js');
    const newer: string[] = [];
    const heard = () => newer.push('newer');
    versionNews.on('newer', heard);
    try {
      // Bo's device as a later kuraa: what it says is of a protocol Ada's does not know, and it no longer speaks hers
      // (one that still did, said by minProtocol, would sync with it: 0121).
      const bNode = b.host.peers!.node as unknown as { helloFor(l: unknown): Promise<object>; links: Map<string, { close(): void }>; dial(key: string): void };
      const helloFor = bNode.helloFor.bind(bNode);
      bNode.helloFor = async (l) => ({ ...(await helloFor(l)), protocol: 99, minProtocol: 99 });
      const ada = a.host.peers!.node.myKey;
      bNode.links.get(ada)!.close();
      bNode.dial(ada);
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'bee' && d.kuraa === 'newer'), 15_000, 'Ada’s device: bee runs a newer kuraa');
      expect(newer.length).toBeGreaterThan(0);
      const bee = (await a.host.peers!.status()).devices.find((d) => d.name === 'bee')!;
      expect(bee.online).toBe(false);
    } finally {
      versionNews.off('newer', heard);
    }
  });
});

describe('reaching each other however the networks are (0053)', () => {
  /** Join a workspace from an invite link, into a new folder. */
  async function joinInto(invitation: string, name: string, o: { bootstrap?: unknown[]; lan?: boolean } = {}): Promise<string> {
    const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${name}-`));
    dirs.push(parent);
    const dir = join(parent, 'notes');
    await joinWorkspace({ dir, invitation, name, bootstrap: (o.bootstrap ?? testnet.bootstrap) as never, timeoutMs: 20_000 * SLOW, lan: o.lan });
    git(dir, 'config', 'user.name', name);
    git(dir, 'config', 'user.email', `${name}@example.org`);
    return dir;
  }
  const deviceKey = (dir: string) => (JSON.parse(readFileSync(join(dir, '.git', 'kuraa', 'device.json'), 'utf8')) as { publicKey: string }).publicKey;
  const close = async (h: RunningHost) => {
    await h.close();
    hosts.splice(hosts.indexOf(h), 1);
  };

  it('say when this computer cannot reach the DHT at all (UDP blocked, or no network)', async () => {
    const a = await start(repo(), { bootstrap: [{ host: '127.0.0.1', port: 9 }], net: { lan: false } });
    await until(async () => (await a.host.peers!.status()).network.kind === 'unreachable', 30_000, 'unreachable');
  });

  it('go through a device both reach, when they cannot reach each other: end to end, and git and rooms over it', async () => {
    const blocked = new Set<string>();
    const dirA = repo();
    const a = await start(dirA, { net: { computer: 'a', direct: (k) => !blocked.has(k), tunnelAfterMs: 300 } });
    const dirB = await joinInto(await inviteFrom(a), 'bee');
    const b = await start(dirB, { net: { computer: 'b' } });
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'bee online');
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    const dirC = await joinInto(await b.host.peers!.inviteLink({ hours: 1, once: true }), 'cee');
    // Ada's and Cee's computers cannot reach each other (two hard networks, say): only Bee's reaches both.
    blocked.add(deviceKey(dirC));
    const c = await start(dirC, { net: { computer: 'c', direct: (k) => k !== a.host.peers!.node.myKey, tunnelAfterMs: 300 } });
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'cee' && d.via === 'tunnel'), 20_000, 'Cee reached through Bee');
    expect((await c.host.peers!.status()).devices.find((d) => d.name === 'disruptive-practice' || d.key === a.host.peers!.node.myKey)?.via).toBe('tunnel');
    // Work done on Cee's device comes straight to Ada's, over the tunnel.
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-cee.md', content: '# From Cee\n' }) });
    await until(() => existsSync(join(dirA, 'from-cee.md')), 15_000, 'Cee’s file on Ada’s device');
    // Bee passed on only what it could not read: it has no link to either end of the tunnel's own.
    expect(b.host.peers!.node.links.get(c.host.peers!.node.myKey)?.accepted).toBe(true);
  });

  it('connect a second shared workspace over the link of the first, between the same two computers', async () => {
    const blocked = new Set<string>();
    const dirA1 = repo();
    const dirA2 = repo();
    const a1 = await start(dirA1, { net: { computer: 'x' } });
    const a2 = await start(dirA2, { net: { computer: 'x', direct: (k) => !blocked.has(k) } });
    const dirB1 = await joinInto(await inviteFrom(a1), 'one');
    const dirB2 = await joinInto(await inviteFrom(a2), 'two');
    const b1 = await start(dirB1, { net: { computer: 'y' } });
    await until(async () => (await b1.host.peers!.status()).devices.some((d) => d.online), 15_000, 'the first workspace connected');
    // The second workspace's devices cannot find each other by themselves: through the first's link, they do.
    blocked.add(deviceKey(dirB2));
    const b2 = await start(dirB2, { net: { computer: 'y', direct: (k) => k !== a2.host.peers!.node.myKey } });
    await until(async () => (await b2.host.peers!.status()).devices.some((d) => d.online && d.via === 'tunnel'), 20_000, 'the second workspace connected over the first');
    await api(b2, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'two.md', content: '# Two\n' }) });
    await until(() => existsSync(join(dirA2, 'two.md')), 15_000, 'the second workspace syncs');
  });

  it('join and sync with a server over TCP, by the invite link’s hints, with no DHT and no local network', async () => {
    const nowhere = [{ host: '127.0.0.1', port: 9 }];
    const free = await new Promise<number>((resolve) => {
      const srv = createServer().listen(0, () => {
        const { port } = srv.address() as { port: number };
        srv.close(() => resolve(port));
      });
    });
    const dirS = repo();
    const s = await start(dirS, { net: { peerPort: free, publicAddress: '127.0.0.1', dhtPort: 49999 } });
    const link = await s.host.peers!.inviteLink({ hours: 1, once: false });
    expect(decodeLink(link).hints?.tcp).toEqual([`${s.host.peers!.node.myKey}@127.0.0.1:${free}`]);
    // A device on a network the DHT cannot cross (UDP blocked), and alone on its local network.
    const dirD = await joinInto(link, 'desk', { bootstrap: nowhere, lan: false });
    expect(file(dirD)).toBe(NOTES);
    // Its host goes on by the server's address, which the server told it.
    const d = await start(dirD, { bootstrap: nowhere, net: { lan: false } });
    await until(async () => (await d.host.peers!.status()).devices.some((x) => x.online && x.via === 'tcp'), 20_000, 'the server reached over TCP');
    // What the server tells its members: where it takes TCP, and its DHT node to start from.
    const hello = d.host.peers!.node.links.get(s.host.peers!.node.myKey)!.hello!;
    expect(hello.tcp).toEqual([`127.0.0.1:${free}`]);
    expect(hello.dht).toBe('127.0.0.1:49999');
    await api(s, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-server.md', content: '# Hi\n' }) });
    await until(() => existsSync(join(dirD, 'from-server.md')), 15_000, 'the server’s file on the desk');
    // When it last saw the server is kept.
    await close(s);
    await until(async () => (await d.host.peers!.status()).devices.every((x) => !x.online && x.lastSeen !== null), 20_000, 'the server gone, and when it was last seen');
  });
});

describe('the policy settled in the workspace’s base (0504)', () => {
  it('made by the owner’s device; a device let in writes to it, both work the policy out from one order, and a change settles', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await start(repo(), { person: ada });
    const idA = a.host.peers!.node.identity;
    await until(async () => !!(await idA.baseRecord()), 15_000, 'the base made on Ada’s device');
    const base = (await idA.baseRecord())!.subject;
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    const idB = b.host.peers!.node.identity;
    const bKey = b.host.peers!.node.myKey;
    // Bo's device opens the same base, names its log there, and once its join is in the order, writes to it.
    await until(async () => (await idB.baseOrder())?.base === base, 15_000, 'Bo’s device reads the base');
    const writes = (o: Awaited<ReturnType<typeof idA.baseOrder>>) => !!o?.records.some((r) => r.kind === 'signs' && r.by === bKey && r.writer);
    await until(async () => writes(await idA.baseOrder()) && writes(await idB.baseOrder()), 15_000, 'Bo’s device’s log named in the order');
    await until(async () => !!(await idB.baseOrder())?.records.some((r) => r.kind === 'policy' && r.op?.t === 'join'), 15_000, 'Bo’s join in the order');
    // Ada's change reaches Bo's device in the order, and settles.
    await a.host.peers!.setRole(bo.id, 'admin');
    const role = async (h: RunningHost, id: string) => (await h.host.peers!.people()).people.find((p) => p.id === id)?.role ?? null;
    await until(async () => (await role(b, bo.id)) === 'admin', 15_000, 'Bo an admin on his device');
    await until(async () => {
      const [x, y] = [await idA.baseOrder(), await idB.baseOrder()];
      return !!x && !!y && x.settled === x.records.length && y.settled === y.records.length && x.records.map((r) => r.sig).join() === y.records.map((r) => r.sig).join();
    }, 20_000, 'one order on both, all of it settled');
  });

  it('begun again by the owner, from Settings: a new base carrying the order on, the other device following it; not by another', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await start(repo(), { person: ada });
    const idA = a.host.peers!.node.identity;
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    const idB = b.host.peers!.node.identity;
    const bKey = b.host.peers!.node.myKey;
    const writes = (o: Awaited<ReturnType<typeof idA.baseOrder>>) => !!o?.records.some((r) => r.kind === 'signs' && r.by === bKey && r.writer);
    await until(async () => writes(await idA.baseOrder()) && writes(await idB.baseOrder()), 15_000, 'Bo’s device’s log named in the order');
    const before = (await idA.baseRecord())!.subject;
    const joined = (await idA.baseOrder())!.records.find((r) => r.kind === 'policy' && r.op?.t === 'join')!.sig;
    // Bo is no owner: refused.
    expect((await api(b, '/api/peers/settle-again', { method: 'POST' })).status).toBe(403);
    expect((await api(a, '/api/peers/settle-again', { method: 'POST' })).status).toBe(200);
    const after = (await idA.baseRecord())!;
    expect(after.subject).not.toBe(before);
    expect(after.previous).toBe(before);
    // Bo's device follows it: the same new base, the old order carried over, its log named there too, all settled.
    await until(async () => {
      const [x, y] = [await idA.baseOrder(), await idB.baseOrder()];
      if (!x || !y || x.base !== after.subject || y.base !== after.subject) return false;
      const bNamed = y.records.some((r) => r.kind === 'signs' && r.by === bKey && r.writer && r.sig !== joined);
      return bNamed && x.settled === x.records.length && x.records.some((r) => r.sig === joined) && y.records.some((r) => r.sig === joined);
    }, 20_000, 'Bo’s device in the new base, the order carried on');
    // A change made since settles there, on both.
    await a.host.peers!.setRole(bo.id, 'admin');
    const role = async (h: RunningHost, id: string) => (await h.host.peers!.people()).people.find((p) => p.id === id)?.role ?? null;
    await until(async () => (await role(b, bo.id)) === 'admin', 15_000, 'Bo an admin on his device');
    expect((await a.host.peers!.status()).settling).toMatchObject({ stopped: false });
  });

  it('says which secret counts by its order, not by clocks: one made after a removal counts, though a clock ahead dated another later (0517)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const cy = await createPerson('Cy', join(people, 'cy', 'person.json'));
    const a = await start(repo(), { person: ada });
    const idA = a.host.peers!.node.identity;
    const joined = async (name: string, person: Person) => {
      const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${name}-`));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      signingKeys.set(dir, crypto.keyPair());
      await joinWorkspace({ dir, invitation: await inviteFrom(a), name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person, signing: signingKeys.get(dir) });
      return { h: await start(dir, { person }), dir };
    };
    const { h: b } = await joined('bee', bo);
    const { h: c, dir: dirC } = await joined('cee', cy);
    const idB = b.host.peers!.node.identity;
    const [bKey, cKey] = [b.host.peers!.node.myKey, c.host.peers!.node.myKey];
    const writes = (o: Awaited<ReturnType<typeof idA.baseOrder>>, key: string) => !!o?.records.some((r) => r.kind === 'signs' && r.by === key && r.writer);
    await until(async () => writes(await idA.baseOrder(), bKey) && writes(await idA.baseOrder(), cKey) && writes(await idB.baseOrder(), cKey), 20_000, 'Bo’s and Cy’s devices writing in the base');
    const secretOf = async (id: Identity) => (await id.workspace())!.secret;
    // Bo's device's clock runs an hour ahead: the secret it makes is dated then (the others wait for a record so dated).
    idB.clock = () => Date.now() + 3600_000;
    await b.host.peers!.node.newSecret();
    const ahead = (await idB.records()).find((r) => r.kind === 'secret' && r.by === bKey)!;
    expect(await secretOf(idB)).toBe(ahead.subject);
    await until(async () => !!(await idA.baseOrder())?.records.some((r) => r.kind === 'rekey' && r.by === bKey), 15_000, 'Bo’s mark in the order on Ada’s device');
    // Ada takes Cy out, and makes the secret anew, dated now: before Bo's.
    await a.host.peers!.removePerson(cy.id);
    const made = await secretOf(idA);
    const madeAt = (await idA.records()).find((r) => r.kind === 'secret' && r.subject === made)!.at;
    expect(madeAt).toBeLessThan(ahead.at);
    await until(async () => (await secretOf(idB)) === made, 15_000, 'Bo’s device on the secret made after the removal');
    // An hour on, Ada's device takes Bo's secret too: the later by the clocks, it is before Ada's in the order, and counts not.
    idA.clock = () => Date.now() + 3600_000;
    await idA.takeRecords(await idB.records());
    expect((await idA.records()).some((r) => r.sig === ahead.sig)).toBe(true);
    expect(await secretOf(idA)).toBe(made);
    expect(await secretOf(idB)).toBe(made);
    // Cy's device, out, never had it.
    expect(readFileSync(join(dirC, '.git', 'kuraa', 'records.json'), 'utf8')).not.toContain(made);
  }, 120_000);
});
