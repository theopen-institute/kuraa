// The folders of before brought under the device's one key (docs/decisions/1040, step 3b; carries/device-one-key.ts):
// two devices whose workspaces each had a key of its own, as before 1040, start again on hubs that keep the device's
// key; each folder takes it, they sync over one connection, each lists the other once and itself not twice, a link
// made before lets a third person in, and a removal after is taken by the device carried.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson, type Person } from '../src/peers/person.js';
import { startHub, type RunningHub } from './kuraa-host.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 };

let testnet: Testnet;
const dirs: string[] = [];
const running: RunningHub[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const h of running.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

type Device = { person: Person; root: string; keyFile: string; signing: ReturnType<typeof crypto.keyPair> };
const device = (person: Person): Device => ({ person, root: temp('kuraa-carry-'), keyFile: join(temp('kuraa-carry-device-'), 'device-key.json'), signing: crypto.keyPair() });

/** A hub on a device's folders: as before 1040, each workspace a key of its own, or keeping the device's one key. */
async function hub(d: Device, oneKey: boolean): Promise<RunningHub> {
  const h = await startHub({ root: d.root, ...(oneKey ? { deviceKeyFile: d.keyFile } : {}), ...(process.env.PEER_LOG ? { log: (m: string) => console.log(`[${d.person.name}] ${m}`) } : {}), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person: d.person, signing: d.signing } });
  running.push(h);
  return h;
}
const stop = async (h: RunningHub) => {
  running.splice(running.indexOf(h), 1);
  await h.close();
};

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

