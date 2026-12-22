// A server device's files changed at once from several requests (0170): each change made to the files as the last left them,
// none lost, and a session ended never brought back by a change that read it before it ended. Its passkeys and
// sessions read from the disk once and kept, each change written there first (0613 2H).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ServerDevices, type Passkey } from '../src/serverDevices.js';
import { ServerDeviceProcess } from '../src/serverDeviceProcess.js';
import { Accounts } from '../src/accounts.js';
import { newServerDeviceVault, passkeyWrap, wrapServerDevice, writeServerDeviceVault } from '../src/serverDeviceVault.js';
import { randomBytes } from 'node:crypto';
import type { Mail } from '../src/mail.js';

const ID = '0123456789abcdef';
const dirs: string[] = [];
const open: ServerDevices[] = [];

afterEach(async () => {
  vi.useRealTimers();
  for (const s of open.splice(0)) await s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Server devices, with one server device (no hub started: only its files are used). */
async function serverDevices(data?: string): Promise<{ serverDevices: ServerDevices; dir: string; data: string }> {
  if (!data) {
    data = mkdtempSync(join(tmpdir(), 'kuraa-server-devices-'));
    dirs.push(data);
    mkdirSync(join(data, 'server-devices', ID), { recursive: true });
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify([{ id: ID, person: 'p', name: 'Cy', kind: 'vouched', created: Date.now() }]));
  }
  const s = new ServerDevices({ data, server: {} as never, name: 'Test server', peers: {} });
  await s.start();
  open.push(s);
  return { serverDevices: s, dir: join(data, 'server-devices', ID), data };
}

/** The clock moved on by `ms` (Date alone: the files are written as ever). */
function later(ms: number): void {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });
}

const passkey = (id: string): Passkey => ({ id, publicKey: 'k', counter: 0, created: Date.now(), lastUsed: null, label: 'A browser' });

describe('a server device’s files, changed at once', () => {
  it('keeps every change to its sessions, and an ended session ended', async () => {
    const { serverDevices: s } = await serverDevices();
    const a = await s.newSession(ID, 'A browser');
    const b = await s.newSession(ID, 'A browser');
    const shown = (await s.sessionOf(a))!.session.verified!;
    // Two hours on: looking B up notes it seen (on the disk), and A's person shown long ago.
    later(2 * 3600_000);

    // B signed out as a request of its own looks it up, and A's person shows it is them again, all at once.
    const [, , c] = await Promise.all([s.sessionOf(b), s.endSessions(ID, { only: b }), s.newSession(ID, 'A browser'), s.verified(a)]);
    const left = await s.sessions(ID);
    expect(await s.sessionOf(b)).toBeNull();
    expect(left).toHaveLength(2);
    expect(await s.sessionOf(c)).not.toBeNull();
    expect((await s.sessionOf(a))!.session.verified).toBeGreaterThan(shown);
  });

  it('keeps every change to its passkeys', async () => {
    const { serverDevices: s } = await serverDevices();
    await s.addPasskey(ID, passkey('one'));
    await Promise.all([s.addPasskey(ID, passkey('two')), s.usedPasskey(ID, 'one', 5), s.addPasskey(ID, passkey('three'))]);
    const kept = await s.passkeys(ID);
    expect(kept.map((p) => p.id).sort()).toEqual(['one', 'three', 'two']);
    expect(kept.find((p) => p.id === 'one')!.counter).toBe(5);
  });
});

