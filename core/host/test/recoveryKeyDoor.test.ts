// "I have my recovery key" (0806, step 3): every other device of Ada's lost, a new device with nothing but her recovery
// key finds her server at the meeting point, recovers her identity from the log it keeps, and copies her workspace from
// it, as any computer of hers would. On a local DHT; the server's side of the meeting point as the server program answers
// (meeting.ts there), from its own device in the workspace.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson, readPerson, recoveryLine } from '../src/peers/person.js';
import { backupNamed } from '../src/peers/backupKey.js';
import { listenAtMeeting, meetKeyPair, type MeetingPoint, type MetWorkspace } from '../src/peers/meeting.js';
import { joinWorkspace, startHost, startHub, type RunningHost, type RunningHub } from './kuraa-host.js';
import { carriable, spaceKeyRecordKey } from '../src/peers/spaceKeys.js';
import { PersonKeys } from '../src/peers/personKeys.js';

const NOTES = '# Notes\n\nThe tide was out.\n';
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const log = (who: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${who}] ${m}`) : undefined);

let testnet: Testnet;
const dirs: string[] = [];
const hosts: RunningHost[] = [];
const hubs: RunningHub[] = [];
const points: MeetingPoint[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const p of points.splice(0)) await p.close().catch(() => undefined);
  for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-door-${name}-`));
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

async function start(dir: string, who: Awaited<ReturnType<typeof createPerson>> | null, signing: { publicKey: Buffer; secretKey: Buffer }, name: string, sealed = false, file?: string, refs = false): Promise<RunningHost> {
  // Her person file given where it is not the one this process keeps: what is kept beside it (her backup key's X-Wing half) said from it.
  const h = await startHost({ dir, timings: FAST, invites: {}, ...(file ? { keys: new PersonKeys(file) } : {}), peers: { bootstrap: testnet.bootstrap as never, signing, person: who, ...(sealed ? (refs ? { sealedRefs: true } : {}) : { unsealed: true }) }, log: log(name) ?? (() => undefined) });
  hosts.push(h);
  return h;
}

describe('the welcome’s "I have my recovery key" (0806, step 3)', () => {
  it('finds Ada’s server with her recovery key alone, recovers her identity from it, and copies her workspace from it', () => door(false), 120_000);
  // Sealed (0830, step 4): the server carries her laptop's pack log and reads none of it; the recovery cuts the laptop's
  // key, and what it wrote while hers is still taken from the server and brought in.
  it('in a sealed workspace, copies it from her server, which reads none of it, what her lost laptop wrote brought in', () => door(true), 180_000);
  // On sealed refs (0868), as every sealed workspace is since 0914: the server carries her laptop's chain, signed by the
  // key the recovery cuts, and her new device, a reader, takes it as hers once (1018).
  it('in a sealed workspace on sealed refs, the same: her lost laptop’s chain taken from her server, though its key is cut', () => door(true, true), 180_000);
});

