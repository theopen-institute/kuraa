// A new identity made in the place of a lost one (0752): the device signs out of the lost one, keeping its folder, and
// tells the new folder whose place it takes; once the new identity is made, what is the person's own (settings, themes,
// credentials) is carried over from the lost one's folder, once; its workspaces are listed with its place in each.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { DeviceHub, DevicePeople, startHub } from './kuraa-host.js';
import { createPerson } from '../src/peers/person.js';
import { carryOver, earlierPlaces, readSucceeds, writeSucceeds } from '../src/succession.js';
import { Identity } from '../src/peers/identity.js';
import { identityId, incept } from '../src/peers/kel.js';
import { repositoryAt } from '../src/repositoryAt.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function temp(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-succession-'));
  dirs.push(d);
  return d;
}

describe('a new identity in the place of a lost one (0752)', () => {
  it('signs out keeping the lost one, and tells the new folder whose place it takes and its workspaces', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const data = join(base, 'data');
    const web = join(base, 'web');
    mkdirSync(web);
    writeFileSync(join(web, 'index.html'), '<!doctype html><html><head><title>Kuraa</title></head><body></body></html>');
    const people = new DevicePeople(join(root, 'people.json'), [data]);
    const ada = await createPerson('Ada', people.personFileOf((await people.settle())!));
    const device = new DeviceHub({
      people,
      data,
      registryOf: (d) => join(d, 'workspaces.json'),
      start: async (p) => startHub({ root: join(base, `workspaces ${p.label() || 'first'}`), registry: join(p.data, 'workspaces.json'), token: 'tok', staticDir: web, hosts: { timings: FAST }, personFile: p.file, ...(p.people ? { people: p.people } : {}) }),
      log: () => undefined,
    });
    try {
      const first = await device.ensure();
      const adaF = people.signedIn();
      // Ada's list of workspaces here, as her hub keeps it.
      const thesis = join(base, 'Thesis');
      mkdirSync(DevicePeople.dataOf(data, adaF), { recursive: true });
      writeFileSync(join(DevicePeople.dataOf(data, adaF), 'workspaces.json'), JSON.stringify([{ id: 'w1', name: 'Thesis', dir: thesis, added: new Date().toISOString() }]));
      const api = (path: string, init: RequestInit = {}) => fetch(`${first.url}${path}`, { ...init, headers: { authorization: 'Bearer tok', 'content-type': 'application/json' } });
      // Only as one signs out, keeping everything.
      expect((await api('/hub/api/people/switch', { method: 'POST', body: JSON.stringify({ folder: null, succeed: true, remove: true }) })).status).toBe(400);
      expect((await api('/hub/api/people/switch', { method: 'POST', body: JSON.stringify({ folder: null, succeed: true }) })).status).toBe(202);
      await vi.waitFor(() => expect(device.current && device.current !== first).toBe(true), { timeout: 15_000 });
      const next = people.signedIn();
      expect(next).not.toBe(adaF);
      expect(await readSucceeds(people.folderOf(next))).toEqual({ folder: adaF, person: ada.id, name: 'Ada', workspaces: [{ id: 'w1', name: 'Thesis', dir: thesis }] });
      // Ada stays, with her keys.
      expect((await people.list()).find((p) => p.folder === adaF)).toMatchObject({ name: 'Ada', keys: true });
    } finally {
      await device.stop();
    }
  });

  it('carries over settings and credentials once, as given here, not taken from the store', async () => {
    const base = temp();
    const from = join(base, 'old');
    const into = join(base, 'new');
    mkdirSync(join(from, 'you'), { recursive: true });
    mkdirSync(join(from, 'features.references-zotero'), { recursive: true });
    mkdirSync(into, { recursive: true });
    writeFileSync(join(from, 'you', 'settings.json'), '{}');
    writeFileSync(join(from, 'features.references-zotero', 'key.json'), JSON.stringify({ credential: 'zk-1', account: { name: 'ada@example.org' }, fromStore: true }));
    const filled: string[] = [];
    const to = { dir: into, fill: async (dir: string) => (filled.push(dir), 3), host: null, log: () => undefined };
    expect(await carryOver(from, '0123456789abcdef', to, 'Ada')).toMatchObject({ settings: 3, themes: 0, credentials: 1 });
    expect(filled).toEqual([join(from, 'you')]);
    expect(JSON.parse(readFileSync(join(into, 'features.references-zotero', 'key.json'), 'utf8'))).toEqual({ credential: 'zk-1', account: { name: 'ada@example.org' } });
    // One here already is not replaced.
    expect(await carryOver(from, '0123456789abcdef', to, 'Ada')).toMatchObject({ credentials: 0 });
  });

  it('lists the lost identity’s workspaces with its place in each, and the new one’s once it is in', async () => {
    const base = temp();
    const dir = join(base, 'Thesis');
    mkdirSync(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
    await id.found();
    const person = (name: string) => {
      const key = crypto.keyPair();
      const icp = incept(key, crypto.keyPair());
      return { name, ...key, id: identityId(icp), events: [icp] };
    };
    const ada = person('Ada');
    const adaKey = crypto.keyPair();
    await id.signsWith(adaKey);
    await id.vouch(ada, adaKey, { box: 'cd'.repeat(32) });
    await id.ensureGenesis(ada.id, adaKey, true);
    const s = { folder: 'a'.repeat(16), person: ada.id, name: 'Ada', workspaces: [{ id: 'w1', name: 'Thesis', dir }, { id: 'w2', name: 'Gone', dir: join(base, 'gone') }] };
    await writeSucceeds(base, s);
    expect(await readSucceeds(base)).toEqual(s);
    expect((await earlierPlaces(s, 'someone new')).map((w) => [w.name, w.place])).toEqual([['Thesis', 'owner'], ['Gone', null]]);
    expect((await earlierPlaces(s, ada.id)).map((w) => w.place)).toEqual(['yours', null]);
  });
});