describe('a server device’s passkeys and sessions, kept (0613 2H)', () => {
  it('are read from the disk once, each change written there first, and what is read is not what is kept', async () => {
    const { serverDevices: s, dir, data } = await serverDevices();
    const token = await s.newSession(ID, 'A browser');
    await s.addPasskey(ID, passkey('one'));
    expect((await s.findPasskey('one'))?.serverDevice.id).toBe(ID);
    // Read from what is kept, not from the disk at each request and sign-in: the files taken away, the answers the same.
    const sessions = readFileSync(join(dir, 'sessions.json'), 'utf8');
    const passkeys = readFileSync(join(dir, 'passkeys.json'), 'utf8');
    writeFileSync(join(dir, 'sessions.json'), '[]');
    writeFileSync(join(dir, 'passkeys.json'), '[]');
    expect(await s.sessionOf(token)).not.toBeNull();
    expect((await s.findPasskey('one'))?.passkey.id).toBe('one');
    writeFileSync(join(dir, 'sessions.json'), sessions);
    writeFileSync(join(dir, 'passkeys.json'), passkeys);

    // What a caller is given is its own: changing it changes nothing kept.
    (await s.sessionOf(token))!.session.seen = 0;
    (await s.findPasskey('one'))!.passkey.counter = 99;
    (await s.passkeys(ID))[0]!.label = 'changed';
    expect((await s.sessionOf(token))!.session.seen).toBeGreaterThan(0);
    expect((await s.passkeys(ID))[0]).toMatchObject({ counter: 0, label: 'A browser' });

    // A change that cannot be written is not kept either: the disk first.
    if (process.platform !== 'win32' && process.getuid?.() !== 0) {
      chmodSync(dir, 0o500);
      try {
        await expect(s.addPasskey(ID, passkey('two'))).rejects.toThrow();
        await expect(s.endSessions(ID)).rejects.toThrow();
      } finally {
        chmodSync(dir, 0o700);
      }
      expect((await s.passkeys(ID)).map((p) => p.id)).toEqual(['one']);
      expect(await s.sessionOf(token)).not.toBeNull();
    }

    // Each change on the disk: a server started again over the same folder finds them as they were left.
    await s.usedPasskey(ID, 'one', 7);
    const other = await s.newSession(ID, 'Another browser');
    await s.endSessions(ID, { only: token });
    const again = (await serverDevices(data)).serverDevices;
    expect(await again.sessionOf(token)).toBeNull();
    expect(await again.sessionOf(other)).not.toBeNull();
    expect((await again.findPasskey('one'))?.passkey.counter).toBe(7);
  });
});

describe('a server device no longer its person’s', () => {
  it('is removed, its sessions with it, once their identity no longer keeps its key (0709: a move that left it out)', async () => {
    const data = mkdtempSync(join(tmpdir(), 'kuraa-server-devices-'));
    dirs.push(data);
    mkdirSync(join(data, 'server-devices', ID), { recursive: true });
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify([{ id: ID, person: 'p', name: 'Cy', kind: 'vouched', created: Date.now() }]));
    const key = 'ab'.repeat(32);
    writeFileSync(join(data, 'server-devices', ID, 'signing.json'), JSON.stringify({ publicKey: key }));
    const leftOut = new Set<string>();
    const server = { keysEnded: async (asked: { person: string; key: string }[]) => asked.map((a) => (leftOut.has(`${a.person} ${a.key}`) ? 'left out' : null)) };
    const s = new ServerDevices({ data, server: server as never, name: 'Test server', peers: {} });
    await s.start();
    open.push(s);
    const token = await s.newSession(ID, 'A browser');

    // Kept by their identity: it stays.
    await s.sweepNow();
    expect(s.get(ID)).not.toBeNull();
    expect(await s.sessionOf(token)).not.toBeNull();

    // Their move left its key out: it goes, and no cookie of it opens anything.
    leftOut.add(`p ${key}`);
    await s.sweepNow();
    expect(s.get(ID)).toBeNull();
    expect(await s.sessionOf(token)).toBeNull();
  });

  it('one whose key cannot be read is said in the log and passed over: the others are asked all the same (0831 R3)', async () => {
    const data = mkdtempSync(join(tmpdir(), 'kuraa-server-devices-'));
    dirs.push(data);
    const OTHER = 'fedcba9876543210';
    for (const id of [ID, OTHER]) mkdirSync(join(data, 'server-devices', id), { recursive: true });
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify([{ id: ID, person: 'p', name: 'Cy', kind: 'vouched', created: Date.now() }, { id: OTHER, person: 'q', name: 'Di', kind: 'vouched', created: Date.now() }]));
    writeFileSync(join(data, 'server-devices', ID, 'signing.json'), 'not a key');
    const key = 'cd'.repeat(32);
    writeFileSync(join(data, 'server-devices', OTHER, 'signing.json'), JSON.stringify({ publicKey: key }));
    const logged: string[] = [];
    const server = { keysEnded: async (asked: { person: string; key: string }[]) => asked.map((a) => (a.key === key ? 'dropped' : null)) };
    const s = new ServerDevices({ data, server: server as never, name: 'Test server', peers: {}, log: (m) => logged.push(m) });
    await s.start();
    open.push(s);
    await s.sweepNow();
    expect(s.get(ID)).not.toBeNull();
    expect(s.get(OTHER)).toBeNull();
    expect(logged.some((m) => m.includes("Cy's server device's key could not be read"))).toBe(true);
    expect(logged.some((m) => m.includes("Di's server device was blocked in a workspace: removed"))).toBe(true);
  });
});

