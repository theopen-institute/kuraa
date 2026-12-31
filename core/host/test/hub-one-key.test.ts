// One key for a device, and one connection between two devices (docs/decisions/1040, steps 3b and 3c): a hub that
// keeps the device's key gives it to each workspace joined there, the workspaces two devices share go over the one
// swarm each has, a device taken out of one goes on in the other, and joins the first again as a new device.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson, type Person } from '../src/peers/person.js';
import { startHub, type RunningHub } from './kuraa-host.js';
import { decodeLink } from '../src/peers/invite.js';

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

/** A hub that keeps its device's one key, as the app's does. */
async function hub(person: Person, joinPace?: { lookMs: number; againMs: number }): Promise<RunningHub & { keyFile: string }> {
  const keyFile = join(temp('kuraa-onekey-device-'), 'device-key.json');
  const h = await startHub({ root: temp('kuraa-onekey-'), deviceKeyFile: keyFile, ...(joinPace ? { joinPace } : {}), ...(process.env.PEER_LOG ? { log: (m: string) => console.log(`[${person.name}] ${m}`) } : {}), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing: crypto.keyPair() } });
  running.push(h);
  return Object.assign(h, { keyFile });
}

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
const link = async (h: RunningHub, id: string) =>
  ((await (await call(h, `/w/${id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 1, once: true }) })).json()) as { link: string }).link;
const join_ = (h: RunningHub, invitation: string, replaces?: string) =>
  call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, ...(replaces ? { replaces } : {}) }) });
const made = async (h: RunningHub, name: string) => expect((await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) })).status).toBe(201);
const node = (h: RunningHub, id: string) => h.hub.hostOf(id)!.host.peers!.node;
const keyOf = (h: RunningHub, id: string) => node(h, id).myKey;
const shares = (h: RunningHub, id: string) => (node(h, id) as unknown as { transport: { swarm: { shares: number } | null } }).transport.swarm?.shares;
const write = (h: RunningHub, id: string, path: string) => call(h, `/w/${id}/api/files`, { method: 'POST', body: JSON.stringify({ path, content: `# ${path}\n` }) });
/** The workspaces the device's one key is noted as out of (hub.ts, deviceKeyOut). */
const keyOut = (h: { keyFile: string }): string[] => {
  const file = h.keyFile.replace(/\.json$/, '') + '-out.json';
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as string[]) : [];
};
const deviceKey = (file: string) => (JSON.parse(readFileSync(file, 'utf8')) as { publicKey?: string; secretKey?: string });

describe('a device under one key, and one connection between two devices (1040)', () => {
  it('is the same device in each workspace it makes or joins, shares one swarm among them, goes on in one when taken out of another, and joins that one again as a new device', async () => {
    const people = temp('kuraa-onekey-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    const b = await hub(bo);
    await made(a, 'Field');
    await made(a, 'Second');
    const joined: Listed[] = [];
    for (const id of ['field', 'second']) {
      const r = await join_(b, await link(a, id));
      expect(r.status, await r.clone().text()).toBe(201);
      joined.push(((await r.json()) as { workspace: Listed }).workspace);
    }
    const [field, second] = joined as [Listed, Listed];

    // One key each, in both workspaces: the device's, as its hub keeps it.
    expect(keyOf(a, 'field')).toBe(keyOf(a, 'second'));
    expect(keyOf(b, field.id)).toBe(keyOf(b, second.id));
    expect(keyOf(a, 'field')).not.toBe(keyOf(b, field.id));
    expect(existsSync(a.keyFile) && existsSync(b.keyFile)).toBe(true);
    expect(deviceKey(b.keyFile).publicKey ?? keyOf(b, field.id)).toBe(keyOf(b, field.id));
    // One swarm for the key on each: both workspaces have a seat on it.
    expect(shares(a, 'field')).toBe(2);
    expect(shares(b, field.id)).toBe(2);

    // Both sync, over it.
    await write(a, 'field', 'one.md');
    await write(a, 'second', 'two.md');
    await until(() => existsSync(join(field.path, 'one.md')) && existsSync(join(second.path, 'two.md')), 30_000, 'a file of each workspace on Bo’s device');
    await until(async () => (await b.hub.hostOf(field.id)!.host.peers!.status()).devices.some((d) => d.online) && (await b.hub.hostOf(second.id)!.host.peers!.status()).devices.some((d) => d.online), 20_000, 'Ada’s device online in both');

    // Bo taken out of the first: out there, and told so; in the second still, which goes on syncing on the connection.
    await a.hub.hostOf('field')!.host.peers!.removePerson(bo.id);
    await until(async () => !!(await b.hub.hostOf(field.id)!.host.peers?.status())?.removed, 20_000, 'Bo’s copy of the first removed');
    await write(a, 'second', 'after.md');
    await write(a, 'field', 'not-his.md');
    await until(() => existsSync(join(second.path, 'after.md')), 30_000, 'the second workspace syncing still');
    expect((await b.hub.hostOf(second.id)!.host.peers!.status()).removed).toBe(false);
    expect(existsSync(join(field.path, 'not-his.md'))).toBe(false);

    // Invited back into the first: the device's key is removed there, so it joins as a new device, under a key of
    // that workspace's own; the others it holds stay under the device's.
    const again = await join_(b, await link(a, 'field'), field.id);
    expect(again.status, await again.clone().text()).toBe(201);
    const back = ((await again.json()) as { workspace: Listed }).workspace;
    expect(keyOf(b, back.id)).not.toBe(keyOf(b, second.id));
    // Noted beside the device's key, on the word of the device that made the link: its other ways in go by it.
    expect(keyOut(b)).toEqual([(await node(a, 'field').identity.workspace())!.id]);
    await until(async () => (await b.hub.hostOf(back.id)!.host.peers?.status())?.removed === false, 20_000, 'Bo’s new copy in');
    await until(() => existsSync(join(back.path, 'not-his.md')), 30_000, 'what was written meanwhile on Bo’s new copy');
  }, 240_000);

  it('joins again by a new link though the others have told its key that it is out, and hear it no more (1135)', async () => {
    const people = temp('kuraa-onekey-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    const b = await hub(bo, { lookMs: 20_000 * SLOW, againMs: 600_000 });
    await made(a, 'Field');
    const r = await join_(b, await link(a, 'field'));
    expect(r.status, await r.clone().text()).toBe(201);
    const field = ((await r.json()) as { workspace: Listed }).workspace;
    const was = keyOf(b, field.id);
    await a.hub.hostOf('field')!.host.peers!.removePerson(bo.id);
    await until(async () => !!(await b.hub.hostOf(field.id)!.host.peers?.status())?.removed, 20_000, 'Bo’s copy removed');
    // Bo's copy, listening still, came back to Ada's device, which told it that it is out: from then on it hears no
    // more of that key (nodeMembership.ts, toldOut), what it brings included.
    const refuses = () => (node(a, 'field') as unknown as { membership: { refuse(device: string): boolean } }).membership.refuse(was);
    await until(refuses, 30_000, 'Ada’s device hearing Bo’s key no more');

    const again = await join_(b, await link(a, 'field'), field.id);
    expect(again.status, await again.clone().text()).toBe(201);
    const back = ((await again.json()) as { workspace: Listed }).workspace;
    expect(keyOf(b, back.id)).not.toBe(was);
    await until(async () => (await b.hub.hostOf(back.id)!.host.peers?.status())?.removed === false, 20_000, 'Bo’s new copy in');
  }, 240_000);

  it('does not take another device’s word that it was removed as its key being out of the workspace for good', async () => {
    const people = temp('kuraa-onekey-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const cy = await createPerson('Cy', join(people, 'cy', 'person.json'));
    const a = await hub(ada);
    const b = await hub(bo, { lookMs: 14_000 * SLOW, againMs: 600_000 });
    const c = await hub(cy);
    await made(a, 'Field');
    const r = await join_(c, await link(a, 'field'));
    expect(r.status, await r.clone().text()).toBe(201);
    const cys = ((await r.json()) as { workspace: Listed }).workspace;
    // A link for Bo, which Cy's device holds the record of, and so answers by; then Ada's device goes off.
    const forBo = await link(a, 'field');
    const id = decodeLink(forBo).id;
    await until(async () => (await node(c, cys.id).identity.records()).some((x) => x.kind === 'link' && x.subject === id), 30_000, 'the link’s record on Cy’s device');
    await a.close();
    running.splice(running.indexOf(a), 1);
    // Cy's device, its app changed, tells Bo's that it was removed: it never was.
    const membership = (node(c, cys.id) as unknown as { membership: { isOut(device: string): boolean } }).membership;
    membership.isOut = () => true;
    const turned = await join_(b, forBo);
    expect(turned.status).toBe(400);
    expect(keyOut(b)).toEqual([]);
  }, 240_000);

  it('carries the pack logs of two sealed workspaces on the one connection two devices have', async () => {
    const people = temp('kuraa-onekey-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    const b = await hub(bo);
    await made(a, 'Field');
    await made(a, 'Second');
    const joined: Listed[] = [];
    for (const id of ['field', 'second']) {
      const r = await join_(b, await link(a, id));
      expect(r.status, await r.clone().text()).toBe(201);
      joined.push(((await r.json()) as { workspace: Listed }).workspace);
    }
    expect(shares(a, 'field')).toBe(2);
    expect(shares(b, joined[0]!.id)).toBe(2);
    const refOr = (dir: string, ref: string) => {
      try {
        return execFileSync('git', ['-C', dir, 'rev-parse', '--verify', '-q', ref], { encoding: 'utf8' }).trim();
      } catch {
        return '';
      }
    };
    // Each sealed as a workspace of before was (its sealed work in pack logs, carried by Corestore on the link's connection).
    const ids = ['field', 'second'] as const;
    for (const [i, id] of ids.entries()) {
      const mine = a.hub.hostOf(id)!.host;
      const theirs = b.hub.hostOf(joined[i]!.id)!.host;
      await mine.peers!.seal();
      await until(async () => (await theirs.peers!.node.identity.policy()).sealed, 30_000, `${id} sealed on Bo’s device`);
    }
    for (const [i, id] of ids.entries()) {
      const mine = a.hub.hostOf(id)!.host;
      const dirA = mine.dir;
      const everyone = (await mine.peers!.node.identity.policy()).everyone;
      const signer = (await mine.peers!.node.signingKeyNow()).publicKey.toString('hex');
      await write(a, id, `sealed-${id}.md`);
      const branch = execFileSync('git', ['-C', dirA, 'symbolic-ref', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
      const sealedMain = `refs/kuraa/sealed-spaces/${signer}/${everyone}/heads/${branch}`;
      await until(() => !!refOr(dirA, `refs/heads/${branch}`) && refOr(joined[i]!.path, sealedMain) === refOr(dirA, `refs/heads/${branch}`), 60_000, `Ada’s pack of ${id} taken in on Bo’s device`);
    }
  }, 240_000);
});
