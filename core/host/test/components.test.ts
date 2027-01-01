// What runs code (0427 §6): engines and environments as separate features meeting only through run-kit, each
// contributing to the core's point for it; reading them, the version check, choosing where code runs, unsandboxed
// environments, and what a workspace may ask for. Uses components from outside the packages (fixtures/), which start
// no real process.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunRecord } from '@kuraa-writer/run-kit';
import { runsSaid, type RunsMessage, type RunSessionInfo } from '../src/run-messages.js';
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { ENGINES, ENVIRONMENTS, type Engine, type EngineSession, type Environment } from '@kuraa-writer/run-kit';
import { manifestProblem, startHost, type RunningHost, type RunOptions } from './kuraa-host.js';
import { standardManifests } from '@kuraa-writer/own-components';
import { standardFormatManifests, standardFormatServices, standardTypes } from '@kuraa-writer/own-components/formats';
import { Runner } from '../src/runner.js';
import { runProviders } from '../src/run-providers.js';
import { codeFeature, STANDARD_CODE, withCode } from './code-features.js';
import { manifestOf } from './manifest-of.js';

const ECHO = join(import.meta.dirname, 'fixtures/echo-engine');
const ENVS = join(import.meta.dirname, 'fixtures/environments');
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

let dir = '';
let running: RunningHost | null = null;

function repo(runJson?: object): string {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-components-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'T');
  git(dir, 'config', 'user.email', 't@example.org');
  writeFileSync(join(dir, 'doc.Rmd'), '# Doc\n\n```{echo}\nhello\n```\n');
  if (runJson) {
    mkdirSync(join(dir, '.kuraa'));
    writeFileSync(join(dir, '.kuraa/run.json'), JSON.stringify(runJson));
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

async function host(run: RunOptions | undefined, runJson?: object, code = withCode([])): Promise<RunningHost> {
  running = await startHost({ dir: repo(runJson), port: 0, run, ...code });
  return running;
}

/** Providers with nothing loaded, for a runner made here. */
const none = () => ({ tools: new Map(), renderers: new Map(), devices: new Map(), featureOf: new Map(), acknowledgments: [] });

/**
 * What the log of a host started with `run` says of running code, the host started all the same with running code
 * off: what runs code never keeps a workspace from opening (Podman switched off, say, with R still on).
 */
async function offBecause(where: string, run: RunOptions, code = withCode([])): Promise<string[]> {
  const said: string[] = [];
  const h = await startHost({ dir: where, port: 0, run, log: (m) => said.push(m), ...code });
  try {
    const res = await fetch(`${h.url}/api/workspace`, { headers: { authorization: `Bearer ${h.token}` } });
    expect(((await res.json()) as { run: { enabled: boolean } }).run.enabled).toBe(false);
  } finally {
    await h.close();
  }
  return said.filter((m) => m.startsWith('running code'));
}

const api = (path: string, init: RequestInit = {}) =>
  fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });

async function echo(code = 'hello'): Promise<{ status: number; text: string }> {
  const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ path: 'doc.Rmd', engine: 'echo', code, chunk: { label: null, index: 0, codeHash: code } }) });
  if (res.status !== 202) return { status: res.status, text: ((await res.json()) as { error: string }).error };
  const { id } = (await res.json()) as RunRecord;
  for (let i = 0; i < 100; i++) {
    const { runs } = (await (await api('/api/runs?path=doc.Rmd')).json()) as { runs: RunRecord[] };
    const done = runs.find((r) => r.id === id);
    if (done) return { status: 202, text: done.outputs.map((o) => ('text' in o ? o.text : '')).join('') };
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('run did not finish');
}

