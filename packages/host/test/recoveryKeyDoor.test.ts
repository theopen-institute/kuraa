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

async function start(dir: string, who: Awaited<ReturnType<typeof createPerson>> | null, signing: { publicKey: Buffer; secretKey: Buffer }, name: string): Promise<RunningHost> {
  const h = await startHost({ dir, timings: FAST, invites: {}, peers: { bootstrap: testnet.bootstrap as never, signing, person: who, unsealed: true }, log: log(name) ?? (() => undefined) });
  hosts.push(h);
  return h;
}

describe('the welcome’s "I have my recovery key" (0806, step 3)', () => {
  it('finds Ada’s server with her recovery key alone, recovers her identity from it, and copies her workspace from it', async () => {
    // Ada, her workspace, and a server in it.
    const adaFile = join(tmp('person'), 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const line = (await recoveryLine(adaFile))!;
    const dirA = repo();
    const a = await start(dirA, ada, crypto.keyPair(), 'ada');
    const link = await a.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    const serverKey = crypto.keyPair();
    const dirS = join(tmp('srv'), 'notes');
    await joinWorkspace({ dir: dirS, invitation: link, name: 'srv', person: null, signing: serverKey, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000, log: log('join srv') ?? (() => undefined) });
    const s = await start(dirS, null, serverKey, 'srv');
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
        sealTo: b,
      }),
    }));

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
    expect(readFileSync(join(copied.body.workspace.path, 'notes.md'), 'utf8')).toBe(NOTES);
    // No longer offered: it is here.
    expect((await call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
  }, 120_000);
});
