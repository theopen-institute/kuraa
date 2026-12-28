// A link for a fork of a workspace held here (docs/decisions: a fork is a workspace of its own): the hub asks whether the
// copy here joins it, and once told to, moves that copy over: the same folder on the list, in the fork; or joins the fork
// beside it, both kept (1075).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import syncGit from '@kuraa-writer/sync-git';
import syncGitPackage from '@kuraa-writer/sync-git/package.json' with { type: 'json' };
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import type { ForksShown } from '@kuraa-writer/core-routes';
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

async function hub(person: Person, root = temp('kuraa-hub-fork-'), signing = crypto.keyPair(), you?: string): Promise<RunningHub> {
  const h = await startHub({ root, ...(you ? { you: { dir: you } } : {}), hosts: { timings: FAST, features: [syncGit], manifests: [syncGitPackage.kuraa] }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing } });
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
const link = async (h: RunningHub, id: string) =>
  ((await (await call(h, `/w/${id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 1, once: true }) })).json()) as { link: string }).link;
const join_ = (h: RunningHub, invitation: string, replaces?: string) =>
  call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, ...(replaces ? { replaces } : {}) }) });
const listed = async (h: RunningHub) => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: Listed[] }).workspaces;

const joinOn = (h: RunningHub, invitation: string) =>
  call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, goOn: true }) });
const idOf = async (h: RunningHub, id: string) => (await h.hub.hostOf(id)!.host.peers!.node.identity.workspace())!.id;

describe('a link for a fork of a workspace held here', () => {
  it('asks first, nothing moved; told to go on, the copy here joins the fork in its folder', async () => {
    const people = temp('kuraa-hub-fork-people-');
    const [ada, bo, cy] = await Promise.all(['Ada', 'Bo', 'Cy'].map((n) => createPerson(n, join(people, n, 'person.json')))) as [Person, Person, Person];
    const a = await hub(ada);
    const b = await hub(bo);
    const c = await hub(cy);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    const joined = async (h: RunningHub) => {
      const res = await join_(h, await link(a, 'field'));
      expect(res.status, await res.clone().text()).toBe(201);
      return ((await res.json()) as { workspace: Listed }).workspace;
    };
    const bos = await joined(b);
    const cys = await joined(c);
    await until(async () => (await b.hub.hostOf(bos.id)!.host.peers!.node.policy()).policy.role(cy.id) === 'member', 20_000, 'Bo sees Cy in');
    const was = await idOf(c, cys.id);
    await b.hub.hostOf(bos.id)!.host.fork();
    const fork = await idOf(b, bos.id);
    expect(fork).not.toBe(was);

    const invitation = await link(b, bos.id);
    const asked = await join_(c, invitation);
    expect(asked.status).toBe(409);
    expect(((await asked.json()) as { error: string }).error).toContain('claim of ownership of Field');
    expect(await idOf(c, cys.id)).toBe(was);

    const moved = await joinOn(c, invitation);
    expect(moved.status, await moved.clone().text()).toBe(201);
    expect((await listed(c)).map((w) => [w.id, w.path])).toEqual([[cys.id, cys.path]]);
    expect(await idOf(c, cys.id)).toBe(fork);
    await until(async () => (await b.hub.hostOf(bos.id)!.host.peers!.node.policy()).policy.role(cy.id) === 'member', 20_000, 'Cy in the fork');
    await until(async () => (await a.hub.hostOf('field')!.host.peers!.node.policy()).policy.role(cy.id) === null, 20_000, 'Ada told that Cy left');
  }, 180_000);

  it.each([['asked', false], ['cut short as Kuraa closed, gone on with as it starts', true]] as const)('joined beside the copy here instead, which stays in its workspace (1075): %s', async (_, cut) => {
    const people = temp('kuraa-hub-fork-people-');
    const [ada, bo] = await Promise.all(['Ada', 'Bo'].map((n) => createPerson(n, join(people, n, 'person.json')))) as [Person, Person];
    const [root, signing, you] = [temp('kuraa-hub-fork-ada-'), crypto.keyPair(), join(temp('kuraa-hub-fork-you-'), 'you')];
    let a = await hub(ada, root, signing, you);
    const b = await hub(bo);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    writeFileSync(join((await listed(a))[0]!.path, 'note.md'), 'Before the claim.\n');
    const bos = ((await (await join_(b, await link(a, 'field'))).json()) as { workspace: Listed }).workspace;
    await until(() => existsSync(join(bos.path, 'note.md')), 30_000, 'the note at Bo’s');
    const was = await idOf(a, 'field');
    // Backed up, at a folder: nowhere Kuraa made (1077).
    const bare = temp('kuraa-hub-fork-backup-');
    execFileSync('git', ['init', '-q', '--bare'], { cwd: bare });
    type Asked = { canManage: boolean; backups: { url: string }[]; wanted?: { url: string } };
    const backups = async (id: string) => (await (await call(a, `/w/${id}/api/backups`)).json()) as Asked;
    await until(async () => (await backups('field')).canManage, 20_000, 'Ada’s settings open');
    expect((await call(a, '/w/field/api/backups', { method: 'POST', body: JSON.stringify({ target: bare }) })).status).toBe(201);
    await b.hub.hostOf(bos.id)!.host.fork();
    const fork = await idOf(b, bos.id);
    const invitation = await link(b, bos.id);
    const asked = await join_(a, invitation);
    expect([asked.status, ((await asked.json()) as { keepBoth?: boolean }).keepBoth]).toEqual([409, true]);

    if (cut) {
      await a.close();
      running.splice(running.indexOf(a), 1);
      writeFileSync(join(root, '.joining-shared-workspace'), JSON.stringify({ at: new Date().toISOString(), invitation }), { mode: 0o600 });
      a = await hub(ada, root, signing, you);
      await until(async () => (await listed(a)).length === 2, 60_000, 'the claim joined, by itself');
    } else {
      const res = await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, beside: true }) });
      expect(res.status, await res.clone().text()).toBe(201);
    }
    const both = await listed(a);
    expect(both).toHaveLength(2);
    const made = both.find((w) => w.id !== 'field')!;
    await until(() => !!a.hub.hostOf(made.id) && !!a.hub.hostOf('field'), 20_000, 'both open');
    expect(await idOf(a, made.id)).toBe(fork);
    // Its own backup is asked for; the other's is as it was.
    await until(async () => (await backups(made.id)).wanted?.url === bare, 20_000, 'a backup asked for the claim');
    expect((await backups(made.id)).backups).toEqual([]);
    const field = await backups('field');
    expect([field.backups.map((x) => x.url), field.wanted]).toEqual([[bare], undefined]);
    // Where it is by then: its folder is called by its name once that has come.
    await until(async () => existsSync(join((await listed(a)).find((w) => w.id === made.id)!.path, 'note.md')), 30_000, 'the claim’s files at Ada’s');
    // The copy she had is as it was, she its owner; and she is in Bo's.
    expect(await idOf(a, 'field')).toBe(was);
    const policy = async (h: RunningHub, id: string) => (await h.hub.hostOf(id)!.host.peers!.node.policy()).policy;
    expect((await policy(a, 'field')).owner).toBe(ada.id);
    await until(async () => (await policy(b, bos.id)).role(ada.id) !== null, 20_000, 'Ada in Bo’s');
    // Each lists the other, with who is in it.
    const forks = async (id: string) => (await (await call(a, `/hub/api/workspaces/${id}/forks`)).json()) as ForksShown;
    await until(async () => (await forks('field')).forks.length === 1, 20_000, 'the claim listed');
    await until(async () => (await forks('field')).forks[0]!.here?.people?.length === 2, 20_000, 'both in it');
    expect((await forks('field')).forks[0]!.here).toEqual({ id: made.id, name: made.name, people: [{ id: bo.id, name: 'Bo' }, { id: ada.id, name: 'Ada' }] });
  }, 180_000);
});