afterEach(async () => {
  await running?.close().catch(() => undefined);
  running = null;
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('what runs code', () => {
  it('an engine and an environment from separate features meet through run-kit', async () => {
    await host({ engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] }, { environment: 'bare', echo: { image: 'x' } });
    const ws = (await (await api('/api/workspace')).json()) as { run: unknown };
    expect(ws.run).toMatchObject({ enabled: true, engines: [{ id: 'echo', label: 'Echo', handles: ['echo'] }], environment: { id: 'fake', sandboxed: true, available: true } });
    // The workspace asked for another environment: it does not choose; the operator did.
    expect(await echo()).toEqual({ status: 202, text: 'echo hello [in fake, cwd /work, workspace read-only, network false] (asked {"image":"x"})' });
  });

  // A run asked with no chunk header (a caller of its own: the page always sends one) is the engine's named, never R's
  // (1000 M1: the core names no engine).
  it('runs a chunk asked with no header as the engine named says, its header only that engine', async () => {
    const said: Engine = {
      id: 'said', label: 'Said', handles: ['said'],
      open: () => ({ ready: Promise.resolve('said'), ended: new Promise<string>(() => undefined), run: async (req) => ({ outputs: [{ type: 'text', text: req.header }], interrupted: false }), interrupt() {}, stop: async () => undefined }),
    };
    await host({ engines: ['said'], environment: 'fake', components: [ENVS] }, undefined, withCode([codeFeature('said', { engines: [said] })]));
    const asked = async (header?: string) => {
      const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ path: 'doc.Rmd', engine: 'said', code: 'x', ...(header === undefined ? {} : { header }), chunk: { label: null, index: 0, codeHash: header ?? 'none' } }) });
      expect(res.status).toBe(202);
      const { id } = (await res.json()) as RunRecord;
      await vi.waitFor(async () => {
        const { runs } = (await (await api('/api/runs?path=doc.Rmd')).json()) as { runs: RunRecord[] };
        expect(runs.find((r) => r.id === id)).toBeDefined();
      });
      const { runs } = (await (await api('/api/runs?path=doc.Rmd')).json()) as { runs: RunRecord[] };
      return runs.find((r) => r.id === id)!.outputs.map((o) => ('text' in o ? o.text : '')).join('');
    };
    expect(await asked()).toBe('said');
    expect(await asked('said label, x = 1')).toBe('said label, x = 1');
  });

  it('says to everyone what the host allows code (0201)', async () => {
    await host({ engines: ['echo'], environment: 'fake', components: [ECHO, ENVS], allowNetwork: true, allowInstalls: true });
    const p = (await (await api('/api/components')).json()) as { allows: unknown };
    expect(p.allows).toEqual({ runCode: true, environment: { label: expect.any(String), sandboxed: true }, network: true, write: false, installs: true, longestRun: expect.any(Number) });
  });

  it('runs in the only environment loaded; with several, the operator chooses', async () => {
    await host({ engines: ['echo'], components: [ECHO] }, undefined, withCode(STANDARD_CODE));
    expect(((await (await api('/api/workspace')).json()) as { run: { environment: { id: string } } }).run.environment.id).toBe('podman');
    await running!.close();
    running = null;
    expect(await offBecause(dir, { engines: ['echo'], components: [ECHO, ENVS] }))
      .toEqual(['running code is off: several environments are loaded (fake, bare, down); choose one in Settings or with --env']);
    // No environment loaded at all (Podman switched off): the workspace opens, without running code.
    expect(await offBecause(dir, { engines: ['echo'], components: [ECHO] }))
      .toEqual(['running code is off: engines are on, but no environment to run code in is loaded (each switched off, or none added)']);
  });

  it('uses an environment that is not sandboxed only if the operator allows it', async () => {
    expect(await offBecause(repo(), { engines: ['echo'], environment: 'bare', components: [ECHO, ENVS] }))
      .toEqual(['running code is off: the environment "bare" is not sandboxed: code would run in bare with whatever rights it has there. Use it only with --allow-unsandboxed']);
    running = await startHost({ dir, port: 0, run: { engines: ['echo'], environment: 'bare', components: [ECHO, ENVS], allowUnsandboxed: true } });
    expect(((await (await api('/api/workspace')).json()) as { run: { environment: { sandboxed: boolean } } }).run.environment.sandboxed).toBe(false);
    expect((await echo()).text).toContain('[in bare,');
  });

  it('grants a workspace more access only where the operator allows it', async () => {
    const asks = { access: { workspace: 'read-write', network: true } };
    await host({ engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] }, asks);
    expect((await echo()).text).toContain('workspace read-only, network false');
    await running!.close();
    running = await startHost({ dir, port: 0, run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS], allowWorkspaceWrite: true } });
    expect((await echo()).text).toContain('workspace read-write, network false');
  });

  it('does not run when the environment is unavailable, and says why', async () => {
    await host({ engines: ['echo'], environment: 'down', components: [ECHO, ENVS] });
    const ws = (await (await api('/api/workspace')).json()) as { run: { environment: unknown } };
    expect(ws.run.environment).toMatchObject({ available: false, message: 'down is switched off' });
    expect(await echo()).toEqual({ status: 503, text: 'down is switched off' });
  });

  it('runs code only for a document that is there: a name alone starts no session (0136)', async () => {
    await host({ engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] });
    mkdirSync(join(dir, 'folder'));
    const post = async (path: string) => {
      const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ path, engine: 'echo', code: 'hello', chunk: { label: null, index: 0, codeHash: 'hello' } }) });
      return { status: res.status, text: res.status === 202 ? '' : ((await res.json()) as { error: string }).error };
    };
    expect(await post('nowhere.Rmd')).toEqual({ status: 404, text: 'There is no document nowhere.Rmd to run code for.' });
    expect(await post('folder')).toEqual({ status: 404, text: 'There is no document folder to run code for.' });
    expect(running!.host.runner.session('nowhere.Rmd').state).toBe('none');
    expect((await post('doc.Rmd')).status).toBe(202);
  });

  it('is off without engines, refuses chunks no engine runs, and loads no features of its own', async () => {
    await host(undefined);
    expect(((await (await api('/api/workspace')).json()) as { run: { enabled: boolean } }).run.enabled).toBe(false);
    expect((await echo()).status).toBe(403);
    await running!.close();
    expect(await offBecause(dir, { engines: ['r'] })).toEqual(['running code: no engine "r" is loaded (known: none); passed over']);
    running = await startHost({ dir, port: 0, run: { engines: ['r'] }, ...withCode(STANDARD_CODE) });
    expect(await echo()).toEqual({ status: 403, text: 'Nothing on this host runs echo chunks.' });
  });

  it('passes over unknown ids, and refuses what is not of its point’s shape, and environments that do not say if they are sandboxed', async () => {
    // Unknown engines and environments are passed over, said in the log: the workspace opens without running code.
    expect(await offBecause(repo(), { engines: ['python'] }, withCode(STANDARD_CODE))).toEqual(['running code: no engine "python" is loaded (known: r); passed over']);
    expect(await offBecause(dir, { engines: ['r'], environment: 'docker' }, withCode(STANDARD_CODE))).toEqual(['running code is off: no environment "docker" is loaded (known: podman)']);
    const vague = codeFeature('vague', { environments: [{ id: 'vague', label: 'somewhere', check: async () => ({ available: true, message: '' }), start: async () => { throw new Error('no'); } } as never] });
    await expect(startHost({ dir, port: 0, run: { engines: [] }, ...withCode([vague]) })).rejects.toThrow('The feature vague: the environment "vague" must say whether it is sandboxed.');
    // Ids name folders: an engine's or an environment's of other letters is refused.
    const odd = (id: string) => ({ id, label: 'Odd', handles: ['odd'], open: () => { throw new Error('no'); } }) as unknown as Engine;
    const up = codeFeature('up', { engines: [odd('../up')] });
    expect(() => runProviders([up.feature], [up.manifest])).toThrow('The feature up: an engine needs an id of lower-case letters, digits and dashes');
    const caps = codeFeature('caps', { environments: [{ id: 'Box', label: 'a box', sandboxed: true, check: async () => ({ available: true, message: '' }), start: async () => { throw new Error('no'); } } as never] });
    expect(() => runProviders([caps.feature], [caps.manifest])).toThrow('The feature caps: an environment needs an id of lower-case letters, digits and dashes');
    // Two of one id: the second refused, saying which.
    const again = codeFeature('again', { engines: [odd('r')] });
    const both = [...STANDARD_CODE, again];
    expect(() => runProviders(both.map((c) => c.feature), both.map((c) => c.manifest))).toThrow('Two features contribute the engine "r" (the second is again).');
  });

  it('takes a contribution only to a point its feature’s manifest names, at a version it serves, from a feature on for the device', () => {
    const engine = { id: 'quiet', label: 'Quiet', handles: ['quiet'], open: () => { throw new Error('no'); } } as unknown as Engine;
    const feature = defineHost({ id: 'quiet', contributes: [contribute(ENGINES, engine)] });
    const said: string[] = [];
    // Its manifest names no point: passed over, and said in the log.
    expect(runProviders([feature], [manifestOf('quiet', { scope: 'device' })], { log: (m) => said.push(m) }).engines.size).toBe(0);
    expect(said).toEqual(['the feature quiet contributes to kuraa.run.engines, which its manifest does not name: passed over']);
    // At a version this host does not serve.
    expect(runProviders([feature], [manifestOf('quiet', { scope: 'device', requires: { 'kuraa.run.engines': '1.9' } })]).engines.size).toBe(0);
    const named = manifestOf('quiet', { scope: 'device', requires: { 'kuraa.run.engines': '1.0' } });
    expect([...runProviders([feature], [named]).engines.keys()]).toEqual(['quiet']);
    expect(runProviders([feature], [named]).featureOf.get('engine:quiet')).toBe('quiet');
    // Switched off for the device (0417 §10).
    expect(runProviders([feature], [named], { on: () => false }).engines.size).toBe(0);
    // An environment, from another feature: each to its own point.
    const box = defineHost({ id: 'box', contributes: [contribute(ENVIRONMENTS, { id: 'box', label: 'a box', sandboxed: true, check: async () => ({ available: true, message: '' }), start: async () => { throw new Error('no'); } })] });
    expect([...runProviders([box], [manifestOf('box', { requires: { 'kuraa.run.environments': '1.0' } })]).environments.keys()]).toEqual(['box']);
  });

  it('turns on one engine for each kind of chunk: two for one leave running off, not left to the order they were loaded in', async () => {
    const twin = codeFeature('twin', { engines: [{ id: 'echo-too', label: 'Echo too', handles: ['ECHO'], open: () => { throw new Error('no'); } } as unknown as Engine] });
    expect(await offBecause(repo(), { engines: ['echo', 'echo-too'], environment: 'fake', components: [ECHO, ENVS] }, withCode([twin])))
      .toEqual(['running code is off: the engines "echo" and "echo-too" both run echo chunks: turn on one of them']);
    running = await startHost({ dir, port: 0, run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] }, ...withCode([twin]) });
    expect((await echo()).text).toContain('echo hello');
  });

  it('says what open-source projects each rests on (0267): Kuraa’s own theirs, as features say them', () => {
    expect(STANDARD_CODE.flatMap((c) => c.feature.acknowledges ?? []).map((a) => a.name)).toEqual(expect.arrayContaining(['R', 'Podman', 'TinyTeX', 'Pandoc', 'Typst']));
    // LibreOffice is office's format service's now (0428 §6).
    expect(standardFormatServices.flatMap(([, s]) => s.acknowledges ?? []).map((a) => a.name)).toContain('LibreOffice');
    // A page part's in its manifest (0474): the editor's emoji picker, KaTeX and franc, checked as any manifest is.
    const editor = standardManifests.find((m) => m.id === 'editor') as { acknowledges?: { name: string }[] };
    expect(editor.acknowledges?.map((a) => a.name)).toEqual(['emoji-picker-element', 'KaTeX', 'franc']);
    expect(manifestProblem(editor, true)).toBeNull();
    // A format's in its manifest, given beside its type (0634): PDF.js, format-pdf's.
    const pdf = standardFormatManifests.find((m) => m.id === 'format-pdf') as { acknowledges?: { name: string }[] };
    expect(pdf.acknowledges?.map((a) => a.name)).toEqual(['PDF.js']);
    for (const m of standardFormatManifests) expect(manifestProblem(m, true), m.id).toBeNull();
    const said ={ id: 'acme.pad', page: './page.js', brings: { features: ['acme.pad'] }, requires: { 'kuraa.page': '6.0' } };
    expect(manifestProblem({ ...said, acknowledges: [{ name: 'Pad', licence: 'MIT', url: 'https://example.org', about: 'Pads.', group: 'editing' }] }, null)).toBeNull();
    expect(manifestProblem({ ...said, acknowledges: [{ name: 'Pad', licence: 'MIT', url: 'ftp://example.org', about: 'Pads.', group: 'editing' }] }, null)).toMatch(/web address/);
    expect(manifestProblem({ ...said, acknowledges: [{ name: 'Pad', licence: 'MIT', url: 'https://example.org', about: 'Pads.', group: 'somewhere' }] }, null)).toMatch(/acknowledges/);
  });

  it('keeps what each session has run, and records it on every run', async () => {
    await host({ engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] });
    const runs = async () => (await (await api('/api/runs?path=doc.Rmd')).json()) as { runs: RunRecord[]; session: RunSessionInfo };
    async function run(index: number, code: string, partial = false): Promise<RunRecord> {
      const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ path: 'doc.Rmd', engine: 'echo', code, chunk: { label: null, index, codeHash: code, partial } }) });
      const { id } = (await res.json()) as RunRecord;
      for (let i = 0; i < 100; i++) {
        const done = (await runs()).runs.find((r) => r.id === id);
        if (done) return done;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error('run did not finish');
    }
    const step = (index: number, codeHash: string, complete = true) => ({ label: null, index, codeHash, complete });

    const first = await run(0, 'a');
    expect(first).toMatchObject({ engine: 'echo', basis: { steps: [] } });
    // What its code could read, as it ran (0081): the workspace's commit, and nothing changed since.
    expect(first.madeFrom).toEqual({ commit: git(dir, 'rev-parse', 'HEAD'), spaces: [], uncommitted: [] });
    // And those files had again, as a zip (1155); of a run that is not there, none.
    const zip = await api(`/api/runs/made-from?path=doc.Rmd&id=${first.id}`);
    expect(zip.status).toBe(200);
    expect(zip.headers.get('content-disposition')).toBe('attachment; filename=doc-run-made-from.zip');
    expect(Buffer.from(await zip.arrayBuffer()).subarray(0, 2).toString()).toBe('PK');
    expect((await api('/api/runs/made-from?path=doc.Rmd&id=none')).status).toBe(404);
    const second = await run(1, 'b');
    expect(second.basis).toEqual({ session: first.basis!.session, steps: [step(0, 'a')], at: null });
    // Running a chunk again in the same version replaces its earlier step. Part of a
    // chunk that has run in full leaves that standing; part of one that has not is not all of it.
    await run(0, 'a');
    await run(1, 'b', true);
    await run(2, 'c', true);
    expect((await runs()).session).toMatchObject({ id: first.basis!.session, state: 'ready', steps: [step(1, 'b'), step(0, 'a'), step(2, 'c', false)] });

    // A fresh session has run nothing.
    await api('/api/runs/restart', { method: 'POST', body: JSON.stringify({ path: 'doc.Rmd' }) });
    expect((await runs()).session).toMatchObject({ id: null, state: 'none', steps: [] });
    const after = await run(1, 'b');
    expect(after.basis!.steps).toEqual([]);
    expect(after.basis!.session).not.toBe(first.basis!.session);
  });
});