describe('work its person started', () => {
  it('keeps a server device running after its last page closed, until it is done or a day has gone (0710)', async () => {
    const { serverDevices: s } = await serverDevices();
    const running = (s as unknown as { running: Map<string, unknown> }).running;
    let working = true;
    let closed = 0;
    // Its process as the server reaches it (0795): only what the sweep asks of it.
    const start = () => running.set(ID, { proc: { workUnderWay: async () => working, stop: async () => void closed++ }, seen: Date.now(), sockets: 0, looked: Date.now() });
    start();

    // An hour after its last request, a run still going: it runs on.
    later(3600_000);
    await s.sweepNow();
    expect(running.has(ID)).toBe(true);
    expect(closed).toBe(0);

    // The run done: stopped at the next look, as one unused.
    working = false;
    await s.sweepNow();
    expect(running.has(ID)).toBe(false);
    expect(closed).toBe(1);

    // Work that goes on past a day: stopped all the same.
    vi.useRealTimers();
    working = true;
    start();
    later(25 * 3600_000);
    await s.sweepNow();
    expect(running.has(ID)).toBe(false);
    expect(closed).toBe(2);
  });
});

describe('a session run out by time', () => {
  it('has the rooms it opened closed at the next look over the server devices, as one signed out does (0613 M8)', async () => {
    const { serverDevices: s } = await serverDevices();
    // Its process running, with a room open (none started: only what the sweep asks of it).
    (s as unknown as { running: Map<string, unknown> }).running.set(ID, { proc: { workUnderWay: async () => false, stop: async () => null }, seen: Date.now(), sockets: 0, looked: Date.now() });
    s.touch(ID, 1);
    const ended: string[] = [];
    s.onSessionsEnded(async (id) => void ended.push(id));
    await s.newSession(ID, 'A browser');
    // Unused for longer than a session lasts: nothing ended it, it ran out.
    later(15 * 24 * 3600_000);
    expect(await s.sessions(ID)).toEqual([]);
    await s.sweepNow();
    // The web side told, which closes the WebSockets of sessions no longer live (Web.endSockets).
    expect(ended).toEqual([ID]);
    // A server device with no room open is not asked.
    s.touch(ID, -1);
    await s.sweepNow();
    expect(ended).toEqual([ID]);
  });
});

