// Retiring an identity (1010), what it does not do by itself: leave behind a workspace or server that cannot pass on,
// go on while one failed or came since, or pass anything before its person agrees; and stopping it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HubRetire, type HubRetirePort } from '../src/hub-retire.js';
import type { Entry } from '../src/hub-types.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { createPerson } from '../src/peers/person.js';
import type { SuccessorHere, TakenServer } from '../src/takenOver.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
async function someone(name: string) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-retire-plan-'));
  dirs.push(dir);
  const file = join(dir, 'person.json');
  const person = await createPerson(name, file);
  return { dir, file, id: person.id, keys: new PersonKeys(file) };
}
const server = (key: string, name: string): TakenServer => ({ line: { key, name } as TakenServer['line'], role: 'admin' });

async function setUp(o: Partial<HubRetirePort>) {
  const [old, grace, bo] = [await someone('Ada'), await someone('Grace'), await someone('Bo')];
  const here = (k: PersonKeys) => ({ said: () => k.successorSaid('Laptop'), held: async () => new Set(['ws']), lists: async () => false, keepServers: async () => undefined, takeOver: async () => undefined }) as unknown as SuccessorHere;
  const left = vi.fn(async () => undefined);
  const retire = new HubRetire({
    personFile: old.file, keys: old.keys, hosts: new Map(), entries: () => [], opened: async () => undefined, sourceOf: async () => null,
    people: () => ({ folder: 'ada', switchTo: left, successorHere: async (f: string) => (f === 'grace' ? here(grace.keys) : f === 'bo' ? here(bo.keys) : null) }) as never,
    elsewhere: async () => [], servers: async () => [], reached: async () => true, passServer: async () => undefined, knownKeys: async () => [], remove: async () => undefined, reopen: async () => undefined,
    closing: () => false, log: () => undefined, ...o,
  });
  return { retire, left, id: old.id, kept: () => existsSync(join(old.dir, 'retiring.json')) };
}