describe('formats', () => {
  it('every one the host has is on (0201); the app can only look; what the host allows is said', async () => {
    running = await startHost({ dir: repo(), port: 0 });
    const tree = (await (await api('/api/tree')).json()) as { files: { path: string; type: string }[] };
    expect(tree.files).toContainEqual(expect.objectContaining({ path: 'doc.Rmd', type: 'rmarkdown' }));
    const ws = (await (await api('/api/workspace')).json()) as { types: { id: string }[] };
    expect(ws.types.map((t) => t.id)).toEqual(['pandoc-markdown', 'rmarkdown', 'text', 'pdf', 'image', 'epub', 'webpage', 'office']);
    const p = (await (await api('/api/components')).json()) as { formats: { id: string }[]; environments: unknown[]; allows: unknown };
    expect(p.formats.map((f) => f.id)).toEqual(['pandoc-markdown', 'rmarkdown', 'text', 'pdf', 'image', 'epub', 'webpage', 'office']);
    expect(p.formats[0]).not.toHaveProperty('on');
    expect(p.environments).toEqual([]); // no feature that runs code loaded
    // Nothing runs here, and nothing is allowed it.
    expect(p.allows).toEqual({ runCode: false, environment: null, network: false, write: false, installs: false, longestRun: expect.any(Number) });
    // Nothing about the host changes from the app.
    for (const method of ['PUT', 'POST', 'PATCH']) {
      expect((await api('/api/components', { method, body: JSON.stringify({ formats: { rmarkdown: true } }) })).status).toBe(404);
    }
  });

  it('a host that has fewer formats opens a file of one it lacks as the next that claims it', async () => {
    running = await startHost({ dir: repo(), port: 0, types: standardTypes.filter((t) => t.id !== 'rmarkdown') });
    const tree = (await (await api('/api/tree')).json()) as { files: { path: string; type: string }[] };
    expect(tree.files).toContainEqual({ path: 'doc.Rmd', type: 'text' });
    const p = (await (await api('/api/components')).json()) as { formats: { id: string }[] };
    expect(p.formats.map((f) => f.id)).toEqual(['pandoc-markdown', 'text', 'pdf', 'image', 'epub', 'webpage', 'office']);
  });

  /** A workspace with a PDF in it: bytes that are not UTF-8, as a PDF's second line usually is. */
  function withPdf(): string {
    repo();
    mkdirSync(join(dir, 'sources'));
    writeFileSync(join(dir, 'sources/smith-2020.pdf'), Buffer.concat([Buffer.from('%PDF-1.4\n%'), Buffer.from([0xe2, 0xe3, 0xcf, 0xd3]), Buffer.from('\n%%EOF\n')]));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A source');
    return dir;
  }
  type Tree = { files: { path: string; type: string | null; cannotOpen?: string; title?: unknown }[] };

  it('a PDF shown as it is (0198): listed with its type, never read as text; its bytes as they are', async () => {
    running = await startHost({ dir: withPdf(), port: 0 });
    const tree = (await (await api('/api/tree')).json()) as Tree;
    // Its type, and nothing of a document's: no title, and not refused for not being UTF-8.
    expect(tree.files.find((f) => f.path === 'sources/smith-2020.pdf')).toEqual({ path: 'sources/smith-2020.pdf', type: 'pdf' });
    const ws = (await (await api('/api/workspace')).json()) as { types: { id: string; label: string; version: number }[] };
    expect(ws.types.find((t) => t.id === 'pdf')).toEqual({ id: 'pdf', label: 'PDF', version: 1 });
    const p = (await (await api('/api/components')).json()) as { formats: { id: string; extensions: string[] }[] };
    // Listed among the formats, and no new file is made of it.
    expect(p.formats.find((f) => f.id === 'pdf')).toMatchObject({ extensions: [] });
    const raw = await api('/api/raw?path=sources%2Fsmith-2020.pdf');
    expect(raw.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await raw.arrayBuffer()).subarray(10, 14)).toEqual(Buffer.from([0xe2, 0xe3, 0xcf, 0xd3]));
    // No room is opened for it.
    expect((await api('/api/rooms?path=sources%2Fsmith-2020.pdf')).ok).toBe(false);
  });

  it('a PDF on a host without its format is a file the app does not open', async () => {
    running = await startHost({ dir: withPdf(), port: 0, types: standardTypes.filter((t) => t.id !== 'pdf') });
    const tree = (await (await api('/api/tree')).json()) as Tree;
    expect(tree.files.find((f) => f.path === 'sources/smith-2020.pdf')).toEqual({ path: 'sources/smith-2020.pdf', type: null });
  });
});