describe('an account’s person’s passkeys (0713: one store)', () => {
  it('are their account’s, the server device’s own joined to them once, and back in its folder as the account goes', async () => {
    const data = mkdtempSync(join(tmpdir(), 'kuraa-server-devices-'));
    dirs.push(data);
    const person = 'aa'.repeat(32);
    const dir = join(data, 'server-devices', ID);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify([{ id: ID, person, name: 'Cy', kind: 'vouched', created: Date.now() }]));
    // As before 0713: the account's passkeys in accounts.json, the server device's in its folder, one of them in both.
    writeFileSync(join(dir, 'passkeys.json'), JSON.stringify([{ ...passkey('both'), counter: 3, lastUsed: 5, vault: 'wrap1:device' }, { ...passkey('page'), vault: 'wrap1:page' }]));
    const file = join(data, 'accounts.json');
    const account = { email: 'cy@example.org', person, name: 'Cy', events: [], key: '00', passkeys: [{ ...passkey('both'), counter: 1, lastUsed: 2 }, { ...passkey('app'), byEmail: true }], devices: [], made: 1, changed: 1 };
    writeFileSync(file, JSON.stringify({ accounts: { [account.email]: account } }));
    const mails: Mail[] = [];
    const accounts = new Accounts({ file, mail: async (m) => void mails.push(m), serverKey: 'ee'.repeat(32), name: 'Test server', origin: 'https://test.example.org' });
    let kept = true;
    const logged: string[] = [];
    const s = new ServerDevices({ data, server: {} as never, name: 'Test server', peers: {}, passkeysOf: async (p) => (kept ? accounts.passkeyStore(p) : null), log: (m) => logged.push(m) });
    await s.start();
    open.push(s);
    const inAccount = () => (JSON.parse(readFileSync(file, 'utf8')) as { accounts: Record<string, { passkeys: (Passkey & { byEmail?: true })[] }> }).accounts[account.email]!.passkeys;

    // Joined once, as the server starts: one record for the passkey kept twice, its wrap of the server device's vault and
    // its later use kept; the server device's own file gone. Again, nothing.
    expect(await s.joinPasskeys()).toBe(1);
    expect(existsSync(join(dir, 'passkeys.json'))).toBe(false);
    expect(inAccount().map((p) => p.id).sort()).toEqual(['app', 'both', 'page']);
    expect(inAccount().find((p) => p.id === 'both')).toMatchObject({ vault: 'wrap1:device', counter: 3, lastUsed: 5 });
    expect(logged.some((m) => m.includes('joined to their account'))).toBe(true);
    expect(await s.joinPasskeys()).toBe(0);

    // The server device's passkeys are the account's: listed, found, used, added and removed there, nowhere else.
    expect((await s.passkeys(ID)).map((p) => p.id).sort()).toEqual(['app', 'both', 'page']);
    expect((await s.findPasskey('app'))?.serverDevice.id).toBe(ID);
    await s.usedPasskey(ID, 'app', 9);
    expect(inAccount().find((p) => p.id === 'app')!.counter).toBe(9);
    await s.addPasskey(ID, passkey('new'));
    expect(inAccount().map((p) => p.id)).toContain('new');
    expect(mails.at(-1)!.subject).toBe('A passkey was made for your account on Test server');
    const signedIn = await s.newSession(ID, 'A browser', { credential: 'page' });
    await s.removePasskey(ID, 'page');
    expect(inAccount().map((p) => p.id)).not.toContain('page');
    expect(await s.sessionOf(signedIn)).toBeNull();
    expect(existsSync(join(dir, 'passkeys.json'))).toBe(false);
    // One removed by an act of the identity, in the account: the sessions it signed in ended here too.
    const byApp = await s.newSession(ID, 'A browser', { credential: 'app' });
    await s.passkeyGone(person, 'app');
    expect(await s.sessionOf(byApp)).toBeNull();

    // The account going: its passkeys kept in the server device's folder, nothing of the account's with them.
    await s.accountGone(person, inAccount());
    kept = false;
    expect((await s.passkeys(ID)).map((p) => p.id).sort()).toEqual(['app', 'both', 'new']);
    expect(readFileSync(join(dir, 'passkeys.json'), 'utf8')).not.toContain('byEmail');
    expect((await s.passkeys(ID)).find((p) => p.id === 'both')!.vault).toBe('wrap1:device');
  });

  it('are given back to the server device as the server starts with accounts off, and joined again as they are on', async () => {
    const data = mkdtempSync(join(tmpdir(), 'kuraa-server-devices-'));
    dirs.push(data);
    const person = 'bb'.repeat(32);
    const dir = join(data, 'server-devices', ID);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify([{ id: ID, person, name: 'Cy', kind: 'vouched', created: Date.now() }]));
    // A server device sealed by its passkey's PRF (0709), the passkey in its own folder, as before 0713.
    const made = newServerDeviceVault(ID);
    await writeServerDeviceVault(dir, made.file);
    const prf = randomBytes(32);
    const lostPrf = randomBytes(32);
    writeFileSync(join(dir, 'passkeys.json'), JSON.stringify([{ ...passkey('mine'), vault: wrapServerDevice(ID, made.vault, prf, passkeyWrap('mine')) }, { ...passkey('lost'), vault: wrapServerDevice(ID, made.vault, lostPrf, passkeyWrap('lost')) }]));
    const file = join(data, 'accounts.json');
    writeFileSync(file, JSON.stringify({ accounts: { 'cy@example.org': { email: 'cy@example.org', person, name: 'Cy', events: [], key: '00', passkeys: [{ ...passkey('unused'), byEmail: true }], devices: [], made: 1, changed: 1 } } }));
    const start = async (on: boolean) => {
      const accounts = on ? new Accounts({ file, mail: async () => undefined, serverKey: 'ee'.repeat(32), name: 'Test server', origin: 'https://test.example.org' }) : null;
      const s = new ServerDevices({ data, server: {} as never, name: 'Test server', peers: {}, passkeysOf: async (p) => (accounts ? accounts.passkeyStore(p) : null) });
      await s.start();
      open.push(s);
      if (on) await s.joinPasskeys();
      else await s.giveBackPasskeys(file);
      return s;
    };
    const signsIn = async (s: ServerDevices) => (await s.unlock(ID, { passkey: (await s.findPasskey('mine'))!.passkey.id, prf }))?.equals(made.vault);

    // Accounts on: the passkey joined to the account's, and signs in from there.
    const on = await start(true);
    expect(existsSync(join(dir, 'passkeys.json'))).toBe(false);
    expect(await signsIn(on)).toBe(true);
    await on.close();

    // Started with accounts off: given back to the server device (only the one that opens it), and it signs in. Once.
    const off = await start(false);
    expect((await off.passkeys(ID)).map((p) => p.id).sort()).toEqual(['lost', 'mine']);
    expect(await signsIn(off)).toBe(true);
    expect(await off.giveBackPasskeys(file)).toBe(0);
    // A lost device's passkey removed on the page while accounts are off: its session ended, and never given back again.
    const lostSession = await off.newSession(ID, 'A browser', { credential: 'lost' });
    await off.removePasskey(ID, 'lost');
    expect(await off.sessionOf(lostSession)).toBeNull();
    await off.close();
    const offAgain = await start(false);
    expect((await offAgain.passkeys(ID)).map((p) => p.id)).toEqual(['mine']);
    await offAgain.close();

    // Accounts on again: joined again, the account's one store, without the passkey removed meanwhile.
    const again = await start(true);
    expect(existsSync(join(dir, 'passkeys.json'))).toBe(false);
    expect(existsSync(join(dir, 'passkeys-given.json'))).toBe(false);
    expect((await again.passkeys(ID)).map((p) => p.id).sort()).toEqual(['mine', 'unused']);
    expect(await signsIn(again)).toBe(true);
  });
});

