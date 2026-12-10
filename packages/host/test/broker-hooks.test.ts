// The core's hooks for brokers (0427 §5, H8a), on a real host: a person part that contributes to a point and one that
// offers a service, read and asked from person parts and workspace parts; a provider whose broker is missing, off; a
// feature's download, listed with the tools and fetched by its part; a file a workspace part keeps beside the person's
// keys; the core's `kuraa.rendered`; and a feature's credential kept in a seat where it says `seat: true`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { defineRoute } from '@kuraa-writer/feature-kit';
import { contribute, defineHost, contributionPoint, RENDERED_SERVICE, route } from '@kuraa-writer/host-kit';
import { startHost, type RunningHost } from '../src/index.js';
import { manifestOf } from './manifest-of.js';

interface Kind {
  id: string;
}
interface Things {
  kinds(): string[];
}
const KINDS = contributionPoint<Kind>('broker.kinds', 1);

const THINGS = defineRoute({ method: 'GET', path: 'things', reply: z.object({ kinds: z.array(z.string()).nullable(), told: z.number() }) });
const ASKED = defineRoute({ method: 'GET', path: 'asked', reply: z.array(z.string()).nullable() });
const KEPT = defineRoute({ method: 'POST', path: 'kept', body: z.object({ text: z.string() }), reply: z.object({ was: z.string().nullable(), workspace: z.string().nullable() }) });
const RENDERED = defineRoute({ method: 'GET', path: 'rendered', reply: z.object({ workspace: z.string().nullable(), pdf: z.string() }) });
const DOWNLOAD = defineRoute({ method: 'POST', path: 'download', reply: z.object({ before: z.string(), after: z.string(), fetched: z.number() }) });
const UNDECLARED = defineRoute({ method: 'GET', path: 'undeclared', reply: z.string() });

let told = 0;
let fetched = 0;
let present = false;

/** The broker: its person part reads the kinds contributed and offers one service; its workspace part asks for it. */
const broker = defineHost({
  id: 'broker',
  downloads: [{
    id: 'broker-model', label: 'A model', description: 'What the broker reads with.', version: '1.0', downloadBytes: 10,
    present: async () => (present ? { size: 10, at: '2026-12-06T00:00:00Z' } : null),
    fetch: async () => {
      fetched++;
      present = true;
    },
    remove: async () => void (present = false),
  }],
  person(ctx) {
    ctx.onContributions(() => void told++);
    return { services: { 'broker.things': { kinds: () => ctx.contributions(KINDS).map((c) => c.value.id) } satisfies Things, 'other.thing': {} } };
  },
  workspace(ctx) {
    return {
      routes: [
        route(THINGS, () => ({ kinds: ctx.service<Things>('broker.things')?.kinds() ?? null, told })),
        route(KEPT, async ({ body }) => {
          const kept = ctx.kept('consent', { yours: true });
          const was = (await kept?.read()) ?? null;
          await kept?.write(body.text);
          return { was, workspace: await ctx.kept('consent').read() };
        }),
        route(RENDERED, async () => {
          const r = ctx.service(RENDERED_SERVICE)!;
          return { workspace: await r.workspace(), pdf: await r.pdf('paper.md').then(() => 'rendered', (e: Error) => e.message) };
        }),
        route(DOWNLOAD, async () => {
          const d = ctx.download('broker-model');
          const before = (await d.state()).state;
          await d.fetch();
          return { before, after: (await d.state()).state, fetched };
        }),
        route(UNDECLARED, () => {
          ctx.download('other');
          return 'given';
        }),
      ],
    };
  },
});

/** A provider: its person part contributes a kind, and asks the broker's service from its own person part. */
const provider = defineHost({
  id: 'provider',
  person(ctx) {
    return {
      contributes: [contribute(KINDS, { id: 'tablet' })],
      routes: [route(ASKED, () => ctx.service<Things>('broker.things')?.kinds() ?? null)],
    };
  },
});

/** A provider whose broker of another point is missing: off, its kind never contributed. */
const orphan = defineHost({
  id: 'orphan',
  person: () => ({ contributes: [contribute(KINDS, { id: 'orphaned' })] }),
});