async function door(sealed: boolean, refs = false): Promise<void> {
  {
    // Ada, her workspace, and a server in it.
    const adaFile = join(tmp('person'), 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const line = (await recoveryLine(adaFile))!;
    const dirA = repo();
    const a = await start(dirA, ada, crypto.keyPair(), 'ada', sealed, adaFile, refs);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    const serverKey = crypto.keyPair();
    const dirS = join(tmp('srv'), 'notes');
    await joinWorkspace({ dir: dirS, invitation: link, name: 'srv', person: null, signing: serverKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, log: log('join srv') ?? (() => undefined) });
    const s = await start(dirS, null, serverKey, 'srv', sealed);
    const sk = serverKey.publicKey.toString('hex');
    await until(async () => (await a.host.peers!.people()).servers.some((x) => x.key === sk), 20_000, 'the server in Ada’s policy');

    // The server at the meeting point, answering as the server program does: Ada's log and her workspace, from its own
    // device in it. On a DHT node of its own, as on another computer.
    const node = s.host.peers!.node;
    await until(async () => !!(await node.identity.identityState(ada.id).catch(() => null)), 20_000, 'Ada’s log on the server');
    const backup = backupNamed(ada.events)!;
    const source = async (): Promise<MetWorkspace> => {
      const ws = (await node.identity.workspace())!;
      return {
        workspace: { id: ws.id, secret: ws.secret!, forkedFrom: ws.forkedFrom, genesis: await node.identity.pin(), branch: (await s.host.branchName()) ?? 'HEAD', records: await node.identity.records() },
        from: { key: node.myKey, name: node.name },
        name: 'Notes',
      };
    };
    points.push(await listenAtMeeting({
      bootstrap: [...(testnet.bootstrap as unknown[])].reverse(),
      keyPair: meetKeyPair(serverKey.secretKey),
      backups: async () => [backup],
      answer: async (b) => (b !== backup ? null : {
        met: { person: ada.id, name: 'Ada', events: (await node.identity.identityState(ada.id))!.events, workspaces: [await source()], you: null, server: { key: sk, name: 'Ada’s server' } },
        // To her backup key's X-Wing half, as the server knows it named (0871: never to the backup key itself).
        sealTo: (await node.identity.sealing()).people.get(ada.id)!.backupXwing!,
      }),
    }));
    await until(async () => !!(await node.identity.sealing()).people.get(ada.id)?.backupXwing, 20_000, 'her backup key’s X-Wing half named on the server');

    if (sealed) {
      // Her laptop's pack log of the workspace's own history, and its keys, carried whole by the server, which holds no
      // branch of it; then the laptop lost.
      // Her backup key's X-Wing half named in the workspace, so the lockboxes the server keeps open with her recovery key.
      await until(async () => !!(await a.host.peers!.node.identity.sealing()).people.get(ada.id)?.backupXwing, 20_000, 'her backup key’s X-Wing half named in the workspace');
      const everyone = (await a.host.peers!.node.identity.policy()).everyone;
      const gitDir = git(dirA, 'rev-parse', '--absolute-git-dir');
      if (refs) {
        expect((await a.host.peers!.node.identity.policy()).sealedRefs).toBe(true);
        // The laptop's chain of the workspace's own history (0868), held the same by the server, which opens none of it.
        const chains = (d: string) => {
          try {
            return git(join(git(d, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'sealed.git'), 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/sealed/');
          } catch {
            return '';
          }
        };
        await until(() => !!chains(dirA) && chains(dirA) === chains(dirS), 30_000, 'the chain carried by the server');
        await until(async () => {
          const keys = new Set((await node.spaceKeys.records(everyone)).map(spaceKeyRecordKey));
          return (await a.host.peers!.node.spaceKeys.records(everyone)).filter(carriable).every((r) => keys.has(spaceKeyRecordKey(r)));
        }, 30_000, 'its keys carried by the server');
      } else {
        const mine = () => {
          try {
            return (JSON.parse(readFileSync(join(gitDir, 'kuraa', 'history', 'pack-logs.json'), 'utf8')) as { mine: Record<string, { binding: { core: string } }> }).mine[everyone];
          } catch {
            return undefined;
          }
        };
        await until(() => !!mine(), 20_000, 'the laptop’s pack log of the workspace');
        await until(async () => {
          const core = mine()!.binding.core;
          const held = await a.host.peers!.node.sealedPacks.held(core);
          const carried = await node.sealedPacks.carriedHeld(core);
          if (!held || !carried || carried.length !== held.length || carried.held.length !== held.held.length) return false;
          const keys = new Set((await node.spaceKeys.records(everyone)).map(spaceKeyRecordKey));
          return (await a.host.peers!.node.spaceKeys.records(everyone)).filter(carriable).every((r) => keys.has(spaceKeyRecordKey(r)));
        }, 30_000, 'the laptop’s pack log and its keys carried whole by the server');
      }
      // Her own key sealed to her backup key's half (1041), carried by the server: what her recovery key opens there.
      await until(async () => (await node.identity.records()).some((r) => r.kind === 'person-key-for' && r.person === ada.id && r.subject === ada.id), 20_000, 'her own key sealed to her backup key’s half, on the server');
      expect(git(dirS, 'for-each-ref', 'refs/heads')).toBe('');
      await a.close();
    }

    // Every device of Ada's lost: a new one, with nothing of hers.
    const base = tmp('new');
    const fresh = join(base, 'kuraa', 'person.json');
    const hub = await startHub({ root: join(base, 'workspaces'), registry: join(base, 'workspaces.json'), token: 'tok', you: { dir: join(base, 'you') }, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile: fresh, log: log('new') ?? (() => undefined) });
    hubs.push(hub);
    const call = async <T>(path: string, body?: unknown): Promise<{ status: number; body: T }> => {
      const r = await fetch(hub.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: r.status, body: (await r.json()) as T };
    };

    // Recovering before finding: refused, nothing changed.
    expect((await call('/hub/api/recover', { line })).status).toBe(409);
    expect(await readPerson(fresh)).toBeNull();
    // Found: her server, her workspace, and the keys to keep.
    const found = await call<{ id: string; name: string; servers: string[]; workspaces: { id: string; name: string }[] }>('/hub/api/recover/find', { line });
    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ id: ada.id, name: 'Ada', servers: ['Ada’s server'], workspaces: [{ name: 'Notes' }] });
    // Recovered: her identity here, rotated by the recovery key, on a key made here.
    const recovered = await call('/hub/api/recover', { line, keep: [] });
    expect([recovered.status, recovered.body]).toEqual([200, expect.anything()]);
    const now = (await readPerson(fresh))!;
    expect(now.id).toBe(ada.id);
    expect(now.events.length).toBeGreaterThan(ada.events.length);
    // Her workspace offered, as on any computer of hers, and copied from her server.
    const id = found.body.workspaces[0]!.id;
    const yours = await call<{ workspaces: { id: string; name: string; on: string[] }[] }>('/hub/api/yours');
    expect(yours.body.workspaces).toEqual([expect.objectContaining({ id, name: 'Notes' })]);
    const copied = await call<{ workspace: { path: string } }>(`/hub/api/yours/${id}`, {});
    expect([copied.status, copied.body]).toEqual([201, expect.anything()]);
    // Sealed, what is in it comes once her recovery key opens it, from the laptop's log the server carried.
    await until(() => {
      try {
        return readFileSync(join(copied.body.workspace.path, 'notes.md'), 'utf8') === NOTES;
      } catch {
        return false;
      }
    }, 60_000, 'her notes in the copy');
    // No longer offered: it is here.
    expect((await call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
  }
}