describe('a new server device’s own vault key (0709)', () => {
  it('opens it only for the way it was made for, never for whichever passkey signs in meanwhile (0969, S-4)', async () => {
    const { serverDevices: s, dir } = await serverDevices();
    const made = newServerDeviceVault(ID);
    await writeServerDeviceVault(dir, made.file);
    // As approve() keeps it, for the first passkey its person makes by their device's link, or their account.
    (s as unknown as { fresh: Map<string, { vault: Buffer; at: number }> }).fresh.set(ID, { vault: made.vault, at: Date.now() });
    await s.addPasskey(ID, passkey('other'));
    await expect(s.unlock(ID, { passkey: 'other', prf: randomBytes(32) })).rejects.toThrow();
    await expect(s.unlock(ID, { prf: randomBytes(32) })).rejects.toThrow();
    expect((await s.unlock(ID, { prf: randomBytes(32), fresh: true }))?.equals(made.vault)).toBe(true);
  });
});

describe('a server device removed', () => {
  it('is started by no request that comes while it is removed (1000 B10)', async () => {
    const { serverDevices: s, dir } = await serverDevices();
    // No process here: one asked to start is noted, and refused.
    const started = vi.spyOn(ServerDeviceProcess, 'start').mockImplementation(async () => {
      throw new Error('started');
    });
    try {
      const removed = s.remove(ID);
      const asked = s.open(ID).then(() => 'opened', (e: Error) => e.message);
      await removed;
      expect(await asked).toBe('No such server device');
      expect(started).not.toHaveBeenCalled();
      expect(s.get(ID)).toBeNull();
      expect(existsSync(dir)).toBe(false);
    } finally {
      started.mockRestore();
    }
  });
});

