// The people on a device (0402, step 1): kept by folder, the first one where one person always was; signed out as on a
// first run; one hub at a time, the signed-in person's, switched in place on the same address.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DeviceHub, DevicePeople, FIRST, folderLabel, startHub, type PersonStart } from '../src/index.js';
import { createPerson } from '../src/peers/person.js';
import type { Platform } from '@kuraa/feature-kit/platform';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const dirs: string[] = [];
const was = process.env.KURAA_PERSON;
afterEach(() => {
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
    expect(await people.list()).toEqual([{ folder: FIRST, name: null, id: null, signedIn: true }]);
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
      { folder: FIRST, name: 'Ada', id: ada.id, signedIn: false },
      { folder: empty, name: null, id: null, signedIn: true },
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

  it('reads a record that is not sound as what it can of it', () => {
    const root = join(temp(), 'kuraa');
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, 'people.json'), JSON.stringify({ v: 1, signedIn: '../x', people: [{ folder: '../x' }, { folder: '0123456789abcdef', added: 5 }, { folder: '0123456789abcdef' }] }));
    const people = new DevicePeople(join(root, 'people.json'));
    expect(people.read()).toEqual({ v: 1, signedIn: FIRST, people: [{ folder: FIRST, added: 0 }, { folder: '0123456789abcdef', added: 5 }] });
    writeFileSync(join(root, 'people.json'), 'not json');
    expect(people.signedIn()).toBe(FIRST);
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
        const h = await startHub({ root: join(base, `workspaces ${p.label() || 'first'}`), registry: join(p.data, 'workspaces.json'), port, token: 'tok', staticDir: web, hosts: { timings: FAST }, ...(p.people ? { people: p.people } : {}) });
        port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    try {
      const first = await device.ensure();
      expect(process.env.KURAA_PERSON).toBe(join(root, 'person.json'));
      expect(started.map((p) => [p.folder, p.label(), p.data])).toEqual([[FIRST, 'Ada', data]]);
      const api = (path: string, init: RequestInit = {}) => fetch(`${first.url}${path}`, { ...init, headers: { authorization: 'Bearer tok', 'content-type': 'application/json' } });
      const listed = (await (await api('/hub/api/people')).json()) as { signedIn: string; people: { folder: string; name: string | null }[] };
      expect(listed.signedIn).toBe(FIRST);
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
      expect(process.env.KURAA_PERSON).toBe(join(root, 'people', empty, 'person.json'));
      expect(started.at(-1)).toMatchObject({ folder: empty, data: join(data, 'people', empty) });
      expect(started.at(-1)!.label()).toBe(empty);
      const page = await (await fetch(`${second.url}/some/place`)).text();
      expect(page).toContain(`<meta name="kuraa-person" content="${empty}" /></head>`);
      // index.html asked for by name says so too, and is never kept by the browser past a switch.
      const named = await fetch(`${second.url}/index.html`);
      expect(named.headers.get('cache-control')).toBe('no-cache');
      expect(await named.text()).toContain('kuraa-person');

      // Ada again, by the hub's own switch: the empty folder let go of.
      await device.switchTo(FIRST);
      expect(device.current!.url).toBe(first.url);
      expect(process.env.KURAA_PERSON).toBe(join(root, 'person.json'));
      expect(existsSync(join(root, 'people', empty))).toBe(false);
      expect(readFileSync(people.file, 'utf8')).toContain('"signedIn": ""');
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
      notify: { show: async () => false, allow: async () => false, clear: async () => void cleared.push('notifications') },
      searchIndex: { put: async () => undefined, remove: async () => undefined, forget: async () => undefined, clear: async () => void cleared.push('search') },
    };
    const platform = { get: (n: string) => services[n] ?? null, has: (n: string) => n in services, offered: () => Object.keys(services) } as unknown as Platform;
    let port = 0;
    const device = new DeviceHub({
      people,
      data,
      start: async (p) => {
        const h = await startHub({ root: join(base, `workspaces ${p.folder || 'first'}`), registry: join(p.data, 'workspaces.json'), port, token: 'tok', platform, hosts: { timings: FAST }, ...(p.people ? { people: p.people, systemSearch: { file: join(data, 'search.json'), owner: p.folder } } : {}) });
        port = Number(new URL(h.url).port);
        return h;
      },
      log: () => undefined,
    });
    try {
      const first = await device.ensure();
      const api = (path: string, body?: unknown) => fetch(`${first.url}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const made = (await (await api('/hub/api/workspaces', { kind: 'new', name: 'Field notes' })).json()) as { workspace: { id: string; path: string } };
      expect(existsSync(made.workspace.path)).toBe(true);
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
      // Notifications cleared, and the system's search cleared last, after the workspace was taken off the list.
      expect(cleared[0]).toBe('notifications');
      expect(cleared.at(-1)).toBe('search');
      expect(existsSync(join(data, 'search.json'))).toBe(false);
      expect(existsSync(made.workspace.path)).toBe(false);
      expect(device.current!.url).toBe(first.url);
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
      expect((await fetch(`${h.url}/hub/api/people`, { headers: { authorization: 'Bearer tok' } })).status).toBe(404);
      await expect(device.switchTo(null)).rejects.toThrow(/one person/);
    } finally {
      await device.stop();
    }
  });
});
