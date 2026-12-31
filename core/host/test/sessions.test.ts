// One session per room, one leader per session (0077): devices of one
// workspace, on a local DHT, with people (headless clients) editing one
// document. Whatever happens (a device leaves and comes back, a commit or an
// outside edit arrives at a device that does not lead the room, the leader
// goes, the network splits and heals), each edit ends up once, in every room
// and every file, and every device ends in one session.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { createPerson, type Person } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { joinWorkspace as joinWorkspaceAs, startHost, type RunningHost } from './kuraa-host.js';
import type { HostTimings } from '../src/host.js';
import { first } from '../src/peers/leadership.js';
import { marksFeature } from '@kuraa-writer/feature-example';
import { manifestOf } from './manifest-of.js';

const NOTES = '---\ntitle: Field notes\n---\n\n# Day one\n\nThe tide was out.\n\nWe counted crabs.\n\nThe wind rose.\n\n# Day two\n\nIt rained.\n\nClouds came.\n\nNight fell.\n';
const FAST: Partial<HostTimings> = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 120_000, rejoinMs: 600 };
const ADA = { name: 'Ada', email: 'ada@example.org', color: '#d33' };
const BO = { name: 'Bo', email: 'bo@example.org', color: '#33d' };
const CY = { name: 'Cy', email: 'cy@example.org', color: '#3d3' };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const log = (dir: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${/session-(bee|cee)/.exec(dir)?.[1] ?? 'ada'} ${Date.now() % 100_000}] ${m}`) : undefined);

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
  // Everything taken off the lists before anything is waited for: a close that outlasts the hook's limit goes on while
  // vitest tries the test again, and took the next try's folders off `dirs` then and removed them under it (seed 77 on
  // CI: "No identity key was made, as its recovery key could not be saved"). The hosts closed together, so one that hangs holds
  // up none of the others.
  const cs = clients.splice(0);
  const hs = hosts.splice(0);
  const ds = dirs.splice(0);
  allDevices.splice(0);
  for (const c of cs) c.destroy();
  await Promise.all(hs.map((h) => h.close().catch(() => undefined)));
  for (const d of ds) rmSync(d, { recursive: true, force: true });
});

/** How much longer to wait on a slow computer (KURAA_TEST_SLOW=2: twice as long). */
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

async function until(cond: () => boolean | Promise<boolean>, ms = 20_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-session-a-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

const signing = new Map<string, { publicKey: Buffer; secretKey: Buffer }>();
const signingFor = (dir: string) => {
  if (!signing.has(dir)) signing.set(dir, crypto.keyPair());
  return signing.get(dir)!;
};
const people = new Map<string, Person>();
/** Where a device keeps its box key (0702), one folder a device across restarts: so it has its statement after a fresh start (0712). */
const deviceHomes = new Map<string, string>();
function deviceFile(dir: string): string {
  let home = deviceHomes.get(dir);
  if (!home) {
    home = mkdtempSync(join(tmpdir(), 'kuraa-session-device-'));
    dirs.push(home);
    deviceHomes.set(dir, home);
  }
  return join(home, 'person.json');
}

async function personFor(dir: string, name = 'Ada'): Promise<Person> {
  let p = people.get(dir);
  if (!p) {
    const home = mkdtempSync(join(tmpdir(), 'kuraa-session-person-'));
    dirs.push(home);
    p = await createPerson(name, join(home, 'person.json'));
    people.set(dir, p);
  }
  return p;
}

/**
 * The network between devices, for tests: links between two devices can be
 * cut (closed, and no new one let through) and mended.
 */
class Net {
  private readonly cut_ = new Set<string>();
  readonly devices: Device[] = [];
  private pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  reaches = (me: () => string) => (k: string) => !this.cut_.has(this.pair(me(), k));
  /** The link between two devices alone cut (each still linked to the others). */
  cut(a: Device, b: Device): void {
    this.cut_.add(this.pair(a.key, b.key));
    a.node.links.get(b.key)?.close();
    b.node.links.get(a.key)?.close();
  }
  split(side: Device[]): void {
    const other = this.devices.filter((d) => !side.includes(d));
    for (const a of side) {
      for (const b of other) {
        this.cut_.add(this.pair(a.key, b.key));
        a.node.links.get(b.key)?.close();
        b.node.links.get(a.key)?.close();
      }
    }
  }
  /** The link between two devices alone mended (the others' cuts kept). */
  mend(a: Device, b: Device): void {
    this.cut_.delete(this.pair(a.key, b.key));
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const n = x.node as unknown as { unban(k: string): void; dial(k: string): void; transport: { dialling: Map<string, NodeJS.Timeout> } };
      n.unban(y.key);
      clearTimeout(n.transport.dialling.get(y.key));
      n.transport.dialling.delete(y.key);
      if (x.key < y.key) n.dial(y.key);
    }
  }
  heal(): void {
    this.cut_.clear();
    for (const a of this.devices) {
      for (const b of this.devices) {
        if (a === b || a.node.links.get(b.key)?.accepted) continue;
        const n = a.node as unknown as { unban(k: string): void; dial(k: string): void; transport: { dialling: Map<string, NodeJS.Timeout> } };
        n.unban(b.key);
        clearTimeout(n.transport.dialling.get(b.key));
        n.transport.dialling.delete(b.key);
        if (a.key < b.key) n.dial(b.key);
      }
    }
  }
  connected(): boolean {
    return this.devices.every((a) => this.devices.every((b) => a === b || !!a.node.links.get(b.key)?.accepted));
  }
}

interface Device {
  host: RunningHost;
  dir: string;
  key: string;
  node: NonNullable<RunningHost['host']['peers']>['node'];
}

const device = (h: RunningHost, dir: string): Device => ({ host: h, dir, key: h.host.peers!.node.myKey, node: h.host.peers!.node });

/** The example feature, whose marks on a document are each person's own, kept beside it as comments are (0082); on by default here. */
const MARKS = { features: [marksFeature], manifests: [manifestOf('marks', { may: ['workspace.delete', 'notify'], label: 'Marks (example)', uses: { 'kuraa.commit-line': '1.0' }, provides: { 'marks.notes': '1.0' }, onByDefault: true })] };

async function start(net: Net, dir: string, timings: Partial<HostTimings> = {}, more: Partial<typeof MARKS> = {}): Promise<Device> {
  let me = '';
  const h = await startHost({ dir, ...more, keys: new PersonKeys(deviceFile(dir)), timings: { ...FAST, ...timings }, peers: { bootstrap: testnet.bootstrap as never, signing: signingFor(dir), person: await personFor(dir), lookupsMs: [300, 600, 1000], direct: net.reaches(() => me), tunnelAfterMs: 600_000 }, log: log(dir) });
  hosts.push(h);
  me = h.host.peers!.node.myKey;
  const d = device(h, dir);
  net.devices.push(d);
  allDevices.push(d);
  return d;
}

/** Devices of one workspace: the first's, and others joined by invite links, all online. */
/** A key made to sort before almost any other (0246): tried until it begins with four zeros. */
function madeKey(): { publicKey: Buffer; secretKey: Buffer } {
  for (;;) {
    const k = crypto.keyPair();
    if (k.publicKey.toString('hex').startsWith('0000')) return k;
  }
}

/** Devices of one workspace (`made`: the one of them, past the first, whose key is made to sort first). */
async function workspace(n: number, timings: Partial<HostTimings> = {}, made?: number, more: Partial<typeof MARKS> = {}): Promise<{ net: Net; devices: Device[] }> {
  const net = new Net();
  const first = await start(net, repo(), timings, more);
  const names = ['bee', 'cee', 'dee'];
  for (let i = 1; i < n; i++) {
    const parent = mkdtempSync(join(tmpdir(), `kuraa-session-${names[i - 1]}-`));
    dirs.push(parent);
    const dir = join(parent, 'notes');
    const invitation = await first.host.host.peers!.inviteLink({ hours: 1, once: true });
    await joinWorkspaceAs({ dir, invitation, name: names[i - 1], bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: await personFor(dir, names[i - 1]), keys: new PersonKeys(deviceFile(dir)), signing: signingFor(dir), ...(i === made ? { deviceKey: madeKey() } : {}) });
    git(dir, 'config', 'user.name', names[i - 1]!);
    git(dir, 'config', 'user.email', `${names[i - 1]}@example.org`);
    await start(net, dir, timings, more);
  }
  await until(() => net.connected(), 30_000, 'every device connected to every other');
  return { net, devices: net.devices };
}

const api = (h: RunningHost, path: string) => fetch(h.url + path, { headers: { authorization: `Bearer ${h.token}` } });

/** Someone in the document on a device, as the app is: moved to the room that replaced theirs (reseeded), with what they had not sent. */
class Someone {
  c!: HeadlessClient;
  constructor(readonly d: Device, readonly user = ADA) {}
  async open(): Promise<this> {
    await heard(this.d);
    const { room } =(await (await api(this.d.host, '/api/rooms?path=notes.md')).json()) as { room: string };
    this.c = connectHeadless({ url: this.d.host.url.replace(/^http/, 'ws') + '/collab', room, token: this.d.host.token, user: this.user, schema: pandocMarkdown.schema });
    clients.push(this.c);
    await this.c.ready;
    return this;
  }
  /** Follow a room replaced (as the app does: carried edits are not tested here; nothing is left unsent when it moves). */
  async follow(): Promise<void> {
    if (!this.c.messages.some((m) => m.type === 'reseeded')) return;
    this.c.destroy();
    await this.open();
  }
  text(): string {
    return pandocMarkdown.serialize(this.c.read());
  }
  type(anchor: string, text: string): void {
    this.c.write(insertAt(this.c.read(), anchor, text));
  }
  leave(): void {
    this.c.destroy();
  }
}
const person = (d: Device, user = ADA) => new Someone(d, user).open();

/** Every device of the tests so far in this one: whose sessions a device opening the document waits to have heard of. */
const allDevices: Device[] = [];

/**
 * A device has heard what each device linked to it says of its session of the document (a while, at most): as when
 * people open it one after another. Opened before, on a busy computer, it starts a session of its own, the two meet,
 * and the one kept (the lower id) need not be the first opened's, so tests that say who leads could not.
 */
async function heard(d: Device): Promise<void> {
  const end = Date.now() + 10_000 * SLOW;
  const rooms = d.host.host.peers!.rooms as unknown as { remote: Map<string, Map<string, { session: string }>> };
  const told = () =>
    allDevices.every((o) => {
      const r = o.host.host.liveRooms()[0];
      if (o === d || !r?.session || !d.node.links.get(o.key)?.accepted || d.node.links.get(o.key)?.closed) return true;
      return rooms.remote.get(o.key)?.get(r.key)?.session === r.session;
    });
  while (!told() && Date.now() < end) await sleep(50);
}

function insertAt(doc: PMNode, anchor: string, text: string): PMNode {
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isTextblock && node.textContent.includes(anchor)) pos = p + 1 + node.textContent.indexOf(anchor);
    return pos < 0;
  });
  if (pos < 0) throw new Error(`anchor not found: ${anchor}`);
  return new Transform(doc).insert(pos, pandocMarkdown.schema.text(text)).doc;
}

/** The file as it is: git takes it away before writing the new one, so where it is not there that moment, read again (up to half a second). */
const file = (d: Device) => {
  for (let i = 0; ; i++) {
    try {
      return readFileSync(join(d.dir, 'notes.md'), 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' || i >= 50) throw e;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  }
};
const head = (d: Device) => git(d.dir, 'rev-parse', 'HEAD');
const clean = (d: Device) => git(d.dir, 'status', '--porcelain') === '';
const session = (d: Device) => d.host.host.liveRooms()[0]?.session ?? null;
const roomText = (d: Device) => {
  const r = d.host.host.liveRooms()[0];
  return r ? d.host.host.roomText(r.name) ?? null : null;
};
const count = (text: string, s: string) => text.split(s).length - 1;

/**
 * All settled: every device in one session (those with the room open), every
 * room's text the same and the file's, committed, on one commit everywhere.
 */
async function settled(devices: Device[], ps: Someone[], ms = 30_000): Promise<void> {
  await until(async () => {
    for (const p of ps) await p.follow();
    const live = devices.filter((d) => d.host.host.liveRooms().length);
    const sessions = new Set(live.map(session));
    if (sessions.size !== 1) return false;
    const texts = new Set([...live.map(roomText), ...ps.map((p) => p.text())]);
    if (texts.size !== 1) return false;
    const [text] = [...texts];
    return devices.every((d) => file(d) === text && clean(d) && head(d) === head(devices[0]!));
  }, ms, 'one session, the same text in every room and file, committed, on one commit').catch((e: Error) => {
    report(devices, ps);
    throw e;
  });
}

/** How each device and person stands, said when a wait times out: what failed now and then on CI can be told only so. */
function report(devices: Device[], ps: Someone[]): void {
  for (const d of devices) console.log(`DEVICE ${d.key.slice(0, 6)} session=${session(d)} rooms=${d.host.host.liveRooms().length} head=${head(d).slice(0, 7)} clean=${clean(d)}\nFILE:\n${file(d)}\nROOM:\n${roomText(d)}`);
  for (const p of ps) console.log(`PERSON on ${p.d.key.slice(0, 6)}${p.c.messages.some((m) => m.type === 'reseeded') ? ' (their room replaced: reseeded)' : ''}:\n${p.text()}`);
}

/** The two devices of a pair, by key: the leader (lower) and the other. */
const byKey = (a: Device, b: Device) => (a.key < b.key ? [a, b] : [b, a]) as [Device, Device];

describe('one leader per session (0077)', () => {
  // The warm room of 0075: Bo leaves; his device keeps the room (still in the session); Ada edits, her edit is
  // committed and reaches Bo's device by git; Bo comes back. Whichever device leads, Ada's edit is there once,
  // and nothing old is written over it.
  for (const warm of ['lower', 'higher'] as const) {
    for (const dropped of [false, true]) {
      it(`a device that left and comes back: the room kept ${dropped ? 'until it closed' : 'warm'}, on the device with the ${warm} key`, async () => {
        const { devices } = await workspace(2, dropped ? { dropMs: 400 } : {});
        const [low, high] = byKey(devices[0]!, devices[1]!);
        const [boD, adaD] = warm === 'lower' ? [low, high] : [high, low];
        const ada = await person(adaD, ADA);
        const bo = await person(boD, BO);
        ada.type('The tide', 'Ada1: ');
        await settled(devices, [ada, bo]);
        bo.leave();
        if (dropped) await until(() => !boD.host.host.liveRooms().length, 10_000, 'Bo’s device left the session');
        // In the room her device has now, as the app would be: one replaced meanwhile (the devices met again, the link
        // between them made anew) is followed, not typed in after it has gone.
        await ada.follow();
        ada.type('It rained', 'Ada2: ');
        await until(() => git(boD.dir, 'show', 'HEAD:notes.md').includes('Ada2') && head(boD) === head(adaD) && clean(adaD) && clean(boD), 20_000, 'Ada’s edit committed, and on Bo’s device').catch((e: Error) => {
          report(devices, [ada]);
          throw e;
        });
        await sleep(500);
        expect(file(boD)).toBe(file(adaD));
        const bo2 = await person(boD, BO);
        expect(count(bo2.text(), 'Ada2')).toBe(1);
        bo2.type('We counted', 'Bo: ');
        await settled(devices, [ada, bo2]);
        expect(file(adaD)).toBe(NOTES.replace('The tide', 'Ada1: The tide').replace('We counted', 'Bo: We counted').replace('It rained', 'Ada2: It rained'));
      });
    }
  }

  it('a commit arriving at a device that does not lead the room is brought in once, by the one that does', async () => {
    const { devices } = await workspace(2);
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    const two = await person(other, BO);
    one.type('The tide', 'Live: ');
    await settled(devices, [one, two]);
    // A commit made elsewhere (the online copy, say), fetched by the device that does not lead the room.
    const elsewhere = mkdtempSync(join(tmpdir(), 'kuraa-session-elsewhere-'));
    dirs.push(elsewhere);
    git(elsewhere, 'clone', '-q', other.dir, '.');
    writeFileSync(join(elsewhere, 'notes.md'), file(other).replace('It rained.', 'It rained, from elsewhere.'));
    git(elsewhere, '-c', 'user.name=Eve', '-c', 'user.email=eve@example.org', 'commit', '-q', '-am', 'From elsewhere');
    git(other.dir, 'fetch', '-q', elsewhere, 'main:refs/remotes/elsewhere/main');
    two.type('We counted', 'Typing: ');
    await other.host.host.serial((turn) => other.host.host.bringBranch(turn, 'main', 'refs/remotes/elsewhere/main'));
    await settled(devices, [one, two]);
    for (const t of [one.text(), two.text(), file(leader)]) {
      expect(count(t, 'from elsewhere')).toBe(1);
      expect(count(t, 'Typing: ')).toBe(1);
      expect(count(t, 'Live: ')).toBe(1);
    }
  });

  it('a commit said to be held before the edits that hold it arrive: the next to lead builds on one its room holds, and the change is there once (0246)', async () => {
    const { devices } = await workspace(2, { dropMs: 300 });
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    const two = await person(other, BO);
    one.type('The tide', 'Live: ');
    await settled(devices, [one, two]);
    // The leader's edits to the other device held back (as on the way, or through a device in between): what it says
    // of its commits still goes. (A sync carries them too, asked for as the policy changes: 1000 R1.)
    const link = leader.node.links.get(other.key)!;
    const send = link.sendRoom.bind(link);
    link.sendRoom = (m) => {
      if (!['update', 'sync'].includes((m as { op?: string }).op ?? '')) send(m);
    };
    // A commit from elsewhere brought in where the room is led: into its room (edits held back from the other), and
    // said to be held (a base), and fetched by the other.
    const elsewhere = mkdtempSync(join(tmpdir(), 'kuraa-session-elsewhere-'));
    dirs.push(elsewhere);
    git(elsewhere, 'clone', '-q', leader.dir, '.');
    writeFileSync(join(elsewhere, 'notes.md'), file(leader).replace('It rained.', 'It rained, from elsewhere.'));
    git(elsewhere, '-c', 'user.name=Eve', '-c', 'user.email=eve@example.org', 'commit', '-q', '-am', 'From elsewhere');
    git(leader.dir, 'fetch', '-q', elsewhere, 'main:refs/remotes/elsewhere/main');
    await leader.host.host.serial((turn) => leader.host.host.bringBranch(turn, 'main', 'refs/remotes/elsewhere/main'));
    await until(() => (roomText(leader) ?? '').includes('from elsewhere') && head(other) === head(leader) && file(other).includes('from elsewhere'), 20_000, 'the commit in the leader’s room and fetched by the other');
    expect(roomText(other)).not.toContain('from elsewhere');
    // The leader leaves the session (its last commit said); the other goes on leading it.
    one.leave();
    await until(() => !leader.host.host.liveRooms().length, 10_000, 'the leader left');
    await until(() => other.host.host.liveRooms()[0]?.leading === true, 20_000, 'the other leads');
    await until(() => clean(other) && (roomText(other) ?? '') === file(other), 30_000, 'the other wrote and committed its room');
    await sleep(500);
    for (const t of [two.text(), file(other), git(other.dir, 'show', 'HEAD:notes.md')]) {
      expect(count(t, 'from elsewhere')).toBe(1);
      expect(count(t, 'Live: ')).toBe(1);
    }
  });

  it('an edit made outside the app on a device that does not lead the room is committed there, and comes into the room once', async () => {
    const { devices } = await workspace(2);
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    const two = await person(other, BO);
    one.type('The tide', 'Live: ');
    await settled(devices, [one, two]);
    // RStudio, say, saves the file on the device that does not lead (a moment after git wrote it: the watcher may take two writes so close as one).
    await sleep(300);
    writeFileSync(join(other.dir, 'notes.md'), file(other).replace('The wind rose.', 'The wind rose, said RStudio.'));
    await until(() => git(other.dir, 'log', '-1', '--format=%H', '--', 'notes.md') !== '' && git(other.dir, 'show', 'HEAD:notes.md').includes('said RStudio'), 20_000, 'committed on the device that does not lead');
    await settled(devices, [one, two]);
    for (const t of [one.text(), two.text(), file(leader), file(other)]) expect(count(t, 'said RStudio')).toBe(1);
  });

  it('a change the app makes on a device that does not lead the room (a header) keeps what the others typed and is in no commit yet', async () => {
    // Nothing committed while this goes on: the leader's typing is in the session alone, not in the other device's file.
    const { devices } = await workspace(2, { idleCommitMs: 60_000, maxCommitMs: 120_000 });
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    one.type('The tide', 'Unsaved: ');
    await until(() => (roomText(leader) ?? '').includes('Unsaved: '), 10_000, 'Ada’s typing in the room');
    // Bo opens it on the other device, joining the session; before anyone types again, a feature there sets a header field.
    const two = await person(other, BO);
    await until(() => session(other) === session(leader) && (roomText(other) ?? '').includes('Unsaved: '), 20_000, 'Bo’s device in Ada’s session');
    expect(file(other)).not.toContain('Unsaved');
    expect(await other.host.host.serial((turn) => other.host.host.setHeader(turn, 'notes.md', { synopsis: 'A day at the shore.' }))).toBe(true);
    await until(() => (roomText(leader) ?? '').includes('A day at the shore'), 10_000, 'the header in the session');
    await until(() => one.text().includes('A day at the shore') && two.text().includes('A day at the shore'), 10_000, 'the header with both people');
    for (const t of [roomText(leader)!, roomText(other)!, one.text(), two.text()]) expect(count(t, 'Unsaved: The tide')).toBe(1);
    await until(() => file(leader).includes('A day at the shore'), 10_000, 'written by the device that leads the room');
    expect(file(leader)).toContain('Unsaved: The tide');
  });

  // What was written on a device that does not lead the session, and that the one that leads never had (its network just
  // gone): in no file but this device's room, which a rename or a deletion here closes (1125).
  const ask = async (d: Device, path: string, init: RequestInit = {}) => {
    const r = await fetch(d.host.url + path, { ...init, headers: { authorization: `Bearer ${d.host.token}`, 'content-type': 'application/json' } });
    expect(r.status, await r.clone().text()).toBeLessThan(300);
    return (await r.json()) as { undo?: string };
  };
  const named = (d: Device, name: string) => (existsSync(join(d.dir, name)) ? readFileSync(join(d.dir, name), 'utf8') : '');
  /** Two people in one session, nothing of it written yet but by the device that leads; and that device no longer heard. */
  async function apart(how: 'cut' | 'silent'): Promise<{ net: Net; leader: Device; other: Device; two: Someone }> {
    const { net, devices } = await workspace(2, { rejoinMs: 60_000 });
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    const two = await person(other, BO);
    await until(() => session(other) === session(leader), 20_000, 'one session');
    one.type('The tide', 'Both: ');
    await settled(devices, [one, two]);
    one.leave();
    if (how === 'cut') net.cut(leader, other);
    // As a computer whose network went a moment ago: linked still, as far as the other knows, and nothing comes of it.
    else (leader.host.host.peers!.rooms as unknown as { message: () => void }).message = () => undefined;
    two.type('It rained', 'Only here: ');
    await until(() => (roomText(other) ?? '').includes('Only here'), 10_000, 'typed in the room');
    expect(roomText(leader)).not.toContain('Only here');
    return { net, leader, other, two };
  }
  for (const how of ['cut', 'silent'] as const) {
    it(`a document renamed on a device that does not lead it keeps what was typed there, the one that leads ${how === 'cut' ? 'cut off' : 'gone with no word'} (1125)`, async () => {
      const { other } = await apart(how);
      await ask(other, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'renamed.md' }) });
      expect(count(named(other, 'renamed.md'), 'Only here: ')).toBe(1);
      expect(named(other, 'notes.md')).toBe('');
      expect(clean(other)).toBe(true);
    }, 60_000);
  }

  // The people sim's sentence there twice: typed on a laptop that then slept; committed by the device that leads
  // meanwhile, half a word at its end; the laptop awake, in the session again, and typed on; and the one that leads gone.
  it('what a device typed, committed by the one that leads while the two were apart, is there once as it leads in its turn (1125)', async () => {
    const { net, devices } = await workspace(2, { rejoinMs: 60_000, idleCommitMs: 1500 });
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    const two = await person(other, BO);
    await until(() => session(other) === session(leader), 20_000, 'one session');
    await settled(devices, [one, two]);
    const before = head(leader);
    two.type('It rained', 'A letter came by hand, and the water came a');
    await until(() => (roomText(leader) ?? '').includes('the water came a'), 10_000, 'typed, and with the device that leads');
    net.cut(leader, other);
    await until(() => head(leader) !== before && clean(leader), 10_000, 'committed by the device that leads');
    expect(head(other)).toBe(before);
    net.heal();
    await until(() => head(other) === head(leader) && file(other).includes('the water came a'), 20_000, 'the commit on the other device');
    two.type('It rained', 't night. ');
    net.cut(leader, other);
    await ask(other, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'renamed.md' }) });
    expect(count(named(other, 'renamed.md'), 'A letter came by hand')).toBe(1);
    expect(named(other, 'renamed.md')).toContain('the water came at night. It rained');
  }, 60_000);

  it('a document deleted on a device that does not lead it, and put back, keeps what was typed there, the one that leads cut off (1125)', async () => {
    const { other } = await apart('cut');
    const { undo } = await ask(other, '/api/files?path=notes.md', { method: 'DELETE' });
    await ask(other, '/api/files/restore', { method: 'POST', body: JSON.stringify({ undo }) });
    expect(count(file(other), 'Only here: ')).toBe(1);
  }, 60_000);

  it('a rename that comes while the document is being typed in takes what was typed with it, and leaves no second document (1125)', async () => {
    const { net, devices } = await workspace(2);
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    net.cut(leader, other);
    await ask(other, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'renamed.md' }) });
    // Typed as the rename is brought in: after the rooms were written for it, before it is looked at.
    const desk = leader.host.host as unknown as { checkAll: (turn: unknown) => Promise<void> };
    const checkAll = desk.checkAll.bind(desk);
    desk.checkAll = async (turn) => {
      if (!named(leader, 'notes.md') && !one.text().includes('As it came: ')) {
        one.type('It rained', 'As it came: ');
        await until(() => (roomText(leader) ?? '').includes('As it came: '), 10_000, 'typed as the rename came');
      }
      return checkAll(turn);
    };
    net.heal();
    await until(() => named(other, 'renamed.md').includes('As it came: '), 30_000, 'what was typed, in the renamed document on the other device');
    for (const d of devices) {
      expect(count(named(d, 'renamed.md'), 'As it came: ')).toBe(1);
      expect(named(d, 'notes.md')).toBe('');
      expect(readdirSync(d.dir).filter((n) => n.endsWith('.md'))).toEqual(['renamed.md']);
    }
  }, 90_000);

  it('what someone marked stays theirs as their document moves to another device’s session and the app stops (1125)', async () => {
    const { net, devices } = await workspace(2, {}, undefined, MARKS);
    const people = await Promise.all(devices.map((d) => person(d, d === devices[0] ? ADA : BO)));
    await until(async () => {
      for (const p of people) await p.follow();
      return !!session(devices[0]!) && session(devices[0]!) === session(devices[1]!);
    }, 20_000, 'one session');
    net.split([devices[0]!]);
    await until(() => session(devices[0]!) !== session(devices[1]!), 10_000, 'two sessions, after rejoinMs');
    // Each in the room their device has now, as the app would be: a mark made in the one replaced goes with it.
    await until(async () => {
      for (const p of people) await p.follow();
      return devices.every((d, i) => !!session(d) && people[i]!.c.messages.every((m) => m.type !== 'reseeded'));
    }, 20_000, 'each in their own device’s session');
    // Opened before the policy says whose device each is, as a workspace just made may be: known soon after.
    await until(() => devices.every((d) => d.host.host.features.person()), 10_000, 'each device’s person known');
    const own = (d: Device) => join(d.dir, 'notes.md.marks', `@${d.host.host.features.person()}.json`);
    for (const p of people) {
      const doc = p.c.read();
      const f = p.c.feature('marks', p.d.host.host.features.person()!);
      let at = -1;
      doc.descendants((n, pos) => {
        if (n.isText && n.text!.includes('counted')) at = pos + n.text!.indexOf('counted');
      });
      f.update({ set: { mine: { from: f.anchorAt(at, 1), to: f.anchorAt(at + 7, -1), quote: 'counted', by: p.user.name, color: p.user.color } } });
    }
    await until(() => devices.every((d) => existsSync(own(d)) && clean(d)), 20_000, 'each one’s mark in their file, committed');
    // No one in it on either device as they meet: the room kept warm moves by itself, and no page opens it again.
    for (const p of people) p.leave();
    net.heal();
    await until(() => devices.some((d) => !session(d)), 30_000, 'one’s room moved to the other’s session, opened by no page yet');
    const moved = devices.find((d) => !session(d))!;
    const file_ = own(moved);
    await moved.host.close();
    hosts.splice(hosts.indexOf(moved.host), 1);
    expect(existsSync(file_)).toBe(true);
    expect(readFileSync(file_, 'utf8')).toContain('mine');
  }, 90_000);

  // The people sim's second document: a laptop closed while someone else typed kept their half sentence as its own unsaved
  // edit, and put it in again as it next started.
  it('a device that stops while others type keeps nothing of theirs (1136)', async () => {
    const { devices } = await workspace(2, { dropMs: 300 });
    const [leader, other] = byKey(devices[0]!, devices[1]!);
    const one = await person(leader, ADA);
    const two = await person(other, BO);
    one.type('The tide', 'Ada: ');
    await settled(devices, [one, two]);
    let going = true;
    const typing = (async () => {
      for (let i = 0; going; i++) {
        two.type('It rained', `w${i} `);
        await sleep(10);
      }
    })();
    await until(() => (roomText(leader) ?? '').includes('w5 '), 10_000, 'their typing on the device that leads');
    await leader.host.close();
    hosts.splice(hosts.indexOf(leader.host), 1);
    going = false;
    await typing;
    const kept = (d: Device) => (d.host.host as unknown as { desk: { roomCache: { keptEntries(): Promise<unknown[]> } } }).desk.roomCache.keptEntries();
    expect(await kept(leader)).toEqual([]);
    // All of it with the one that typed it, once.
    await until(() => clean(other) && file(other) === roomText(other), 20_000, 'written by the device left');
    for (let i = 0; i < 6; i++) expect(count(file(other), `w${i} `)).toBe(1);
  }, 60_000);

  it('the leader leaves while others type: the next goes on with the same document, building on its last commit', async () => {
    const { devices } = await workspace(3, { dropMs: 300 });
    const sorted = [...devices].sort((a, b) => (a.key < b.key ? -1 : 1));
    const [leader, second, third] = sorted as [Device, Device, Device];
    const one = await person(leader, ADA);
    const two = await person(second, BO);
    const three = await person(third, CY);
    one.type('The tide', 'Ada: ');
    await settled(devices, [one, two, three]);
    const before = session(leader);
    // Typing on, while the leader goes.
    const typing = (async () => {
      for (let i = 0; i < 12; i++) {
        two.type('We counted', `b${i} `);
        three.type('The wind', `c${i} `);
        await sleep(60);
      }
    })();
    one.leave();
    await typing;
    await until(() => !leader.host.host.liveRooms().length, 10_000, 'the leader left');
    await settled(devices, [two, three]);
    expect(session(second)).toBe(before);
    for (const t of [two.text(), file(leader), file(third)]) {
      for (let i = 0; i < 12; i++) {
        expect(count(t, `b${i} `)).toBe(1);
        expect(count(t, `c${i} `)).toBe(1);
      }
      expect(count(t, 'Ada: ')).toBe(1);
    }
    // One line of commits: no merge of the session's own commits with each other.
    expect(git(leader.dir, 'rev-list', '--merges', '--count', 'HEAD')).toBe('0');
  });

  it('a network split: both sides edit apart, and when they meet, both edits are there once (by git), in one session', async () => {
    const { net, devices } = await workspace(2);
    const [a, b] = devices as [Device, Device];
    const one = await person(a, ADA);
    const two = await person(b, BO);
    one.type('The tide', 'Before: ');
    await settled(devices, [one, two]);
    net.split([a]);
    await until(() => !a.node.links.get(b.key)?.accepted && !b.node.links.get(a.key)?.accepted, 10_000, 'apart');
    one.type('We counted', 'Apart A: ');
    two.type('It rained', 'Apart B: ');
    await until(() => session(a) !== session(b), 10_000, 'two sessions, after rejoinMs');
    await until(() => file(a).includes('Apart A') && file(b).includes('Apart B') && clean(a) && clean(b), 20_000, 'each side committed');
    net.heal();
    await settled(devices, [one, two], 40_000);
    for (const t of [one.text(), two.text(), file(a), file(b)]) {
      expect(count(t, 'Apart A: ')).toBe(1);
      expect(count(t, 'Apart B: ')).toBe(1);
      expect(count(t, 'Before: ')).toBe(1);
    }
  });

  it('three devices meeting: the lowest key’s merge comes to the middle one through the highest, and is taken, not merged again', async () => {
    // Of three, the middle one merges the highest's work and takes the lowest's merges. The highest takes the lowest's
    // merge as it is; the middle one, finding it there, made a merge of its own, which the lowest merged in turn: two
    // merges where one was needed, and while work went on, a new one each way for ever (seen as this file's test at
    // random failing now and then, on CI and on a busy computer: three heads, the same text in each).
    const { net, devices } = await workspace(3);
    const [low, mid, high] = [...devices].sort((a, b) => (a.key < b.key ? -1 : 1)) as [Device, Device, Device];
    const post = (d: Device, path: string) => fetch(d.host.url + '/api/files', { method: 'POST', headers: { authorization: `Bearer ${d.host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: `# ${path}\n` }) });
    const has = (d: Device, path: string) => git(d.dir, 'ls-tree', '--name-only', 'HEAD').split('\n').includes(path);
    // What the middle one does with the work it brings in: merges, or takes as it is.
    const host = mid.host.host;
    const bring = host.bringBranch.bind(host);
    const kinds: string[] = [];
    host.bringBranch = async (turn, branch, ref) => {
      const outcome = await bring(turn, branch, ref);
      kinds.push(outcome.kind);
      return outcome;
    };
    net.split([mid]);
    await until(() => !mid.node.links.get(low.key)?.accepted && !mid.node.links.get(high.key)?.accepted, 10_000, 'apart');
    expect((await post(mid, 'middle.md')).status).toBe(201);
    expect((await post(low, 'lowest.md')).status).toBe(201);
    await until(() => has(mid, 'middle.md') && has(low, 'lowest.md') && head(high) === head(low), 20_000, 'each side committed, the highest at the lowest’s commit');
    // The middle one meets the lowest first, and knows what it holds, before it meets the highest: else, the highest
    // met first, it merges the highest's work as it must, not knowing that the lowest holds it (one merge still, but
    // its own: seen on CI as the links came up by turns). The lowest's merge held back meanwhile, so that it comes once
    // the middle one has the highest's work too.
    const lowBring = low.host.host.bringBranch.bind(low.host.host);
    let open = () => {};
    const held = new Promise<void>((r) => (open = r));
    low.host.host.bringBranch = async (turn, branch, ref) => {
      await held;
      return lowBring(turn, branch, ref);
    };
    net.mend(mid, low);
    await until(() => {
      const l = mid.node.links.get(low.key);
      return !!l?.accepted && Object.values(l.heads ?? {}).includes(head(low));
    }, 10_000, 'the middle one linked to the lowest, its head known');
    net.heal();
    await until(() => !!mid.node.links.get(high.key)?.accepted, 10_000, 'the middle one linked to the highest');
    open();
    await until(() => devices.every((d) => has(d, 'middle.md') && has(d, 'lowest.md') && head(d) === head(low)), 30_000, 'one commit everywhere, with both');
    await sleep(1000);
    expect(devices.map(head)).toEqual(devices.map(() => head(low)));
    // One merge, the lowest key's: the middle one took it.
    expect(git(low.dir, 'rev-list', '--merges', '--count', 'HEAD')).toBe('1');
    expect(kinds).not.toContain('merge');
    expect(kinds).toContain('fast-forward');
  });

  it('a merger that merges nothing is passed over: the other merges its work itself once it has waited long enough, not before (0866)', async () => {
    // Of two, the lower key makes the merges and the other takes them (0077). One that never merges (a key made to sort
    // first, say) held the other's work apart from its own for as long as they were connected.
    const GRACE = 3000;
    const { net, devices } = await workspace(2, { mergerStallMs: GRACE });
    const [low, high] = [...devices].sort((a, b) => (a.key < b.key ? -1 : 1)) as [Device, Device];
    const post = (d: Device, path: string) => fetch(d.host.url + '/api/files', { method: 'POST', headers: { authorization: `Bearer ${d.host.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path, content: `# ${path}\n` }) });
    const has = (d: Device, path: string) => git(d.dir, 'ls-tree', '--name-only', 'HEAD').split('\n').includes(path);
    // The merger brings nothing in, ever.
    low.host.host.bringBranch = async () => {
      throw new Error('this merger merges nothing');
    };
    // When the other merges, and how.
    const host = high.host.host;
    const bring = host.bringBranch.bind(host);
    const merged: number[] = [];
    host.bringBranch = async (turn, branch, ref) => {
      const outcome = await bring(turn, branch, ref);
      if (outcome.kind === 'merge') merged.push(Date.now());
      return outcome;
    };
    net.split([high]);
    await until(() => !high.node.links.get(low.key)?.accepted, 10_000, 'apart');
    expect((await post(low, 'lowest.md')).status).toBe(201);
    expect((await post(high, 'highest.md')).status).toBe(201);
    await until(() => has(low, 'lowest.md') && has(high, 'highest.md'), 20_000, 'each side committed');
    net.heal();
    await until(() => {
      const l = high.node.links.get(low.key);
      return !!l?.accepted && Object.values(l.heads ?? {}).includes(head(low));
    }, 10_000, 'linked again, the merger’s head known');
    const met = Date.now();
    // Left to the merger meanwhile.
    await sleep(GRACE / 2);
    expect(has(high, 'lowest.md')).toBe(false);
    expect(merged).toEqual([]);
    // Then merged here, once.
    // (The merge counted once bringing in returns, after the work that follows a merge: the commit is there before.)
    await until(() => has(high, 'lowest.md') && has(high, 'highest.md') && merged.length > 0, GRACE * 4, 'merged by the other');
    expect(merged.length).toBe(1);
    expect(merged[0]! - met).toBeGreaterThanOrEqual(GRACE - 1000);
    await sleep(1000);
    expect(merged.length).toBe(1);
  });

  it('the last device leaves: its text written, committed and let go of; opened again, a new session from the file', async () => {
    const { devices } = await workspace(2, { dropMs: 300 });
    const [a, b] = devices as [Device, Device];
    const one = await person(a, ADA);
    const two = await person(b, BO);
    // Opened at once, the two may have started apart: one session first (0077), as in the app.
    await settled(devices, [one, two]);
    one.type('The tide', 'Last: ');
    await until(() => two.text().includes('Last: '), 10_000, 'in the session');
    const first = session(a);
    two.leave();
    one.leave();
    await until(() => devices.every((d) => !d.host.host.liveRooms().length), 10_000, 'every device left');
    await until(() => devices.every((d) => file(d).includes('Last: The tide') && clean(d)) && head(a) === head(b), 20_000, 'written and committed everywhere');
    const again = await person(b, BO);
    expect(session(b)).not.toBe(first);
    expect(again.text()).toBe(file(b));
    expect(count(again.text(), 'Last: ')).toBe(1);
  });
});

/** Who a device knows to hold the lead of the session its room is in (0246). */
const named = (d: Device): string | null => {
  const room = d.host.host.liveRooms()[0];
  const rooms = d.host.host.peers!.rooms as unknown as { local: Map<string, { session: string | null; leader: string | null }> };
  const l = room ? rooms.local.get(room.key) : undefined;
  return room && l?.session === room.session ? l.leader : null;
};
const leading = (d: Device) => !!d.host.host.liveRooms()[0]?.session && !!d.host.host.liveRooms()[0]?.leading;
/** What a device's rooms hold of its room's session (0246): the views of the others, whom it is with, what each link says it is in. For a failure. */
function roomState(d: Device, short: (k: string | null) => string | null) {
  const room = d.host.host.liveRooms()[0];
  type L = { session: string | null; with: string[]; views: Map<string, { seq: number; sees: string[]; holds: boolean }>; lost: unknown; orphan: boolean; said: string };
  const rooms = d.host.host.peers!.rooms as unknown as { local: Map<string, L>; remote: Map<string, Map<string, { session: string; leader: string | null }>> };
  const l = room ? rooms.local.get(room.key) : undefined;
  return {
    local: short(l?.session ?? null), with: l?.with.map(short), lost: !!l?.lost, orphan: l?.orphan, said: l?.said,
    views: l && Object.fromEntries([...l.views].map(([k, v]) => [short(k), { seq: v.seq % 100_000, sees: v.sees.map(short), holds: v.holds }])),
    remote: room && Object.fromEntries([...rooms.remote].map(([k, m]) => [short(k), short(m.get(room.key)?.session ?? null)])),
  };
}
/** Each device's session, whom it names, whether it leads, whom it is linked to, and its rooms' state. For a failure. */
function sessionState(devices: Device[], holder: Device, x: Device): string {
  const short = (k: string | null) => k?.slice(0, 6) ?? null;
  return 'devices: ' + JSON.stringify(devices.map((d) => ({
    me: short(d.key), role: d === holder ? 'holder' : d === x ? 'x' : 'y', session: session(d), named: short(named(d)), leading: leading(d),
    links: [...d.node.links.keys()].map(short),
    ...roomState(d, short),
  })));
}
/** Every 50 ms until stopped: any session two devices lead at once, said. */
function watchLeads(devices: Device[]): { twice: string[]; stop: () => void } {
  const twice: string[] = [];
  const t = setInterval(() => {
    const by = new Map<string, string[]>();
    for (const d of devices) if (leading(d)) by.set(session(d)!, [...(by.get(session(d)!) ?? []), d.key.slice(0, 6)]);
    for (const [s, ks] of by) if (ks.length > 1) twice.push(`${s}: ${ks.join(', ')}`);
  }, 50);
  return { twice, stop: () => clearInterval(t) };
}
/** A commit made elsewhere (the online copy, say), `token` put before `anchor`, brought in at a device. */
async function fromElsewhere(d: Device, anchor: string, token: string): Promise<void> {
  const elsewhere = mkdtempSync(join(tmpdir(), 'kuraa-session-elsewhere-'));
  dirs.push(elsewhere);
  git(elsewhere, 'clone', '-q', d.dir, '.');
  writeFileSync(join(elsewhere, 'notes.md'), readFileSync(join(elsewhere, 'notes.md'), 'utf8').replace(anchor, `${token}${anchor}`));
  git(elsewhere, '-c', 'user.name=Eve', '-c', 'user.email=eve@example.org', 'commit', '-q', '-am', 'From elsewhere');
  git(d.dir, 'fetch', '-q', elsewhere, 'main:refs/remotes/elsewhere/main');
  await d.host.host.serial((turn) => d.host.host.bringBranch(turn, 'main', 'refs/remotes/elsewhere/main'));
}
const apart = (a: Device, b: Device) => until(() => !a.node.links.get(b.key)?.accepted && !b.node.links.get(a.key)?.accepted, 10_000, 'the two apart');

describe('the lead of a session, where not every device sees every other (0246)', () => {
  /**
   * Three devices all linked, the document open on each, one session: whichever leads it (opened at once on a busy
   * computer, the first opened need not be the one), and its people; the others in the order made.
   */
  async function three(timings: Partial<HostTimings> = {}) {
    const { net, devices } = await workspace(3, timings);
    const ps = [await person(devices[0]!, ADA), await person(devices[1]!, BO), await person(devices[2]!, CY)];
    await settled(devices, ps);
    await until(() => devices.filter(leading).length === 1 && devices.every((d) => named(d) !== null && named(d) === named(devices[0]!)), 20_000, 'one device leading, every device naming it');
    const h = devices.findIndex(leading);
    const [x, y] = [0, 1, 2].filter((i) => i !== h) as [number, number];
    return { net, devices, ps, holder: devices[h]!, ph: ps[h]!, x: devices[x]!, px: ps[x]!, y: devices[y]!, py: ps[y]! };
  }

  it('two devices that do not see each other, in one session through a third: one leads, every device names it, and what each brings from git comes in once', async () => {
    // The holder and another apart, each reaching the other through the third.
    const { net, devices, ps, holder, x } = await three();
    net.cut(holder, x);
    await apart(holder, x);
    const w = watchLeads(devices);
    await sleep(1000);
    expect(devices.map(session), sessionState(devices, holder, x)).toEqual(devices.map(() => session(holder)));
    expect(devices.map(named), sessionState(devices, holder, x)).toEqual(devices.map(() => holder.key));
    const [pa, pb, pc] = ps as [Someone, Someone, Someone];
    pa.type('The tide', 'A1 ');
    pb.type('We counted', 'B1 ');
    pc.type('The wind', 'C1 ');
    await fromElsewhere(holder, 'It rained', 'oH ');
    await fromElsewhere(x, 'Night fell', 'oX ');
    pc.type('The wind', 'C2 ');
    await settled(devices, ps, 40_000);
    w.stop();
    expect(w.twice).toEqual([]);
    expect(devices.map(named), sessionState(devices, holder, x)).toEqual(devices.map(() => holder.key));
    for (const t of [...ps.map((p) => p.text()), ...devices.map(file)]) for (const token of ['A1 ', 'B1 ', 'C1 ', 'C2 ', 'oH ', 'oX ']) expect(count(t, token), token).toBe(1);
  });

  it('the holder in the middle leaves: the one it names goes on in the session, the other, apart from it, in a fork; mended, each edit once', async () => {
    const { net, devices, holder, ph, x, px, y, py } = await three({ dropMs: 300 });
    // The other two apart: the holder is between them.
    net.cut(x, y);
    await apart(x, y);
    const w = watchLeads(devices);
    const before = session(holder);
    px.type('The tide', 'X1 ');
    py.type('The wind', 'Y1 ');
    await settled(devices, [ph, px, py]);
    ph.leave();
    await until(() => !holder.host.host.liveRooms().length, 10_000, 'the holder left');
    await until(() => [x, y].every(leading) && session(x) !== session(y) && [session(x), session(y)].includes(before), 20_000, 'the one named leading the session, the other a fork of its own');
    px.type('We counted', 'X2 ');
    py.type('It rained', 'Y2 ');
    await until(() => file(x).includes('X2 ') && file(y).includes('Y2 '), 20_000, 'each side written');
    net.heal();
    await settled(devices, [px, py], 40_000);
    w.stop();
    expect(w.twice).toEqual([]);
    for (const t of [px.text(), py.text(), ...devices.map(file)]) for (const token of ['X1 ', 'Y1 ', 'X2 ', 'Y2 ']) expect(count(t, token), token).toBe(1);
  });

  it('a holder not linked to a device is missed by it: the one apart goes on in a fork after rejoinMs; mended, each edit once', async () => {
    const { net, devices, ps, holder, x, px, y, py } = await three();
    // Each device's session, whom it names, whether it leads, whom it is linked to, the views it holds and the session
    // each link says it is in, said if X is not in the holder's session through Y.
    const held = () => sessionState(devices, holder, x);
    // X reaches the holder only through Y.
    net.cut(x, holder);
    await apart(x, holder);
    await sleep(1000);
    const w = watchLeads(devices);
    const before = session(holder);
    expect(session(x), held()).toBe(before);
    expect(named(x), held()).toBe(holder.key);
    net.cut(x, y);
    await apart(x, y);
    await until(() => session(x) !== before && leading(x), 10_000, 'X going on in a fork of its own');
    expect(session(y)).toBe(before);
    expect(leading(holder)).toBe(true);
    px.type('The tide', 'X1 ');
    py.type('We counted', 'Y1 ');
    await until(() => file(x).includes('X1 ') && file(holder).includes('Y1 '), 20_000, 'each side written');
    net.heal();
    await settled(devices, ps, 40_000);
    w.stop();
    expect(w.twice).toEqual([]);
    for (const t of [px.text(), py.text(), ...devices.map(file)]) for (const token of ['X1 ', 'Y1 ']) expect(count(t, token), token).toBe(1);
  });

  it('a device of an earlier room protocol: in a session of its own, met in git, each edit once', async () => {
    const { devices } = await workspace(2);
    const [a, b] = devices as [Device, Device];
    // Each hears the other say no room protocol, as from a device of an earlier version (in every hello it says).
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const link = x.node.links.get(y.key)!;
      let hello = link.hello;
      Object.defineProperty(link, 'hello', { get: () => hello && { ...hello, rooms: undefined }, set: (h: typeof hello) => (hello = h), configurable: true });
    }
    const pa = await person(a, ADA);
    const pb = await person(b, BO);
    expect(session(a)).not.toBeNull();
    expect(session(b)).not.toBe(session(a));
    expect(leading(a) && leading(b)).toBe(true);
    pa.type('The tide', 'A1 ');
    pb.type('It rained', 'B1 ');
    await until(() => head(a) === head(b) && clean(a) && clean(b) && file(a) === file(b) && pa.text() === file(a) && pb.text() === file(b) && file(a).includes('A1 ') && file(a).includes('B1 '), 40_000, 'both edits in both, by git').catch((e: Error) => {
      report(devices, [pa, pb]);
      throw e;
    });
    for (const t of [pa.text(), pb.text(), file(a)]) for (const token of ['A1 ', 'B1 ']) expect(count(t, token), token).toBe(1);
  });
});

