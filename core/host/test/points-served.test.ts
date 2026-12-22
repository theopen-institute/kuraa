// Old majors served through translations, on the host (0434 §2, §4): the host speaks only a point's newest major, and a
// component whose manifest names an older one still served is given, and read, through the translations. Over a test
// point, `test.example`, at 2.0 serving 1.3 (a service the core gives, and a provider contract the core reads), and
// `kuraa.host` 6.0 serving 5.0 (a context the host gives, through a step of the test's own that marks it); and the kits'
// own tables, with `kuraa.host`'s split (0434 §5): its person part, credentials and downloads given only to a feature
// whose manifest names their points, or names `kuraa.host` 5, which gave them.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { z } from 'zod';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contribute, defineRoute, contributionPoint, pointsServed, servedProblems, translation, type PointsServed } from '@kuraa-writer/feature-kit';
import { defineHost, route, type BaseContext, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { CORE_POINTS, manifestProblem, startHost, type RunningHost } from './kuraa-host.js';
import { manifestOf } from './manifest-of.js';

// test.example 1 and 2: what the core gives (its service), and what a provider gives it (its contract).
interface Example1 { greet(name: string): string }
interface Example2 { hello(who: { name: string }): string }
interface Provider1 { id: string; say(): string }
interface Provider2 { id: string; say(o: { loud: boolean }): string; icon: string }
const EXAMPLE_1 = contributionPoint<Provider1>('test.example', 1);
const EXAMPLE_2 = contributionPoint<Provider2>('test.example', 2);

/**
 * The kits' tables, with test.example 2.0 serving 1.3, and a step of kuraa.host 5 of the test's own, which marks what it
 * gives (found before the kit's, which gives the same context): listed first.
 */
const POINTS: PointsServed = pointsServed([
  {
    POINTS: { 'test.example': '2.0' },
    SERVED: { 'test.example': ['1.3'] },
    TRANSLATIONS: [
      // The old shape offered over the new.
      translation<Example2, Example1>('test.example', 1, { given: (s) => ({ greet: (name) => s.hello({ name }) }) }),
      // An old provider wrapped into the new contract, with the default the new one wants.
      translation<Provider2, Provider1>('test.example', 1, { contributed: (p) => ({ id: p.id, say: () => p.say(), icon: 'default' }) }),
      translation<WorkspaceContext, WorkspaceContext & { given: string }>('kuraa.host', 5, { given: (ctx) => ({ ...ctx, given: 'kuraa.host 5' }) }),
    ],
  },
  { POINTS: CORE_POINTS.offered, SERVED: CORE_POINTS.served, TRANSLATIONS: CORE_POINTS.translations },
]);

describe('the kits’ tables (0434 §2)', () => {
  it('serve each older major through its steps to the newest', () => {
    expect(servedProblems(CORE_POINTS)).toEqual([]);
    expect(servedProblems(POINTS)).toEqual([]);
  });
});

describe('a manifest naming an older major (0434 §2)', () => {
  const asking = (version: string) => manifestOf('acme.old', { requires: { 'test.example': version } });

  it('is taken where the host serves that major, at a minor no older', () => {
    expect(manifestProblem(asking('1.2'), null, POINTS)).toBeNull();
    expect(manifestProblem(asking('2.0'), null, POINTS)).toBeNull();
  });

  it('is refused where it serves no such major, or an older minor of it', () => {
    expect(manifestProblem(asking('1.4'), null, POINTS)).toBe('it requires test.example 1.4; this Kuraa offers test.example 2.0 (and serves 1.3): it needs a newer Kuraa');
    expect(manifestProblem(asking('0.9'), null, POINTS)).toBe('it requires test.example 0.9; this Kuraa offers test.example 2.0 (and serves 1.3)');
    // The kits' own tables: kuraa.host 6, serving 5 since its split (0434 §5), and not 4.
    expect(manifestProblem(manifestOf('acme.old', { requires: { 'kuraa.host': '5.0' } }), null)).toBeNull();
    expect(manifestProblem(manifestOf('acme.old', { requires: { 'kuraa.host': '4.0' } }), null)).toMatch(/^it requires kuraa\.host 4\.0; this Kuraa offers kuraa\.host 6\.\d+ \(and serves 5\.0\)$/);
  });

  it('is taken for a retired point at the major it is served at, and refused at another (0434 §5: shell.providers)', () => {
    const naming = (version: string) => manifestOf('acme.old', { requires: { 'shell.providers': version } });
    expect(manifestProblem(naming('1.0'), null)).toBeNull();
    expect(manifestProblem(naming('2.0'), null)).toBe('it requires shell.providers 2.0; this Kuraa serves shell.providers 1.0 alone (it was split into shell.popup-menus, shell.citing, shell.search, shell.open-link, shell.folder-text, shell.theme-editor)');
  });
});

describe('components in an older major, on the host (0434 §4)', () => {
  let dir: string;
  let running: RunningHost;
  const ctxOf: Record<string, WorkspaceContext & { given?: string }> = {};
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const SERVICE: Example2 = { hello: (who) => `Hello, ${who.name}` };

  const old = defineHost({
    id: 'oldie',
    workspace: (ctx) => ((ctxOf.oldie = ctx), {}),
    contributes: [contribute(EXAMPLE_1, { id: 'oldie', say: () => 'from 1' })],
  });
  const fresh = defineHost({
    id: 'fresh',
    workspace: (ctx) => ((ctxOf.fresh = ctx), {}),
    contributes: [contribute(EXAMPLE_2, { id: 'fresh', say: (o) => (o.loud ? 'FROM 2' : 'from 2'), icon: 'star' })],
  });
  // Built for a newer test.example than this host has (1000 K6): a newer major, and a newer minor of the major served.
  const newer = defineHost({ id: 'newer', workspace: (ctx) => ((ctxOf.newer = ctx), {}) });
  const later = defineHost({
    id: 'later',
    workspace: (ctx) => ((ctxOf.later = ctx), {}),
    contributes: [contribute(EXAMPLE_2, { id: 'later', say: () => 'from 2.5', icon: 'moon' })],
  });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-points-served-'));
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    git('commit', '-q', '--allow-empty', '-m', 'Initial');
    running = await startHost({
      dir,
      features: [old, fresh, newer, later],
      manifests: [
        // kuraa.host 5.0, test.example 1.
        manifestOf('oldie', { requires: { 'kuraa.host': '5.0', 'test.example': '1.0' }, onByDefault: true }),
        manifestOf('fresh', { requires: { 'kuraa.host': '6.0', 'test.example': '2.0' }, onByDefault: true }),
        // Used, not required: loaded on a host that has an older one (a requirement is refused, manifestProblem).
        manifestOf('newer', { uses: { 'test.example': '3.0' }, onByDefault: true }),
        manifestOf('later', { uses: { 'test.example': '2.5' }, onByDefault: true }),
      ],
      points: POINTS,
      run: { engines: [], components: [] },
    });
    running.host.coreServices.set('test.example', () => SERVICE);
  });
  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('are given the host’s context in the major their manifest names', () => {
    expect(ctxOf.oldie!.given).toBe('kuraa.host 5');
    expect(ctxOf.fresh!.given).toBeUndefined();
    // The rest of it as the newest's.
    expect(ctxOf.oldie!.id).toBe('oldie');
  });

  it('are given the core’s service in the old shape, over the new; the newest asked, the newest itself', () => {
    expect(ctxOf.oldie!.service<Example1>('test.example')!.greet('Ada')).toBe('Hello, Ada');
    // The newest's, untranslated: as the part is given it, a view of the core's own (1000 K5), answering as it does.
    const fresh = ctxOf.fresh!.service<Example2>('test.example')!;
    expect(fresh).not.toBe(SERVICE);
    expect(Object.keys(fresh)).toEqual(['hello']);
    expect(fresh.hello({ name: 'Ada' })).toBe('Hello, Ada');
  });

  it('are given none of the core’s service in a newer major than the host has; in a newer minor, the newest (1000 K6)', () => {
    // Not the older object typed as the newer: none, as one of a component's point in a major no feature provides.
    expect(ctxOf.newer!.service<Example2>('test.example')).toBeNull();
    // A newer minor's members are looked for (`@since`): the major served is given.
    expect(ctxOf.later!.service<Example2>('test.example')!.hello({ name: 'Ada' })).toBe('Hello, Ada');
  });

  it('give the core contributions read in the newest contract, an old one wrapped with its defaults', () => {
    const read = running.host.features.toCore(EXAMPLE_2);
    // One whose manifest names a version the host does not serve (2.5 where it has 2.0) passed over (1000 K6).
    expect(read.map((c) => [c.from, c.value.id, c.value.icon, c.value.say({ loud: true })])).toEqual([
      ['oldie', 'oldie', 'default', 'from 1'],
      ['fresh', 'fresh', 'star', 'FROM 2'],
    ]);
    // Nothing is left in the old major for a reader of it.
    expect(running.host.features.toCore(EXAMPLE_1)).toEqual([]);
  });
});

