// The people on a device (0402, step 1): kept by folder, the first one too once the app starts (0705); signed out as on a
// first run; one hub at a time, the signed-in person's, switched in place on the same address.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DeviceHub, DeviceMemory, DevicePeople, FIRST, folderLabel, personFile, startHub, type PersonStart } from './kuraa-host.js';
import { pointerOf } from '../src/repositoryHome.js';
import { PeopleUnreadable } from '../src/devicePeople.js';
import { createPerson, homePersonFile, kuraaHome, recoveryLine, severalPeople, signingKey, signingFile } from '../src/peers/person.js';
import type { Platform } from '@kuraa-writer/platform-kit';
import { vouchedDevice } from './vouchedDevice.js';
import type { Report } from '../src/reports.js';
import type { RunningHub } from '../src/hub.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const dirs: string[] = [];
const was = process.env.KURAA_PERSON;
afterEach(() => {
  // A DeviceHub of several people turns the process's default person off (0479): on again for the next test.
  severalPeople(false);
  if (was === undefined) delete process.env.KURAA_PERSON;
  else process.env.KURAA_PERSON = was;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
  dirs.push(d);
  return d;
}

describe('the people on a device', () => {
  it('is the first person alone, where one person always was, until someone signs out', async () => {
    const root = join(temp(), 'kuraa');
    const people = new DevicePeople(join(root, 'people.json'));
    expect(people.signedIn()).toBe(FIRST);
    expect(people.personFileOf(FIRST)).toBe(join(root, 'person.json'));
    expect(await people.list()).toEqual([{ folder: FIRST, name: null, id: null, signedIn: true, keys: false }]);
    // Nothing written for it: a device as every device was before.
    expect(existsSync(people.file)).toBe(false);
    // Signing out with no one's identity here changes nothing: the device is on its first run already.
    expect(await people.signOut()).toBe(FIRST);
    expect(existsSync(people.file)).toBe(false);
  });

  it('signs out to a folder of no one’s, and back in, letting the empty one go', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    const ada = await createPerson('Ada', people.personFileOf(FIRST));

    const empty = await people.signOut();
    expect(empty).toMatch(/^[0-9a-f]{16}$/);
    expect(people.signedIn()).toBe(empty);
    expect(people.personFileOf(empty)).toBe(join(root, 'people', empty, 'person.json'));
    expect(existsSync(people.folderOf(empty))).toBe(true);
    expect(await people.list()).toEqual([
      { folder: FIRST, name: 'Ada', id: ada.id, signedIn: false, keys: true },
      { folder: empty, name: null, id: null, signedIn: true, keys: false },
    ]);
    // Signed out again with no one signed in: the same empty folder.
    expect(await people.signOut()).toBe(empty);

    // Ada chosen: the empty folder, and the app's for it, let go of.
    mkdirSync(DevicePeople.dataOf(data, empty), { recursive: true });
    await people.signIn(FIRST);
    expect(people.signedIn()).toBe(FIRST);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST]);
    expect(existsSync(people.folderOf(empty))).toBe(false);
    expect(existsSync(DevicePeople.dataOf(data, empty))).toBe(false);
    await expect(people.signIn('0123456789abcdef')).rejects.toThrow(/No one/);
  });

  it('keeps someone added, and reuses a folder of no one’s before making another', async () => {
    const root = join(temp(), 'kuraa');
    const people = new DevicePeople(join(root, 'people.json'));
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    // Grace signs out: a new folder, as hers holds her.
    const next = await people.signOut();
    expect(next).not.toBe(grace);
    // Grace chosen: the empty one let go of, Grace kept.
    await people.signIn(grace);
    expect((await people.list()).map((p) => [p.name, p.signedIn])).toEqual([['Ada', false], ['Grace', true]]);
  });

  it('never gives a folder someone was in to another, letting go of those no one is in (0637)', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    // Someone new who left before saying who they are, as a device kept them before 0637: listed, no one signed in to it.
    const left = '0123456789abcdef';
    const withLeft = (r = people.read()) => writeFileSync(people.file, JSON.stringify({ ...r, people: [...r.people, { folder: left, added: 1 }] }));
    withLeft();
    mkdirSync(people.folderOf(left), { recursive: true });
    mkdirSync(DevicePeople.dataOf(data, left), { recursive: true });

    // Someone new: a new folder, the one left let go of, with the app's for it (its hub's address among it).
    const fresh = await people.signInNew();
    expect(fresh).not.toBe(left);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST, fresh]);
    expect(existsSync(people.folderOf(left))).toBe(false);
    expect(existsSync(DevicePeople.dataOf(data, left))).toBe(false);

    // Signed out before saying who they are: theirs let go of too.
    mkdirSync(DevicePeople.dataOf(data, fresh), { recursive: true });
    expect(await people.signOutAlso(fresh)).toBe(true);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST]);
    expect(existsSync(people.folderOf(fresh))).toBe(false);
    expect(existsSync(DevicePeople.dataOf(data, fresh))).toBe(false);

    // Someone made beside the others is kept as they sign out.
    const grace = await people.signInNew();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signOutAlso(grace);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST, grace]);

    // As the app starts: one left over let go of, and nothing else.
    withLeft();
    expect(await people.tidy()).toEqual([left]);
    expect(await people.tidy()).toEqual([]);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST, grace]);

    // The window's person signing out: a new folder, the one left over not taken.
    withLeft();
    const empty = await people.signOut();
    expect([FIRST, grace, left]).not.toContain(empty);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST, grace, empty]);
  });

  it('keeps someone whose keys were deleted by name, their folder theirs, until they are back or forgotten', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const graceFolder = await people.signOut();
    const grace = await createPerson('Grace', people.personFileOf(graceFolder));
    const revoked = { key: 'a'.repeat(64), proof: 'b'.repeat(128), by: 'c'.repeat(64) };

    // Grace leaves with her keys: kept by name, signing in again.
    await people.keysDeleted(graceFolder, { name: 'Grace', id: grace.id, revoked: [revoked], events: grace.events });
    rmSync(people.personFileOf(graceFolder));
    expect((await people.list()).find((p) => p.folder === graceFolder)).toEqual({ folder: graceFolder, name: 'Grace', id: grace.id, signedIn: true, keys: false });
    // Signing out from her folder: a new one, hers kept for her.
    const empty = await people.signOut();
    expect(empty).not.toBe(graceFolder);
    await people.signIn(graceFolder);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST, graceFolder]);
    expect(people.awayOf(graceFolder)).toMatchObject({ name: 'Grace', id: grace.id });

    // Someone else's identity in her folder is not her back.
    const other = await createPerson('Bo', join(base, 'bo', 'person.json'));
    writeFileSync(people.personFileOf(graceFolder), readFileSync(join(base, 'bo', 'person.json')));
    expect(await people.arrived(graceFolder)).toBe(false);
    expect(people.awayOf(graceFolder)?.id).toBe(grace.id);
    expect(other.id).not.toBe(grace.id);
    // Hers (signed in again, vouched for by the device holding her identity): back, the revocation she left kept with her
    // identity, for every workspace to say.
    rmSync(people.personFileOf(graceFolder));
    await vouchedDevice(grace, people.personFileOf(graceFolder));
    expect(await people.arrived(graceFolder)).toBe(true);
    expect(people.awayOf(graceFolder)).toBeNull();
    expect(JSON.parse(readFileSync(join(people.folderOf(graceFolder), 'revoked.json'), 'utf8'))).toEqual([revoked]);

    // Forgotten: only someone away, and not while signed in; then off the list, with their folders.
    await expect(people.forget(graceFolder)).rejects.toThrow(/keys were deleted/);
    await people.keysDeleted(graceFolder, { name: 'Grace', id: grace.id, revoked: [], events: grace.events });
    await expect(people.forget(graceFolder)).rejects.toThrow(/signed in/);
    await people.signIn(FIRST);
    mkdirSync(DevicePeople.dataOf(data, graceFolder), { recursive: true });
    await people.forget(graceFolder);
    expect(people.read().people.map((p) => p.folder)).toEqual([FIRST]);
    expect(existsSync(people.folderOf(graceFolder))).toBe(false);
    expect(existsSync(DevicePeople.dataOf(data, graceFolder))).toBe(false);
  });

  it('reads a record that is not sound as what it can of it', () => {
    const root = join(temp(), 'kuraa');
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, 'people.json'), JSON.stringify({ v: 1, signedIn: '../x', people: [{ folder: '../x' }, { folder: '0123456789abcdef', added: 5 }, { folder: '0123456789abcdef' }] }));
    const people = new DevicePeople(join(root, 'people.json'));
    // Since 0705 a record need not list the first person in the device's folder: whoever it lists that is sound.
    expect(people.read()).toEqual({ v: 1, signedIn: '0123456789abcdef', people: [{ folder: '0123456789abcdef', added: 5 }] });
  });

  it('refuses a record there that is not one, never taking it for none, and moves nothing for it (0832)', async () => {
    const root = join(temp(), 'kuraa');
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, 'people.json'), 'not json');
    writeFileSync(join(root, 'person.json'), '{}');
    const people = new DevicePeople(join(root, 'people.json'));
    expect(() => people.signedIn()).toThrow(PeopleUnreadable);
    await expect(people.settle()).rejects.toThrow(PeopleUnreadable);
    // Left as it was: the list, and what was beside it, not moved into a new person's folder.
    expect(readFileSync(join(root, 'people.json'), 'utf8')).toBe('not json');
    expect(existsSync(join(root, 'person.json'))).toBe(true);
    expect(readdirSync(root).sort()).toEqual(['people.json', 'person.json']);
    // None at all: the first person alone, as on a new device.
    rmSync(join(root, 'people.json'));
    expect(people.signedIn()).toBe(FIRST);
  });

  it('moves the first person into a folder of their own as the app starts, once, the device’s own left where it is (0705)', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    const ada = await createPerson('Ada', people.personFileOf(FIRST));
    mkdirSync(join(root, 'features.device-remarkable'), { recursive: true });
    writeFileSync(join(root, 'features.device-remarkable', 'pairing.json'), '{}');
    for (const f of ['format.json', 'dht-nodes.json', 'relay.json', '.format.json.kuraa-tmp-01ab']) writeFileSync(join(root, f), '{}');
    for (const d of ['server', 'server-data', 'repositories']) mkdirSync(join(root, d));
    // Grace, added since, beside Ada.
    const grace = await people.signInNew();
    await createPerson('Grace', people.personFileOf(grace));
    mkdirSync(join(data, 'Deleted workspaces'), { recursive: true });
    for (const f of ['workspaces.json', 'preferences.json', '.kuraa-system-search.json', 'hub-address.json']) writeFileSync(join(data, f), `"${f}"`);

    const folder = (await people.settle())!;
    expect(folder).toMatch(/^[0-9a-f]{16}$/);
    expect(people.read()).toEqual({ v: 1, signedIn: folder, also: [grace], people: [{ folder, added: 0, first: true }, { folder: grace, added: expect.any(Number) }] });
    expect(people.isFirst(folder)).toBe(true);
    expect(people.isFirst(grace)).toBe(false);
    // Hers in her folder; the device's where they were.
    expect(JSON.parse(readFileSync(people.personFileOf(folder), 'utf8'))).toMatchObject({ name: 'Ada', id: ada.id });
    expect(existsSync(join(people.folderOf(folder), 'features.device-remarkable', 'pairing.json'))).toBe(true);
    expect(existsSync(join(root, 'person.json'))).toBe(false);
    expect(existsSync(join(root, 'signing.json'))).toBe(false);
    for (const f of ['format.json', 'dht-nodes.json', 'relay.json', '.format.json.kuraa-tmp-01ab', 'server', 'server-data', 'repositories', 'people.json']) expect(existsSync(join(root, f)), f).toBe(true);
    expect(JSON.parse(readFileSync(people.personFileOf(grace), 'utf8'))).toMatchObject({ name: 'Grace' });
    // Her data in hers: her list and what was put away moved, her preferences copied, the app's own left.
    const theirs = DevicePeople.dataOf(data, folder);
    expect(['workspaces.json', '.kuraa-system-search.json', 'Deleted workspaces', 'preferences.json'].filter((f) => existsSync(join(theirs, f)))).toHaveLength(4);
    expect(['preferences.json', 'hub-address.json'].filter((f) => existsSync(join(data, f)))).toHaveLength(2);
    expect(existsSync(join(data, 'workspaces.json'))).toBe(false);
    // Once.
    expect(await people.settle()).toBeNull();
    expect(people.signedIn()).toBe(folder);
  });

  it('gives a device with no one yet its first person’s folder at once; goes on with a move cut short; undoes one that fails', async () => {
    const fresh = new DevicePeople(join(temp(), 'kuraa', 'people.json'));
    const made = (await fresh.settle())!;
    expect(fresh.read()).toEqual({ v: 1, signedIn: made, people: [{ folder: made, added: 0, first: true }] });
    expect(existsSync(fresh.folderOf(made))).toBe(true);

    // Cut short: listed as moving, her identity's file still in the device's folder.
    const root = join(temp(), 'kuraa');
    const people = new DevicePeople(join(root, 'people.json'));
    await createPerson('Ada', people.personFileOf(FIRST));
    const folder = '0123456789abcdef';
    mkdirSync(people.folderOf(folder), { recursive: true });
    writeFileSync(people.file, JSON.stringify({ v: 1, signedIn: folder, people: [{ folder, added: 0, first: true, moving: true }] }));
    // Not let go of as empty meanwhile.
    expect(await people.tidy()).toEqual([]);
    expect(await people.settle()).toBe(folder);
    expect(existsSync(people.personFileOf(folder))).toBe(true);
    expect(people.read().people).toEqual([{ folder, added: 0, first: true }]);

    // Failing: her data's folder not writable. Undone: hers back where they were, the list as it was.
    if (process.getuid?.() === 0) return;
    const base = temp();
    const data = join(base, 'data');
    mkdirSync(data);
    writeFileSync(join(data, 'workspaces.json'), '[]');
    const failing = new DevicePeople(join(base, 'kuraa', 'people.json'), [data]);
    await createPerson('Bo', failing.personFileOf(FIRST));
    chmodSync(data, 0o500);
    try {
      await expect(failing.settle()).rejects.toThrow();
    } finally {
      chmodSync(data, 0o700);
    }
    expect(existsSync(join(base, 'kuraa', 'person.json'))).toBe(true);
    expect(failing.read().people).toEqual([{ folder: FIRST, added: 0, first: true }]);
    expect(readdirSync(join(base, 'kuraa', 'people'))).toEqual([]);
  });

  it('finds “the” person, where a process keeps one, by who is signed in (0705)', () => {
    const home = temp();
    const before = process.env.HOME;
    process.env.HOME = home;
    delete process.env.KURAA_PERSON;
    try {
      const kuraa = join(home, '.kuraa');
      expect(kuraaHome()).toBe(kuraa);
      // No list: where one person always was.
      expect(homePersonFile()).toBe(join(kuraa, 'person.json'));
      mkdirSync(join(kuraa, 'people', '0123456789abcdef'), { recursive: true });
      writeFileSync(join(kuraa, 'people.json'), JSON.stringify({ v: 1, signedIn: '0123456789abcdef', people: [{ folder: '0123456789abcdef', added: 0 }] }));
      // Their move cut short, their file still where it was: there.
      writeFileSync(join(kuraa, 'person.json'), '{}');
      expect(homePersonFile()).toBe(join(kuraa, 'person.json'));
      writeFileSync(join(kuraa, 'people', '0123456789abcdef', 'person.json'), '{}');
      expect(homePersonFile()).toBe(join(kuraa, 'people', '0123456789abcdef', 'person.json'));
      // A list from before 0705, the first person signed in: the device's folder.
      writeFileSync(join(kuraa, 'people.json'), JSON.stringify({ v: 1, signedIn: '', people: [{ folder: '', added: 0 }] }));
      expect(homePersonFile()).toBe(join(kuraa, 'person.json'));
    } finally {
      process.env.HOME = before;
    }
  });

  it('names folders by a name fit for one', () => {
    expect(folderLabel('Ada / Lovelace: notes?')).toBe('Ada Lovelace notes');
    expect(folderLabel('..hidden')).toBe('hidden');
  });
});