describe('a holder that writes nothing (0246)', () => {
  const local = (d: Device) => {
    const room = d.host.host.liveRooms()[0];
    const rooms = d.host.host.peers!.rooms as unknown as { local: Map<string, { passedOver: Set<string> }> };
    return room ? rooms.local.get(room.key) : undefined;
  };

  it('one that cannot save (a rebase under way there) hands the lead on; what was typed is committed by the next, and once the rebase is done, every edit once', async () => {
    const { devices } = await workspace(2);
    const [first_, second] = devices as [Device, Device];
    const p1 = await person(first_, ADA);
    const p2 = await person(second, BO);
    await settled(devices, [p1, p2]);
    // Whichever leads (opened at once, the two may have met: the session kept is the one with the lower id).
    const [h, o, ph, po] = leading(first_) ? [first_, second, p1, p2] : [second, first_, p2, p1];
    expect(leading(h)).toBe(true);
    const rebase = join(h.dir, '.git', 'rebase-merge');
    mkdirSync(rebase);
    ph.type('We counted', 'H1 ');
    po.type('The tide', 'O1 ');
    await until(() => leading(o) && !leading(h) && session(o) === session(h), 20_000, 'the lead handed on, in the session');
    await until(() => file(o).includes('O1 ') && file(o).includes('H1 ') && clean(o), 20_000, 'committed by the one it was handed to');
    rmSync(rebase, { recursive: true });
    await settled(devices, [ph, po], 40_000);
    for (const t of [ph.text(), po.text(), file(h), file(o)]) for (const token of ['H1 ', 'O1 ']) expect(count(t, token), token).toBe(1);
  });

  it('one that cannot save hands the lead on, and is cut off while its git is still busy, before the next’s commit of what it typed reaches it: its fork commits that again, and, typed on beside apart, it comes in once (0851)', async () => {
    const { net, devices } = await workspace(2);
    const [first_, second] = devices as [Device, Device];
    const p1 = await person(first_, ADA);
    const p2 = await person(second, BO);
    await settled(devices, [p1, p2]);
    const [h, o, ph, po] = leading(first_) ? [first_, second, p1, p2] : [second, first_, p2, p1];
    const rebase = join(h.dir, '.git', 'rebase-merge');
    mkdirSync(rebase);
    ph.type('We counted', 'H1 ');
    await until(() => leading(o) && !leading(h), 20_000, 'the lead handed on');
    await until(() => file(o).includes('H1 ') && clean(o), 20_000, 'committed by the one it was handed to');
    // Apart while its git is busy: a fork of its own, led once its git is free, on its own last commit (the other's is
    // not here): what it typed, in its room, committed there again (0077's *Not done*).
    net.split([h]);
    await until(() => session(h) !== session(o), 10_000, 'two sessions, after rejoinMs');
    rmSync(rebase, { recursive: true });
    await until(() => leading(h), 30_000, 'leading its fork once its git is free');
    // Typed on beside it, apart: the paragraph changed on both sides, the same words put in on both.
    ph.type('We counted', 'H2 ');
    po.type('The tide', 'O2 ');
    await until(() => file(h).includes('H2 ') && file(h).includes('H1 ') && clean(h), 20_000, 'its fork committed');
    net.heal();
    await settled(devices, [ph, po], 40_000);
    for (const t of [ph.text(), po.text(), file(h), file(o)]) for (const token of ['H1 ', 'H2 ', 'O2 ']) expect(count(t, token), token).toBe(1);
    expect(file(h)).not.toContain('.conflict');
  }, 120_000 * SLOW);

  it('one that writes nothing and will not hand the lead on: the others go on without it in a fork, commit what was typed, and pass it over there', async () => {
    // Passed over after maxCommitMs and twice idleCommitMs, not the least a host gives (a minute: load in other tests).
    const { devices } = await workspace(3, { stallMs: (FAST.maxCommitMs ?? 0) + 2 * (FAST.idleCommitMs ?? 0) });
    const people = [await person(devices[0]!, ADA), await person(devices[1]!, BO), await person(devices[2]!, CY)];
    await settled(devices, people);
    await until(() => devices.filter(leading).length === 1, 10_000, 'one device leading');
    // Whichever leads.
    const hi = devices.findIndex(leading);
    const [h, x, y] = [devices[hi]!, ...devices.filter((_, i) => i !== hi)] as [Device, Device, Device];
    const [px, py] = people.filter((_, i) => i !== hi) as [Someone, Someone];
    const before = session(h);
    // It commits nothing more, and pays no heed to being passed over.
    h.host.host.commitNow = async () => null;
    const rooms = h.host.host.peerRooms!;
    const message = rooms.message.bind(rooms);
    rooms.message = (link, raw) => {
      if (raw.op !== 'pass') message(link, raw);
    };
    px.type('The tide', 'X1 ');
    py.type('The wind', 'Y1 ');
    await until(() => session(x) !== before && session(x) === session(y) && (leading(x) || leading(y)), 40_000, 'the others going on in a fork of their own');
    expect(session(h)).toBe(before);
    expect(leading(h)).toBe(true);
    for (const p of [px, py]) await p.follow();
    await until(() => [x, y].every((d) => file(d).includes('X1 ') && file(d).includes('Y1 ') && clean(d)), 30_000, 'what was typed committed by the others');
    for (const d of [x, y]) expect(local(d)?.passedOver.has(h.key)).toBe(true);
    for (const t of [file(x), file(y)]) for (const token of ['X1 ', 'Y1 ']) expect(count(t, token), token).toBe(1);
    // Its waits alone may take 80 s on a busy runner (passed over after a minute's stall, then committed): not the default 60.
  }, 120_000 * SLOW);

  it('a key made to sort first joins a session under way and does not take the lead; the next, as the holder leaves, is the session’s own first', async () => {
    const { devices } = await workspace(3, { dropMs: 300 }, 2);
    const [a, b, m] = devices as [Device, Device, Device];
    expect(m.key < a.key && m.key < b.key).toBe(true);
    const pa = await person(a, ADA);
    const pb = await person(b, BO);
    await until(() => session(a) !== null && session(b) === session(a) && named(b) === a.key, 20_000, 'A and B in one session, A leading');
    const pm = await person(m, CY);
    await until(() => devices.every((d) => session(d) === session(a)) && devices.every((d) => named(d) === a.key), 20_000, 'the made key in the session, A leading');
    await sleep(2000);
    expect(leading(m)).toBe(false);
    expect(devices.map(named)).toEqual(devices.map(() => a.key));
    const before = session(a)!;
    const next = first(before, [b.key, m.key]) === b.key ? b : m;
    pm.type('The tide', 'M1 ');
    await settled(devices, [pa, pb, pm]);
    pa.leave();
    await until(() => !a.host.host.liveRooms().length, 10_000, 'A left');
    await until(() => leading(next) && session(next) === before && [b, m].every((d) => named(d) === next.key), 20_000, 'the first in the session’s own order leading it');
    pb.type('We counted', 'B1 ');
    await settled(devices, [pb, pm]);
    for (const t of [pb.text(), pm.text(), file(a), file(b), file(m)]) for (const token of ['M1 ', 'B1 ']) expect(count(t, token), token).toBe(1);
  });
});