describe('retiring an identity, what is said first (1010)', () => {
  it('leaves nothing behind unsaid: a workspace not open, one on another device alone, a server not reached', async () => {
    const passed: string[] = [];
    const { retire, kept } = await setUp({
      entries: () => [{ id: 'w1', name: 'Closed', dir: '/nowhere' } as Entry],
      elsewhere: async () => [{ id: 'w2', name: 'On the laptop', on: ['Laptop'] }],
      servers: async () => [server('k1', 'Away'), server('k2', 'Near')],
      reached: async (key) => key === 'k2',
      passServer: async (s) => void passed.push(s.line.name),
    });
    const plan = await retire.plan({ folder: 'grace' });
    expect(plan.workspaces).toMatchObject([{ id: 'w1', stays: 'closed' }]);
    expect(plan.servers).toMatchObject([{ key: 'k1', stays: 'unreached' }, { key: 'k2' }]);
    await expect(retire.retire({ folder: 'grace' }, ['w1', 'k1'])).rejects.toThrow(/On the laptop/);
    expect([kept(), passed]).toEqual([false, []]);
    await retire.retire({ folder: 'grace' }, ['w1', 'w2', 'k1']);
    expect(passed).toEqual(['Near']);
    expect(await retire.shown()).toEqual({ to: { id: expect.any(String), name: 'Grace' }, waiting: [] });
  });

  it('does not sign out while a server’s role could not be passed; tried again into the same identity, and no other', async () => {
    let fails = true;
    const { retire, left } = await setUp({
      servers: async () => [server('k1', 'Near')],
      passServer: async () => {
        if (fails) throw new Error('it is full');
      },
    });
    await retire.retire({ folder: 'grace' }, []);
    expect(await retire.shown()).toMatchObject({ waiting: [{ name: 'Near', why: 'again' }] });
    await expect(retire.plan({ folder: 'bo' })).rejects.toThrow(/retiring into Grace/);
    await retire.start();
    await new Promise((r) => setTimeout(r, 200));
    expect(left).not.toHaveBeenCalled();
    fails = false;
    await retire.retire({ folder: 'grace' }, []);
    await retire.start();
    await vi.waitFor(() => expect(left).toHaveBeenCalledWith('grace', expect.objectContaining({ deleteKeys: true })));
    retire.close();
  });

  it('waits for an admin, passes nothing as it plans, does not sign out past a workspace that came since, and is stopped by a word taken back', async () => {
    const entries = [{ id: 'w1', name: 'Thesis', dir: '/nowhere' } as Entry];
    const hosts = new Map<string, never>();
    let [unread, at] = [true, 'admin'];
    const [goOnAs, goOnAsMyself, leave, goingOnAs] = [vi.fn(async () => undefined), vi.fn(async () => undefined), vi.fn(async () => undefined), vi.fn(async () => at)];
    const policy = async () => {
      if (unread) throw new Error('too large');
      return { founded: true, role: (id: string) => (id === 'next' ? null : 'member'), isOwner: () => false, groups: new Map([['workspace', { get: (id: string) => (id === me ? 'member' : undefined) }]]), perms: new Map() };
    };
    let me = '';
    const peers = {
      node: { ws: { id: 'ws' }, policy: async () => ({ policy: await policy() }), identity: { policy, devices: async () => ({ in: new Map([['d', { person: to }]]) }) } },
      goOnAs, goOnAsMyself, goingOnAs, leave, onlyHere: async () => [], recordsNow: async () => new Set(), reachedSince: async () => undefined,
    };
    let to = '';
    hosts.set('w1', { host: { peers, serial: async (f: () => Promise<void>) => f(), commitAll: async () => undefined } } as never);
    const { retire, left, kept, id } = await setUp({ entries: () => entries, hosts });
    me = id;
    // Who is in it cannot be read: said, never taken for a workspace of no one's.
    const plan = await retire.plan({ folder: 'grace' });
    expect(plan.workspaces).toMatchObject([{ id: 'w1', stays: 'closed' }]);
    to = plan.to.id;
    unread = false;
    expect((await retire.plan({ folder: 'grace' })).workspaces).toMatchObject([{ id: 'w1', place: 'member', asks: true }]);
    expect([goOnAs, goingOnAs].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    await retire.retire({ folder: 'grace' }, []);
    expect(goOnAs).toHaveBeenCalledTimes(1);
    await retire.start();
    await vi.waitFor(async () => expect((await retire.shown())!.waiting).toEqual([{ id: 'w1', name: 'Thesis', why: 'admin' }]));
    await retire.stop();
    expect([goOnAsMyself.mock.calls.length, kept(), leave.mock.calls.length]).toEqual([1, false, 0]);

    // Again, answered this time; and one made meanwhile, which only its person passes on.
    await retire.retire({ folder: 'grace' }, []);
    at = 'ready';
    entries.push({ id: 'w2', name: 'New', dir: '/nowhere' } as Entry);
    await retire.start();
    await vi.waitFor(async () => expect((await retire.shown())!.waiting).toEqual([{ id: 'w2', name: 'New', why: 'again' }]));
    expect([leave.mock.calls.length, left.mock.calls.length]).toEqual([1, 0]);
    entries.pop();
    await retire.start();
    await vi.waitFor(() => expect(left).toHaveBeenCalled());
    retire.close();
  });

  /** A workspace open, this identity in it as `place` (null: out of it), the other in it or not; what holds its work, by whose devices do not count. */
  function workspace(o: { place: () => string | null; there: boolean; onlyHere: (but?: string) => string[] }) {
    const ids = { me: '', to: '' };
    const policy = async () => ({ founded: true, role: (id: string) => (id === ids.to ? (o.there ? 'member' : null) : id === ids.me ? o.place() : null), isOwner: () => false, groups: new Map([['workspace', new Map(o.place() ? [[ids.me, 'member']] : [])]]), perms: new Map() });
    const [leave, goOnAs] = [vi.fn(async () => undefined), vi.fn(async () => undefined)];
    const peers = {
      node: { ws: { id: 'ws' }, policy: async () => ({ policy: await policy() }), identity: { policy, devices: async () => ({ in: new Map([['d', { person: ids.to }]]) }) } },
      goOnAs, goingOnAs: async () => (o.place() ? 'ready' : 'gone'), leave, onlyHere: async (but?: string) => o.onlyHere(but), recordsNow: async () => new Set(), reachedSince: async () => undefined,
    };
    const hosts = new Map<string, never>([['w1', { host: { peers, serial: async (f: () => Promise<void>) => f(), commitAll: async () => undefined } } as never]]);
    return { ids, hosts, leave, goOnAs };
  }

  it('does not leave a workspace while only another device of its own holds its work, which leaves with it', async () => {
    let elsewhere = false;
    const asked: (string | undefined)[] = [];
    const w = workspace({ place: () => 'member', there: true, onlyHere: (but) => (asked.push(but), but === w.ids.me && !elsewhere ? ['main'] : []) });
    const { retire, left, id } = await setUp({ entries: () => [{ id: 'w1', name: 'Thesis', dir: '/nowhere' } as Entry], hosts: w.hosts });
    w.ids.me = id;
    w.ids.to = (await retire.plan({ folder: 'grace' })).to.id;
    await retire.retire({ folder: 'grace' }, []);
    await retire.start();
    await vi.waitFor(() => expect(asked).toEqual([id]));
    await new Promise((r) => setTimeout(r, 200));
    expect((await retire.shown())!.waiting).toEqual([{ id: 'w1', name: 'Thesis', why: 'way' }]);
    expect([w.leave.mock.calls.length, left.mock.calls.length]).toEqual([0, 0]);
    // Held by a device that stays.
    elsewhere = true;
    await retire.start();
    await vi.waitFor(() => expect(left).toHaveBeenCalled());
    expect(w.leave).toHaveBeenCalledTimes(1);
    retire.close();
  });

  it('retired again with a workspace left already, the other in it: signs out, not waiting for it for ever', async () => {
    let place: string | null = 'member';
    const w = workspace({ place: () => place, there: true, onlyHere: () => [] });
    w.leave.mockImplementation(async () => void (place = null));
    const { retire, left, id } = await setUp({ entries: () => [{ id: 'w1', name: 'Thesis', dir: '/nowhere' } as Entry], hosts: w.hosts, servers: async () => [server('k1', 'Near')], passServer: async () => {
      if (place) throw new Error('it is full');
    } });
    w.ids.me = id;
    w.ids.to = (await retire.plan({ folder: 'grace' })).to.id;
    // The workspace is left; the server's role could not be passed, so it is not signed out.
    await retire.retire({ folder: 'grace' }, []);
    await retire.start();
    await vi.waitFor(() => expect(w.leave).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () => expect((await retire.shown())!.waiting).toEqual([{ id: 'k1', name: 'Near', why: 'again' }]));
    // Again, for the server: the workspace left is nothing to wait for.
    expect((await retire.plan({ folder: 'grace' })).workspaces).toEqual([]);
    await retire.retire({ folder: 'grace' }, []);
    expect((await retire.shown())!.waiting).toEqual([]);
    await retire.start();
    await vi.waitFor(() => expect(left).toHaveBeenCalled());
    retire.close();
  });
});
