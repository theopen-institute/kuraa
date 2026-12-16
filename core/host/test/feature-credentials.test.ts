// A feature's credentials and its way to the network (0417's credentials step, §4 and §9): a credential its host part
// declares, entered as a device's is (Settings' one family of routes, checked by its declaration, kept beside
// the person's key, never in a workspace), given to its parts by `credential(name)` and told as it changes; and the
// parts' `fetch`, refused without "network" in the manifest's "may", to a host it does not declare, and for an answer
// redirected to one.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { defineRoute } from '@kuraa-writer/feature-kit';
import { defineHost, route } from '@kuraa-writer/host-kit';
import { startHost, type RunningHost } from './kuraa-host.js';
import { checkedFetch, refusal, type NetworkRule } from '../src/network.js';
import { manifestOf } from './manifest-of.js';
import { withBackups } from './backupStore.js';

const GIVEN = z.object({ secret: z.string(), account: z.object({ name: z.string() }) }).nullable();
const PERSON_KEY = defineRoute({ method: 'GET', path: 'person-key', reply: GIVEN });
const WORKSPACE_KEY = defineRoute({ method: 'GET', path: 'workspace-key', reply: GIVEN });
const TOLD = defineRoute({ method: 'GET', path: 'told', reply: z.object({ person: z.number(), workspace: z.number() }) });
const UNDECLARED = defineRoute({ method: 'GET', path: 'undeclared', reply: z.string() });
const REACH = defineRoute({ method: 'GET', path: 'reach', query: z.object({ url: z.string() }), reply: z.string() });
const PERSON_NOTICE = defineRoute({ method: 'POST', path: 'person-notice', reply: z.boolean() });
const WORKSPACE_NOTICE = defineRoute({ method: 'POST', path: 'workspace-notice', reply: z.boolean() });

const told = { person: 0, workspace: 0 };
const keyed = defineHost({
  id: 'keyed',
  credentials: [
    {
      name: 'key',
      label: 'API key',
      revoke: 'At example.org, delete the key Kuraa uses, and enter a new one.',
      travels: true,
      hosts: ['api.example.org'],
      async check({ secret }) {
        if (!secret.startsWith('k-')) throw new Error('That is not a key of ours.');
        return { credential: secret, account: { name: 'ana' } };
      },
    },
  ],
  person(ctx) {
    ctx.onCredentialsChange(() => void told.person++);
    return {
      routes: [
        route(PERSON_KEY, () => ctx.credential('key')),
        route(PERSON_NOTICE, () => (ctx.notice({ kind: 'done', title: 'Ready' }), true)),
        route(UNDECLARED, async () => {
          await ctx.credential('other');
          return 'given';
        }),
      ],
    };
  },
  workspace(ctx) {
    ctx.onCredentialsChange(() => void told.workspace++);
    return {
      routes: [
        route(WORKSPACE_KEY, () => ctx.credential('key')),
        route(TOLD, () => ({ ...told })),
        route(REACH, async ({ query }) => (await ctx.fetch(query.url)).text()),
        route(WORKSPACE_NOTICE, () => (ctx.notice({ kind: 'done', title: 'Ready' }), true)),
      ],
    };
  },
});