describe('server devices starting at once (1000 B5)', () => {
  const ids = [1, 2, 3, 4, 5, 6, 7].map((n) => String(n).repeat(16));
  const nameOf = (id: string) => `P${id[0]}`;
  type Held = { id: string; ready: () => void; fail: (e: Error) => void };
  /** Seven people's server devices, each start held open by the test: those begun, and their names (sorted: four begin together). */
  async function held(): Promise<{ s: ServerDevices; data: string; begun: Held[]; start: (i: number) => Held; stopped: string[]; names: () => string[] }> {
    const data = mkdtempSync(join(tmpdir(), 'kuraa-server-devices-'));
    dirs.push(data);
    for (const id of ids) mkdirSync(join(data, 'server-devices', id), { recursive: true });
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify(ids.map((id) => ({ id, person: `p${id[0]}`, name: nameOf(id), kind: 'vouched', created: Date.now() }))));
    const begun: Held[] = [];
    const stopped: string[] = [];
    vi.spyOn(ServerDeviceProcess, 'start').mockImplementation(({ id }) => new Promise((resolve, reject) => {
      const proc = { unwell: null, said: null, exit: () => undefined, stop: async () => void stopped.push(nameOf(id)) } as unknown as ServerDeviceProcess;
      begun.push({ id, ready: () => resolve(proc), fail: reject });
    }));
    const s = new ServerDevices({ data, server: { workspacesOf: async () => [] } as never, name: 'Test server', peers: {} });
    await s.start();
    return { s, data, begun, start: (i) => begun.find((b) => b.id === ids[i])!, stopped, names: () => begun.map((b) => nameOf(b.id)).sort() };
  }
  /** What is under way given the time to go on, had it been going to. */
  const settle = () => new Promise((r) => setTimeout(r, 50));
  const said = (p: Promise<unknown>) => p.then(() => 'opened', (e: Error) => e.message);
  afterEach(() => void vi.restoreAllMocks());

  it('are four, the rest in turn; one frees its turn as it is ready, or fails; one running or starting waits for none', async () => {
    const { s, begun, start, names } = await held();
    const keys: string[] = [];
    const ask = (i: number) => s.open(ids[i]!, async () => {
      keys.push(nameOf(ids[i]!));
      return null;
    });
    const asks = ids.map((_, i) => ask(i));
    const results = asks.map(said);
    await vi.waitFor(() => expect(names()).toEqual(['P1', 'P2', 'P3', 'P4']));
    // Asked again, one starting and one waiting: the same start each, no second.
    const again = [ask(0), ask(4)];
    await settle();
    expect(names()).toHaveLength(4);
    // What opens one's keys is not asked for while it waits.
    expect(keys.sort()).toEqual(['P1', 'P2', 'P3', 'P4']);

    start(1).ready();
    await asks[1];
    await vi.waitFor(() => expect(names()).toEqual(['P1', 'P2', 'P3', 'P4', 'P5']));
    // One running is given at once, with four starting and two waiting.
    expect(await ask(1)).toBe(await asks[1]);
    start(2).fail(new Error('no hub'));
    expect(await results[2]).toBe('no hub');
    await vi.waitFor(() => expect(names()).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']));
    start(0).ready();
    await vi.waitFor(() => expect(names()).toHaveLength(7));
    for (const b of begun) b.ready();
    expect(await Promise.all(results)).toEqual(['opened', 'opened', 'no hub', 'opened', 'opened', 'opened', 'opened']);
    expect(await again[0]).toBe(await asks[0]);
    expect(await again[1]).toBe(await asks[4]);
    expect(names()).toHaveLength(7);
    await s.close();
  });

  it('one waiting is not started after it is stopped or removed, nor any once the server closes', async () => {
    const { s, data, begun, stopped, names } = await held();
    const results = ids.map((id) => said(s.open(id)));
    await vi.waitFor(() => expect(names()).toHaveLength(4));
    // Neither waits for a turn that may be long in coming.
    await s.stop(ids[4]!);
    expect(await results[4]).toBe('This server device was stopped before it started: try again');
    await s.remove(ids[5]!);
    expect(await results[5]).toBe('No such server device');
    expect(existsSync(join(data, 'server-devices', ids[5]!))).toBe(false);

    const closed = s.close();
    expect(await results[6]).toBe('This server is stopping');
    const late = said(s.open(ids[4]!));
    for (const b of begun) b.ready();
    await closed;
    expect(await late).toBe('This server is stopping');
    await settle();
    expect(names()).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(stopped.sort()).toEqual(['P1', 'P2', 'P3', 'P4']);
  });

  it('one asked for twice as it waits, the first ask’s session ended meanwhile, starts by the second’s', async () => {
    const { s, data, begun, start, names } = await held();
    const { file, vault } = newServerDeviceVault(ids[4]!);
    await writeServerDeviceVault(join(data, 'server-devices', ids[4]!), file);
    const others = ids.slice(0, 4).map((id) => said(s.open(id)));
    await vi.waitFor(() => expect(names()).toHaveLength(4));
    const first = said(s.open(ids[4]!, async () => null));
    const second = said(s.open(ids[4]!, async () => vault));
    start(0).ready();
    expect(await first).toBe('Sign in again with a passkey to open your keys here');
    await vi.waitFor(() => expect(names()).toHaveLength(5));
    for (const b of begun) b.ready();
    expect(await second).toBe('opened');
    await Promise.all(others);
    await s.close();
  });
});
