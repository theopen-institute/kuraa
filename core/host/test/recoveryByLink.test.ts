// A recovery pulled by a link (0828): every device of Ada's lost, and no server of hers. A new device with her recovery
// key and a link to a workspace she shares with Bo (the one she once made, used up long since) finds Bo's device at that
// workspace's meeting place, recovers her identity from the log it keeps, and copies the workspace from it, as she is
// still in it. The same process as her servers' (recoveryKeyDoor.test.ts), pulled rather than pushed. On a local DHT.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson, readPerson, recoveryLine } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { carriable, spaceKeyRecordKey } from '../src/peers/spaceKeys.js';
import { startHost, startHub, type RunningHost, type RunningHub } from './kuraa-host.js';

const NOTES = '# Notes\n\nThe tide was out.\n';
const DIARY = '# Diary\n\nOnly I read this.\n';
const LATER = '# Later\n\nWritten on the laptop after Bo came.\n';
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const log = (who: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${who}] ${m}`) : undefined);

let testnet: Testnet;
const dirs: string[] = [];
const hosts: RunningHost[] = [];
const hubs: RunningHub[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-pull-${name}-`));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

function repo(): string {
  const dir = tmp('ada');
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

/** A hub with nothing in it but a person file of its own (none yet, where `person` is not given). */
async function hubOf(name: string, personFile: string): Promise<{ hub: RunningHub; call: <T>(path: string, body?: unknown) => Promise<{ status: number; body: T }> }> {
  const base = tmp(name);
  const hub = await startHub({ root: join(base, 'workspaces'), registry: join(base, 'workspaces.json'), token: 'tok', you: { dir: join(base, 'you') }, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile, log: log(name) ?? (() => undefined) });
  hubs.push(hub);
  const call = async <T>(path: string, body?: unknown): Promise<{ status: number; body: T }> => {
    const r = await fetch(hub.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: r.status, body: (await r.json()) as T };
  };
  return { hub, call };
}

describe('a recovery pulled by a link (0828)', () => {
  it('finds Bo’s device at their workspace’s meeting place, recovers Ada there, and copies the workspace from it', async () => {
    // Ada and her workspace; Bo in it, on a hub of his.
    const adaFile = join(tmp('ada-person'), 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const line = (await recoveryLine(adaFile))!;
    const a = await startHost({ dir: repo(), timings: FAST, invites: {}, keys: new PersonKeys(adaFile), peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: ada, unsealed: true }, log: log('ada') ?? (() => undefined) });
    hosts.push(a);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true });
    const boFile = join(tmp('bo-person'), 'person.json');
    await createPerson('Bo', boFile);
    const bo = await hubOf('bo', boFile);
    const joined = await bo.call<{ workspace: { id: string } }>('/hub/api/workspaces', { kind: 'join', invitation: link, name: 'Notes' });
    expect(joined.status).toBe(201);
    await until(async () => (await a.host.peers!.node.identity.people()).some((p) => p.name === 'Bo'), 20_000, 'Bo in Ada’s workspace');
    // Her backup key's X-Wing half known on Bo's device: what it answers at the meeting place is sealed to it (0871).
    await until(async () => !!(await bo.hub.hub.hostOf(joined.body.workspace.id)?.host.peers?.node.identity.sealing())?.people.get(ada.id)?.backupXwing, 20_000, 'her backup key’s X-Wing half on Bo’s device');

    // Every device of Ada's lost.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);

    // A new device, with nothing of hers but her recovery key, and the link she once made (used up: it lets no one in).
    const fresh = join(tmp('new-person'), 'person.json');
    const blank = await hubOf('new', fresh);
    const found = await blank.call<{ id: string; servers: string[]; members: string[]; workspaces: { id: string; name: string }[] }>('/hub/api/recover/find', { line, address: link });
    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ id: ada.id, servers: [], members: ['Bo'] });
    expect(found.body.workspaces).toHaveLength(1);
    const recovered = await blank.call('/hub/api/recover', { line, keep: [] });
    expect([recovered.status, recovered.body]).toEqual([200, expect.anything()]);
    expect((await readPerson(fresh))!.id).toBe(ada.id);

    // Her workspace offered, and copied from Bo's device: she is still in it, so no one lets her in again.
    const id = found.body.workspaces[0]!.id;
    const yours = await blank.call<{ workspaces: { id: string; name: string }[] }>('/hub/api/yours');
    expect(yours.body.workspaces).toEqual([expect.objectContaining({ id, name: found.body.workspaces[0]!.name })]);
    const copied = await blank.call<{ workspace: { path: string } }>(`/hub/api/yours/${id}`, {});
    expect([copied.status, copied.body]).toEqual([201, expect.anything()]);
    expect(readFileSync(join(copied.body.workspace.path, 'notes.md'), 'utf8')).toBe(NOTES);
  }, 120_000);

  // 1126: a device waited for someone let in after it from its next look only, up to a minute later (ten, at a server).
  it('finds Bo’s device for someone let in after him, within moments of it', async () => {
    const carol = await createPerson('Carol', join(tmp('carol-person'), 'person.json'));
    const c = await startHost({ dir: repo(), timings: FAST, invites: {}, peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: carol, unsealed: true }, log: log('carol') ?? (() => undefined) });
    hosts.push(c);
    const boFile = join(tmp('bo-person'), 'person.json');
    await createPerson('Bo', boFile);
    const bo = await hubOf('bo', boFile);
    const joined = await bo.call<{ workspace: { id: string } }>('/hub/api/workspaces', { kind: 'join', invitation: await c.host.peers!.inviteLink({ hours: 24, once: true }), name: 'Notes' });
    expect(joined.status).toBe(201);
    // Bo's places looked at for him and Carol; then Ada comes, and her one device is lost.
    const adaFile = join(tmp('ada-person'), 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const line = (await recoveryLine(adaFile))!;
    const link = await c.host.peers!.inviteLink({ hours: 24, once: true });
    const lost = await hubOf('ada', adaFile);
    expect((await lost.call('/hub/api/workspaces', { kind: 'join', invitation: link, name: 'Notes' })).status).toBe(201);
    await until(async () => !!(await bo.hub.hub.hostOf(joined.body.workspace.id)?.host.peers?.node.identity.sealing())?.people.get(ada.id)?.backupXwing, 20_000, 'Ada, and her backup key’s X-Wing half, on Bo’s device');
    await lost.hub.close();
    hubs.splice(hubs.indexOf(lost.hub), 1);

    const blank = await hubOf('new', join(tmp('new-person'), 'person.json'));
    await until(async () => (await blank.call<{ members?: string[] }>('/hub/api/recover/find', { line, address: link })).body.members?.includes('Bo') ?? false, 15_000, 'Bo’s device waiting for Ada');
  }, 120_000);

  it('answers no one for a workspace they are not in', async () => {
    const adaFile = join(tmp('ada-person'), 'person.json');
    await createPerson('Ada', adaFile);
    const line = (await recoveryLine(adaFile))!;
    // Carol's workspace, Bo in it on his hub, Ada never: Bo's device waits at its place, and says nothing for her key.
    const carolFile = join(tmp('carol-person'), 'person.json');
    const carol = await createPerson('Carol', carolFile);
    const c = await startHost({ dir: repo(), timings: FAST, invites: {}, peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: carol, unsealed: true }, log: log('carol') ?? (() => undefined) });
    hosts.push(c);
    const link = await c.host.peers!.inviteLink({ hours: 24, once: true });
    const boFile = join(tmp('bo-person'), 'person.json');
    await createPerson('Bo', boFile);
    const bo = await hubOf('bo', boFile);
    expect((await bo.call('/hub/api/workspaces', { kind: 'join', invitation: link, name: 'Plans' })).status).toBe(201);
    const blank = await hubOf('new', join(tmp('new-person'), 'person.json'));
    const found = await blank.call<{ error: string }>('/hub/api/recover/find', { line, address: link });
    expect(found.status).toBe(404);
    expect(found.body.error).toMatch(/No device of that workspace answered for you/);
  }, 120_000);
  // Sealed (0828's *Not decided*; 0829: every device of a sealed workspace carries): Bo's device carries, sealed, the
  // space Ada alone reads, and the pack log her laptop made of the workspace's own history. With her recovery key
  // alone, and the link, a new device copies the workspace from Bo's, and both open: her diary, and what the laptop
  // wrote after Bo came, though the recovery cut the laptop's key.
  it('in a sealed workspace, brings back from Bo’s device the space Ada alone reads, and what her lost laptop wrote', async () => {
    const adaFile = join(tmp('ada-person'), 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const line = (await recoveryLine(adaFile))!;
    const dirA = repo();
    const a = await startHost({ dir: dirA, timings: FAST, invites: {}, keys: new PersonKeys(adaFile), peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: ada }, log: log('ada') ?? (() => undefined) });
    hosts.push(a);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true });
    const boFile = join(tmp('bo-person'), 'person.json');
    await createPerson('Bo', boFile);
    const bo = await hubOf('bo', boFile);
    const joined = await bo.call<{ workspace: { id: string } }>('/hub/api/workspaces', { kind: 'join', invitation: link, name: 'Notes' });
    expect(joined.status).toBe(201);
    await until(async () => (await a.host.peers!.node.identity.people()).some((p) => p.name === 'Bo'), 20_000, 'Bo in Ada’s workspace');

    // Her diary, in a space she alone reads; and a file of everyone's, written after Bo came.
    writeFileSync(join(dirA, 'diary.md'), DIARY);
    writeFileSync(join(dirA, 'later.md'), LATER);
    await until(() => git(dirA, 'status', '--porcelain') === '', 20_000, 'the laptop’s files committed');
    await a.host.peers!.setAudience('diary.md', [ada.id]);
    const space = a.host.spaceOf('diary.md')!;
    expect(space).toBeTruthy();
    await until(() => git(dirA, 'ls-tree', '--name-only', 'HEAD').split('\n').includes('later.md'), 20_000, 'later.md on the branch');

    // Carried by Bo's device, sealed: the laptop's chain of her space, and its lockboxes, sealed to her backup key's
    // X-Wing half (named first, 0806 step 4). The workspace's own history Bo reads, so his branch holds the laptop's last.
    await until(async () => !!(await a.host.peers!.node.identity.sealing()).people.get(ada.id)?.backupXwing, 20_000, 'her backup key’s X-Wing half named in the workspace');
    const boHost = () => bo.hub.hub.hostOf(joined.body.workspace.id)!.host;
    await until(async () => {
      const [laptop, carrier] = [a.host.peers!.node, boHost().peers!.node];
      const theirs = (await carrier.sealedRefs.said())[`${space}/${laptop.myKey}`];
      if (!(await laptop.sealedHolds(space, 'main', git(dirA, 'rev-parse', `refs/spaces/${space}/heads/main`), theirs))) return false;
      const keys = new Set((await carrier.spaceKeys.records(space)).map(spaceKeyRecordKey));
      return (await laptop.spaceKeys.records(space)).filter(carriable).every((r) => keys.has(spaceKeyRecordKey(r)));
    }, 30_000, 'the laptop’s chain of her space and its keys carried by Bo’s device');
    // Bo reads none of her diary: on his branch, and in his copy, once the commit that moved it into her space has come
    // (it was committed with later.md first, before its audience was set, so later.md alone can come before the move).
    await until(() => {
      try {
        return git(boHost().dir, 'ls-tree', '--name-only', 'HEAD').split('\n').includes('later.md') && !git(boHost().dir, 'ls-files').split('\n').includes('diary.md');
      } catch {
        return false;
      }
    }, 20_000, 'the laptop’s later.md on Bo’s branch, and her diary not in his copy');

    // Every device of Ada's lost.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);

    // A new device, with her recovery key and the link alone.
    const blank = await hubOf('new', join(tmp('new-person'), 'kuraa', 'person.json'));
    const found = await blank.call<{ id: string; members: string[]; workspaces: { id: string; name: string }[] }>('/hub/api/recover/find', { line, address: link });
    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ id: ada.id, members: ['Bo'] });
    const recovered = await blank.call('/hub/api/recover', { line, keep: [] });
    expect([recovered.status, recovered.body]).toEqual([200, expect.anything()]);
    const id = found.body.workspaces[0]!.id;
    const copied = await blank.call<{ workspace: { path: string } }>(`/hub/api/yours/${id}`, {});
    expect([copied.status, copied.body]).toEqual([201, expect.anything()]);
    const read = (f: string) => {
      try {
        return readFileSync(join(copied.body.workspace.path, f), 'utf8');
      } catch {
        return null;
      }
    };
    await until(() => read('notes.md') === NOTES && read('later.md') === LATER, 60_000, 'the workspace’s files in the copy, the laptop’s last among them');
    await until(() => read('diary.md') === DIARY, 60_000, 'her diary in the copy, from the space Bo carried');
  }, 240_000);
});