describe('a feature’s credential (0417’s credentials step)', () => {
  let dir: string;
  let person: string;
  let running: RunningHost;
  const before = process.env.KURAA_PERSON;
  const api = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const json = async (path: string, init?: RequestInit) => {
    const r = await api(path, init);
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  const NAME = 'features.keyed/key';

  beforeEach(async () => {
    told.person = told.workspace = 0;
    person = mkdtempSync(join(tmpdir(), 'kuraa-feature-keys-'));
    process.env.KURAA_PERSON = join(person, 'person.json');
    dir = mkdtempSync(join(tmpdir(), 'kuraa-feature-credentials-'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    running = await startHost({ dir, managePerson: true, features: [keyed], manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0' } })], run: { engines: [], components: [] } });
  });

  afterEach(async () => {
    await running.close();
    process.env.KURAA_PERSON = before;
    rmSync(dir, { recursive: true, force: true });
    rmSync(person, { recursive: true, force: true });
  });

  it('is entered where a device’s is, checked by its declaration, and given to its parts, never to a workspace', async () => {
    // Listed with the others, under its feature: nothing entered yet.
    const listed = await json('/api/credentials');
    const view = (listed.body.credentials as { name: string; kind: string; component: string; componentLabel: string; account: unknown; credential: { label: string } }[]).find((c) => c.name === NAME);
    expect(view).toMatchObject({ kind: 'features', component: 'keyed', componentLabel: 'keyed', account: null, credential: { label: 'API key' } });
    expect((await json('/api/features/keyed/person-key')).body).toBeNull();
    expect((await json('/api/features/keyed/workspace-key')).body).toBeNull();

    // Checked by its declaration: refused in its words.
    const bad = await json('/api/credentials', { method: 'POST', body: JSON.stringify({ name: NAME, secret: 'nope' }) });
    expect(bad.status).toBe(422);
    expect(JSON.stringify(bad.body)).toMatch(/not a key of ours/);

    // Kept, and given to both parts, who are told.
    const kept = await json('/api/credentials', { method: 'POST', body: JSON.stringify({ name: NAME, secret: ' k-1 ' }) });
    expect(kept.status).toBe(200);
    expect(kept.body.account).toEqual({ name: 'ana' });
    expect((await json('/api/features/keyed/person-key')).body).toEqual({ secret: 'k-1', account: { name: 'ana' } });
    expect((await json('/api/features/keyed/workspace-key')).body).toEqual({ secret: 'k-1', account: { name: 'ana' } });
    expect((await json('/api/features/keyed/told')).body).toEqual({ person: 1, workspace: 1 });
    // Beside the person's key, in the feature's folder; nothing of it in the workspace.
    expect(existsSync(join(person, 'features.keyed', 'key.json'))).toBe(true);
    expect(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: dir, encoding: 'utf8' })).not.toMatch(/key/);
    expect(readdirSync(dir).join(' ')).not.toMatch(/features\.keyed/);

    // A name it does not declare: refused.
    const other = await json('/api/features/keyed/undeclared');
    expect(other.status).toBe(500);

    // Removed: none, and told again.
    expect((await json(`/api/credentials?name=${encodeURIComponent(NAME)}`, { method: 'DELETE' })).status).toBe(200);
    expect((await json('/api/features/keyed/person-key')).body).toBeNull();
    expect((await json('/api/features/keyed/told')).body).toEqual({ person: 2, workspace: 2 });
  });

  it('its parts given one base (0613 2G): a notice refused alike by its person part and its workspace part without "notify" in its manifest', async () => {
    // Refused as every other "may" is (NotAllowed: 403), by either part; the person part's was an error of its own (500).
    for (const part of ['person', 'workspace']) {
      const r = await json(`/api/features/keyed/${part}-notice`, { method: 'POST' });
      expect(r.status).toBe(403);
      expect(JSON.stringify(r.body)).toMatch(/The feature keyed tells the person something without its manifest saying it may/);
    }
  });

  it('is listed for a recovery with its component and what that component says to do where it was made (0474)', async () => {
    // A backup's token too, kept by site: its kind's word, and the site it is for.
    await running.close();
    const backups = withBackups();
    running = await startHost({
      dir,
      managePerson: true,
      ...backups,
      features: [keyed, ...backups.features],
      manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.1' } }), ...backups.manifests],
      run: { engines: [], components: [] },
    });
    expect((await json('/api/credentials', { method: 'POST', body: JSON.stringify({ name: NAME, secret: 'k-1' }) })).status).toBe(200);
    expect((await json('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'online/example.invalid', secret: 'a-token' }) })).status).toBe(200);
    const listed = (await json('/api/person/credentials')).body.credentials as Record<string, unknown>[];
    expect(listed).toContainEqual({ name: NAME, account: 'ana', label: 'keyed', revoke: 'At example.org, delete the key Kuraa uses, and enter a new one.' });
    expect(listed).toContainEqual(expect.objectContaining({ name: 'online/example.invalid', label: 'Personal backup', site: 'example.invalid', revoke: 'Revoke the token you gave Kuraa there, and give a new one.' }));
  });

  it('is reached by its parts’ fetch only where the manifest says "network"', async () => {
    // Its manifest says no "network": refused before anything is sent, saying the entry it needs.
    const r = await api(`/api/features/keyed/reach?url=${encodeURIComponent('https://api.example.org/x')}`);
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: { message: string } }).error.message).toMatch(/reaches the network without its manifest saying it may \("may": \["network"\]\)/);
  });
});

describe('a feature’s fetch (0417 §9)', () => {
  const rule = (o: { may?: boolean; hosts?: string[] } = {}): NetworkRule => ({ id: 'acme.cloud', may: () => o.may ?? true, hosts: () => o.hosts ?? ['api.example.org', '*.images.example.org', 'localhost:8080'] });
  /** The platform's fetch, as a test's: what was asked kept, answered from `url` (a redirect's end, where given). */
  const platform = (end?: string) => {
    const asked: string[] = [];
    const f = (async (input: string | URL | Request) => {
      asked.push(String(input));
      const res = new Response('ok');
      Object.defineProperty(res, 'url', { value: end ?? String(input) });
      return res;
    }) as typeof fetch;
    return { f, asked };
  };

  it('reaches the hosts it declares, a credential’s too, and those below a `*.`', async () => {
    const { f, asked } = platform();
    const reach = checkedFetch(rule(), f);
    expect(await (await reach('https://api.example.org/search?q=1')).text()).toBe('ok');
    expect(await (await reach(new URL('https://a.images.example.org/p.jpg'))).text()).toBe('ok');
    expect(await (await reach('http://localhost:8080/v1')).text()).toBe('ok');
    expect(asked).toHaveLength(3);
  });

  it('refuses, before sending anything, without "network", to a host it does not declare, and over http elsewhere', async () => {
    const { f, asked } = platform();
    await expect(checkedFetch(rule({ may: false }), f)('https://api.example.org/')).rejects.toThrow(/without its manifest saying it may \("may": \["network"\]\)/);
    await expect(checkedFetch(rule(), f)('https://evil.example.com/')).rejects.toThrow(/reaches evil\.example\.com, which its manifest does not declare \("hosts": \["evil\.example\.com"\]\)/);
    // `*.` is for the hosts below it, not the name itself; a port is part of the host.
    await expect(checkedFetch(rule(), f)('https://images.example.org/')).rejects.toThrow(/does not declare/);
    await expect(checkedFetch(rule(), f)('https://api.example.org:8443/')).rejects.toThrow(/does not declare/);
    await expect(checkedFetch(rule(), f)('http://api.example.org/')).rejects.toThrow(/only https is reached/);
    await expect(checkedFetch(rule(), f)('not an address')).rejects.toThrow(/not an address/);
    expect(asked).toEqual([]);
    expect(refusal(rule(), new URL('https://API.example.org/'))).toBeNull();
  });

  it('refuses an answer redirected to a host it does not declare', async () => {
    const { f } = platform('https://elsewhere.example.net/landing');
    const refused = checkedFetch(rule(), f)('https://api.example.org/go');
    await expect(refused).rejects.toThrow(/reaches elsewhere\.example\.net.*redirected there from api\.example\.org/);
    await expect(refused).rejects.toMatchObject({ name: 'NotAllowed' });
  });
});