type Listed = { id: string; name: string; path: string };
const link = async (h: RunningHub, id: string, once = true) =>
  ((await (await call(h, `/w/${id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 1, once }) })).json()) as { link: string }).link;
const join_ = (h: RunningHub, invitation: string) => call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation }) });
const made = async (h: RunningHub, name: string) => expect((await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) })).status).toBe(201);
const peers = (h: RunningHub, id: string) => h.hub.hostOf(id)!.host.peers!;
const keyOf = (h: RunningHub, id: string) => peers(h, id).node.myKey;
const shares = (h: RunningHub, id: string) => (peers(h, id).node as unknown as { transport: { swarm: { shares: number } | null } }).transport.swarm?.shares;
const write = (h: RunningHub, id: string, path: string) => call(h, `/w/${id}/api/files`, { method: 'POST', body: JSON.stringify({ path, content: `# ${path}\n` }) });
/** A workspace open on a hub started again, its syncing started. */
const open = async (h: RunningHub, ...ids: string[]) => {
  for (const id of ids) {
    await call(h, `/w/${id}/api/peers`);
    await until(() => !!h.hub.hostOf(id)?.host.peers, 30_000, `${id} open and syncing`);
  }
};
const dirOf = (h: RunningHub, id: string) => (peers(h, id).node as unknown as { o: { dir: string } }).o.dir;
const before = (dir: string) => join(execFileSync('git', ['-C', dir, 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim(), 'kuraa', 'device-before.json');
const listed = async (h: RunningHub, id: string) => (await peers(h, id).status()).devices.filter((d) => !d.server).map((d) => `${d.person}:${d.key.slice(0, 8)}`);

describe('the folders of before, brought under the device’s one key (1040)', () => {
  it('carries each folder as its hub starts, once, and the workspaces go on as they were', async () => {
    const people = temp('kuraa-carry-people-');
    const ada = device(await createPerson('Ada', join(people, 'ada', 'person.json')));
    const bo = device(await createPerson('Bo', join(people, 'bo', 'person.json')));
    const cy = device(await createPerson('Cy', join(people, 'cy', 'person.json')));

    // As before 1040: a key for each workspace on each device.
    let a = await hub(ada, false);
    let b = await hub(bo, false);
    await made(a, 'Field');
    await made(a, 'Second');
    const joined: Listed[] = [];
    for (const id of ['field', 'second']) {
      const r = await join_(b, await link(a, id));
      expect(r.status, await r.clone().text()).toBe(201);
      joined.push(((await r.json()) as { workspace: Listed }).workspace);
    }
    const [field, second] = joined as [Listed, Listed];
    const was = { a: [keyOf(a, 'field'), keyOf(a, 'second')], b: [keyOf(b, field.id), keyOf(b, second.id)] };
    expect(new Set([...was.a, ...was.b]).size).toBe(4);
    await write(a, 'field', 'one.md');
    await until(() => existsSync(join(field.path, 'one.md')), 30_000, 'the first file on Bo’s device');
    // A link made under the key of before, for later.
    const old = await link(a, 'field', false);
    const adaField = dirOf(a, 'field');
    await stop(a);
    await stop(b);

    // Both start again on hubs that keep the device's key: each folder takes it.
    a = await hub(ada, true);
    b = await hub(bo, true);
    await open(a, 'field', 'second');
    await open(b, field.id, second.id);
    const mine = (d: Device) => (JSON.parse(readFileSync(d.keyFile, 'utf8')) as { publicKey?: string }).publicKey;
    expect(keyOf(a, 'field')).toBe(keyOf(a, 'second'));
    expect(keyOf(b, field.id)).toBe(keyOf(b, second.id));
    expect(was.a).not.toContain(keyOf(a, 'field'));
    expect(mine(ada) ?? keyOf(a, 'field')).toBe(keyOf(a, 'field'));
    expect(existsSync(before(adaField)) && existsSync(before(field.path)) && existsSync(before(second.path))).toBe(true);
    expect(shares(a, 'field')).toBe(2);
    expect(shares(b, field.id)).toBe(2);

    // They sync as the people they were, both ways, and each lists the other once, and not itself.
    await write(a, 'field', 'two.md');
    await write(b, second.id, 'his.md');
    await until(() => existsSync(join(field.path, 'two.md')), 60_000, 'a file written after the carry on Bo’s device');
    await until(() => existsSync(join(dirOf(a, 'second'), 'his.md')), 60_000, 'Bo’s file on Ada’s device');
    await until(async () => (await peers(a, 'field').status()).devices.some((d) => d.online), 20_000, 'Bo online for Ada');
    expect(await listed(a, 'field')).toEqual([`Bo:${keyOf(b, field.id).slice(0, 8)}`]);
    expect(await listed(b, field.id)).toEqual([`Ada:${keyOf(a, 'field').slice(0, 8)}`]);
    expect((await peers(a, 'field').status()).removed).toBe(false);
    // The keys of before are devices to meet no longer, on the device carried and on the other: each said so in the records.
    const toMeet = async (h: RunningHub, id: string) => (await peers(h, id).node.identity.devicesToMeet()).map((m) => m.key);
    await until(async () => !(await toMeet(a, 'field')).includes(was.b[0]!), 30_000, 'Bo’s key of before no longer one to meet, for Ada');
    expect(await toMeet(a, 'field')).toEqual([keyOf(b, field.id)]);
    await until(async () => (await toMeet(b, second.id)).length === 1, 30_000, 'Ada’s key of before no longer one to meet, for Bo');
    expect(await toMeet(b, second.id)).toEqual([keyOf(a, 'second')]);

    // The link made before the carry lets a third person in.
    const c = await hub(cy, true);
    const r = await join_(c, old);
    expect(r.status, await r.clone().text()).toBe(201);
    const theirs = ((await r.json()) as { workspace: Listed }).workspace;
    await until(() => existsSync(join(theirs.path, 'two.md')), 60_000, 'the workspace on Cy’s device');

    // And taken out again: the secret made anew reaches Bo's carried device, which goes on.
    await until(async () => (await peers(a, 'field').status()).devices.some((d) => d.person === 'Cy'), 30_000, 'Cy in, for Ada');
    await peers(a, 'field').removePerson(cy.person.id);
    await until(async () => !!(await c.hub.hostOf(theirs.id)!.host.peers?.status())?.removed, 30_000, 'Cy’s copy removed');
    await write(a, 'field', 'three.md');
    await until(() => existsSync(join(field.path, 'three.md')), 60_000, 'a file written after the removal on Bo’s device');
    expect(existsSync(join(theirs.path, 'three.md'))).toBe(false);

    // Started again: nothing more to carry, the keys as they were left.
    const now = [keyOf(a, 'field'), keyOf(b, field.id)];
    await stop(a);
    await stop(b);
    a = await hub(ada, true);
    b = await hub(bo, true);
    await open(a, 'field', 'second');
    await open(b, field.id);
    expect([keyOf(a, 'field'), keyOf(b, field.id)]).toEqual(now);
    expect(keyOf(a, 'second')).toBe(now[0]);
  }, 400_000);
  // Found on the owner's iPhone (2026-12-26): an update gives the app new folders, the carry ran before each
  // workspace's history had followed the move, read none of them and passed over them all until the next start.
  it('carries a folder whose history a move of the app’s folders left behind, at that start', async () => {
    const people = temp('kuraa-carry-people-');
    const ada = device(await createPerson('Ada', join(people, 'ada', 'person.json')));
    const homes = temp('kuraa-carry-homes-');
    const start = (root: string, repositories: string, oneKey: boolean) =>
      startHub({ root, repositories, ...(oneKey ? { deviceKeyFile: ada.keyFile } : {}), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person: ada.person, signing: ada.signing } });
    let a = await start(join(homes, 'was', 'root'), join(homes, 'was', 'repositories'), false);
    running.push(a);
    await made(a, 'Field');
    // Shared, so it has a device: a link made.
    await link(a, 'field');
    await open(a, 'field');
    const was = keyOf(a, 'field');
    expect(dirOf(a, 'field').startsWith(join(homes, 'was', 'root'))).toBe(true);
    await stop(a);
    // The app's folders moved, its list following them (the phone's followMoved): each folder still points to its
    // history where it was.
    renameSync(join(homes, 'was'), join(homes, 'now'));
    const registry = join(homes, 'now', 'root', '.kuraa-workspaces.json');
    writeFileSync(registry, readFileSync(registry, 'utf8').replaceAll(join(homes, 'was'), join(homes, 'now')));
    a = await start(join(homes, 'now', 'root'), join(homes, 'now', 'repositories'), true);
    running.push(a);
    await open(a, 'field');
    expect(keyOf(a, 'field')).not.toBe(was);
    expect(keyOf(a, 'field')).toBe((JSON.parse(readFileSync(ada.keyFile, 'utf8')) as { publicKey: string }).publicKey);
  }, 120_000);

  it('lets a device in that was carried while it was behind a secret made anew, by its key of before', async () => {
    const people = temp('kuraa-carry-people-');
    const ada = device(await createPerson('Ada', join(people, 'ada', 'person.json')));
    const bo = device(await createPerson('Bo', join(people, 'bo', 'person.json')));
    const cy = device(await createPerson('Cy', join(people, 'cy', 'person.json')));
    let a = await hub(ada, false);
    let b = await hub(bo, false);
    const c = await hub(cy, false);
    await made(a, 'Field');
    const theirs: Listed[] = [];
    for (const h of [b, c]) {
      const r = await join_(h, await link(a, 'field'));
      expect(r.status, await r.clone().text()).toBe(201);
      theirs.push(((await r.json()) as { workspace: Listed }).workspace);
    }
    const { path: bos, id: boField } = theirs[0]!;
    await write(a, 'field', 'one.md');
    await until(() => existsSync(join(bos, 'one.md')), 30_000, 'the first file on Bo’s device');
    await until(async () => (await peers(a, 'field').status()).devices.some((d) => d.person === 'Cy'), 30_000, 'Cy in, for Ada');

    // Bo's device off as Cy is taken out: it misses the secret made anew.
    await stop(b);
    const secret = () => execFileSync('git', ['-C', dirOf(a, 'field'), 'config', 'kuraa.secret'], { encoding: 'utf8' }).trim();
    const was = secret();
    await peers(a, 'field').removePerson(cy.person.id);
    await until(() => secret() !== was, 30_000, 'the workspace’s secret made anew');
    await write(a, 'field', 'after.md');
    await stop(a);

    // Both carried as they start again: Bo's device, unknown under its new key and without the secret, is heard as the
    // device it was, let in, and handed the secret.
    a = await hub(ada, true);
    b = await hub(bo, true);
    await open(a, 'field');
    await open(b, boField);
    await until(() => existsSync(join(bos, 'after.md')), 60_000, 'what was written while Bo’s device was off');
    await write(b, boField, 'his.md');
    await until(() => existsSync(join(dirOf(a, 'field'), 'his.md')), 60_000, 'Bo’s file on Ada’s device');
    expect((await peers(b, boField).status()).removed).toBe(false);
  }, 400_000);
});
