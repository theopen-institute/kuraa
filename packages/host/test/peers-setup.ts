// What the peers' tests share (peers*.test.ts): a local DHT for each file, its devices and hosts made and closed,
// and the helpers that start, pair and join them. Imported, it sets up the file's hooks.
import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { rmarkdown } from '@kuraa-writer/format-rmarkdown';
import { type FormatType } from '@kuraa-writer/kernel';
import { searchFeature } from '@kuraa-writer/search';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { sign, signRecord, signsMessage, vouchMessage } from '../src/peers/records.js';
import { createPerson, identityKeyOf, PersonKeys, type Person } from '../src/peers/person.js';
import { joinWorkspace as joinWorkspaceAs, startHost, type RunningHost } from './kuraa-host.js';
import { type PeerOptions } from '../src/peers/peers.js';
import type { RunOptions } from '../src/runner.js';
import type { HostTimings } from '../src/host.js';
import type { PeerNode } from '../src/peers/node.js';
import type { HostFeature } from '@kuraa-writer/host-kit';
import { standardManifests } from '@kuraa-writer/features';

/** A 1×1 PNG: an image to add (0109). */
export const PIXEL = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d5e5a90000000049454e44ae426082', 'hex');
export const NOTES = '---\ntitle: Field notes\n---\n\n# Day one\n\nThe tide was out.\n\nWe counted crabs.\n\n# Day two\n\nIt rained.\n';
/** An R Markdown document with a chunk of code (`{echo count}`): what a device runs for another is a chunk its type can run (0368). */
export const counts = (code: string) => `# Counts\n\n\`\`\`{echo count}\n${code}\n\`\`\`\n`;
export const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
export const ADA = { name: 'Ada', email: 'ada@example.org', color: '#d33' };
export const BO = { name: 'Bo', email: 'bo@example.org', color: '#33d' };
export const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

export let testnet: Testnet;
export const dirs: string[] = [];
export const hosts: RunningHost[] = [];
export const clients: HeadlessClient[] = [];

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
export const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

export async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

