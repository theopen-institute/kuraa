// A seat's files changed at once from several requests (0170): each change made to the files as the last left them,
// none lost, and a session ended never brought back by a change that read it before it ended.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Seats, type Passkey, type Session } from '../src/seats.js';

const ID = '0123456789abcdef';
const dirs: string[] = [];
const open: Seats[] = [];

afterEach(async () => {
  for (const s of open.splice(0)) await s.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A server's seats, with one seat (no hub started: only its files are used). */
async function seats(): Promise<{ seats: Seats; dir: string }> {
  const data = mkdtempSync(join(tmpdir(), 'kuraa-seats-'));
  dirs.push(data);
  const dir = join(data, 'seats', ID);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(data, 'seats', 'index.json'), JSON.stringify([{ id: ID, person: 'p', name: 'Cy', kind: 'vouched', created: Date.now() }]));
  const s = new Seats({ data, server: {} as never, name: 'Test server', peers: {} });
  await s.start();
  open.push(s);
  return { seats: s, dir };
}

const passkey = (id: string): Passkey => ({ id, publicKey: 'k', counter: 0, created: Date.now(), lastUsed: null, label: 'A browser' });

describe('a seat’s files, changed at once', () => {
  it('keeps every change to its sessions, and an ended session ended', async () => {
    const { seats: s, dir } = await seats();
    const a = await s.newSession(ID, 'A browser');
    const b = await s.newSession(ID, 'A browser');
    // B last seen two hours ago (so that looking it up notes it seen, on the disk), A's person shown long ago.
    const file = join(dir, 'sessions.json');
    const list = JSON.parse(readFileSync(file, 'utf8')) as Session[];
    writeFileSync(file, JSON.stringify(list.map((x, i) => (i === 0 ? { ...x, verified: 1 } : { ...x, seen: Date.now() - 2 * 3600_000 }))));

    // B signed out as a request of its own looks it up, and A's person shows it is them again, all at once.
    const [, , c] = await Promise.all([s.sessionOf(b), s.endSessions(ID, { only: b }), s.newSession(ID, 'A browser'), s.verified(a)]);
    const left = await s.sessions(ID);
    expect(await s.sessionOf(b)).toBeNull();
    expect(left).toHaveLength(2);
    expect(await s.sessionOf(c)).not.toBeNull();
    expect((await s.sessionOf(a))!.session.verified).toBeGreaterThan(1);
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

describe('a session run out by time', () => {
  it('has the rooms it opened closed at the next look over the seats, as one signed out does (0613 M8)', async () => {
    const { seats: s, dir } = await seats();
    // Its hub running, with a room open (no hub started: only what the sweep asks of it).
    (s as unknown as { running: Map<string, unknown> }).running.set(ID, { hub: { close: async () => undefined }, seen: Date.now(), sockets: 0, looked: Date.now() });
    s.touch(ID, 1);
    const ended: string[] = [];
    s.onSessionsEnded(async (id) => void ended.push(id));
    await s.newSession(ID, 'A browser');
    // Unused for longer than a session lasts: nothing ended it, it ran out.
    const file = join(dir, 'sessions.json');
    const list = JSON.parse(readFileSync(file, 'utf8')) as Session[];
    writeFileSync(file, JSON.stringify(list.map((x) => ({ ...x, seen: Date.now() - 15 * 24 * 3600_000 }))));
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
