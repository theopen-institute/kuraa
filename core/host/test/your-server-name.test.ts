// A server's name follows the server (0645): each answer says its name as it is now, and the entry kept in your
// settings takes it where it differs, sealed as before, its role kept beside it; an answer saying none, or no name this
// app takes, leaves it as it was. And your role there read from its refusal by its code (1000 R5), not its words. The
// server itself is stood in for: its answers are given here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddAnswer } from '../src/serverAdmin.js';
import type { Person } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import type { ServerKeys } from '../src/serverEntry.js';
import type { ServerWrite } from '../src/you.js';

const answers: AddAnswer[] = [];
vi.mock('../src/peers/serverAdd.js', async (original) => {
  const real = await original<typeof import('../src/peers/serverAdd.js')>();
  return {
    ...real,
    holdDht: async () => async () => undefined,
    // A refusal thrown as askServer throws it (its words, and its code where it says one).
    askServer: async () => {
      const a = answers.shift();
      if (!a) throw new Error('No answer given');
      if (a.t === 'refused') throw new real.ServerAskError(`The server refused: ${a.message}`, 'refused', a.code);
      return a;
    },
  };
});

const { YourServers } = await import('../src/yourServers.js');
const { openServers } = await import('../src/serverEntry.js');
const { ensureSealKey, seal } = await import('../src/sealing.js');
const { changeServers, readServerEntries, serverSetting } = await import('../src/you.js');

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  answers.length = 0;
});

const KEY = 'ab'.repeat(32);
const AT = 'cd'.repeat(32);

/** Ada's servers on one computer: her settings' store as a record, one server in it as paired by `kuraa.mateo.lol`. */
async function setUp() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-server-name-'));
  dirs.push(dir);
  const personFile = join(dir, 'person.json');
  const key = await ensureSealKey(personFile);
  let kept = '';
  const changes: Record<string, ServerWrite>[] = [];
  const apply = (change: Record<string, ServerWrite>) => {
    if (!Object.keys(change).length) return;
    changes.push(change);
    kept = changeServers(kept, change, Date.now());
  };
  // As the store's host has it: its changes one at a time, each reading the file as its turn comes; a read takes a
  // moment, as the file is read from the disk.
  let turn = Promise.resolve();
  const inTurn = (fn: () => Promise<void>) => {
    const done = turn.then(fn);
    turn = done.catch(() => undefined);
    return done;
  };
  const moment = () => new Promise<void>((resolveRead) => setImmediate(resolveRead));
  const store = {
    servers: async () => {
      await moment();
      return readServerEntries(kept);
    },
    changeServersBy: (fn: (servers: ServerKeys) => Record<string, ServerWrite>) => inTurn(async () => {
      await moment();
      apply(fn(readServerEntries(kept)));
    }),
  };
  // As a Kuraa before 0.37 kept it, all in one value.
  kept = changeServers('', { [KEY]: seal(key, { name: 'kuraa.mateo.lol', key: KEY, at: AT, newWorkspaces: true, paired: 1, role: 'owner' }, serverSetting(KEY)) }, 1000);
  const ada = { name: 'Ada', id: 'ee'.repeat(32), publicKey: Buffer.alloc(32), secretKey: Buffer.alloc(64, 1) } as unknown as Person;
  const servers = new YourServers({ store: () => store, person: async () => ada, keys: new PersonKeys(personFile), redeem: async () => '', bootstrap: () => undefined, log: () => undefined });
  /** The entry as sealed in the store, opened. */
  const sealed = () => openServers([key], readServerEntries(kept))[0];
  return { servers, sealed, changes };
}

const people = (o: { you?: 'owner' | 'admin'; name?: unknown } = {}): AddAnswer =>
  ({ t: 'people', owner: null, admins: [], you: o.you ?? 'owner', ...(o.name !== undefined ? { name: o.name } : {}) }) as AddAnswer;