describe('kuraa.host’s split (0434 §5): a person part, credentials and downloads, each by its point', () => {
  let dir: string;
  let person: string;
  let running: RunningHost;
  const logged: string[] = [];
  const before = process.env.KURAA_PERSON;
  const GIVEN = defineRoute({ method: 'GET', path: 'given', reply: z.object({ credential: z.string(), download: z.string(), listening: z.string() }) });
  const PERSON = defineRoute({ method: 'GET', path: 'person', reply: z.string() });
  const said = async (fn: () => unknown) => {
    try {
      await fn();
      return 'given';
    } catch (e) {
      return (e as Error).message;
    }
  };
  /** What its context gives of each, in words: given, or why not. */
  const given = async (ctx: BaseContext) => ({
    credential: await said(() => ctx.credential('key')),
    download: await said(() => ctx.download('split-model').state()),
    listening: await said(() => ctx.onCredentialsChange(() => undefined)),
  });
  /** The same feature, by an id: a person part, a credential and a download. */
  const feature = (id: string) => defineHost({
    id,
    credentials: [{ name: 'key', label: 'Key', check: async ({ secret }) => ({ credential: secret, account: { name: 'ana' } }) }],
    downloads: [{ id: 'split-model', label: 'A model', description: 'Never fetched.', version: '1', downloadBytes: 1, present: async () => null, fetch: async () => undefined, remove: async () => undefined }],
    person: (ctx) => ({ routes: [route(PERSON, () => 'mine'), route(GIVEN, () => given(ctx))] }),
    workspace: (ctx) => ({ routes: [route(GIVEN, () => given(ctx))] }),
  });
  const json = async (path: string) => {
    const r = await fetch(running.url + path, { headers: { authorization: `Bearer ${running.token}` } });
    return { status: r.status, body: (await r.json()) as unknown };
  };

  beforeEach(async () => {
    logged.length = 0;
    person = mkdtempSync(join(tmpdir(), 'kuraa-host-split-person-'));
    process.env.KURAA_PERSON = join(person, 'person.json');
    dir = mkdtempSync(join(tmpdir(), 'kuraa-host-split-'));
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    running = await startHost({
      dir,
      managePerson: true,
      features: [feature('named'), feature('unnamed'), feature('older')],
      manifests: [
        manifestOf('named', { requires: { 'kuraa.host.person': '1.0', 'kuraa.host.credentials': '1.0', 'kuraa.host.downloads': '1.0' }, onByDefault: true }),
        manifestOf('unnamed', { onByDefault: true }),
        manifestOf('older', { requires: { 'kuraa.host': '5.0' }, onByDefault: true }),
      ],
      run: { engines: [], components: [] },
      log: (m) => void logged.push(m),
    });
  });
  afterEach(async () => {
    await running.close();
    if (before === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = before;
    rmSync(dir, { recursive: true, force: true });
    rmSync(person, { recursive: true, force: true });
  });

  it('gives each to a feature whose manifest names its point, and to one naming kuraa.host 5, as 5 gave them', async () => {
    for (const id of ['named', 'older']) {
      expect((await json(`/api/features/${id}/person`)).body, id).toBe('mine');
      expect((await json(`/api/features/${id}/given`)).body, id).toEqual({ credential: 'given', download: 'given', listening: 'given' });
    }
    expect(running.host.features.loaded.get('older')?.downloads?.map((d) => d.id)).toEqual(['split-model']);
  });

  it('leaves them out of one whose manifest names kuraa.host 6 alone, saying so: no part for the person, each member refused', async () => {
    expect(logged).toEqual(expect.arrayContaining([
      'unnamed: its part for you (person) left out, as its manifest does not name kuraa.host.person ("requires": { "kuraa.host.person": "1.0" })',
      'unnamed: its credentials left out, as its manifest does not name kuraa.host.credentials ("requires": { "kuraa.host.credentials": "1.2" })',
      'unnamed: its downloads left out, as its manifest does not name kuraa.host.downloads ("requires": { "kuraa.host.downloads": "1.3" })',
    ]));
    // No part for the person: its route is the workspace part's, which has none such.
    expect((await json('/api/features/unnamed/person')).status).toBe(404);
    expect((await json('/api/features/unnamed/given')).body).toEqual({
      credential: 'The feature unnamed asks for its credential "key" without its manifest saying so ("requires": { "kuraa.host.credentials": "1.2" }).',
      download: 'The feature unnamed asks for its download "split-model" without its manifest saying so ("requires": { "kuraa.host.downloads": "1.3" }).',
      listening: 'The feature unnamed listens for its credentials without its manifest saying so ("requires": { "kuraa.host.credentials": "1.2" }).',
    });
    // Nor listed, as its credentials and downloads are not taken.
    expect(running.host.features.loaded.get('unnamed')?.credentials).toBeUndefined();
    expect(running.host.features.loaded.get('unnamed')?.downloads).toBeUndefined();
  });
});