/** Each device's room and last commit, for a wait for the rooms committed that timed out: what held it back. */
function roomsDump(devices: Device[], rebasing: Set<number>): string {
  return devices
    .map((d, i) => {
      const t = roomText(d);
      const h = git(d.dir, 'show', 'HEAD:notes.md');
      const rooms = d.host.host.liveRooms().map((r) => `${r.session}:lead=${r.leading}`);
      return `\n[${d.key.slice(0, 6)}] busy=${rebasing.has(i)} rooms=${rooms.join(',')} same=${(t ?? '').trim() === h} head=${head(d).slice(0, 7)}\n  ROOM: ${JSON.stringify(t)}\n  HEAD: ${JSON.stringify(h)}`;
    })
    .join('');
}

/** A seeded random number generator (mulberry32), so a failing schedule can be run again. */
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

/**
 * A history made at random on three devices, from a seed: people typing, leaving and coming back; the network split
 * (one device apart) and healed; commits from elsewhere brought in at a device. Widened (0246): also one link alone cut
 * (each device still reaching the others through the third), and a device's git busy a while (a rebase under way: it
 * cannot save, so leading, it hands the lead on). At the end, all mended: the same everywhere, each edit once.
 */
async function atRandom(seed: number, widened: boolean): Promise<void> {
  const random = rng(seed);
  const pick = <T>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;
  // A merger whose git is busy merges nothing: passed over (0866) well within the waits below.
  const { net, devices } = await workspace(3, widened ? { mergerStallMs: 5000 } : {});
  // Each device types in a paragraph of its own; commits from elsewhere change a fourth: edits made apart never clash.
  const anchors = ['The tide', 'We counted', 'The wind'];
  const outside = ['It rained', 'Clouds came', 'Night fell'];
  const users = [ADA, BO, CY];
  const names = ['ada', 'bee', 'cee'];
  const ps: (Someone | null)[] = [null, null, null];
  const typed: string[] = [];
  const rebasing = new Set<number>();
  const rebase = (i: number) => join(devices[i]!.dir, '.git', 'rebase-merge');
  let n = 0;
  let apart = false;
  let cutOne = false;
  // The draws a step's action is made by: as the history before widening, or with the widened ones among them.
  const [TYPE, LEAVE, SPLIT, CUT, BUSY] = widened ? [0.4, 0.52, 0.62, 0.72, 0.8] : [0.45, 0.6, 0.75, 0.75, 0.75];
  for (let step = 0; step < 24; step++) {
    const i = Math.floor(random() * 3);
    const d = devices[i]!;
    let r = random();
    const p = ps[i];
    // (Not where git is busy: a document does not open there, so a room replaced there is not followed until it is done.)
    if (p && !rebasing.has(i)) await p.follow();
    // Not brought in where git is busy (bringing in refuses it, as it should): typed there instead.
    if (r >= BUSY && rebasing.has(i)) r = 0;
    if (process.env.PEER_LOG) console.log(`STEP ${step} device ${names[i]} r=${r.toFixed(2)} apart=${apart} cut=${cutOne} busy=${[...rebasing]}`);
    if (r < TYPE) {
      // A document does not open where git is busy (no branch to save to), nor is a room replaced there followed: no one types there meanwhile.
      if (rebasing.has(i)) continue;
      const q = p ?? (ps[i] = await person(d, users[i]));
      const token = `t${n++}x `;
      q.type(anchors[i]!, token);
      typed.push(token);
      // The host has it before anything else happens to the person (an edit never sent is not this test's).
      await until(() => (roomText(d) ?? '').includes(token), 10_000, `${token} at its host`);
    } else if (r < LEAVE && p) {
      p.leave();
      ps[i] = null;
    } else if (r < SPLIT) {
      if (apart || cutOne) net.heal();
      else {
        // Split once what is in the rooms is committed: edits not yet committed when the network parts are in both
        // sides' rooms, and committed by both, which git may keep as a conflict where both sides go on editing beside them.
        await until(() => devices.every((d) => rebasing.has(devices.indexOf(d)) || !d.host.host.liveRooms().length || (roomText(d) ?? '').trim() === git(d.dir, 'show', 'HEAD:notes.md')), 20_000, 'the rooms committed').catch((e: Error) => {
          console.log(`ROOMS ${roomsDump(devices, rebasing)}`);
          throw e;
        });
        net.split([pick(devices)]);
      }
      apart = !apart && !cutOne;
      cutOne = false;
      await sleep(200);
    } else if (r < CUT) {
      // One link alone cut: the two still reach each other through the third, in one session (the third has the
      // document open, so it is in the session; and, as for a split, once the rooms are committed, should a fork be made
      // all the same: edits made on both sides of one were not this test's).
      if (apart || cutOne) net.heal();
      else {
        const k = (i + 1 + Math.floor(random() * 2)) % 3;
        const third = 3 - i - k;
        // (Not where git is busy: a document does not open there.)
        if (rebasing.has(third)) continue;
        ps[third] ??= await person(devices[third]!, users[third]);
        const following = async () => {
          for (const [j, q] of ps.entries()) if (q && !rebasing.has(j)) await q.follow();
        };
        // (Not where git is busy, 0865: a session led there, alone, moves to the others' only once it can commit what it holds.)
        await until(async () => (await following(), session(devices[third]!) !== null) && devices.every((d, j) => rebasing.has(j) || session(d) === null || session(d) === session(devices[third]!)), 20_000, 'one session').catch((e: Error) => {
          console.log(`SESSIONS ${devices.map((d) => `${d.key.slice(0, 6)}=${session(d)}:${d.host.host.liveRooms().map((r) => `${r.key.replace(/\0/g, '|')} lead=${r.leading}`)}`).join(' ')}`);
          throw e;
        });
        // (As for a split: a device with the document not open has no room to commit, 0851.)
        await until(() => devices.every((d) => rebasing.has(devices.indexOf(d)) || !d.host.host.liveRooms().length || (roomText(d) ?? '').trim() === git(d.dir, 'show', 'HEAD:notes.md')), 20_000, 'the rooms committed').catch((e: Error) => {
          console.log(`ROOMS ${roomsDump(devices, rebasing)}`);
          throw e;
        });
        net.cut(d, devices[k]!);
      }
      cutOne = !apart && !cutOne;
      apart = false;
      await sleep(200);
    } else if (r < BUSY) {
      if (rebasing.delete(i)) rmSync(rebase(i), { recursive: true, force: true });
      else {
        mkdirSync(rebase(i));
        rebasing.add(i);
      }
    } else {
      // A commit from elsewhere (the online copy, say), brought in at this device.
      const elsewhere = mkdtempSync(join(tmpdir(), 'kuraa-session-elsewhere-'));
      dirs.push(elsewhere);
      git(elsewhere, 'clone', '-q', d.dir, '.');
      const token = `o${n++}x `;
      writeFileSync(join(elsewhere, 'notes.md'), readFileSync(join(elsewhere, 'notes.md'), 'utf8').replace(outside[i]!, `${token}${outside[i]}`));
      git(elsewhere, '-c', 'user.name=Eve', '-c', 'user.email=eve@example.org', 'commit', '-q', '-am', 'From elsewhere');
      git(d.dir, 'fetch', '-q', elsewhere, 'main:refs/remotes/elsewhere/main');
      // Not swallowed: a token this test expects that never came in is said, with why (it then fails below).
      await d.host.host.serial((turn) => d.host.host.bringBranch(turn, 'main', 'refs/remotes/elsewhere/main')).catch((e: Error) => {
        console.error(`BRING ${token.trim()} at ${names[i]} failed: ${e.stack ?? e.message}`);
      });
      typed.push(token);
    }
    await sleep(Math.floor(random() * 300));
  }
  for (const i of rebasing) rmSync(rebase(i), { recursive: true, force: true });
  net.heal();
  await until(() => net.connected(), 30_000, 'connected again');
  for (let i = 0; i < 3; i++) ps[i] ??= await person(devices[i]!, users[i]);
  const all = ps as Someone[];
  await settled(devices, all, 50_000);
  const text = file(devices[0]!);
  // A token missing, or there twice: on each device, the commits that added or took it away (git log -S), so whether
  // it came in at all, and what lost it, can be told from the log.
  for (const t of typed.filter((t) => count(text, t) !== 1)) {
    for (const [j, d] of devices.entries()) console.error(`MISSING ${t.trim()} on ${names[j]}:\n${git(d.dir, 'log', '--all', '--format=%h %p %an %s', `-S${t.trim()}`) || '(no commit added or took it away)'}`);
  }
  for (const t of typed) expect(count(text, t), t).toBe(1);
  expect(count(text, 'Day one')).toBe(1);
  for (const o of outside) expect(count(text, o)).toBe(1);
}

describe('one leader per session, at random (0077)', () => {
  const SEED = Number(process.env.KURAA_SESSION_SEED ?? 77);
  it(`edits, comings and goings, splits and outside commits on three devices end the same everywhere, each edit once (seed ${SEED})`, async () => {
    await atRandom(SEED, false);
  }, 120_000 * SLOW);
});

describe('the lead of a session, at random (0246)', () => {
  // Seed 77, and four more (15: a word typed on a device whose git went busy, committed twice before 0851; 4: a session
  // led from a busy git, stalled before 0865, as 7 and 33 did); KURAA_SESSION_SEEDS="5,6" runs others.
  const SEEDS = (process.env.KURAA_SESSION_SEEDS ?? '77,1,2,15,4').split(',').map(Number);
  for (const seed of SEEDS) {
    it(`the same, with single links cut and a device's git busy a while (seed ${seed})`, async () => {
      await atRandom(seed, true);
    }, 120_000 * SLOW);
  }
});
