// Old majors served through translations, on the host (0434 §2, §4): the host speaks only a point's newest major, and a
// component whose manifest names an older one still served is given, and read, through the translations. Over a test
// point, `test.example`, at 2.0 serving 1.3 (a service the core gives, and a provider contract the core reads), and
// `kuraa.host` made 6.0 serving 5.0 for the test (a context the host gives); and the kits' own tables.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contribute, extensionPoint, pointsServed, servedProblems, translation, type PointsServed } from '@kuraa-writer/feature-kit';
import { defineHost, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { CORE_POINTS, manifestProblem, startHost, type RunningHost } from '../src/index.js';
import { manifestOf } from './manifest-of.js';

// test.example 1 and 2: what the core gives (its service), and what a provider gives it (its contract).
interface Example1 { greet(name: string): string }
interface Example2 { hello(who: { name: string }): string }
interface Provider1 { id: string; say(): string }
interface Provider2 { id: string; say(o: { loud: boolean }): string; icon: string }
const EXAMPLE_1 = extensionPoint<Provider1>('test.example', 1);
const EXAMPLE_2 = extensionPoint<Provider2>('test.example', 2);

/** The kits' tables, with test.example 2.0 serving 1.3, and kuraa.host made 6.0 serving 5.0. */
const POINTS: PointsServed = pointsServed([
  { POINTS: CORE_POINTS.offered, SERVED: CORE_POINTS.served, TRANSLATIONS: CORE_POINTS.translations },
  {
    POINTS: { 'test.example': '2.0', 'kuraa.host': '6.0' },
    SERVED: { 'test.example': ['1.3'], 'kuraa.host': ['5.0'] },
    TRANSLATIONS: [
      // The old shape offered over the new.
      translation<Example2, Example1>('test.example', 1, { given: (s) => ({ greet: (name) => s.hello({ name }) }) }),
      // An old provider wrapped into the new contract, with the default the new one wants.
      translation<Provider2, Provider1>('test.example', 1, { contributed: (p) => ({ id: p.id, say: () => p.say(), icon: 'default' }) }),
      translation<WorkspaceContext, WorkspaceContext & { given: string }>('kuraa.host', 5, { given: (ctx) => ({ ...ctx, given: 'kuraa.host 5' }) }),
    ],
  },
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
    // The kits' own tables: no older major served yet.
    expect(manifestProblem(manifestOf('acme.old', { requires: { 'kuraa.host': '4.0' } }), null)).toMatch(/^it requires kuraa\.host 4\.0; this Kuraa offers kuraa\.host 5\.\d+$/);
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

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-points-served-'));
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    git('commit', '-q', '--allow-empty', '-m', 'Initial');
    running = await startHost({
      dir,
      features: [old, fresh],
      manifests: [
        // kuraa.host 5.0 (manifestOf's), test.example 1.
        manifestOf('oldie', { requires: { 'test.example': '1.0' }, onByDefault: true }),
        manifestOf('fresh', { requires: { 'kuraa.host': '6.0', 'test.example': '2.0' }, onByDefault: true }),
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
    expect(ctxOf.fresh!.service<Example2>('test.example')).toBe(SERVICE);
  });

  it('give the core contributions read in the newest contract, an old one wrapped with its defaults', () => {
    const read = running.host.features.toCore(EXAMPLE_2);
    expect(read.map((c) => [c.from, c.value.id, c.value.icon, c.value.say({ loud: true })])).toEqual([
      ['oldie', 'oldie', 'default', 'from 1'],
      ['fresh', 'fresh', 'star', 'FROM 2'],
    ]);
    // Nothing is left in the old major for a reader of it.
    expect(running.host.features.toCore(EXAMPLE_1)).toEqual([]);
  });
});