const MANIFESTS = [
  manifestOf('broker', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.downloads': '1.0' }, provides: { 'broker.kinds': '1.0', 'broker.things': '1.0' }, uses: { 'kuraa.rendered': '1.0' } }),
  manifestOf('provider', { onByDefault: true, scope: 'person', requires: { 'kuraa.host.person': '1.0', 'broker.kinds': '1.0' }, uses: { 'broker.things': '1.0' } }),
  manifestOf('orphan', { onByDefault: true, scope: 'person', requires: { 'kuraa.host.person': '1.0', 'broker.kinds': '1.0', 'elsewhere.kinds': '1.0' } }),
];

describe('the core’s hooks for brokers (0427 §5)', () => {
  let dir: string;
  let person: string;
  let running: RunningHost;
  const before = process.env.KURAA_PERSON;
  const api = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const json = async <T>(path: string, init?: RequestInit) => (await (await api(path, init)).json()) as T;

  beforeEach(async () => {
    told = fetched = 0;
    present = false;
    person = mkdtempSync(join(tmpdir(), 'kuraa-broker-person-'));
    process.env.KURAA_PERSON = join(person, 'person.json');
    dir = mkdtempSync(join(tmpdir(), 'kuraa-broker-hooks-'));
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], { cwd: dir });
    git('init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'paper.md'), '# A paper\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, managePerson: true, features: [broker, provider, orphan], manifests: MANIFESTS, run: { engines: [], components: [] } });
  });

  afterEach(async () => {
    await running.close();
    process.env.KURAA_PERSON = before;
    rmSync(dir, { recursive: true, force: true });
    rmSync(person, { recursive: true, force: true });
  });

  it('gives a person part’s service to a workspace part and to another person part, with the kinds its providers contribute', async () => {
    // Asked from the broker's own workspace part: the provider's kind, not the orphan's (its broker missing, it is off).
    const things = await json<{ kinds: string[] | null; told: number }>('/api/features/broker/things');
    expect(things.kinds).toEqual(['tablet']);
    // Told once every part had started.
    expect(things.told).toBeGreaterThanOrEqual(1);
    // Asked from the provider's person part, as its manifest names it.
    expect(await json('/api/features/provider/asked')).toEqual(['tablet']);
  });

  it('keeps a workspace part’s file beside the person’s keys, for this workspace, apart from the repository’s', async () => {
    expect(await json('/api/features/broker/kept', { method: 'POST', body: JSON.stringify({ text: 'yes' }) })).toEqual({ was: null, workspace: null });
    expect(await json('/api/features/broker/kept', { method: 'POST', body: JSON.stringify({ text: 'still' }) })).toEqual({ was: 'yes', workspace: null });
    const folder = join(person, 'features', 'broker', 'consent');
    const [file] = readdirSync(folder);
    expect(readFileSync(join(folder, file!), 'utf8')).toBe('still');
    expect(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: dir, encoding: 'utf8' })).not.toMatch(/consent/);
  });

  it('gives the core’s kuraa.rendered: the workspace as a PDF’s origin, and why there is no PDF yet', async () => {
    const first = execFileSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
    expect(await json('/api/features/broker/rendered')).toEqual({ workspace: first, pdf: 'Render it as a PDF first.' });
  });

  it('lists a feature’s download with the tools, and fetches it for its part, once', async () => {
    const tools = await json<{ tools: { id: string; state: string; always: boolean }[] }>('/api/tools');
    expect(tools.tools.find((t) => t.id === 'broker-model')).toMatchObject({ state: 'absent', always: true });
    const said: string[] = [];
    const told = running.host.changes!.told.bind(running.host.changes);
    running.host.changes!.told = (what) => {
      said.push(what);
      told(what);
    };
    expect(await json('/api/features/broker/download', { method: 'POST' })).toEqual({ before: 'absent', after: 'ready', fetched: 1 });
    expect((await json<{ tools: { id: string; state: string }[] }>('/api/tools')).tools.find((t) => t.id === 'broker-model')?.state).toBe('ready');
    // Every page told on the change feed (0622), as the downloads service tells the host (0625).
    await vi.waitFor(() => expect(said).toContain('downloads'));
    // One it does not declare: refused.
    expect((await api('/api/features/broker/undeclared')).status).toBe(500);
  });
});