describe('a server’s name, as it says it (0645)', () => {
  it('takes the name a server says as it answers, sealed in your settings with its role; one saying none, or no name, leaves it', async () => {
    const { servers, sealed, changes } = await setUp();

    // Its domain changed, and it says so as You asks whether it is reached; its role there changed too.
    answers.push(people({ you: 'admin', name: 'kuraa.theopen.institute' }));
    expect(await servers.status(KEY)).toMatchObject({ name: 'kuraa.theopen.institute', reached: true, role: 'admin' });
    expect(sealed()).toMatchObject({ name: 'kuraa.theopen.institute', role: 'admin', newWorkspaces: true, paired: 1 });
    expect((await servers.list())!.map((s) => s.name)).toEqual(['kuraa.theopen.institute']);

    // Renamed from its settings, and restarted: its People… answer says the new name.
    answers.push(people({ you: 'admin', name: 'Mateo’s server' }));
    await servers.people(KEY, { fresh: true });
    expect(sealed()).toMatchObject({ name: 'Mateo’s server', role: 'admin' });

    // Said the same again: nothing written.
    const written = changes.length;
    answers.push(people({ you: 'admin', name: 'Mateo’s server' }));
    await servers.people(KEY, { fresh: true });
    expect(changes.length).toBe(written);

    // A server before 0645, saying no name; one saying what is not a name: the name kept stays.
    answers.push(people({ you: 'admin' }));
    await servers.people(KEY, { fresh: true });
    for (const name of ['', '   ', 'x'.repeat(201), 42]) {
      answers.push(people({ you: 'admin', name }));
      await servers.people(KEY, { fresh: true });
    }
    expect(sealed()).toMatchObject({ name: 'Mateo’s server', role: 'admin' });
    expect(changes.length).toBe(written);
    expect(answers).toEqual([]);
  });
});

describe('your role on a server, as its refusal says it (1000 R5)', () => {
  const refused = (message: string, code?: 'no-role' | 'not-owner'): AddAnswer => ({ t: 'refused', message, ...(code ? { code } : {}) });

  it('is none where the server refuses for want of one, by its code, whatever its words', async () => {
    const { servers, sealed } = await setUp();
    // Its words put otherwise (a newer server's, or another apostrophe): the code says it.
    answers.push(refused('you have no role here any more', 'no-role'));
    expect(await servers.status(KEY)).toEqual({ name: 'kuraa.mateo.lol', reached: true, role: null });
    expect(sealed()!.role).toBeUndefined();
    // Asked again at once, not taken as reached a moment ago: it said you had no role.
    answers.push(people({ you: 'admin' }));
    expect(await servers.status(KEY)).toMatchObject({ reached: true, role: 'admin' });
    expect(sealed()!.role).toBe('admin');
  });

  it('is kept where it refuses for another reason, though its words name the owner', async () => {
    const { servers, sealed } = await setUp();
    answers.push(refused('only the server’s owner may do that; not this server’s owner', 'not-owner'));
    await expect(servers.admin.settings(KEY)).rejects.toMatchObject({ status: 400 });
    expect(sealed()!.role).toBe('owner');
  });

  it('is none from a server before the code, by its words', async () => {
    const { servers, sealed } = await setUp();
    answers.push(refused('you are not this server’s owner or an admin: pair it again'));
    await expect(servers.people(KEY, { fresh: true })).rejects.toMatchObject({ status: 400 });
    expect(sealed()!.role).toBeUndefined();
  });
});

describe('a server’s entry, changed by two at once (1000 R5)', () => {
  it('keeps each change: the hub’s hourly marks and what a page asks, made while the others are', async () => {
    const { servers, sealed } = await setUp();
    // The workspace handed to the server keeping your identity, those it gives you to keep, one joined, and new
    // workspaces no longer going to it, all at once: each read before the others wrote, none written over.
    await Promise.all([servers.markHanded(KEY, 'handed-1'), servers.setKept(KEY, ['kept-1']), servers.markJoined(KEY, 'joined-1'), servers.set(KEY, { newWorkspaces: false })]);
    expect(sealed()).toMatchObject({ handed: ['handed-1'], kept: ['kept-1'], joined: ['joined-1'], newWorkspaces: false, role: 'owner' });
    // And your role there as it says, while another workspace is handed to it.
    answers.push(people({ you: 'admin' }));
    await Promise.all([servers.status(KEY), servers.markHanded(KEY, 'handed-2')]);
    expect(sealed()).toMatchObject({ handed: ['handed-1', 'handed-2'], role: 'admin', kept: ['kept-1'], joined: ['joined-1'] });
  });
});
