// Each server device's hub in a process of its own (0795): two people's in two processes, one's death leaving the other
// serving, and started again at its next request; nothing secret on a process's command line or in its environment, its
// vault key handed over its IPC channel alone; one left running by a server that is gone stopped as the next starts, and
// one whose server's channel closes stopping itself.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { personKeys } from '../../host/src/index.js';
import { processAlive } from '../../host/src/processLock.js';
import { ServerDevices, type ServerDevicesOptions } from '../src/serverDevices.js';
import { deviceEnvironment, SERVER_DEVICE_COMMAND } from '../src/serverDeviceProcess.js';
import { SERVER_DEVICE_STOP_MS, SERVER_STOP_MS, SERVICE_STOP_SECONDS } from '../src/stopping.js';

/** Every server device's process started, as it was started: its program, its words, its options (environment and all). */
const forks = vi.hoisted(() => [] as { file: string; args: string[]; options: { execArgv?: string[]; env?: NodeJS.ProcessEnv } }[]);
/** Those whose process is held as it starts, by id: stopped by a signal, it never says it is ready. Its number, once started. */
const hung = vi.hoisted(() => new Map<string, number>());
vi.mock('node:child_process', async (actual) => {
  const real = await actual<typeof import('node:child_process')>();
  return {
    ...real,
    fork: (file: string, args: string[], options: { execArgv?: string[]; env?: NodeJS.ProcessEnv }) => {
      forks.push({ file, args, options });
      const child = real.fork(file, args, options);
      if (hung.has(args[1]!)) {
        hung.set(args[1]!, child.pid!);
        child.kill('SIGSTOP');
      }
      return child;
    },
  };
});

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
let testnet: Testnet;
const dirs: string[] = [];
const open: ServerDevices[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const s of open.splice(0)) await s.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  forks.length = 0;
  hung.clear();
  delete process.env.KURAA_TOKEN;
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-sdp-${name}-`));
  dirs.push(d);
  return d;
};

async function until<T>(cond: () => T | Promise<T>, ms = 20_000, what = 'condition'): Promise<NonNullable<T>> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    const v = await cond();
    if (v) return v as NonNullable<T>;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** A server's server devices, its own hub a stand-in that holds no workspaces (none is copied in). */
async function serverDevices(data = tmp('data'), o: Pick<ServerDevicesOptions, 'idleMs' | 'callMs' | 'startMs' | 'log'> = {}): Promise<ServerDevices & { data: string }> {
  const server = { workspacesOf: async () => [], source: async () => null, keysEnded: async (asked: unknown[]) => asked.map(() => null), keyRevoked: async () => false };
  const s = new ServerDevices({ data, server: server as never, name: 'Test server', peers: { bootstrap: testnet.bootstrap as never }, deviceMemory: 700, idleMs: 60_000, timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 }, here: () => ({ name: 'Test server', key: 'ab'.repeat(32), role: null }), ...o });
  await s.start();
  open.push(s);
  return Object.assign(s, { data });
}

/** A person's server device, made as the app makes one (0702): their identity's word for the key the server gave; its vault key. */
async function made(s: ServerDevices, name: string): Promise<{ id: string; vault: Buffer }> {
  const keys = await personKeys();
  const person = await keys.createPerson(name, join(tmp('person'), 'person.json'));
  const key = await s.deviceKey(person.id);
  const box = await s.deviceBox(person.id);
  const e = await s.makeDevice(person.id, keys.vouchFor(person, key, name, { box }), null);
  // A new server device's own vault key, kept for its first passkey: what a session's cookie would open.
  const vault = await s.unlock(e.id, { fresh: true });
  return { id: e.id, vault: vault! };
}

const answers = async (p: { url: string; token: string }) => (await fetch(`${p.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${p.token}` } }).catch(() => null))?.status === 200;

describe('server devices in processes of their own (0795)', () => {
  it('runs two people’s in two processes, one’s death leaving the other serving, and starts it again at its next request', async () => {
    const s = await serverDevices();
    const eve = await made(s, 'Eve');
    const fay = await made(s, 'Fay');
    const died: string[] = [];
    s.onDied((id) => died.push(id));
    const e1 = await s.open(eve.id, async () => eve.vault);
    const f1 = await s.open(fay.id, async () => fay.vault);
    expect(e1.pid).toBeGreaterThan(0);
    expect(new Set([e1.pid, f1.pid, process.pid]).size).toBe(3);
    expect(await answers(e1)).toBe(true);
    expect(await answers(f1)).toBe(true);

    // Eve's dies (out of memory, say): Fay's serves on; Eve's is said gone, and starts again as she comes back.
    e1.child.kill('SIGKILL');
    await until(() => died.includes(eve.id), 10_000, 'Eve’s server device said gone');
    expect(processAlive(e1.pid)).toBe(false);
    expect(await answers(f1)).toBe(true);
    const e2 = await s.open(eve.id, async () => eve.vault);
    expect(e2.pid).not.toBe(e1.pid);
    expect(await answers(e2)).toBe(true);
    expect(died).toEqual([eve.id]);

    // Stopped as one unused is: its process gone, her copy sealed, nothing of hers plain.
    await s.stop(eve.id);
    expect(processAlive(e2.pid)).toBe(false);
    const dir = join(s.data, 'server-devices', eve.id);
    expect(existsSync(join(dir, 'copy.sealed'))).toBe(true);
    expect(existsSync(join(dir, 'workspaces'))).toBe(false);
    // Fay's not touched by any of it.
    expect(await answers(f1)).toBe(true);
  }, 120_000);

  it('gives a process nothing secret on its command line or in its environment: its vault key over its channel alone', async () => {
    process.env.KURAA_TOKEN = 'the-servers-own-access-code';
    const s = await serverDevices();
    const eve = await made(s, 'Eve');
    const proc = await s.open(eve.id, async () => eve.vault);
    expect(await answers(proc)).toBe(true);
    expect(forks).toHaveLength(1);
    const { args, options } = forks[0]!;
    // Its words: what it is, and its id (its folder's name); its memory limited as the server says.
    expect(args).toEqual([SERVER_DEVICE_COMMAND, eve.id]);
    expect(options.execArgv).toContain('--max-old-space-size=700');
    // Neither its vault key nor any secret of its keys, in any form, on its command line or in its environment.
    const dir = join(s.data, 'server-devices', eve.id);
    const seen = JSON.stringify({ args, execArgv: options.execArgv, env: options.env });
    const signing = JSON.parse(readFileSync(join(dir, 'signing.json'), 'utf8')) as { publicKey: string; secretKey?: string };
    expect(signing.secretKey).toBeUndefined();
    for (const secret of [eve.vault.toString('hex'), eve.vault.toString('base64'), eve.vault.toString('base64url')]) expect(seen).not.toContain(secret);
    // Nor the server's own: its access code, a variable named as a secret is.
    expect(options.env!.KURAA_TOKEN).toBeUndefined();
    expect(seen).not.toContain('the-servers-own-access-code');
    // Its person's file its own, never the server's person's.
    expect(options.env!.KURAA_PERSON).toBe(join(dir, 'person.json'));
    expect(deviceEnvironment(dir, { PATH: '/bin', KURAA_SMTP: 'smtp://u:p@h', KURAA_ACCOUNTS_RECOVERY_KEY: 'k', HOME: '/home/k' })).toEqual({ PATH: '/bin', HOME: '/home/k', KURAA_PERSON: join(dir, 'person.json') });
    // Nor does the process say it on its command line as the computer lists it.
    const listed = (await import('node:child_process')).execFileSync('ps', ['-o', 'args=', '-p', String(proc.pid)], { encoding: 'utf8' });
    expect(listed).toContain(`${SERVER_DEVICE_COMMAND} ${eve.id}`);
    expect(listed).not.toContain(eve.vault.toString('hex'));
  }, 120_000);

  it('stops one a server that is gone left running before starting its own, and one whose server’s channel closes stops itself', async () => {
    const data = tmp('data');
    const first = await serverDevices(data);
    const eve = await made(first, 'Eve');
    const left = await first.open(eve.id, async () => eve.vault);
    // A server started on the same folder while the first's server device still runs (the first crashed, its process
    // not yet gone): that process asked to stop, and gone, before anything is started again.
    const second = await serverDevices(data);
    await until(() => !processAlive(left.pid), 30_000, 'the left process gone');
    // Its copy sealed as it went, as any stop seals it.
    expect(existsSync(join(data, 'server-devices', eve.id, 'copy.sealed'))).toBe(true);
    const again = await second.open(eve.id, async () => eve.vault);
    expect(await answers(again)).toBe(true);

    // Its server's channel closed (the server killed): it stops, sealing its copy, and ends of itself.
    again.child.disconnect();
    await until(() => !processAlive(again.pid), 30_000, 'the process gone with its server');
    expect(existsSync(join(data, 'server-devices', eve.id, 'copy.sealed'))).toBe(true);
    expect(existsSync(join(data, 'server-devices', eve.id, 'workspaces'))).toBe(false);
  }, 120_000);

  it('seals its copy again where its start fails once the copy was opened, leaving nothing of its person’s plain', async () => {
    const s = await serverDevices();
    const eve = await made(s, 'Eve');
    await s.open(eve.id, async () => eve.vault);
    await s.stop(eve.id);
    const dir = join(s.data, 'server-devices', eve.id);
    expect(existsSync(join(dir, 'copy.sealed'))).toBe(true);
    // Its vouch no longer read (as one made for another key): its start fails after its copy is opened.
    writeFileSync(join(dir, 'vouch.json'), '{}');
    await expect(s.open(eve.id, async () => eve.vault)).rejects.toThrow('Make this server one of your devices again');
    expect(existsSync(join(dir, 'copy.sealed'))).toBe(true);
    expect(existsSync(join(dir, 'workspaces'))).toBe(false);
  }, 120_000);
});

describe('a call its process does not answer (1000 B5)', () => {
  it('is refused within its limit and said, the process taken as unwell, and the others looked over meanwhile', async () => {
    const logged: string[] = [];
    const s = await serverDevices(tmp('data'), { idleMs: 1, callMs: 1000, log: (m) => logged.push(m) });
    const eve = await made(s, 'Eve');
    const fay = await made(s, 'Fay');
    const e = await s.open(eve.id, async () => eve.vault);
    const f = await s.open(fay.id, async () => fay.vault);
    // Eve's held, as a long synchronous step holds its event loop: stopped by a signal, it answers nothing.
    e.child.kill('SIGSTOP');
    try {
      await new Promise((r) => setTimeout(r, 20));
      // Both unused: the sweep stops Fay's, not held up behind Eve's, which it cannot ask.
      void s.sweepNow();
      await until(() => !processAlive(f.pid), 30_000, 'Fay’s server device stopped');
      await until(() => logged.some((m) => m.includes('did not answer (workUnderWay) within 1 s')), 10_000, 'Eve’s said not answering');
      expect(e.unwell).toContain('did not answer (workUnderWay)');
    } finally {
      e.child.kill('SIGKILL');
    }
    await until(() => !processAlive(e.pid), 10_000, 'Eve’s process gone');
  }, 120_000);
});

describe('a start that hangs (1000 B5)', () => {
  it('is given up on within its limit and said, its process gone (so its turn is free: serverDevices.test.ts)', async () => {
    const logged: string[] = [];
    const s = await serverDevices(tmp('data'), { startMs: 1000, log: (m) => logged.push(m) });
    const eve = await made(s, 'Eve');
    hung.set(eve.id, 0);
    await expect(s.open(eve.id, async () => eve.vault)).rejects.toThrow('was not ready within 1 s, and was stopped');
    expect(processAlive(hung.get(eve.id)!)).toBe(false);
    expect(logged.some((m) => m.includes('was not ready within 1 s'))).toBe(true);
  }, 120_000);
});

describe('a server’s stop, in one order with one bound (1000 B4)', () => {
  it('gives its server devices their whole time to seal within its own, and its service longer still', () => {
    expect(SERVER_STOP_MS).toBeGreaterThan(SERVER_DEVICE_STOP_MS);
    expect(SERVICE_STOP_SECONDS * 1000).toBeGreaterThan(SERVER_STOP_MS);
  });
});
