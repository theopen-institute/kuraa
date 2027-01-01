// A repository made for a new workspace's backup, through the hub (0466): offered once a token for its site is kept,
// made as the workspace is (by a stand-in for GitHub's, on a site that never answers), and kept as its backup; one
// not made said, and the workspace made all the same. Deleted as its backup is removed, where asked (0544): by the id
// the site gave it, and the backup kept where it could not be.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { GIT_SITES, contribute, defineHost, type RepositoryDeleteRequest, type RepositoryMakeRequest } from '@kuraa-writer/host-kit';
import { RepositoryNotDeleted } from '../src/backups.js';
import { createPerson } from '../src/peers/person.js';
import { startHub, type RunningHub } from './kuraa-host.js';
import { plainAt } from '../src/credentialed.js';
import type { YouKeeper } from '../src/youStore.js';
import type { Host } from '../src/host.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const dirs: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const SITE = 'example.invalid';
const asked: RepositoryMakeRequest[] = [];
const deleted: RepositoryDeleteRequest[] = [];
let refuse = false;
const maker = defineHost({
  id: 'maker',
  contributes: [contribute(GIT_SITES, {
    id: 'git',
    label: 'Personal backup',
    credential: { label: 'Token', perSite: true, travels: true, check: async ({ secret }) => ({ credential: secret, account: { name: 'oauth2' } }) },
    make: {
      sites: [SITE],
      hosts: [`api.${SITE}`],
      label: 'Back up to Example',
      make: async (r) => {
        asked.push(r);
        return { url: `https://${SITE}/ada/${encodeURIComponent(r.name)}.git`, id: '42' };
      },
      delete: async (r) => {
        if (refuse) throw new Error('ada/Grant is shared with grace, so Kuraa leaves it');
        deleted.push(r);
      },
    },
  })],
});
const manifest = { id: 'maker', scope: 'person', onByDefault: true, host: './host.js', brings: { features: ['maker'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.credentials': '1.0' }, uses: { 'kuraa.git-sites': '1.2' } };

describe('a repository made for a new workspace’s backup (0466)', () => {
  let testnet: Testnet;
  let hub: RunningHub | undefined;
  const was = process.env.KURAA_PERSON;
  let personDir: string;
  beforeAll(async () => {
    testnet = await createTestnet(3);
    // The person's folder, where a site's token is kept: this test's own, kept until all is done (not among `dirs`,
    // which afterEach empties: a retry would find it gone, and the hub never keeping Ada's settings).
    personDir = mkdtempSync(join(tmpdir(), 'kuraa-made-person-'));
    process.env.KURAA_PERSON = join(personDir, 'person.json');
  });
  afterAll(async () => {
    await testnet.destroy();
    rmSync(personDir, { recursive: true, force: true });
    if (was === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = was;
  });
  afterEach(async () => {
    await hub?.close().catch(() => undefined);
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it('is offered once a token for its site is kept, made as the workspace is, and kept as its backup', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-made-ada-'), 'person.json'));
    const home = temp('kuraa-made-');
    hub = await startHub({
      defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: 'Laptop',
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 }, features: [maker], manifests: [manifest] },
      peers: { bootstrap: testnet.bootstrap as never, lan: false, person: ada, signing: crypto.keyPair(), computer: 'Laptop' },
      log: process.env.PEER_LOG ? (m) => console.log(m) : () => undefined,
    });
    const h = hub;
    const call = async <T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> => {
      const r = await fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as T };
    };
    const you = (h.hub as unknown as { you: YouKeeper }).you;
    await until(() => !!you.host, 20_000, 'the hub to keep Ada’s settings');
    const host = (id: string) => (h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.get(id)?.host;

    // No token for the site: nothing offered.
    expect((await call<{ offers: unknown[] }>('/hub/api/backup-offers')).body.offers).toEqual([]);
    await plainAt(h.hub.personFile, 'online').keep(SITE, { credential: 't0k', account: { name: 'oauth2' } });
    const key = `maker.git@${SITE}`;
    expect((await call<{ offers: unknown[] }>('/hub/api/backup-offers')).body.offers).toEqual([{ key, kind: 'maker.git', feature: 'maker', site: SITE, label: 'Back up to Example' }]);

    const made = await call<{ workspace: { id: string }; backups?: unknown[] }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant', backups: [key] }) });
    expect(made.status).toBe(201);
    const url = `https://${SITE}/ada/Grant.git`;
    expect(made.body.backups).toEqual([{ key, label: 'Back up to Example', url }]);
    expect(asked).toEqual([{ name: 'Grant', site: SITE, token: 't0k', user: 'oauth2' }]);
    // Kept as its backup, in Ada's settings, so that each of her computers copies to it.
    const backups = host(made.body.workspace.id)!.backups!;
    const [backup] = await backups.list();
    expect([backup!.kind, backup!.url]).toEqual(['maker.git', url]);
    // Made by Kuraa, so it may be deleted with it (0544).
    expect(backup!.made).toEqual({ site: SITE });

    // Duplicated: a repository of its own made for the copy, with nothing to ask (1077).
    const copy = await call<{ workspace: { id: string } }>(`/hub/api/workspaces/${made.body.workspace.id}/duplicate`, { method: 'POST', body: '{}' });
    expect([copy.status, copy.body]).toEqual([201, expect.anything()]);
    expect(asked.map((r) => r.name)).toEqual(['Grant', 'Grant copy']);
    const copied = await call<{ backups: { url: string; made?: object }[]; wanted?: object }>(`/w/${copy.body.workspace.id}/api/backups`);
    expect(copied.body.backups).toEqual([expect.objectContaining({ url: `https://${SITE}/ada/Grant%20copy.git`, made: { site: SITE } })]);
    expect(copied.body.wanted).toBeUndefined();

    // The site would not delete it: said, nothing removed.
    refuse = true;
    const refused = backups.remove(backup!.name, { repository: true });
    await expect(refused).rejects.toBeInstanceOf(RepositoryNotDeleted);
    await expect(refused).rejects.toThrow(/shared with grace/);
    expect((await backups.list()).map((b) => b.name)).toEqual([backup!.name]);
    // It would: by the id the site gave it, with the site's token; then the backup removed.
    refuse = false;
    await backups.remove(backup!.name, { repository: true });
    expect(deleted).toEqual([{ id: '42', url, site: SITE, token: 't0k', user: 'oauth2' }]);
    expect(await backups.list()).toEqual([]);

    // Copied from a repository with its address kept as its personal backup, as asked (1154); not, where not asked.
    const repo = join(temp('kuraa-made-repo-'), 'field-notes');
    execFileSync('git', ['init', '-q', '-b', 'main', repo]);
    writeFileSync(join(repo, 'plan.md'), '# Plan\n');
    execFileSync('git', ['add', '-A'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Plan'], { cwd: repo });
    const bare = `${repo}.git`;
    execFileSync('git', ['clone', '-q', '--bare', repo, bare]);
    const plain = await call<{ workspace: { id: string } }>('/hub/api/workspaces/repository', { method: 'POST', body: JSON.stringify({ url: `file://${repo}` }) });
    expect(await host(plain.body.workspace.id)!.backups!.list()).toEqual([]);
    const taken = await call<{ workspace: { id: string }; unbacked?: string }>('/hub/api/workspaces/repository', { method: 'POST', body: JSON.stringify({ url: `file://${bare}`, backup: true }) });
    expect([taken.status, taken.body.unbacked]).toEqual([201, undefined]);
    expect((await host(taken.body.workspace.id)!.backups!.list()).map((b) => [b.kind, b.url])).toEqual([['maker.git', `file://${bare}`]]);

    // One that cannot be made: said, and the workspace made all the same, with no backup.
    const other = await call<{ workspace: { id: string }; backups?: { key: string; error?: string }[] }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes', backups: ['maker.git@nowhere.invalid'] }) });
    expect(other.status).toBe(201);
    expect(other.body.backups).toEqual([expect.objectContaining({ key: 'maker.git@nowhere.invalid', error: expect.stringMatching(/can’t make a repository here/) })]);
    expect(await host(other.body.workspace.id)!.backups!.list()).toEqual([]);
  });
});