describe('sessions', () => {
  /** An engine whose sessions start when the test says, and whose packages restore when it says. */
  function setup(idleMs?: number) {
    const opened: { stopped: boolean; start(): void }[] = [];
    let restored!: () => void;
    const restoring = new Promise<null>((r) => (restored = () => r(null)));
    const engine: Engine = {
      id: 'slow', label: 'Slow', handles: ['slow'],
      open() {
        let start!: (v: string) => void;
        const s = { stopped: false, start: () => start('slow 1') };
        opened.push(s);
        const session: EngineSession = {
          ready: new Promise((r) => (start = r)),
          ended: new Promise(() => undefined),
          run: async (req) => ({ outputs: [{ type: 'text', text: req.code }], interrupted: false }),
          interrupt: () => undefined,
          stop: async () => void (s.stopped = true),
        };
        return session;
      },
      packages: {
        list: async () => [], install: async () => ({ ok: true, message: '', log: '', restart: false }),
        remove: async () => ({ ok: true, message: '', log: '', restart: false }),
        restore: () => restoring, recordUsed: async () => undefined,
      },
    };
    const environment: Environment = { id: 'here', label: 'here', sandboxed: true, check: async () => ({ available: true, message: '' }), start: async () => { throw new Error('unused'); } };
    const root = mkdtempSync(join(tmpdir(), 'kuraa-sessions-'));
    const messages: RunsMessage[] = [];
    const runner = new Runner({
      root, stateDir: join(root, 'state'),
      providers: { ...none(), engines: new Map([['slow', engine]]), environments: new Map([['here', environment]]) },
      options: { engines: ['slow'], allowInstalls: true },
      broadcast: (_path, m) => messages.push(...runsSaid([m])), broadcastAll: () => undefined, commit: async () => undefined, write: async () => undefined, log: () => undefined, idleMs,
    });
    const by = { name: 'Ada', email: '', color: '#000' };
    const run = (code: string, index = 0) => runner.run('doc.Rmd', { engine, code, header: 'slow', chunk: { label: null, index, codeHash: code }, by });
    // Waited for, not timed: a runner shared with others is slower than a laptop (0.23.0's release commit).
    const finished = async (record: RunRecord) => {
      await vi.waitFor(() => expect(['queued', 'running']).not.toContain(record.state), { timeout: 5000 });
      return record;
    };
    const opening = () => vi.waitFor(() => expect(opened).toHaveLength(1), { timeout: 5000 });
    return { runner, run, finished, opening, opened, restored, messages, root };
  }

  it('an interrupt while the session starts cancels the run, and a restart then opens nothing', async () => {
    const t = setup();
    const first = t.run('a');
    await new Promise((r) => setTimeout(r, 20));
    t.runner.interrupt('doc.Rmd'); // still restoring packages
    expect((await t.finished(first)).state).toBe('cancelled');
    await t.runner.restart('doc.Rmd');
    t.restored();
    await new Promise((r) => setTimeout(r, 20));
    expect(t.opened).toHaveLength(0); // the restarted session never opened

    const second = t.run('b');
    await t.opening();
    t.opened[0]!.start();
    expect(await t.finished(second)).toMatchObject({ state: 'done', outputs: [{ type: 'text', text: 'b' }] });
    await t.runner.close();
    expect(t.opened[0]!.stopped).toBe(true);
    rmSync(t.root, { recursive: true, force: true });
  });

  it('stops a session left idle, and says it has run nothing now', async () => {
    const t = setup(50);
    t.restored();
    const record = t.run('a');
    await t.opening();
    t.opened[0]!.start();
    await t.finished(record);
    await vi.waitFor(() => {
      expect(t.opened[0]!.stopped).toBe(true);
      const last = t.messages.filter((m) => m.type === 'run-session').pop() as { session: RunSessionInfo };
      expect(last.session).toMatchObject({ state: 'stopped', id: null, steps: [] });
    }, { timeout: 5000 });
    expect(t.runner.session('doc.Rmd').state).toBe('none');
    await t.runner.close();
    rmSync(t.root, { recursive: true, force: true });
  });
});