describe('a feature’s credential in a seat (0427 §5: `seat: true`)', () => {
  const GIVEN = defineRoute({ method: 'GET', path: 'given', reply: z.object({ pairing: z.string().nullable(), key: z.string().nullable() }) });
  const keyed = defineHost({
    id: 'keyed',
    credentials: [
      { name: 'pairing', label: 'One-time code', seat: true, check: async ({ secret }) => ({ credential: `paired-${secret}`, account: { name: 'ana' } }) },
      { name: 'key', label: 'API key', check: async ({ secret }) => ({ credential: secret, account: { name: 'ana' } }) },
    ],
    person: (ctx) => ({
      routes: [route(GIVEN, async () => ({ pairing: (await ctx.credential('pairing'))?.secret ?? null, key: (await ctx.credential('key'))?.secret ?? null }))],
    }),
  });
  let dir: string;
  let seat: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-seat-credential-'));
    seat = mkdtempSync(join(tmpdir(), 'kuraa-seat-'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  });

  afterEach(async () => {
    await running?.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
    rmSync(seat, { recursive: true, force: true });
  });

  it('is kept in the seat’s own folder, said to be on the server, and given to the feature’s parts there; one without, never', async () => {
    running = await startHost({ dir, managePerson: false, seatCredentials: { folder: seat }, features: [keyed], manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0' } })], run: { engines: [], components: [] } });
    const listed = (await (await api('/api/credentials')).json()) as { onServer?: boolean; credentials: { name: string }[] };
    expect(listed.onServer).toBe(true);
    expect(listed.credentials.map((c) => c.name)).toEqual(['features.keyed/pairing']);
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'features.keyed/pairing', secret: '42' }) })).status).toBe(200);
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'features.keyed/key', secret: 'k' }) })).status).toBe(404);
    expect(readFileSync(join(seat, 'features.keyed', 'pairing.json'), 'utf8')).toContain('paired-42');
    expect(await (await api('/api/features/keyed/given')).json()).toEqual({ pairing: 'paired-42', key: null });
    expect((await api('/api/credentials?name=features.keyed%2Fpairing', { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(join(seat, 'features.keyed', 'pairing.json'))).toBe(false);
  });

  it('says, in a seat, whether your computers share each, and that one the seat cannot keep is not here (0539)', async () => {
    running = await startHost({ dir, managePerson: false, seatCredentials: { folder: seat }, seatSees: async () => ({ credentials: ['features.keyed/key'] }), features: [keyed], manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0' } })], run: { engines: [], components: [] } });
    const listed = (await (await api('/api/credentials')).json()) as { canConnect: boolean; onServer?: boolean; credentials: { name: string; account: unknown; seat?: unknown }[] };
    expect(listed).toMatchObject({ canConnect: true, onServer: true });
    expect(listed.credentials.map((c) => [c.name, c.seat, c.account])).toEqual([
      ['features.keyed/pairing', { here: true, onComputers: false }, null],
      ['features.keyed/key', { here: false, onComputers: true }, null],
    ]);
    // Said, never kept here.
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'features.keyed/key', secret: 'k' }) })).status).toBe(404);
  });

  it('keeps, in a seat, one your computers share as your browser opened it, unchecked; only one it keeps, and only in a seat (0587)', async () => {
    running = await startHost({ dir, managePerson: false, seatCredentials: { folder: seat }, seatSees: async () => ({ credentials: ['features.keyed/pairing', 'features.keyed/key'] }), features: [keyed], manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0' } })], run: { engines: [], components: [] } });
    const copied = (name: string, v: unknown) => api('/api/credentials/copied', { method: 'POST', body: JSON.stringify({ name, ...(v as object) }) });
    // As your computers share it: what the feature's check made of it, kept as it is (not `paired-paired-7`).
    const r = await copied('features.keyed/pairing', { credential: 'paired-7', account: { name: 'ana', other: 1 } });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ name: 'features.keyed/pairing', account: { name: 'ana' }, seat: { here: true, onComputers: true } });
    expect(readFileSync(join(seat, 'features.keyed', 'pairing.json'), 'utf8')).toContain('paired-7');
    expect(await (await api('/api/features/keyed/given')).json()).toEqual({ pairing: 'paired-7', key: null });
    // One the seat does not keep: not here, however it is given; one not as your computers share it: refused.
    expect((await copied('features.keyed/key', { credential: 'k', account: { name: 'ana' } })).status).toBe(404);
    expect((await copied('features.keyed/pairing', { credential: 'paired-8', account: { nom: 'ana' } })).status).toBe(400);
    expect((await copied('features.keyed/pairing', { credential: '', account: { name: 'ana' } })).status).toBe(400);
  });

  it('copies none where it is no seat: your computers share theirs themselves (0587)', async () => {
    running = await startHost({ dir, managePerson: false, seatCredentials: { folder: seat }, features: [keyed], manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0' } })], run: { engines: [], components: [] } });
    expect((await api('/api/credentials/copied', { method: 'POST', body: JSON.stringify({ name: 'features.keyed/pairing', credential: 'paired-7', account: { name: 'ana' } }) })).status).toBe(404);
  });

  it('says so in a seat that keeps none of them (0539)', async () => {
    running = await startHost({ dir, managePerson: false, seatSees: async () => ({ credentials: [] }), features: [keyed], manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0' } })], run: { engines: [], components: [] } });
    const listed = (await (await api('/api/credentials')).json()) as { canConnect: boolean; onServer?: boolean; credentials: { name: string; seat?: unknown }[] };
    expect(listed).toMatchObject({ canConnect: false, onServer: true });
    expect(listed.credentials.map((c) => [c.name, c.seat])).toEqual([
      ['features.keyed/pairing', { here: false, onComputers: false }],
      ['features.keyed/key', { here: false, onComputers: false }],
    ]);
  });

  it('is kept by no host that keeps nobody’s', async () => {
    running = await startHost({ dir, managePerson: false, features: [keyed], manifests: [manifestOf('keyed', { onByDefault: true, requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0' } })], run: { engines: [], components: [] } });
    expect((await api('/api/credentials', { method: 'POST', body: JSON.stringify({ name: 'features.keyed/pairing', secret: '42' }) })).status).toBe(404);
  });
});
