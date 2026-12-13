// A seat's files changed at once from several requests (0170): each change made to the files as the last left them,
// none lost, and a session ended never brought back by a change that read it before it ended. Its passkeys and
// sessions read from the disk once and kept, each change written there first (0613 2H).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Seats, type Passkey } from '../src/seats.js';

const ID = '0123456789abcdef';
const dirs: string[] = [];
const open: Seats[] = [];

afterEach(async () => {
  vi.useRealTimers();
  for (const s of open.splice(0)) await s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A server's seats, with one seat (no hub started: only its files are used). */
async function seats(data?: string): Promise<{ seats: Seats; dir: string; data: string }> {
  if (!data) {
    data = mkdtempSync(join(tmpdir(), 'kuraa-seats-'));
    dirs.push(data);
    mkdirSync(join(data, 'seats', ID), { recursive: true });
    writeFileSync(join(data, 'seats', 'index.json'), JSON.stringify([{ id: ID, person: 'p', name: 'Cy', kind: 'vouched', created: Date.now() }]));
  }
  const s = new Seats({ data, server: {} as never, name: 'Test server', peers: {} });
  await s.start();
  open.push(s);
  return { seats: s, dir: join(data, 'seats', ID), data };
}

/** The clock moved on by `ms` (Date alone: the files are written as ever). */
function later(ms: number): void {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });
}

const passkey = (id: string): Passkey => ({ id, publicKey: 'k', counter: 0, created: Date.now(), lastUsed: null, label: 'A browser' });

describe('a seat’s files, changed at once', () => {
  it('keeps every change to its sessions, and an ended session ended', async () => {
    const { seats: s } = await seats();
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
    const { seats: s } = await seats();
    await s.addPasskey(ID, passkey('one'));
    await Promise.all([s.addPasskey(ID, passkey('two')), s.usedPasskey(ID, 'one', 5), s.addPasskey(ID, passkey('three'))]);
    const kept = await s.passkeys(ID);
    expect(kept.map((p) => p.id).sort()).toEqual(['one', 'three', 'two']);
    expect(kept.find((p) => p.id === 'one')!.counter).toBe(5);
  });
});

describe('a seat’s passkeys and sessions, kept (0613 2H)', () => {
  it('are read from the disk once, each change written there first, and what is read is not what is kept', async () => {
    const { seats: s, dir, data } = await seats();
    const token = await s.newSession(ID, 'A browser');
    await s.addPasskey(ID, passkey('one'));
    expect((await s.findPasskey('one'))?.seat.id).toBe(ID);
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
    const again = (await seats(data)).seats;
    expect(await again.sessionOf(token)).toBeNull();
    expect(await again.sessionOf(other)).not.toBeNull();
    expect((await again.findPasskey('one'))?.passkey.counter).toBe(7);
  });
});

describe('a seat no longer its person’s', () => {
  it('is removed, its sessions with it, once their identity no longer keeps its key (0709: a move that left it out)', async () => {
    const data = mkdtempSync(join(tmpdir(), 'kuraa-seats-'));
    dirs.push(data);
    mkdirSync(join(data, 'seats', ID), { recursive: true });
    writeFileSync(join(data, 'seats', 'index.json'), JSON.stringify([{ id: ID, person: 'p', name: 'Cy', kind: 'vouched', created: Date.now() }]));
    const key = 'ab'.repeat(32);
    writeFileSync(join(data, 'seats', ID, 'signing.json'), JSON.stringify({ publicKey: key }));
    const leftOut = new Set<string>();
    const server = { keyDropped: async () => false, keyRevoked: async () => false, keyLeftOut: async (person: string, k: string) => leftOut.has(`${person} ${k}`) };
    const s = new Seats({ data, server: server as never, name: 'Test server', peers: {} });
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
});

describe('work its person started', () => {
  it('keeps a seat running after its last page closed, until it is done or a day has gone (0710)', async () => {
    const { seats: s } = await seats();
    const running = (s as unknown as { running: Map<string, unknown> }).running;
    let working = true;
    let closed = 0;
    const start = () => running.set(ID, { hub: { hub: { workUnderWay: () => working }, close: async () => void closed++ }, seen: Date.now(), sockets: 0, looked: Date.now() });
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
  it('has the rooms it opened closed at the next look over the seats, as one signed out does (0613 M8)', async () => {
    const { seats: s } = await seats();
    // Its hub running, with a room open (no hub started: only what the sweep asks of it).
    (s as unknown as { running: Map<string, unknown> }).running.set(ID, { hub: { hub: { workUnderWay: () => false }, close: async () => undefined }, seen: Date.now(), sockets: 0, looked: Date.now() });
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
    // A seat with no room open is not asked.
    s.touch(ID, -1);
    await s.sweepNow();
    expect(ended).toEqual([ID]);
  });
});
