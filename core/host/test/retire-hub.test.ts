// An identity retired into another (1010), as the app does it: into someone signed in on the same device, whose hub
// takes the folders, the settings and the credentials, one an admin is asked about once they have said yes; and into
// someone on another device, by the words it shows.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import type { PersonHere, RetirePlan, RetiringShown, TakenOverShown } from '@kuraa-writer/core-routes';
import { DeviceHub, DevicePeople, startHub, type RunningHub } from './kuraa-host.js';
import { youDir } from '../src/youStore.js';
import { RETIRING } from '../src/person-routes.js';
import { createPerson, severalPeople, signingFile, signingKey } from '../src/peers/person.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
let testnet: Testnet;
const dirs: string[] = [];
const log = (who: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${who}] ${m}`) : () => undefined);

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
  severalPeople(false);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function temp(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-retire-hub-'));
  dirs.push(d);
  return d;
}

const call = async <T>(h: RunningHub, path: string, body?: unknown, status = 0): Promise<T> => {
  const r = await fetch(h.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const got = (await r.json()) as T & { error?: string };
  if (status ? r.status !== status : !r.ok) throw new Error(`${path}: ${r.status} ${JSON.stringify(got)}`);
  return got;
};
interface Listed { workspaces: { id: string; name: string; path: string }[] }
const listed = async (h: RunningHub) => (await call<Listed>(h, '/hub/api/workspaces')).workspaces;
const make = async (h: RunningHub, name: string) => (await call<{ workspace: { id: string; path: string } }>(h, '/hub/api/workspaces', { kind: 'new', name })).workspace;
const write = (h: RunningHub, id: string, path: string, content: string) => call(h, `/w/${id}/api/files`, { path, content });
const link = async (h: RunningHub, id: string) => (await call<{ link: string }>(h, `/w/${id}/api/peers/links`, { hours: 24 })).link;
const people = (h: RunningHub, id: string) => call<{ people: { owner: string | null; people: { id: string; goesOn?: { id: string; may: boolean } }[] } }>(h, `/w/${id}/api/peers`).then((r) => r.people);
const standing = (h: RunningHub) => call<{ retiring: RetiringShown | null; taken: TakenOverShown[] }>(h, '/api/person/retire');
const text = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

// Not offered in 0.37: the host refuses to begin one unless this is set (person-routes.ts).
RETIRING.offered = true;

describe('an identity retired from the app (1010)', () => {
  it('into someone signed in on the same device: the workspaces theirs, with their history; one of someone else’s once they say yes; the retired one signed out only then', async () => {
    const base = temp();
    const data = join(base, 'data');
    const people_ = new DevicePeople(join(base, 'kuraa', 'people.json'), [data]);
    const adaF = (await people_.settle())!;
    const ada = await createPerson('Ada', people_.personFileOf(adaF));
    mkdirSync(join(people_.folderOf(adaF), 'online'), { recursive: true });
    writeFileSync(join(people_.folderOf(adaF), 'online', 'example.org.json'), JSON.stringify({ credential: 'ada-token', account: { name: 'ada' } }));
    const device = new DeviceHub({
      people: people_, data, registryOf: (d) => join(d, 'workspaces.json'),
      start: (p) => startHub({ root: join(base, `workspaces ${p.folder}`), registry: join(p.data, 'workspaces.json'), token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile: p.file, you: { dir: youDir(p.file) }, log: log(p.folder.slice(0, 4)), ...(p.people ? { people: p.people } : {}) }),
      log: log('device'),
    });
    // Bo, on a computer of his own: the owner of a workspace Ada is only a member of.
    const boFile = join(base, 'bo', 'person.json');
    await createPerson('Bo', boFile);
    const b = await startHub({ root: join(base, 'workspaces bo'), registry: join(base, 'data bo', 'workspaces.json'), token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile: boFile, you: { dir: youDir(boFile) }, log: log('Bo') });
    try {
      const a = await device.ensure();
      // Grace: the same person's other identity, signed in beside.
      const { folder: gF, hub: g } = await device.signInNew();
      await call(g, '/api/person', { name: 'Grace' });
      const grace = (await call<{ person: { identity: { id: string } } }>(g, '/api/person')).person.identity.id;

      const thesis = await make(a, 'Thesis');
      await write(a, thesis.id, 'chapter.md', '# One\n');
      const shared = await make(a, 'Shared');
      await write(a, shared.id, 'plan.md', '# Plan\n');
      const theirs = (await call<{ workspace: { id: string; path: string } }>(g, '/hub/api/workspaces', { kind: 'join', invitation: await link(a, shared.id), name: 'Shared' }, 201)).workspace;
      await vi.waitFor(async () => expect((await people(a, shared.id)).people).toHaveLength(2), { timeout: 20_000 });

      const lab = await make(b, 'Lab');
      await write(b, lab.id, 'method.md', '# Method\n');
      const labHere = (await call<{ workspace: { id: string; path: string } }>(a, '/hub/api/workspaces', { kind: 'join', invitation: await link(b, lab.id), name: 'Lab' }, 201)).workspace;
      await vi.waitFor(async () => expect((await people(b, lab.id)).people).toHaveLength(2), { timeout: 20_000 });

      // As 0.37 has it, not offered: the host begins none.
      RETIRING.offered = false;
      await call(a, '/api/person/retire/plan', { folder: gF }, 404);
      await call(a, '/api/person/retire', { folder: gF, leave: [] }, 404);
      RETIRING.offered = true;
      const { plan } = await vi.waitFor(() => call<{ plan: RetirePlan }>(a, '/api/person/retire/plan', { folder: gF }), { timeout: 20_000 });
      expect(plan.to).toEqual({ id: grace, name: 'Grace' });
      expect(plan.workspaces.map((w) => [w.name, w.place, w.there, !!w.asks, w.stays])).toEqual([['Thesis', 'owner', false, false, undefined], ['Shared', 'owner', true, false, undefined], ['Lab', 'member', false, true, undefined]]);
      await call(a, '/api/person/retire', { folder: gF, leave: [] });

      // What is Ada's own passes meanwhile; Lab waits for Bo, and Ada signed in with it.
      await vi.waitFor(async () => expect((await standing(a)).retiring).toMatchObject({ to: { name: 'Grace' }, waiting: [{ name: 'Lab', why: 'admin' }] }), { timeout: 60_000 });
      expect(people_.signedIn()).toBe(adaF);
      await vi.waitFor(async () => expect((await listed(g)).map((w) => w.name).sort()).toEqual(['Shared', 'Thesis']), { timeout: 20_000 });
      await vi.waitFor(async () => expect((await people(b, lab.id)).people.find((p) => p.id === ada.id)?.goesOn).toMatchObject({ id: grace, may: true }), { timeout: 20_000 });
      await call(b, `/w/${lab.id}/api/peers/people/${grace}/continues`, { lost: ada.id });

      await vi.waitFor(() => expect(device.current && device.current !== a && people_.signedIn() === gF).toBe(true), { timeout: 90_000 });
      const now = device.current!;
      await vi.waitFor(async () => expect((await listed(now)).map((w) => w.name).sort()).toEqual(['Lab', 'Shared', 'Thesis']), { timeout: 20_000 });
      const mine = (await listed(now)).find((w) => w.name === 'Thesis')!;
      expect(mine.path).toBe(thesis.path);
      expect(text(join(mine.path, 'chapter.md'))).toBe('# One\n');
      for (const id of [mine.id, theirs.id]) await vi.waitFor(async () => {
        const p = await people(now, id);
        expect([p.owner, p.people.some((x) => x.id === ada.id)]).toEqual([grace, false]);
      }, { timeout: 20_000 });
      await vi.waitFor(async () => expect((await people(b, lab.id)).people.map((p) => p.id)).not.toContain(ada.id), { timeout: 20_000 });
      const labNow = (await listed(now)).find((w) => w.name === 'Lab')!;
      expect(labNow.path).toBe(labHere.path);
      // Synced as Grace's own device from then on, both ways.
      await write(now, labNow.id, 'graces.md', '# Grace’s\n');
      await vi.waitFor(async () => expect(text(join((await listed(b)).find((w) => w.name === 'Lab')!.path, 'graces.md'))).toBe('# Grace’s\n'), { timeout: 40_000 });
      // Written to, as theirs.
      await write(now, mine.id, 'two.md', '# Two\n');
      expect((await standing(now)).taken).toMatchObject([{ name: 'Ada', carried: { credentials: 1 }, waiting: [] }]);
      const list = await call<{ people: PersonHere[] }>(now, '/hub/api/people');
      expect(list.people.find((p) => p.folder === adaF)).toMatchObject({ name: 'Ada', keys: false, signedIn: false });
    } finally {
      await Promise.all([device.stop(), b.close()]);
    }
  }, 300_000);

  it('into someone on another device, by the words it shows: its workspaces copied there, and it gone from them once nothing is held here alone', async () => {
    severalPeople();
    const base = temp();
    const start = async (name: string) => {
      const file = join(base, name, 'person.json');
      const person = await createPerson(name, file);
      const h = await startHub({ root: join(base, `workspaces ${name}`), registry: join(base, `data ${name}`, 'workspaces.json'), token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile: file, you: { dir: youDir(file) }, log: log(name) });
      return { h, person, file };
    };
    const [old, next] = [await start('Ada'), await start('Grace')];
    try {
      const thesis = await make(old.h, 'Thesis');
      await write(old.h, thesis.id, 'chapter.md', '# One\n');
      const offer = await vi.waitFor(() => call<{ code: string }>(next.h, '/api/pair', { kind: 'succeed' }), { timeout: 20_000 });
      const asked = await call<{ asking: string; key: string; name: string }>(old.h, '/api/person/retire/words', { line: offer.code }, 202);
      expect([asked.name, asked.key]).toEqual(['Grace', (await signingKey(signingFile(next.file))).publicKey.toString('hex')]);
      const { plan } = await call<{ plan: RetirePlan }>(old.h, '/api/person/retire/plan', { key: asked.key });
      expect(plan.workspaces.map((w) => [w.name, w.place, w.there, w.stays])).toEqual([['Thesis', 'owner', false, undefined]]);
      await call(old.h, '/api/person/asking', { asking: asked.asking, yes: true, leave: [] });

      await vi.waitFor(async () => expect((await listed(next.h)).map((w) => w.name)).toEqual(['Thesis']), { timeout: 40_000 });
      const copy = (await listed(next.h))[0]!;
      await vi.waitFor(() => expect(text(join(copy.path, 'chapter.md'))).toBe('# One\n'), { timeout: 30_000 });
      await vi.waitFor(async () => expect((await standing(old.h)).retiring).toEqual({ to: { id: next.person.id, name: 'Grace' }, waiting: [] }), { timeout: 60_000 });
      await vi.waitFor(async () => {
        const p = await people(next.h, copy.id);
        expect([p.owner, p.people.some((x) => x.id === old.person.id)]).toEqual([next.person.id, false]);
      }, { timeout: 20_000 });
      expect((await standing(next.h)).taken).toMatchObject([{ name: 'Ada', waiting: [] }]);
      // The words are good for one act.
      await call(old.h, '/api/person/retire/plan', { key: asked.key }, 404);
    } finally {
      await Promise.all([old.h.close(), next.h.close()]);
    }
  }, 180_000);
});
