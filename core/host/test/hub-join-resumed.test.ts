// A join by a link cut short, gone on with as the device starts (docs/decisions/1040, step 2): the mark beside the
// folder keeps the link; what the join left is taken away and the workspace joined again, by itself.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

async function hub(person: Person, root = temp('kuraa-resumed-'), signing = crypto.keyPair(), joinPace?: { lookMs: number; againMs: number }): Promise<RunningHub> {
  const h = await startHub({ root, ...(joinPace ? { joinPace } : {}), log: process.env.PEER_LOG ? (m: string) => console.log(m) : undefined, hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing } });
  running.push(h);
  return h;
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
const listed = async (h: RunningHub) => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: Listed[] }).workspaces;

describe('a join by a link cut short (1040)', () => {
  it('is gone on with as the device starts: what it left taken away, the workspace joined by the link its mark kept', async () => {
    const people = temp('kuraa-resumed-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    await call(a, '/w/field/api/files', { method: 'POST', body: JSON.stringify({ path: 'one.md', content: '# One\n' }) });
    const link = ((await (await call(a, '/w/field/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 1, once: true }) })).json()) as { link: string }).link;

    // What a join stopped midway leaves on Bo's device: its mark, with the link, and a folder half made, on no list.
    const root = temp('kuraa-resumed-root-');
    mkdirSync(join(root, 'shared-workspace'), { recursive: true });
    writeFileSync(join(root, 'shared-workspace', 'half.md'), 'half');
    writeFileSync(join(root, '.joining-shared-workspace'), JSON.stringify({ at: new Date().toISOString(), invitation: link }), { mode: 0o600 });

    const signing = crypto.keyPair();
    const b = await hub(bo, root, signing);
    await until(async () => (await listed(b)).length === 1, 60_000, 'the workspace joined, by itself');
    const [ws] = await listed(b);
    await until(() => existsSync(join(ws!.path, 'one.md')), 30_000, 'its files on Bo’s device');
    await until(() => !existsSync(join(root, '.joining-shared-workspace')), 20_000, 'the join’s mark gone once it is in');
    expect(existsSync(join(ws!.path, 'half.md'))).toBe(false);
    expect((await a.hub.hostOf('field')!.host.peers!.people()).people.some((p) => p.id === bo.id)).toBe(true);

    // A mark that keeps no link (one of a Kuraa of before, or not read): taken away with what it left, nothing joined.
    await b.close();
    running.splice(running.indexOf(b), 1);
    mkdirSync(join(root, 'left-behind'), { recursive: true });
    writeFileSync(join(root, '.joining-left-behind'), '');
    const again = await hub(bo, root, signing);
    await until(() => !existsSync(join(root, '.joining-left-behind')), 20_000, 'the mark with no link taken away');
    expect(existsSync(join(root, 'left-behind'))).toBe(false);
    expect((await listed(again)).map((w) => w.id)).toEqual([ws!.id]);
  }, 180_000);

  it('is tried again until the device that lets it in is reached: its mark kept meanwhile, and over a start', async () => {
    const people = temp('kuraa-resumed-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const adaRoot = temp('kuraa-resumed-ada-');
    const adaSigning = crypto.keyPair();
    const a = await hub(ada, adaRoot, adaSigning);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    await call(a, '/w/field/api/files', { method: 'POST', body: JSON.stringify({ path: 'one.md', content: '# One\n' }) });
    const link = ((await (await call(a, '/w/field/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 1, once: true }) })).json()) as { link: string }).link;
    // Ada's device is off as Bo's starts with a join cut short.
    await a.close();
    running.splice(running.indexOf(a), 1);

    const root = temp('kuraa-resumed-root-');
    const mark = join(root, '.joining-shared-workspace');
    mkdirSync(root, { recursive: true });
    writeFileSync(mark, JSON.stringify({ at: new Date().toISOString(), invitation: link }), { mode: 0o600 });
    const signing = crypto.keyPair();
    const pace = { lookMs: 4000 * SLOW, againMs: 1000 };
    let b = await hub(bo, root, signing, pace);
    // It reaches no one, more than once, and its mark is there still after each try.
    await new Promise((r) => setTimeout(r, 12_000 * SLOW));
    expect((await listed(b)).length).toBe(0);
    const notes = () => readdirSync(root).filter((n) => n.startsWith('.joining-again.'));
    expect(notes()).toHaveLength(1);
    // Said meanwhile where the workspaces are listed: whose device made the link, and what the join waits for.
    const said = (await (await call(b, '/hub/api/workspaces')).json()) as { joining?: { from?: string; waits: string }[]; gaveUp?: unknown[] };
    expect(said.joining).toHaveLength(1);
    expect(said.joining![0]!.waits).toMatch(/No device was online to let you in/);
    expect(said.joining![0]!.waits).not.toMatch(/^Could not join/);
    expect(said.gaveUp).toBeUndefined();
    // Stopped and started: gone on with again.
    await b.close();
    running.splice(running.indexOf(b), 1);
    expect(notes()).toHaveLength(1);
    b = await hub(bo, root, signing, pace);
    await hub(ada, adaRoot, adaSigning);
    await until(async () => (await listed(b)).length === 1, 90_000, 'the workspace joined once Ada’s device is back');
    const [ws] = await listed(b);
    await until(() => existsSync(join(ws!.path, 'one.md')), 30_000, 'its files on Bo’s device');
    await until(() => notes().length === 0, 20_000, 'the note gone once it is in');
  }, 240_000);
  it('is given up where its link will never let it in, and that said where the workspaces are listed, with why', async () => {
    const people = temp('kuraa-resumed-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    // A link that lasts two seconds, and is past them as Bo's device starts with a join by it cut short.
    const link = ((await (await call(a, '/w/field/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 2 / 3600, once: true }) })).json()) as { link: string }).link;
    await new Promise((r) => setTimeout(r, 2500));
    const root = temp('kuraa-resumed-root-');
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, '.joining-shared-workspace'), JSON.stringify({ at: new Date().toISOString(), invitation: link }), { mode: 0o600 });
    const signing = crypto.keyPair();
    const b = await hub(bo, root, signing, { lookMs: 4000 * SLOW, againMs: 1000 });
    type Said = { workspaces: Listed[]; joining?: unknown[]; gaveUp?: { id: string; from?: string; why: string }[] };
    const said = async () => (await (await call(b, '/hub/api/workspaces')).json()) as Said;
    await until(async () => !!(await said()).gaveUp?.length, 30_000, 'the join given up');
    const now = await said();
    expect(now.gaveUp).toHaveLength(1);
    expect(now.gaveUp![0]!.why).toMatch(/expired/);
    expect(now.joining).toBeUndefined();
    expect(now.workspaces).toHaveLength(0);
    expect(readdirSync(root).filter((n) => n.startsWith('.joining-'))).toEqual([]);
    // Kept over a start, for a page that had not read it yet; and not tried again.
    await b.close();
    running.splice(running.indexOf(b), 1);
    const again = await hub(bo, root, signing, { lookMs: 4000 * SLOW, againMs: 1000 });
    // The hub reads what was kept once it has opened, not before it answers.
    const saidAgain = async () => (await (await call(again, '/hub/api/workspaces')).json()) as Said;
    await until(async () => !!(await saidAgain()).gaveUp?.length, 30_000, 'the join given up said again after a start');
    const kept = await saidAgain();
    expect(kept.gaveUp).toEqual(now.gaveUp);
    expect(kept.joining).toBeUndefined();
  }, 120_000);
  it('by a link with no end date is given up once a week has gone by with no device to let it in', async () => {
    const people = temp('kuraa-resumed-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    const link = ((await (await call(a, '/w/field/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: null, once: true }) })).json()) as { link: string }).link;
    // Ada's device is off, and stays off: Bo's starts with a join by the link cut short eight days ago.
    await a.close();
    running.splice(running.indexOf(a), 1);
    const root = temp('kuraa-resumed-root-');
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, '.joining-shared-workspace'), JSON.stringify({ at: new Date(Date.now() - 8 * 24 * 3600_000).toISOString(), invitation: link }), { mode: 0o600 });
    const b = await hub(bo, root, crypto.keyPair(), { lookMs: 4000 * SLOW, againMs: 1000 });
    type Said = { workspaces: Listed[]; joining?: unknown[]; gaveUp?: { id: string; from?: string; why: string }[] };
    const said = async () => (await (await call(b, '/hub/api/workspaces')).json()) as Said;
    await until(async () => !!(await said()).gaveUp?.length, 30_000, 'the join given up');
    const now = await said();
    expect(now.gaveUp![0]!.why).toMatch(/for a week/);
    expect(now.joining).toBeUndefined();
    expect(readdirSync(root).filter((n) => n.startsWith('.joining-'))).toEqual([]);
  }, 120_000);
});