describe('whether the environment is there', () => {
  /** An environment whose checks end when the test says, counting them; a runner on it. */
  function setup() {
    const checks: ((available: boolean) => void)[] = [];
    const environment: Environment = {
      id: 'slow', label: 'Slow', sandboxed: true,
      check: () => new Promise((r) => checks.push((available) => r({ available, message: available ? '' : 'gone' }))),
      start: async () => { throw new Error('unused'); },
    };
    const engine: Engine = { id: 'e', label: 'E', handles: ['e'], open: () => { throw new Error('unused'); } };
    const root = mkdtempSync(join(tmpdir(), 'kuraa-checks-'));
    const runner = new Runner({
      root, stateDir: join(root, 'state'),
      providers: { ...none(), engines: new Map([['e', engine]]), environments: new Map([['slow', environment]]) },
      options: { engines: ['e'] },
      broadcast: () => undefined, broadcastAll: () => undefined, commit: async () => undefined, write: async () => undefined, log: () => undefined,
    });
    return { runner, checks, root };
  }
  const settle = () => new Promise((r) => setTimeout(r, 0));
  afterEach(() => void vi.useRealTimers());

  it('is checked once for all who ask while a check is made', async () => {
    const t = setup();
    const both = Promise.all([t.runner.describe(), t.runner.catalog()]);
    await settle();
    expect(t.checks).toHaveLength(1);
    t.checks[0]!(true);
    const [described, catalog] = await both;
    expect(described.environment).toMatchObject({ available: true });
    expect(catalog.environments[0]).toMatchObject({ available: true });
    await t.runner.close();
    rmSync(t.root, { recursive: true, force: true });
  });

  it('the description shown is the last check’s while the next is made; what runs code waits for the next', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t = setup();
    const first = t.runner.describe();
    await settle();
    t.checks[0]!(true);
    await first;
    vi.setSystemTime(Date.now() + 11_000);
    // Older than 10 seconds: checked again, the description not waiting for it.
    expect((await t.runner.describe()).environment).toMatchObject({ available: true });
    expect(t.checks).toHaveLength(2);
    let catalogued = false;
    const catalog = t.runner.catalog().then((c) => { catalogued = true; return c; });
    await settle();
    expect(catalogued).toBe(false);
    expect(t.checks).toHaveLength(2); // the same check
    t.checks[1]!(false);
    expect((await catalog).environments[0]).toMatchObject({ available: false, message: 'gone' });
    expect((await t.runner.describe()).environment).toMatchObject({ available: false });
    await t.runner.close();
    rmSync(t.root, { recursive: true, force: true });
  });
});