export function repo(): string {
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
export const signingKeys = new Map<string, { publicKey: Buffer; secretKey: Buffer }>();
export const signingKeyFor = (dir: string) => {
  if (!signingKeys.has(dir)) signingKeys.set(dir, crypto.keyPair());
  return signingKeys.get(dir)!;
};

/**
 * Each device's person, made the first time it is asked for, as the app makes
 * one for whoever runs it: a device is in a workspace only as someone (0072).
 */
export const people = new Map<string, Person>();
export const NAMES = new Map([['bee', 'Bo'], ['cee', 'Cy'], ['dee', 'Dee']]);
/**
 * Where a device's files beside its person's are kept (its box key, 0702), one folder a device, kept across its
 * restarts: as a computer keeps them, so each device has its statement and counts after a fresh start (0712).
 */
const deviceHomes = new Map<string, string>();
export function deviceFileFor(dir: string): string {
  let home = deviceHomes.get(dir);
  if (!home) {
    home = mkdtempSync(join(tmpdir(), 'kuraa-peer-device-'));
    dirs.push(home);
    deviceHomes.set(dir, home);
  }
  return join(home, 'person.json');
}
/** A device's keys (PersonKeys, 0719): beside its file (deviceFileFor). */
export const deviceKeysFor = (dir: string) => new PersonKeys(deviceFileFor(dir));

export async function personFor(dir: string, name?: string): Promise<Person> {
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
export async function deviceOfSomeone(owner: RunningHost, name: string, o: { above?: string; below?: string } = {}): Promise<string> {
  let device = crypto.keyPair();
  const hexOf = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
  while ((o.above && hexOf(device) <= o.above) || (o.below && hexOf(device) >= o.below)) device = crypto.keyPair();
  const person = await personFor(`device:${hexOf(device)}`, name);
  const key = crypto.keyPair();
  const ws = (await owner.host.peers!.node.identity.workspace())!.id;
  // As a device (0702: its box key named), as every device's vouch is now.
  const box = 'cd'.repeat(32);
  const m = vouchMessage(hexOf(key), person.id, name, false, box);
  await owner.host.peers!.node.identity.takeRecords([
    ...person.events.map((e) => signRecord({ kind: 'key-event', workspace: ws, subject: person.id, event: e }, device)),
    signRecord({ kind: 'signs', workspace: ws, subject: hexOf(key), proof: sign(signsMessage(hexOf(device)), key, 'device'), name }, device),
    signRecord({ kind: 'vouch', workspace: ws, subject: hexOf(key), person: person.id, personKey: hexOf(person), name, proof: sign(m, identityKeyOf(person), 'identity'), keyProof: sign(m, key, 'device'), box }, device),
  ]);
  await owner.host.peers!.setRole(person.id, 'member');
  return hexOf(device);
}

/** Join as the device's person, with its signing key (each made on first use). */
export async function joinWorkspace(o: Omit<Parameters<typeof joinWorkspaceAs>[0], 'keys'> & { keys?: PersonKeys }) {
  const person = o.person ?? (await personFor(o.dir, NAMES.get(o.name ?? '') ?? o.name));
  return joinWorkspaceAs({ ...o, person, signing: o.signing ?? signingKeyFor(o.dir), keys: o.keys ?? deviceKeysFor(o.dir) });
}

type Net = Pick<PeerOptions, 'direct' | 'computer' | 'tunnelAfterMs' | 'lan' | 'peerPort' | 'publicAddress' | 'dhtPort' | 'spacesSealedOnly' | 'unsealed' | 'currentContent'>;

export async function start(dir: string, extra: { types?: FormatType[]; person?: Person; invites?: object; run?: RunOptions; node?: PeerNode; dialMs?: number; lookupsMs?: number[]; bootstrap?: unknown[]; net?: Net; timings?: Partial<HostTimings>; features?: HostFeature[]; manifests?: readonly unknown[] } = {}): Promise<RunningHost> {
  const { person, node, dialMs, lookupsMs, bootstrap, net, timings, ...rest } = extra;
  const h = await startHost({ manifests: standardManifests, features: [searchFeature], ...rest, dir, keys: deviceKeysFor(dir), timings: { ...FAST, ...timings }, peers: { bootstrap: (bootstrap ?? testnet.bootstrap) as never, signing: signingKeyFor(dir), person: person ?? (await personFor(dir)), node, dialMs, lookupsMs, ...net }, log: process.env.PEER_LOG ? (m) => console.log(`[${dir.slice(-6)}] ${m}`) : undefined });
  hosts.push(h);
  return h;
}

/** A host's device's swarm: none while it looks for no one (out of its workspace, 0138). */
export const swarmOf = (h: RunningHost) => (h.host.peers!.node as unknown as { swarm: unknown }).swarm;

/** An invite link for one person, made on a host's device. */
export const inviteFrom = (h: RunningHost) => h.host.peers!.inviteLink({ hours: 24, once: true });

/** Two paired devices: Ada's (the first) and Bo's (joined by an invite link). */
export async function pair(first: Parameters<typeof start>[1] = {}, second: Parameters<typeof start>[1] = {}): Promise<{ a: RunningHost; b: RunningHost; dirA: string; dirB: string }> {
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

export const api = (h: RunningHost, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

/** The room each client was given. */
export const roomOf = new WeakMap<HeadlessClient, string>();

export async function connect(h: RunningHost, user = ADA, path = 'notes.md'): Promise<HeadlessClient> {
  const { room } = (await (await api(h, `/api/rooms?path=${encodeURIComponent(path)}`)).json()) as { room: string };
  const schema = path.endsWith('.Rmd') ? rmarkdown.schema : pandocMarkdown.schema;
  const c = connectHeadless({ url: h.url.replace(/^http/, 'ws') + '/collab', room, token: h.token, user, schema });
  clients.push(c);
  roomOf.set(c, room);
  await c.ready;
  return c;
}

/** A room replaced by another device's session of it (0077): followed, as the app does (Editor.vue, on reseeded). */
export async function follow(c: HeadlessClient, h: RunningHost, user: typeof ADA): Promise<HeadlessClient> {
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
export async function together(...people: { c: HeadlessClient; h: RunningHost; user: typeof ADA }[]): Promise<HeadlessClient[]> {
  await until(async () => {
    for (const p of people) p.c = await follow(p.c, p.h, p.user);
    const rooms = people.map((p) => p.h.host.liveRooms()[0]);
    return rooms.every((r) => r && r.session === rooms[0]!.session) && people.every((p, i) => roomOf.get(p.c) === rooms[i]!.name);
  }, 20_000, 'one session on both devices');
  return people.map((p) => p.c);
}

export function insertAt(doc: PMNode, anchor: string, text: string): PMNode {
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isTextblock && node.textContent.includes(anchor)) pos = p + 1 + node.textContent.indexOf(anchor);
    return pos < 0;
  });
  return new Transform(doc).insert(pos, pandocMarkdown.schema.text(text)).doc;
}

export const head = (dir: string) => git(dir, 'rev-parse', 'HEAD');
/** The file as it is now; none while git replaces it (it takes a file away before writing the new one). */
export const file = (dir: string) => {
  try {
    return readFileSync(join(dir, 'notes.md'), 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw e;
  }
};