describe('one hub on a device', () => {
  it('is the signed-in person’s, switched to another’s on the same address, its page saying whose', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const web = join(base, 'web');
    mkdirSync(web);
    writeFileSync(join(web, 'index.html'), '<!doctype html><html><head><title>Kuraa</title></head><body></body></html>');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    let port = 0;
    const started: PersonStart[] = [];
    const device = new DeviceHub({
      people,
      data,
      start: async (p) => {
        started.push(p);
        const h = await startHub({ root: join(base, `workspaces ${p.label() || 'first'}`), registry: join(p.data, 'workspaces.json'), port, token: 'tok', staticDir: web, hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    try {
      const first = await device.ensure();
      // The first person given a folder of their own as the device started (0705): theirs alone, nothing of theirs left in the device's.
      const adaF = people.signedIn();
      expect(adaF).toMatch(/^[0-9a-f]{16}$/);
      expect(existsSync(join(root, 'person.json'))).toBe(false);
      // Given whose it is, never by a value for the whole process (0479).
      expect(started.map((p) => [p.folder, p.file, p.label(), p.data])).toEqual([[adaF, join(root, 'people', adaF, 'person.json'), 'Ada', join(data, 'people', adaF)]]);
      expect(started[0]!.first).toBe(true);
      expect(process.env.KURAA_PERSON).toBe(was);
      expect(() => personFile()).toThrow(/several people/);
      const api = (path: string, init: RequestInit = {}) => fetch(`${first.url}${path}`, { ...init, headers: { authorization: 'Bearer tok', 'content-type': 'application/json' } });
      const listed = (await (await api('/hub/api/people')).json()) as { signedIn: string; people: { folder: string; name: string | null }[] };
      expect(listed.signedIn).toBe(adaF);
      expect(listed.people.map((p) => p.name)).toEqual(['Ada']);
      // The first person's page says nothing: its storage as before.
      expect(await (await fetch(`${first.url}/`)).text()).not.toContain('kuraa-person');
      expect((await api('/hub/api/people/switch', { method: 'POST', body: JSON.stringify({ folder: '0123456789abcdef' }) })).status).toBe(404);

      // Signed out: answered first, then this hub closed and another started where it was.
      expect((await api('/hub/api/people/switch', { method: 'POST', body: JSON.stringify({ folder: null }) })).status).toBe(202);
      await vi.waitFor(() => expect(device.current && device.current !== first).toBe(true), { timeout: 15_000 });
      const second = device.current!;
      expect(second.url).toBe(first.url);
      const empty = people.signedIn();
      expect(empty).toMatch(/^[0-9a-f]{16}$/);
      expect(started.at(-1)).toMatchObject({ folder: empty, file: join(root, 'people', empty, 'person.json'), data: join(data, 'people', empty) });
      expect(started.at(-1)!.label()).toBe(empty);
      const page = await (await fetch(`${second.url}/`)).text();
      expect(page).toContain(`<meta name="kuraa-person" content="${empty}" /></head>`);
      // index.html asked for by name says so too, and is never kept by the browser past a switch.
      const named = await fetch(`${second.url}/index.html`);
      expect(named.headers.get('cache-control')).toBe('no-cache');
      expect(await named.text()).toContain('kuraa-person');

      // Ada again, by the hub's own switch: the empty folder let go of.
      await device.switchTo(adaF);
      expect(device.current!.url).toBe(first.url);
      expect(started.at(-1)!.file).toBe(join(root, 'people', adaF, 'person.json'));
      expect(existsSync(join(root, 'people', empty))).toBe(false);
      expect(readFileSync(people.file, 'utf8')).toContain(`"signedIn": "${adaF}"`);
    } finally {
      await device.stop();
    }
  });

  it('lets go of the person leaving: their devices, notifications and search cleared; their workspaces removed only once asked again where their work is only here', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const cleared: string[] = [];
    const services: { [name: string]: unknown } = {
      notify: { show: async () => false, allow: async () => false, clear: async (p?: string) => void cleared.push(`notifications ${p}`) },
      searchIndex: { put: async () => undefined, remove: async () => undefined, forget: async () => undefined, clear: async (p?: string) => void cleared.push(`search ${p}`) },
    };
    const platform = { get: (n: string) => services[n] ?? null, has: (n: string) => n in services, offered: () => Object.keys(services) } as unknown as Platform;
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port, token: 'tok', platform, hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people, systemSearch: { owner: p.folder } } : {}) });
        port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    try {
      const first = await device.ensure();
      const adaF = people.signedIn();
      const api = (path: string, body?: unknown) => fetch(`${first.url}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const made = (await (await api('/hub/api/workspaces', { kind: 'new', name: 'Field notes' })).json()) as { workspace: { id: string; path: string } };
      expect(existsSync(made.workspace.path)).toBe(true);
      // Its history beside it (0700), to go with it.
      const history = (await pointerOf(made.workspace.path))!;
      expect(existsSync(history)).toBe(true);
      // In her own folder (0705), not among everyone's.
      expect(history.startsWith(join(root, 'people', adaF, 'repositories'))).toBe(true);
      expect(((await (await api('/hub/api/people')).json()) as { outOfSight: boolean }).outOfSight).toBe(false);

      // It syncs with no one: its work is only here, and removing it is asked again.
      const refused = await api('/hub/api/people/switch', { folder: null, remove: true });
      expect(refused.status).toBe(409);
      expect(((await refused.json()) as { onlyHere: { id: string; name: string }[] }).onlyHere).toEqual([{ id: made.workspace.id, name: 'Field notes' }]);
      expect(device.current).toBe(first);
      expect(cleared).toEqual([]);

      // Removed anyway: the folder deleted once the hub has closed, the next person's hub on the same address.
      expect((await api('/hub/api/people/switch', { folder: null, remove: true, force: true })).status).toBe(202);
      await vi.waitFor(() => expect(device.current && device.current !== first).toBe(true), { timeout: 15_000 });
      // Notifications cleared, and the system's search cleared last, after the workspace was taken off the list: Ada's
      // alone (0479).
      expect(cleared[0]).toBe('notifications first');
      expect(cleared.at(-1)).toBe('search first');
      expect(existsSync(join(data, 'search.json'))).toBe(false);
      expect(existsSync(made.workspace.path)).toBe(false);
      expect(existsSync(history)).toBe(false);
      expect(device.current!.url).toBe(first.url);
    } finally {
      await device.stop();
    }
  });

  it('deletes your keys as you sign out, saying first what that costs; only you sign in again, your workspaces kept here yours again', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    const ada = await createPerson('Ada', people.personFileOf(FIRST));
    // A credential kept here alone, and one Ada's other devices share (0206).
    mkdirSync(join(root, 'features.device-remarkable'), { recursive: true });
    writeFileSync(join(root, 'features.device-remarkable', 'pairing.json'), JSON.stringify({ credential: 'k1', account: { name: 'ada@remarkable', libraries: [] } }));
    writeFileSync(join(root, 'features.device-remarkable', 'other.json'), JSON.stringify({ credential: 'k2', account: { name: 'ada@other' }, fromStore: true }));
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      registryOf: (d) => join(d, 'workspaces.json'),
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port, token: 'tok', hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    try {
      const first = await device.ensure();
      const adaF = people.signedIn();
      const api = (path: string, body?: unknown) => fetch(`${first.url}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const made = (await (await api('/hub/api/workspaces', { kind: 'new', name: 'Field notes' })).json()) as { workspace: { id: string; path: string } };

      // What it costs: the recovery key here only, no other device known, Zotero's key kept here alone.
      expect(await (await api('/hub/api/people/keys')).json()).toEqual({ identity: true, recovery: 'here', others: 0, credentials: [{ name: 'features.device-remarkable/pairing', account: 'ada@remarkable' }] });
      const recovery = ((await (await api('/hub/api/people/recovery')).json()) as { line: string }).line;
      expect(recovery).toBe(await recoveryLine(people.personFileOf(adaF)));
      const before = (await signingKey(signingFile(people.personFileOf(adaF)))).publicKey.toString('hex');

      expect((await api('/hub/api/people/switch', { folder: null, deleteKeys: true })).status).toBe(202);
      await vi.waitFor(() => expect(device.current && device.current !== first).toBe(true), { timeout: 15_000 });
      for (const f of ['person.json', 'recovery.json', 'recovery-made.json', 'signing.json', 'revoked.json', 'settings-key.json', 'box.json', 'features.device-remarkable/pairing.json', 'features.device-remarkable/other.json']) expect(existsSync(join(people.folderOf(adaF), f)), f).toBe(false);
      // Her workspace kept, her name too, with the revocation of this device's key for her return.
      expect(existsSync(made.workspace.path)).toBe(true);
      expect(people.awayOf(adaF)).toMatchObject({ name: 'Ada', id: ada.id, revoked: [{ key: before }] });

      // Ada chosen: her folder, holding no keys; only hers sign in to it.
      await device.switchTo(adaF);
      expect(device.current!.url).toBe(first.url);
      expect(((await (await api('/hub/api/people')).json()) as { people: unknown[] }).people[0]).toMatchObject({ name: 'Ada', signedIn: true, keys: false });
      await createPerson('Bo', join(base, 'bo', 'person.json'));
      const wrong = await api('/hub/api/people/sign-in', { line: (await recoveryLine(join(base, 'bo', 'person.json')))! });
      expect(wrong.status).toBe(400);
      expect(((await wrong.json()) as { error: string }).error).toMatch(/Bo’s keys, not Ada’s/);
      expect(existsSync(people.personFileOf(adaF))).toBe(false);

      // What it would keep shown first, as at every door that recovers (0753); this device's old key never among it.
      const preview = await api('/hub/api/people/sign-in/preview', { line: recovery });
      expect(preview.status).toBe(200);
      const chosen = (await preview.json()) as { id: string; name: string; keys: string[] };
      expect(chosen).toMatchObject({ id: ada.id, name: 'Ada' });
      expect(chosen.keys).not.toContain(before);
      // Her recovery key: her identity here again, a new key for this device, the old one's revocation kept to be said.
      const back = await api('/hub/api/people/sign-in', { line: recovery });
      expect(back.status).toBe(200);
      expect(await back.json()).toEqual({ name: 'Ada' });
      expect(JSON.parse(readFileSync(people.personFileOf(adaF), 'utf8'))).toMatchObject({ name: 'Ada', id: ada.id });
      expect(people.awayOf(adaF)).toBeNull();
      expect((await signingKey(signingFile(people.personFileOf(adaF)))).publicKey.toString('hex')).not.toBe(before);
      expect((JSON.parse(readFileSync(join(people.folderOf(adaF), 'revoked.json'), 'utf8')) as { key: string }[]).map((r) => r.key)).toEqual([before]);
      const listed = (await (await api('/hub/api/workspaces')).json()) as { workspaces: { id: string }[] };
      expect(listed.workspaces.map((w) => w.id)).toContain(made.workspace.id);
      // Signed in again: nothing more to sign in to.
      expect((await api('/hub/api/people/sign-in', { line: recovery })).status).toBe(409);
    } finally {
      await device.stop();
    }
  });

  it('forgets someone whose keys were deleted, with the workspaces kept for them, asked again where their work is only here', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      registryOf: (d) => join(d, 'workspaces.json'),
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port, token: 'tok', hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    try {
      const first = await device.ensure();
      const adaF = people.read().people.find((p) => p.first)!.folder;
      const api = (path: string, body?: unknown) => fetch(`${first.url}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const made = (await (await api('/hub/api/workspaces', { kind: 'new', name: 'Thesis' })).json()) as { workspace: { id: string; path: string } };
      const history = (await pointerOf(made.workspace.path))!;
      expect(existsSync(history)).toBe(true);
      // Grace hands the device to Ada, taking her keys with her.
      expect((await api('/hub/api/people/switch', { folder: adaF, deleteKeys: true })).status).toBe(202);
      await vi.waitFor(() => expect(people.signedIn()).toBe(adaF), { timeout: 15_000 });
      await device.whenRunning();
      expect(people.awayOf(grace)?.name).toBe('Grace');

      // Ada forgets her: Thesis has work no other device holds, so asked again, naming it.
      expect((await api('/hub/api/people/forget', { folder: adaF })).status).toBe(400);
      const refused = await api('/hub/api/people/forget', { folder: grace });
      expect(refused.status).toBe(409);
      expect(((await refused.json()) as { onlyHere: { name: string }[] }).onlyHere.map((w) => w.name)).toEqual(['Thesis']);
      expect(existsSync(made.workspace.path)).toBe(true);
      const forgot = await api('/hub/api/people/forget', { folder: grace, force: true });
      expect(forgot.status).toBe(200);
      expect(((await forgot.json()) as { people: { name: string }[] }).people.map((p) => p.name)).toEqual(['Ada']);
      expect(existsSync(made.workspace.path)).toBe(false);
      expect(existsSync(history)).toBe(false);
      expect(existsSync(people.folderOf(grace))).toBe(false);
      expect(existsSync(DevicePeople.dataOf(data, grace))).toBe(false);
    } finally {
      await device.stop();
    }
  });

  it('is the one person’s where the device keeps no people (KURAA_PERSON given)', async () => {
    const base = temp();
    const device = new DeviceHub({
      data: base,
      start: async (p) => {
        expect([p.folder, p.data, p.label(), p.people]).toEqual([FIRST, base, '', undefined]);
        return startHub({ root: join(base, 'w'), token: 'tok', hosts: { timings: FAST } });
      },
      log: () => undefined,
    });
    try {
      const h = await device.ensure();
      // No one listed (null), not refused: every page asks as it opens.
      const listed = await fetch(`${h.url}/hub/api/people`, { headers: { authorization: 'Bearer tok' } });
      expect([listed.status, await listed.json()]).toEqual([200, null]);
      await expect(device.switchTo(null)).rejects.toThrow(/one person/);
    } finally {
      await device.stop();
    }
  });
});

describe('several people signed in at once (0479, step 2)', () => {
  it('keeps who is signed in beside the window’s person: only those whose keys are here, read back as kept', async () => {
    const root = join(temp(), 'kuraa');
    const people = new DevicePeople(join(root, 'people.json'));
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    const empty = await people.signOut();
    await people.signIn(FIRST);
    expect(people.alsoSignedIn()).toEqual([]);
    // Ada in the window, Grace beside her.
    await people.signInAlso(grace);
    expect(people.alsoSignedIn()).toEqual([grace]);
    expect((await people.list()).map((p) => [p.name, p.signedIn])).toEqual([['Ada', true], ['Grace', true]]);
    await expect(people.signInAlso(grace)).rejects.toThrow(/signed in already/);
    await expect(people.signInAlso(FIRST)).rejects.toThrow(/signed in already/);
    await expect(people.signInAlso(empty)).rejects.toThrow(/No one/);
    const r = people.read();
    // Read again as kept; a record naming someone not kept, the window's person, or one twice, read without them.
    expect(new DevicePeople(people.file).alsoSignedIn()).toEqual([grace]);
    writeFileSync(people.file, JSON.stringify({ ...r, also: [grace, grace, FIRST, 'fedcba9876543210', 3] }));
    expect(people.alsoSignedIn()).toEqual([grace]);
    // Grace to the window: no longer beside.
    await people.signIn(grace);
    expect([people.signedIn(), people.alsoSignedIn()]).toEqual([grace, []]);
    await people.signInAlso(FIRST);
    expect(await people.signOutAlso(FIRST)).toBe(true);
    expect(await people.signOutAlso(FIRST)).toBe(false);
    expect(people.read()).not.toHaveProperty('also');
  });

  it('runs a hub for each on addresses of their own, one hub to a folder, theirs closed first where memory is short', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signIn(FIRST);
    const memory = new DeviceMemory();
    let port = 0;
    const started: PersonStart[] = [];
    const device = new DeviceHub({
      people,
      data,
      memory,
      wakeMs: 1500,
      start: async (p) => {
        started.push(p);
        // The window's on its address and code; one beside it on its own (the app keeps them in their data).
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: p.alongside ? `tok-${p.folder}` : 'tok', hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        if (!p.alongside) port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    const api = (url: string, token: string, path: string, init: RequestInit = {}) => fetch(`${url}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
    try {
      const ada = await device.ensure();
      const adaF = people.signedIn();
      // Grace signed in beside Ada from Ada's page: a hub of her own, on its own address and code.
      const also = await api(ada.url, 'tok', '/hub/api/people/also', { method: 'POST', body: JSON.stringify({ folder: grace }) });
      expect(also.status).toBe(201);
      const g = (await also.json()) as { url: string; token: string };
      expect(g.url).not.toBe(ada.url);
      expect(g.token).toBe(`tok-${grace}`);
      expect(started.at(-1)).toMatchObject({ folder: grace, alongside: true, file: people.personFileOf(grace) });
      expect([...device.alongside.keys()]).toEqual([grace]);
      const graceSays = (await (await api(g.url, g.token, '/hub/api/people')).json()) as { signedIn: string; alongside?: boolean; people: { name: string; signedIn: boolean }[] };
      expect(graceSays).toMatchObject({ signedIn: grace, alongside: true });
      expect(graceSays.people.map((p) => [p.name, p.signedIn])).toEqual([['Ada', true], ['Grace', true]]);
      expect(((await (await api(ada.url, 'tok', '/hub/api/people')).json()) as { alongside?: boolean }).alongside).toBeUndefined();
      expect((await api(ada.url, 'tok', '/hub/api/people/also', { method: 'POST', body: JSON.stringify({ folder: grace }) })).status).toBe(400);

      // One hub to a folder: Ada's workspace refused in Grace's hub, saying whose.
      expect((await api(ada.url, 'tok', '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) })).status).toBe(201);
      const [notes] = JSON.parse(readFileSync(join(DevicePeople.dataOf(data, adaF), 'workspaces.json'), 'utf8')) as { dir: string }[];
      const refused = await api(g.url, g.token, '/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path: notes!.dir }) });
      expect(refused.status).toBe(409);
      expect(((await refused.json()) as { error: string }).error).toMatch(/open in Ada’s Kuraa/);

      // Memory short: Grace's hub closed, she still signed in; started again a while later.
      memory.short('critical');
      await vi.waitFor(() => expect(device.alongside.size).toBe(0), { timeout: 10_000 });
      expect(people.alsoSignedIn()).toEqual([grace]);
      expect(device.current).toBe(ada);
      await vi.waitFor(() => expect(device.alongside.has(grace)).toBe(true), { timeout: 10_000 });

      // Started again with the app: Ada in the window on its address, Grace beside her.
      await device.stop();
      const again = await device.ensure();
      await device.settled();
      expect(again.url).toBe(ada.url);
      expect([...device.alongside.keys()]).toEqual([grace]);

      // Grace to the window: her hub beside it closed first, the window's hers now; Ada signed out of it.
      await device.switchTo(grace);
      expect(device.current!.url).toBe(ada.url);
      expect(device.alongside.size).toBe(0);
      expect([people.signedIn(), people.alsoSignedIn()]).toEqual([grace, []]);

      // Ada beside her again, then signed out from her own hub: hers alone closed, the window's left as it was.
      const window = device.current;
      const adaBeside = await device.signInAlso(adaF);
      expect((await api(adaBeside.url, adaBeside.token, '/hub/api/people/switch', { method: 'POST', body: JSON.stringify({ folder: null }) })).status).toBe(202);
      await vi.waitFor(() => expect(people.alsoSignedIn()).toEqual([]), { timeout: 10_000 });
      expect(device.alongside.size).toBe(0);
      expect([people.signedIn(), device.current]).toEqual([grace, window]);
    } finally {
      await device.stop();
    }
  }, 60_000);

  it('gives a hub asked for while the person leaving is let go of the next person’s, never starting one for the person leaving (1000 B9)', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const people = new DevicePeople(join(root, 'people.json'), [join(base, 'data')]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signIn(FIRST);
    // Hubs that start at once and are let go of when told: the switch held in its letting go meanwhile.
    let leaving!: () => void;
    const left = new Promise<void>((r) => (leaving = r));
    const started: string[] = [];
    const device = new DeviceHub({
      people,
      data: join(base, 'data'),
      start: async (p) => {
        started.push(p.folder);
        return { url: `http://hub/${p.folder}`, token: 'tok', hub: { leave: async () => (await left, { dirs: [] }) }, close: async () => undefined } as unknown as RunningHub;
      },
      log: () => undefined,
    });
    try {
      const ada = await device.ensure();
      const adaF = people.signedIn();
      const switched = device.switchTo(grace);
      await vi.waitFor(() => expect(device.current).toBeNull());
      // A window reloading meanwhile asks for the hub: it waits for Grace's.
      const asked = device.ensure();
      leaving();
      const [g, a] = await Promise.all([switched, asked]);
      expect(a).toBe(g);
      expect(g).not.toBe(ada);
      expect(g.url).toBe(`http://hub/${grace}`);
      expect(started).toEqual([adaF, grace]);
      expect(device.current).toBe(g);
    } finally {
      leaving();
      await device.stop();
    }
  });
});

describe('a report on a device several people use (0998)', () => {
  it('holds none of the other person’s workspaces’ lines, from the device’s one log', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signIn(FIRST);
    // The device's one log, every hub's lines in it as the desktop app writes them.
    const log = join(base, 'logs', 'kuraa.log');
    mkdirSync(dirname(log), { recursive: true });
    const said = (m: string) => appendFileSync(log, `${new Date().toISOString()} [hub] ${m}\n`);
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      registryOf: (d) => join(d, 'workspaces.json'),
      start: async (p) => {
        const h = await startHub({
          root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: p.alongside ? `tok-${p.folder}` : 'tok',
          hosts: { timings: FAST }, personFile: p.file, log: said, logs: [log], ...(p.people ? { people: p.people } : {}),
        });
        if (!p.alongside) port = Number(new URL(h.url).port);
        return h;
      },
      log: (m) => appendFileSync(log, `${new Date().toISOString()} [desktop] ${m}\n`),
    });
    const api = (url: string, token: string, path: string, body: unknown) => fetch(`${url}${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    try {
      const ada = await device.ensure();
      const adaF = people.signedIn();
      const g = await device.signInAlso(grace);
      const made = async (url: string, token: string, name: string) => ((await (await api(url, token, '/hub/api/workspaces', { kind: 'new', name })).json()) as { workspace: { id: string; path: string } }).workspace;
      const fieldNotes = await made(ada.url, 'tok', 'Field notes');
      const garden = await made(g.url, g.token, 'Garden');
      said(`[your settings, ${adaF.slice(0, 8)}] a line of Ada's settings`);
      said(`[your settings, ${grace.slice(0, 8)}] a line of Grace's settings`);
      await vi.waitFor(() => expect(readFileSync(log, 'utf8')).toContain(`[${garden.id}] open`));
      expect(readFileSync(log, 'utf8')).toContain(`[${fieldNotes.id}] open`);

      // Grace's report: her workspace's lines and the device's, none of Ada's.
      const report = (await (await api(g.url, g.token, '/hub/api/report/file', {})).json()) as Report;
      const text = report.logs[0]!.text;
      expect(text).toContain(`[${garden.id}] open: Garden`);
      expect(text).toContain('a line of Grace');
      expect(text).toContain('[desktop] signed in beside the others');
      expect(text).not.toContain(`[${fieldNotes.id}]`);
      expect(text).not.toContain('a line of Ada');
      expect(report.workspaces.map((w) => w.id)).toEqual([garden.id]);
      // Ada's, the other way about.
      const hers = ((await (await api(ada.url, 'tok', '/hub/api/report/file', {})).json()) as Report).logs[0]!.text;
      expect(hers).toContain(`[${fieldNotes.id}] open: Field notes`);
      expect(hers).not.toContain(`[${garden.id}]`);
    } finally {
      await device.stop();
    }
  }, 60_000);
});

describe('signing someone else in from a page (0479, step 5)', () => {
  it('signs in someone new beside the others, their folder no one else’s, and shows a window asked for', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signIn(FIRST);
    let port = 0;
    const shown: string[] = [];
    let told = 0;
    const device = new DeviceHub({
      people,
      data,
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: p.alongside ? `tok-${p.folder}` : 'tok', hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        if (!p.alongside) port = Number(new URL(h.url).port);
        return h;
      },
      show: (folder) => shown.push(folder),
      changed: () => told++,
      log: () => undefined,
    });
    const api = (url: string, token: string, path: string, init: RequestInit = {}) => fetch(`${url}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
    try {
      const ada = await device.ensure();
      const adaF = people.signedIn();
      await device.settled();
      // The app has a window for each: the page says so, and asks for one of someone signed in alone.
      expect(((await (await api(ada.url, 'tok', '/hub/api/people')).json()) as { windows?: boolean }).windows).toBe(true);
      expect((await api(ada.url, 'tok', '/hub/api/people/show', { method: 'POST', body: JSON.stringify({ folder: grace }) })).status).toBe(404);
      expect((await api(ada.url, 'tok', '/hub/api/people/also', { method: 'POST', body: JSON.stringify({ folder: grace }) })).status).toBe(201);
      expect((await api(ada.url, 'tok', '/hub/api/people/show', { method: 'POST', body: JSON.stringify({ folder: grace }) })).status).toBe(200);
      expect(shown).toEqual([grace]);

      // Someone new: a folder of no one's, signed in beside, their hub started for its welcome; the app told.
      const before = told;
      const made = await api(ada.url, 'tok', '/hub/api/people/new', { method: 'POST' });
      expect(made.status).toBe(201);
      const n = (await made.json()) as { folder: string; url: string; token: string };
      expect([adaF, grace]).not.toContain(n.folder);
      expect(people.alsoSignedIn()).toEqual([grace, n.folder]);
      expect(device.alongside.has(n.folder)).toBe(true);
      expect(told).toBeGreaterThan(before);
      // Asked again before they said who they are: theirs again, their window shown, never a second.
      const again = await api(ada.url, 'tok', '/hub/api/people/new', { method: 'POST' });
      expect(((await again.json()) as { folder: string }).folder).toBe(n.folder);
      expect(shown.at(-1)).toBe(n.folder);
      expect(people.alsoSignedIn()).toEqual([grace, n.folder]);
      // Their folder is not given to anyone else meanwhile.
      const another = await people.signInNew();
      expect(another).not.toBe(n.folder);
      await people.signOutAlso(another);

      // The app started again before they said who they are: signed out, their folder let go of, never given to the
      // next someone new (0637: what their page kept by it would be taken for the next one's).
      await device.stop();
      await device.ensure();
      await device.settled();
      expect(people.alsoSignedIn()).toEqual([grace]);
      expect([...device.alongside.keys()]).toEqual([grace]);
      expect(people.read().people.map((p) => p.folder)).not.toContain(n.folder);
      expect(existsSync(people.folderOf(n.folder))).toBe(false);
      expect(existsSync(DevicePeople.dataOf(data, n.folder))).toBe(false);
      expect(await people.signInNew()).not.toBe(n.folder);
    } finally {
      await device.stop();
    }
  }, 60_000);

  it('keeps the hub of the window in front while memory is short, starts one closed as its window comes forward, and signs out someone new at once', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signIn(FIRST);
    // The device's clock moved on between one word of memory short and the next (a burst is said once).
    let clock = 0;
    const memory = new DeviceMemory(() => clock);
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      memory,
      // Not woken by time in this test: only by a window coming forward.
      wakeMs: 60_000,
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: p.alongside ? `tok-${p.folder}` : 'tok', hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        if (!p.alongside) port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    try {
      await device.ensure();
      const adaF = people.signedIn();
      await device.signInAlso(grace);
      const { folder: someone } = await device.signInNew();
      expect(people.isSomeone(someone)).toBe(false);

      // Grace's window in front: hers kept while memory is short, the others' closed.
      expect(await device.front(grace)).toBe(device.alongside.get(grace));
      memory.short('critical');
      await vi.waitFor(() => expect(device.alongside.has(someone)).toBe(false), { timeout: 10_000 });
      expect([...device.alongside.keys()]).toEqual([grace]);

      // Someone new's window comes forward: theirs started again, said for the window to load.
      const back = await device.front(someone);
      expect(back).not.toBeNull();
      expect(device.alongside.get(someone)).toBe(back);

      // Ada's in front and memory short again: everyone beside her closed.
      await device.front(adaF);
      clock += 60_000;
      memory.short('critical');
      await vi.waitFor(() => expect(device.alongside.size).toBe(0), { timeout: 10_000 });

      // Someone new signed out with nothing asked, even with their hub closed; anyone made is refused that way.
      await expect(device.signOutNew(grace)).rejects.toThrow(/not yet made/);
      await device.signOutNew(someone);
      expect(people.alsoSignedIn()).toEqual([grace]);
    } finally {
      await device.stop();
    }
  }, 60_000);

  it('gives a phone’s one window the page of whoever is chosen: the window’s person’s, or one beside them (step 6)', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signIn(FIRST);
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      oneWindow: true,
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: p.alongside ? `tok-${p.folder}` : 'tok', hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        if (!p.alongside) port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    const api = (url: string, token: string, path: string, init: RequestInit = {}) => fetch(`${url}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
    try {
      const ada = await device.ensure();
      const adaF = people.signedIn();
      const says = (await (await api(ada.url, 'tok', '/hub/api/people')).json()) as { windows?: boolean; switches?: boolean };
      expect([says.windows, says.switches]).toEqual([undefined, true]);
      expect((await api(ada.url, 'tok', `/hub/api/people/page?folder=${grace}`)).status).toBe(404);
      const g = (await (await api(ada.url, 'tok', '/hub/api/people/also', { method: 'POST', body: JSON.stringify({ folder: grace }) })).json()) as { url: string; token: string };
      expect(await (await api(ada.url, 'tok', `/hub/api/people/page?folder=${grace}`)).json()).toEqual(g);
      // From Grace's page: the window's person's, none named; Ada's by her folder too.
      expect(await (await api(g.url, g.token, '/hub/api/people/page')).json()).toEqual({ url: ada.url, token: 'tok' });
      expect(await (await api(g.url, g.token, `/hub/api/people/page?folder=${adaF}`)).json()).toEqual({ url: ada.url, token: 'tok' });
    } finally {
      await device.stop();
    }
  }, 60_000);
});

describe('the device’s services by person (0479, step 3)', () => {
  it('says whose a link, a search result or a notification is: this window’s person’s, someone else’s signed in, or no one’s here', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    await createPerson('Ada', people.personFileOf(FIRST));
    const grace = await people.signOut();
    await createPerson('Grace', people.personFileOf(grace));
    await people.signIn(FIRST);
    await people.signInAlso(grace);
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port: p.alongside ? 0 : port, token: 'tok', hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) });
        if (!p.alongside) port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    const api = (url: string, path: string, body?: unknown) => fetch(`${url}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    try {
      const ada = await device.ensure();
      const adaF = people.signedIn();
      await device.settled();
      const g = device.alongside.get(grace)!;
      expect((await api(g.url, '/hub/api/workspaces', { kind: 'new', name: 'Diary' })).status).toBe(201);
      const whose = async (url: string, q: string) => {
        const r = await api(url, `/hub/api/people/whose?${q}`);
        return r.status === 404 ? null : ((await r.json()) as unknown);
      };
      // By whose it says it is: this window's person's, as the system was told (`first`: 0705, the device's first person's word kept), or Grace's.
      expect(await whose(ada.url, 'person=first&workspace=diary')).toEqual({ mine: true });
      expect(await whose(ada.url, `person=${grace}`)).toEqual({ folder: grace, name: 'Grace' });
      expect(await whose(g.url, `person=${grace}`)).toEqual({ mine: true });
      expect(await whose(g.url, 'person=first')).toEqual({ folder: adaF, name: 'Ada' });
      // Someone no one signed in here is: none's.
      expect(await whose(ada.url, 'person=fedcba9876543210')).toBeNull();
      // By the workspace a link names (Shortcuts, another app's): Grace's by its id or name; one no one has, left to
      // this window's person's own list.
      expect(await whose(ada.url, 'workspace=diary')).toEqual({ folder: grace, name: 'Grace' });
      expect(await whose(ada.url, 'workspace=DIARY')).toEqual({ folder: grace, name: 'Grace' });
      expect(await whose(ada.url, 'workspace=nowhere')).toEqual({ mine: true });
    } finally {
      await device.stop();
    }
  }, 60_000);
});

describe('quitting a device of hubs', () => {
  it('says saved once every hub has saved, while what is left after saving still goes (Quit Now, 0131)', async () => {
    const base = temp();
    const people = new DevicePeople(join(base, 'kuraa', 'people.json'));
    let letGo!: () => void;
    const sending = new Promise<void>((r) => (letGo = r));
    const device = new DeviceHub({
      people,
      data: join(base, 'data'),
      // A hub that saves at once, then sends to its online copies until let go.
      start: async () => ({ hub: {} as never, url: 'http://127.0.0.1:1', token: 'tok', close: async (o = {}) => (o.saved?.(), await sending) }),
      log: () => undefined,
    });
    await device.ensure();
    const saved = vi.fn();
    let stopped = false;
    const stopping = device.stop({ saved }).then(() => (stopped = true));
    // Told while the hub is still sending, not only once it has stopped.
    await vi.waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(stopped).toBe(false);
    letGo();
    await stopping;
    expect(saved).toHaveBeenCalledTimes(1);
  });
});
