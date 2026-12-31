// Features (docs/decisions/0082-annotations.md), through a real host: loading, on
// and off at the host and the workspace, companions kept with their documents,
// rooms' state seeded from them and written back with the document, events,
// routes. The example feature (marks) is what drives them.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, featureUpdate, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { z } from 'zod';
import { contribute, contributeOpened, defineHost, contributionPoint, route, type WorkspaceContext, type FeatureEvents, type HostFeature } from '@kuraa-writer/host-kit';
import { markLengthsFeature, marksFeature, readMarks } from '@kuraa-writer/feature-example';
import { MARK_NOTES } from '@kuraa-writer/feature-example/contract';
import { ASKED_BY, defineRoute } from '@kuraa-writer/feature-kit';

const HELLO = defineRoute({ method: 'GET', path: 'hello', query: z.object({ who: z.string() }), reply: z.object({ hello: z.string() }) });
const MOVE = defineRoute({ method: 'POST', path: 'move', body: z.object({ from: z.string(), to: z.string() }), reply: z.object({ moved: z.boolean() }) });
const SHAPES_NOW = defineRoute({ method: 'GET', path: 'shapes', reply: z.object({ shapes: z.array(z.string()) }) });
const COUNTS = defineRoute({ method: 'GET', path: 'counts', reply: z.object({ counts: z.array(z.string()) }) });
const PING = defineRoute({ method: 'GET', path: 'ping', reply: z.string() });
import { searchFeature } from '@kuraa-writer/search';
import { startHost, type RunningHost } from './kuraa-host.js';
import { keptInWorkspace } from '../src/feature-disk.js';
import { checkFeatures } from '../src/feature-shape.js';
import { manifestOf } from './manifest-of.js';
import { createPerson } from '../src/peers/person.js';

/** The example's manifest (0403): its point, the other's contribution to it; and Search's, its point. */
/** The spy's manifest: it moves files it keeps (0417 §9). */
const SPY = manifestOf('spy', { may: ['workspace.move'] });
const MARKS = [manifestOf('marks', { may: ['workspace.delete', 'notify'], label: 'Marks (example)', uses: { 'kuraa.commit-line': '1.0' }, provides: { 'marks.notes': '1.0' } }), manifestOf('mark-lengths', { label: 'Mark lengths (example)', uses: { 'marks.notes': '1.0' } })];
const SEARCH = manifestOf('search', { provides: { 'search.properties': '1.0' }, onByDefault: true });

const NOTES = `---
title: Field notes
---

# Day one

The tide was already on the turn when we arrived.

Mateus recalibrated the *refractometer* before lunch.

## Day two

Light rain all morning.
`;
const ALICE = { name: 'Alice Ng', email: 'alice@example.org', color: '#d33' };
const BOB = { name: 'Bob Ferreira', email: 'bob@example.org', color: '#33d' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const schema = pandocMarkdown.schema;
/** This test's person (a key of its own, in this process): whose own files are written. */
let ME = '';
let COMPANION = '';
const BO = 'b'.repeat(64);

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-features-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test Host');
  git(dir, 'config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Where a phrase starts in a document, as a position. */
function where(doc: PMNode, phrase: string): number {
  let at = -1;
  doc.descendants((n, pos) => {
    if (at < 0 && n.isText && n.text!.includes(phrase)) at = pos + n.text!.indexOf(phrase);
    return at < 0;
  });
  if (at < 0) throw new Error(`not found: ${phrase}`);
  return at;
}

/** A spy feature: what it is told, in order. */
function spyFeature(seen: { event: string; payload: unknown }[]): HostFeature {
  return defineHost({
    id: 'spy',
    files: () => ['spy.json', '.kuraa/spy.json'],
    workspace(ctx) {
      for (const e of ['open', 'save', 'commit', 'merge', 'rename', 'delete'] as (keyof FeatureEvents)[]) {
        ctx.on(e, (payload) => void seen.push({ event: e, payload }));
      }
      ctx.onSettings((settings) => void seen.push({ event: 'settings', payload: { settings } }));
      return {
        routes: [
          route(HELLO, ({ query }) => ({ hello: query.who })),
          route(MOVE, async ({ body: { from, to } }) => {
            await ctx.move(from, to);
            return { moved: true };
          }),
        ],
      };
    },
  });
}

beforeAll(async () => {
  process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-features-person-')), 'person.json');
  ME = (await createPerson('Alice Ng')).id;
  COMPANION = `notes.md.marks/@${ME}.json`;
});

describe('features', () => {
  let dir: string;
  let running: RunningHost;
  const clients: HeadlessClient[] = [];
  const seen: { event: string; payload: unknown }[] = [];

  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const json = async (path: string, init: RequestInit = {}) => {
    const r = await api(path, init);
    return { status: r.status, body: (await r.json()) as never };
  };
  const turn = (id: string, on: boolean, settings?: object) => json(`/api/features/${id}`, { method: 'PATCH', body: JSON.stringify({ on, settings, by: ALICE }) });
  const connect = async (path: string, user = ALICE) => {
    const { room } = (await (await api(`/api/rooms?path=${encodeURIComponent(path)}`)).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user, schema });
    clients.push(c);
    await c.ready;
    return c;
  };
  const file = (name: string) => (existsSync(join(dir, name)) ? readFileSync(join(dir, name), 'utf8') : null);
  const start = async () => {
    running = await startHost({ dir, timings: FAST, features: [marksFeature, spyFeature(seen), searchFeature], manifests: [...MARKS, SEARCH, SPY] });
  };
  /** Mark a phrase in an open document, as a client's editor would. */
  const mark = (c: HeadlessClient, id: string, phrase: string, by = ALICE) => {
    const doc = c.read();
    const from = where(doc, phrase);
    const f = c.feature('marks', ME);
    f.update({ set: { [id]: { from: f.anchorAt(from, 1), to: f.anchorAt(from + phrase.length, -1), quote: phrase, by: by.name, color: by.color } } });
  };

  beforeEach(async () => {
    dir = makeRepo();
    seen.length = 0;
    await start();
  });

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('refuses a feature that does not keep to the contract', () => {
    // Its name is its manifest's (0417 §4): a host half of an id alone is a feature.
    expect(checkFeatures([{ id: 'x' }]).map((f) => f.id)).toEqual(['x']);
    expect(() => checkFeatures(['marks'])).toThrow(/defineHost/);
    expect(() => checkFeatures([marksFeature, marksFeature])).toThrow(/Two features/);
    expect(() => checkFeatures([{ ...marksFeature, id: 'Bad Id' }])).toThrow(/id/);
    expect(() => checkFeatures([{ ...marksFeature, companions: ['marks'] }])).toThrow(/suffix/);
    expect(() => checkFeatures([{ ...marksFeature, room: { ...marksFeature.room!, extension: 'json' } }])).toThrow(/extension/);
    expect(() => checkFeatures([{ ...marksFeature, room: { ...marksFeature.room!, companion: '.other' } }])).toThrow(/not one of its companions/);
  });

  it('refuses features whose manifests require each other’s points, which could never be on (0146, 0403)', async () => {
    await running.close();
    const loop = [manifestOf('marks', { may: ['workspace.delete', 'notify'], provides: { 'marks.notes': '1.0' }, requires: { 'mark-lengths.sizes': '1.0' } }), manifestOf('mark-lengths', { provides: { 'mark-lengths.sizes': '1.0' }, requires: { 'marks.notes': '1.0' } })];
    await expect(startHost({ dir, timings: FAST, features: [marksFeature, markLengthsFeature], manifests: loop })).rejects.toThrow(/require each other.*marks requires mark-lengths requires marks/);
  });

  it('gives a feature what the features on contribute to its own points, and only while they are on (0146)', async () => {
    const broken = defineHost({ id: 'broken', contributes: [contribute(MARK_NOTES, { note: () => { throw new Error('no note'); } })] });
    await running.close();
    running = await startHost({ dir, timings: FAST, features: [marksFeature, markLengthsFeature, broken], manifests: [...MARKS, manifestOf('broken', { uses: { 'marks.notes': '1.0' } })] });
    await turn('marks', true);
    await turn('broken', true);
    const a = await connect('notes.md');
    mark(a, 'm1', 'tide');
    await until(() => !!file(COMPANION) && git(dir, 'status', '--porcelain') === '', 10_000, 'the companion committed');
    type All = { marks: { quote: string; notes?: string[] }[] }[];
    // Mark lengths off: nothing of it asked for; the broken one says nothing, and the route goes on.
    expect(((await json('/api/features/marks/all')).body as All)[0]!.marks[0]).not.toHaveProperty('notes');
    await turn('mark-lengths', true);
    expect(((await json('/api/features/marks/all')).body as All)[0]!.marks[0]!.notes).toEqual(['4 characters']);
    // How each stands says what it offers and what it brings.
    type S = { features: { id: string; contributes?: string[]; requires?: string[]; points?: object }[] };
    const st = ((await json('/api/features')).body as S).features;
    expect(st.find((f) => f.id === 'marks')).toMatchObject({ contributes: ['kuraa.commit-line@1'], requires: [], points: { provides: { 'marks.notes': '1.0' } } });
    expect(st.find((f) => f.id === 'mark-lengths')).toMatchObject({ contributes: ['marks.notes@1'], points: { uses: { 'marks.notes': '1.0' } } });
    // Off again: its contribution is no longer asked for.
    await turn('mark-lengths', false);
    expect(((await json('/api/features/marks/all')).body as All)[0]!.marks[0]).not.toHaveProperty('notes');
  });

  it('takes ids from elsewhere, with a publisher: turned on, asked by its routes, its points under its id (0196)', async () => {
    const SHAPES = contributionPoint<{ shape: string }>('acme.cloud.shapes', 1);
    const cloud = defineHost({
      id: 'acme.cloud',
      workspace: (ctx) => ({
        routes: [route(SHAPES_NOW, () => ({ shapes: ctx.contributions(SHAPES).map((c) => `${c.from}:${c.value.shape}`) }))],
      }),
    });
    const stars = defineHost({ id: 'other-co.stars', contributes: [contribute(SHAPES, { shape: 'star' })] });
    await running.close();
    running = await startHost({ dir, timings: FAST, features: [marksFeature, cloud, stars], manifests: [...MARKS, manifestOf('acme.cloud', { provides: { 'acme.cloud.shapes': '1.0' } }), manifestOf('other-co.stars', { uses: { 'acme.cloud.shapes': '1.0' } })] });
    expect((await turn('acme.cloud', true)).status).toBe(200);
    expect((await json('/api/features/acme.cloud/shapes')).body).toEqual({ shapes: [] });
    await turn('other-co.stars', true);
    expect((await json('/api/features/acme.cloud/shapes')).body).toEqual({ shapes: ['other-co.stars:star'] });
    // Its choice is kept under its id, as any feature's.
    expect(JSON.parse(file('.kuraa/features.json')!)).toMatchObject({ 'acme.cloud': { on: true }, 'other-co.stars': { on: true } });
  });

  it('makes a contribution from its component\'s own context, once while it is open, anew once it opens again (0218)', async () => {
    const LISTS = contributionPoint<{ files(): Promise<number> }>('lister.counts', 1);
    const lister = defineHost({
      id: 'lister',
      workspace: (ctx) => ({
        routes: [route(COUNTS, async () => ({ counts: await Promise.all(ctx.contributions(LISTS).map(async (c) => `${c.from}:${await c.value.files()}`)) }))],
      }),
    });
    const contexts: unknown[] = [];
    const counter = defineHost({
      id: 'counter',
      contributes: [contributeOpened(LISTS, (ctx: WorkspaceContext) => {
        contexts.push(ctx);
        return { files: async () => (await ctx.list()).length };
      })],
    });
    await running.close();
    running = await startHost({ dir, timings: FAST, features: [marksFeature, lister, counter], manifests: [...MARKS, manifestOf('lister', { provides: { 'lister.counts': '1.0' } }), manifestOf('counter', { uses: { 'lister.counts': '1.0' } })] });
    await turn('lister', true);
    expect((await json('/api/features/lister/counts')).body).toEqual({ counts: [] });
    await turn('counter', true);
    expect(((await json('/api/features/lister/counts')).body as { counts: string[] }).counts).toEqual([expect.stringMatching(/^counter:\d+$/)]);
    await json('/api/features/lister/counts');
    // Made once while it is open, from its own context.
    expect(contexts).toHaveLength(1);
    await turn('counter', false);
    expect((await json('/api/features/lister/counts')).body).toEqual({ counts: [] });
    await turn('counter', true);
    await json('/api/features/lister/counts');
    expect(contexts).toHaveLength(2);
    expect(contexts[1]).not.toBe(contexts[0]);
  });

  it('keeps a feature off while a feature it requires is off, and tells those that listen when the features on change (0146)', async () => {
    const POINT = contributionPoint<{ hello: string }>('listener.hellos', 1);
    const heard: string[][] = [];
    const listener = defineHost({
      id: 'listener',
      workspace(ctx) {
        ctx.onContributions!(() => heard.push(ctx.contributions!(POINT).map((c) => c.value.hello)));
        return {};
      },
    });
    const opened: string[] = [];
    const needy = defineHost({
      id: 'needy',
      contributes: [contribute(POINT, { hello: 'from needy' })],
      workspace() {
        opened.push('needy');
        return { routes: [route(PING, () => 'pong')] };
      },
    });
    await running.close();
    running = await startHost({ dir, timings: FAST, features: [marksFeature, listener, needy], manifests: [...MARKS, manifestOf('listener', { provides: { 'listener.hellos': '1.0' } }), manifestOf('needy', { requires: { 'marks.notes': '1.0' }, uses: { 'listener.hellos': '1.0' } })] });
    await turn('listener', true);
    type S = { features: { id: string; on: boolean; workspace: boolean; requires?: string[] }[] };
    const needyNow = async () => ((await json('/api/features')).body as S).features.find((f) => f.id === 'needy')!;
    // On for the workspace, but marks is off: so is it, its routes not there, never opened.
    await turn('needy', true);
    expect(await needyNow()).toMatchObject({ on: false, workspace: true, requires: ['marks'] });
    expect((await api('/api/features/needy/ping')).status).toBe(409);
    expect(opened).toEqual([]);
    // Marks on: it is on too, opened, and the listener hears its contribution.
    await turn('marks', true);
    expect(await needyNow()).toMatchObject({ on: true });
    expect((await json('/api/features/needy/ping')).body).toBe('pong');
    expect(opened).toEqual(['needy']);
    expect(heard.at(-1)).toEqual(['from needy']);
    // Marks off: it goes with it, and the listener hears that it went.
    await turn('marks', false);
    expect(await needyNow()).toMatchObject({ on: false, workspace: true });
    expect(heard.at(-1)).toEqual([]);
  });

  it('is off for a workspace until it is turned on there, which is committed for everyone', async () => {
    const before = (await json('/api/features')).body as { features: { id: string; on: boolean; host: boolean; workspace: boolean; mayChange: boolean }[] };
    expect(before.features.find((f) => f.id === 'marks')).toMatchObject({ on: false, host: true, workspace: false, mayChange: true });
    // Its routes are not there while it is off.
    expect((await api('/api/features/marks/all')).status).toBe(409);

    const r = await turn('marks', true, { label: '*' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: 'marks', on: true, settings: { label: '*' } });
    expect(JSON.parse(file('.kuraa/features.json')!)).toEqual({ marks: { label: '*', on: true } });
    expect(JSON.parse(file('.kuraa/companions.json')!)).toEqual({ suffixes: ['.marks'] });
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/^Turn on Marks \(example\)[\s\S]*Co-authored-by: Alice Ng/);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Its settings changed, and it was told so.
    await turn('marks', true, { label: '+' });
    // A setting called "on" is not one.
    expect((await turn('marks', true, { on: false })).status).toBe(400);
    // Turned off: written so, the companions' suffixes still recorded (their files stay with their documents).
    await turn('marks', false);
    expect(JSON.parse(file('.kuraa/features.json')!)).toEqual({ marks: { label: '+' } });
    expect(JSON.parse(file('.kuraa/companions.json')!)).toEqual({ suffixes: ['.marks'] });
  });

  it('is on by default where it says so, until the workspace turns it off, which is written as off (0087)', async () => {
    await running.close();
    running = await startHost({ dir, timings: FAST, features: [marksFeature, spyFeature(seen)], manifests: [SPY, manifestOf('marks', { may: ['workspace.delete', 'notify'], label: 'Marks (example)', uses: { 'kuraa.commit-line': '1.0' }, provides: { 'marks.notes': '1.0' }, onByDefault: true }), MARKS[1]!] });
    type S = { features: { id: string; on: boolean; workspace: boolean }[] };
    expect(((await json('/api/features')).body as S).features.find((f) => f.id === 'marks')).toMatchObject({ on: true, workspace: true });
    expect(file('.kuraa/features.json')).toBeNull();
    // Off: said so, as the default is on.
    await turn('marks', false);
    expect(JSON.parse(file('.kuraa/features.json')!)).toEqual({ marks: { on: false } });
    expect(((await json('/api/features')).body as S).features.find((f) => f.id === 'marks')).toMatchObject({ on: false, workspace: false });
    // On again: the default, so nothing is said.
    await turn('marks', true);
    expect(JSON.parse(file('.kuraa/features.json')!)).toEqual({});
    expect(((await json('/api/features')).body as S).features.find((f) => f.id === 'marks')).toMatchObject({ on: true });
  });

  it('keeps what .kuraa/features.json said while it is not JSON, and never writes over it then', async () => {
    type S = { features: { id: string; on: boolean }[] };
    const marksOn = async () => ((await json('/api/features')).body as S).features.find((f) => f.id === 'marks')!.on;
    await turn('marks', true);
    expect(await marksOn()).toBe(true);
    // A merge made outside the app leaves its markers in it.
    const broken = '{\n<<<<<<< ours\n  "marks": { "on": true }\n=======\n  "marks": { "on": false }\n>>>>>>> theirs\n}\n';
    writeFileSync(join(dir, '.kuraa/features.json'), broken);
    git(dir, 'commit', '-q', '-am', 'A merge made elsewhere');
    await running.close();
    running = await startHost({ dir, timings: FAST, features: [marksFeature, spyFeature(seen), searchFeature], manifests: [...MARKS, SEARCH, SPY] });
    // Read at start, it is nothing to go on: each feature as it is by default.
    expect(await marksOn()).toBe(false);
    // Turning a feature on or off is refused, saying why, and the file (with everyone's choices in it) is left as it is.
    const r = await turn('search', false);
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toMatch(/features\.json can’t be read/);
    expect(file('.kuraa/features.json')).toBe(broken);
    // Mended: read again, and changeable again.
    writeFileSync(join(dir, '.kuraa/features.json'), '{\n  "marks": {\n    "on": true\n  }\n}\n');
    git(dir, 'commit', '-q', '-am', 'Mended');
    await until(marksOn, 15_000, 'the mended file read');
    expect((await turn('search', false)).status).toBe(200);
  });

  it('says which features the workspace has on that this host lacks (0201)', async () => {
    expect(((await json('/api/features')).body as { missing: string[] }).missing).toEqual([]);
    mkdirSync(join(dir, '.kuraa'), { recursive: true });
    writeFileSync(join(dir, '.kuraa/features.json'), '{\n  "acme.gone": {\n    "on": true\n  },\n  "acme.off": {\n    "on": false\n  },\n  "marks": {\n    "on": true\n  }\n}\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A feature this host lacks');
    await until(async () => ((await json('/api/features')).body as { missing: string[] }).missing.length > 0, 15_000, 'the missing feature');
    expect(((await json('/api/features')).body as { missing: string[] }).missing).toEqual(['acme.gone']);
  });

  it('keeps marks in the room, written beside the document into the same commit, moving as people type', async () => {
    await turn('marks', true);
    const a = await connect('notes.md', ALICE);
    mark(a, 'm1', 'refractometer');
    await until(() => !!file(COMPANION), 10_000, 'the companion');
    let marks = readMarks(file(COMPANION));
    expect(marks).toEqual([{ id: 'm1', start: NOTES.indexOf('refractometer'), end: NOTES.indexOf('refractometer') + 13, quote: 'refractometer', by: ALICE.name, color: ALICE.color }]);
    // Committed, the companion with it, saying what changed.
    await until(() => git(dir, 'log', '-1', '--format=%s').includes('mark'), 10_000, 'the commit');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Field notes: 1 mark added (Alice Ng)');
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n')).toEqual([COMPANION]);

    // Someone types before it: its place moves, its text is the same, and the document and companion are committed together.
    const b = await connect('notes.md', BOB);
    await until(() => Object.keys(b.feature('marks', ME).entries()).length === 1, 5000, 'the mark in the other client');
    b.write(new Transform(b.read()).insert(where(b.read(), 'Mateus'), schema.text('Then ')).doc);
    await until(() => (file('notes.md') ?? '').includes('Then Mateus') && readMarks(file(COMPANION))[0]!.start !== marks[0]!.start, 10_000, 'the mark moved');
    const text = file('notes.md')!;
    marks = readMarks(file(COMPANION));
    expect(text.slice(marks[0]!.start!, marks[0]!.end!)).toBe('refractometer');
    await until(() => git(dir, 'status', '--porcelain') === '', 10_000, 'everything committed');
    expect(git(dir, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['notes.md', COMPANION].sort());

    // Removed: the companion goes when no marks are left.
    a.feature('marks', ME).update({ remove: ['m1'] });
    await until(() => file(COMPANION) === null, 10_000, 'the companion removed');
    await until(() => git(dir, 'status', '--porcelain') === '', 10_000, 'the removal committed');
    // (Credited to Alice where her change came after any commit already under way: commitNow clears contributors added meanwhile.)
    expect(git(dir, 'log', '-1', '--format=%s')).toMatch(/^Field notes: 1 mark removed/);
  });

  it('starts a room from the companion, finding marks again after the document changed outside the app, keeping lost ones', async () => {
    await turn('marks', true);
    mkdirSync(join(dir, 'notes.md.marks'), { recursive: true });
    writeFileSync(join(dir, COMPANION), JSON.stringify({ marks: [
      { id: 'm1', start: NOTES.indexOf('tide'), end: NOTES.indexOf('tide') + 4, quote: 'tide', by: 'X', color: '#000' },
      { id: 'm2', start: 3, end: 9, quote: 'no such words', by: 'X', color: '#000' },
    ] }));
    // The document changed outside the app: the marked words are further on.
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('# Day one', '# Day one\n\nAn added paragraph.'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Outside');
    const a = await connect('notes.md');
    const e = a.feature('marks', ME).entries() as Record<string, { from?: unknown; lost?: boolean }>;
    expect(e.m2).toMatchObject({ lost: true, quote: 'no such words' });
    const from = a.feature('marks', ME).positionOf(e.m1!.from as never)!;
    expect(a.read().textBetween(from, from + 4)).toBe('tide');
    // The next save writes it where it is now, and keeps the lost one.
    mark(a, 'm3', 'Light rain');
    await until(() => readMarks(file(COMPANION)).length === 3, 10_000, 'the companion written');
    const text = file('notes.md')!;
    const marks = Object.fromEntries(readMarks(file(COMPANION)).map((m) => [m.id, m]));
    expect(text.slice(marks.m1!.start!, marks.m1!.end!)).toBe('tide');
    expect(marks.m2).toMatchObject({ start: 3, end: 9, quote: 'no such words' });
  });

  it('seeds rooms already open when it is turned on, and leaves companions alone while it is off', async () => {
    mkdirSync(join(dir, 'notes.md.marks'), { recursive: true });
    writeFileSync(join(dir, COMPANION), JSON.stringify({ marks: [{ id: 'm1', start: null, end: null, quote: 'tide', by: 'X', color: '#000' }] }));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Marks from before');
    const a = await connect('notes.md');
    // Off: nothing in the room, and nothing it does touches the companion.
    expect(a.feature('marks', ME).entries()).toEqual({});
    a.write(new Transform(a.read()).insert(where(a.read(), 'Light'), schema.text('Some ')).doc);
    await until(() => (file('notes.md') ?? '').includes('Some Light'), 10_000, 'the edit written');
    expect(readMarks(file(COMPANION))).toHaveLength(1);
    // On: the open room gets the companion's marks, found again.
    await turn('marks', true);
    await until(() => Object.keys(a.feature('marks', ME).entries()).length === 1, 10_000, 'the room seeded');
    mark(a, 'm2', 'Some Light');
    await until(() => readMarks(file(COMPANION)).length === 2, 10_000, 'both written');
    const m1 = readMarks(file(COMPANION)).find((m) => m.id === 'm1')!;
    expect(file('notes.md')!.slice(m1.start!, m1.end!)).toBe('tide');
  });

  it('moves everyone’s files beside a document with it, deletes them with it, and the file list shows them with it', async () => {
    await turn('marks', true);
    await turn('spy', true);
    // Bo's marks, made on his own computer, here by git.
    mkdirSync(join(dir, 'notes.md.marks'), { recursive: true });
    writeFileSync(join(dir, `notes.md.marks/@${BO}.json`), JSON.stringify({ marks: [{ id: 'b1', start: null, end: null, quote: 'rain', by: 'Bo', color: '#00f' }] }));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Bo’s marks');
    const a = await connect('notes.md');
    mark(a, 'm1', 'tide');
    await until(() => !!file(COMPANION) && git(dir, 'status', '--porcelain') === '', 10_000, 'your file committed');
    // Bo's, from his file (no device of his in the room), are not in the room: only yours are.
    expect(a.feature('marks', ME).people()).toEqual([ME]);
    a.destroy();
    const tree = (await json('/api/tree')).body as { files: { path: string; of?: string }[] };
    expect(tree.files.find((f) => f.path === COMPANION)).toMatchObject({ of: 'notes.md' });
    expect(tree.files.find((f) => f.path === `notes.md.marks/@${BO}.json`)).toMatchObject({ of: 'notes.md' });
    const all = (await json('/api/companions?path=notes.md&suffix=.marks')).body as { companions: { person: string }[] };
    expect(all.companions.map((c) => c.person).sort()).toEqual([ME, BO].sort());

    const r = await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'field/notes.md' }) });
    expect(r.status).toBe(200);
    expect(existsSync(join(dir, 'notes.md.marks'))).toBe(false);
    expect(readMarks(file(`field/notes.md.marks/@${ME}.json`))).toHaveLength(1);
    expect(readMarks(file(`field/notes.md.marks/@${BO}.json`))).toHaveLength(1);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(git(dir, 'show', '--name-status', '--format=', 'HEAD').split('\n').map((l) => l.split('\t')[0])).toEqual(['R100', 'R100', 'R100']);
    await until(() => seen.some((s) => s.event === 'rename'), 5000, 'the rename told');
    expect(seen.find((s) => s.event === 'rename')!.payload).toEqual({ from: 'notes.md', to: 'field/notes.md', folder: false });

    // Deleted: everyone's go with it (1120).
    expect((await api(`/api/files?path=${encodeURIComponent('field/notes.md')}`, { method: 'DELETE' })).status).toBe(200);
    expect(file(`field/notes.md.marks/@${ME}.json`)).toBeNull();
    expect(file(`field/notes.md.marks/@${BO}.json`)).toBeNull();
    expect(git(dir, 'status', '--porcelain')).toBe('');
    const after = (await json('/api/tree')).body as { files: { path: string }[] };
    expect(after.files.filter((f) => f.path.startsWith('field/'))).toEqual([]);
    await until(() => seen.some((s) => s.event === 'delete'), 5000, 'the delete told');
  });

  it('routes to its own, writes only its own files, and never one a room is keeping', async () => {
    await turn('marks', true);
    await turn('spy', true);
    expect((await json('/api/features/spy/hello?who=you')).body).toEqual({ hello: 'you' });
    expect((await api('/api/features/spy/nothing')).status).toBe(404);
    expect((await api('/api/features/nobody/x')).status).toBe(404);

    const a = await connect('notes.md');
    mark(a, 'm1', 'tide');
    await until(() => !!file(COMPANION) && git(dir, 'status', '--porcelain') === '', 10_000, 'the companion committed');
    const all = (await json('/api/features/marks/all')).body as { path: string; marks: unknown[] }[];
    expect(all).toEqual([{ path: 'notes.md', person: ME, marks: [expect.objectContaining({ id: 'm1', quote: 'tide' })] }]);
    // Open in a room: its companion is the room's to write.
    // A typed route (0417 §8): its body as it is, who asked in a header.
    const clear = () => json('/api/features/marks/clear', { method: 'POST', headers: { 'content-type': 'application/json', [ASKED_BY]: encodeURIComponent(JSON.stringify(ALICE)) }, body: JSON.stringify({ path: 'notes.md' }) });
    expect((await clear()).status).toBe(409);
    a.destroy();
    clients.length = 0;
    await running.close();
    await start();
    expect((await clear()).status).toBe(200);
    expect(file(COMPANION)).toBeNull();
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('1 mark removed');
    // Search (a feature of its own, 0124) leaves another feature's companions out.
    mkdirSync(join(dir, 'other.md.marks'), { recursive: true });
    writeFileSync(join(dir, `other.md.marks/@${ME}.json`), '{"marks": []} tide');
    const found = (await json('/api/features/search/search?q=tide')).body as { files: { path: string }[] };
    expect(found.files.map((f) => f.path)).toEqual(['notes.md']);
  });

  it('moves a file it keeps to another it keeps, in one commit, and nothing else', async () => {
    await turn('spy', true);
    const move = (from: string, to: string) => api('/api/features/spy/move', { method: 'POST', body: JSON.stringify({ from, to }), headers: { [ASKED_BY]: encodeURIComponent(JSON.stringify(ALICE)) } }).then((r) => r.status);
    expect(await move('spy.json', '.kuraa/spy.json')).toBe(404);
    writeFileSync(join(dir, 'spy.json'), '{"kept": true}\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Spy');
    // Not its own: a document, or a companion (which moves only with its document).
    expect(await move('notes.md', '.kuraa/spy.json')).toBe(403);
    expect(await move('spy.json', 'elsewhere.json')).toBe(403);
    expect(await move('spy.json', COMPANION)).toBe(403);
    expect(await move('spy.json', '.kuraa/spy.json')).toBe(200);
    expect(file('spy.json')).toBeNull();
    expect(file('.kuraa/spy.json')).toBe('{"kept": true}\n');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Move spy.json to .kuraa/spy.json');
    expect(git(dir, 'show', '--format=', '--name-status', '-M', 'HEAD')).toMatch(/^R100\tspy\.json\t\.kuraa\/spy\.json$/);
    // Something there already: not moved over it.
    writeFileSync(join(dir, 'spy.json'), '{"again": true}\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Spy again');
    expect(await move('spy.json', '.kuraa/spy.json')).toBe(409);
    expect(file('.kuraa/spy.json')).toBe('{"kept": true}\n');
    // Something there that is not text: not moved over either (0189).
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 0xff]);
    writeFileSync(join(dir, '.kuraa/spy.json'), bytes);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Bytes');
    expect(await move('spy.json', '.kuraa/spy.json')).toBe(409);
    expect(readFileSync(join(dir, '.kuraa/spy.json'))).toEqual(bytes);
    // Open in a room: the room's, never moved from under it (0189).
    git(dir, 'rm', '-q', '.kuraa/spy.json');
    git(dir, 'commit', '-q', '-m', 'No bytes');
    await connect('spy.json');
    expect(await move('spy.json', '.kuraa/spy.json')).toBe(409);
    expect(file('spy.json')).toBe('{"again": true}\n');
    expect(file('.kuraa/spy.json')).toBeNull();
  });

  it('writes into your file only what you did: what a sync put in your map is shown, never signed as yours', async () => {
    await turn('marks', true);
    const { room } = (await (await api(`/api/rooms?path=notes.md`)).json()) as { room: string };
    const a = await connect('notes.md');
    mark(a, 'm1', 'tide');
    await until(() => readMarks(file(COMPANION)).length === 1, 10_000, 'your mark written');
    // Another device passes on a sync that puts a mark in your map (one it may not make).
    const relay = running.host.sessionRelay;
    const fake = featureUpdate(relay.state(room)!, 'marks', ME, { fake: { lost: true, start: 0, end: 3, quote: 'not mine', by: 'Mallory', color: '#000' } });
    relay.applyPeerUpdate(room, fake, 'f'.repeat(64), null, { sync: true });
    await until(() => 'fake' in a.feature('marks', ME).entries(), 5000, 'the sync in the room');
    // Your next mark: written with yours, not with what the sync put there.
    mark(a, 'm2', 'Light rain');
    await until(() => readMarks(file(COMPANION)).length === 2, 10_000, 'your second mark written');
    expect(readMarks(file(COMPANION)).map((m) => m.id).sort()).toEqual(['m1', 'm2']);
  });

  it('deletes a file with what everyone kept beside it, others’ in a commit after its own, and puts all of it back on undo (1120)', async () => {
    await turn('marks', true);
    const theirs = `notes.md.marks/@${BO}.json`;
    mkdirSync(join(dir, 'notes.md.marks'), { recursive: true });
    writeFileSync(join(dir, theirs), JSON.stringify({ marks: [] }));
    writeFileSync(join(dir, COMPANION), JSON.stringify({ marks: [] }));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Marks');
    const at = git(dir, 'rev-parse', 'HEAD');
    const changed = (rev: string) => git(dir, 'show', '--format=', '--name-status', rev).split('\n').sort();
    const { undo } = (await (await api('/api/files?path=notes.md', { method: 'DELETE' })).json()) as { undo: string };
    expect(existsSync(join(dir, 'notes.md.marks'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Its own commit first: by then no document is beside the other's file, so any device takes the next.
    expect(changed('HEAD~1')).toEqual(['D\tnotes.md', `D\t${COMPANION}`].sort());
    expect(changed('HEAD')).toEqual([`D\t${theirs}`]);
    expect((await api('/api/files/restore', { method: 'POST', body: JSON.stringify({ undo }) })).status).toBe(200);
    // The other's first, before the document is there again.
    expect(changed('HEAD~1')).toEqual([`A\t${theirs}`]);
    expect(changed('HEAD')).toEqual(['A\tnotes.md', `A\t${COMPANION}`].sort());
    expect(git(dir, 'diff', '--stat', at, 'HEAD')).toBe('');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('undoes a delete where another’s own file has come again since: theirs as it is now stays (1120)', async () => {
    await turn('marks', true);
    const theirs = `notes.md.marks/@${BO}.json`;
    mkdirSync(join(dir, 'notes.md.marks'), { recursive: true });
    writeFileSync(join(dir, theirs), JSON.stringify({ marks: [] }));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Marks');
    const { undo } = (await (await api('/api/files?path=notes.md', { method: 'DELETE' })).json()) as { undo: string };
    const newer = `${JSON.stringify({ marks: [], newer: true })}\n`;
    mkdirSync(join(dir, 'notes.md.marks'), { recursive: true });
    writeFileSync(join(dir, theirs), newer);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Bo’s, come by a sync');
    expect((await api('/api/files/restore', { method: 'POST', body: JSON.stringify({ undo }) })).status).toBe(200);
    expect(file('notes.md')).toBe(NOTES);
    expect(file(theirs)).toBe(newer);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('keeps a document deleted by another device deleted, your own marks on it with it, while you have it open (1120)', async () => {
    await turn('marks', true);
    const { room } = (await (await api('/api/rooms?path=notes.md')).json()) as { room: string };
    const a = await connect('notes.md');
    mark(a, 'm1', 'tide');
    await until(() => readMarks(file(COMPANION)).length === 1, 10_000, 'your mark written');
    await until(() => git(dir, 'status', '--porcelain') === '', 10_000, 'your mark committed');
    // As a sync brings it: both commits at once, the branch and the files moved together.
    git(dir, 'rm', '-q', 'notes.md');
    git(dir, 'commit', '-q', '-m', 'Delete notes.md');
    git(dir, 'rm', '-q', '-r', 'notes.md.marks');
    git(dir, 'commit', '-q', '-m', 'Delete what others kept beside notes.md');
    await until(() => !running.host.sessionRelay.isOpen(room), 10_000, 'its room closed');
    await new Promise((r) => setTimeout(r, 1500));
    expect(existsSync(join(dir, 'notes.md'))).toBe(false);
    expect(existsSync(join(dir, 'notes.md.marks'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('deletes a file with a mark made on it a moment before, not yet written as its delete is asked for (1120)', async () => {
    await turn('marks', true);
    const [a, b] = [await connect('notes.md'), await connect('notes.md')];
    mark(a, 'm1', 'tide');
    await until(() => 'm1' in b.feature('marks', ME).entries(), 5_000, 'your mark in the room');
    expect(file(COMPANION)).toBeNull();
    expect((await api('/api/files?path=notes.md', { method: 'DELETE' })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 1500));
    expect(existsSync(join(dir, 'notes.md'))).toBe(false);
    expect(existsSync(join(dir, 'notes.md.marks'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('a mark written with its document and not committed as the host stopped is committed with it as it next starts, the document opened again at once (1125)', async () => {
    await turn('marks', true);
    await running.close();
    const slow = { ...FAST, idleCommitMs: 60_000, maxCommitMs: 60_000 };
    running = await startHost({ dir, timings: slow, features: [marksFeature], manifests: MARKS });
    const c = await connect('notes.md');
    mark(c, 'm1', 'tide');
    await until(() => file(COMPANION)?.includes('m1') ?? false, 5_000, 'your mark written');
    // Stopped before its commit: killed, as another program holding git has it.
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    for (const x of clients.splice(0)) x.destroy();
    await running.close();
    rmSync(join(dir, '.git', 'index.lock'), { force: true });
    expect(git(dir, 'status', '--porcelain', '-uall')).toContain(COMPANION);
    running = await startHost({ dir, timings: slow, features: [marksFeature], manifests: MARKS });
    await connect('notes.md');
    await until(() => git(dir, 'status', '--porcelain', '-uall') === '', 10_000, 'your mark committed');
    expect(git(dir, 'show', `HEAD:${COMPANION}`)).toContain('m1');
  });

  it('deletes a folder with everyone’s own files in it (1120)', async () => {
    await turn('marks', true);
    mkdirSync(join(dir, 'field/notes.md.marks'), { recursive: true });
    writeFileSync(join(dir, 'field/notes.md'), NOTES);
    writeFileSync(join(dir, `field/notes.md.marks/@${BO}.json`), JSON.stringify({ marks: [] }));
    writeFileSync(join(dir, `field/notes.md.marks/@${ME}.json`), JSON.stringify({ marks: [] }));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A folder');
    expect((await api(`/api/files?path=field`, { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(join(dir, 'field/notes.md'))).toBe(false);
    expect(existsSync(join(dir, `field/notes.md.marks/@${ME}.json`))).toBe(false);
    expect(existsSync(join(dir, 'field'))).toBe(false);
    expect(git(dir, 'ls-files', 'field')).toBe('');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('tells features what happened, after it happened', async () => {
    await turn('spy', true);
    await turn('marks', true);
    const a = await connect('notes.md');
    a.write(new Transform(a.read()).insert(where(a.read(), 'Light'), schema.text('Soft ')).doc);
    // Its own events: a host closed by the test before may still be saying its last.
    const saved = () => seen.find((s) => s.event === 'save' && (s.payload as { text: string }).text.includes('Soft Light'));
    await until(() => !!saved() && seen.some((s) => s.event === 'commit' && (s.payload as { paths: string[] }).paths.includes('notes.md')), 10_000, 'save and commit told');
    expect(seen.some((s) => s.event === 'open' && (s.payload as { path: string }).path === 'notes.md')).toBe(true);
    expect(saved()!.payload).toMatchObject({ path: 'notes.md' });
  });

  it('merges by its file types, whether it is on or off, as every device must', async () => {
    const ws = (await json('/api/workspace')).body as { types: { id: string }[] };
    expect(ws.types.map((t) => t.id)).toContain('marks');
    const host = running as unknown as { host: { mergeSignature: string } };
    expect(host.host?.mergeSignature ?? '').toContain('marks@1');
  });
});

describe('what a feature keeps on this device (0125, 0417 §4: kept)', () => {
  it('keeps a file by name, as JSON or text, its own apart from others’, removed, and refuses a name that is not one', async () => {
    const git = mkdtempSync(join(tmpdir(), 'kuraa-store-'));
    try {
      const mine = (name: string) => keptInWorkspace('words', async () => git, name);
      const theirs = (name: string) => keptInWorkspace('other', async () => git, name);
      expect(await mine('commits').json()).toBeNull();
      await mine('commits').setJson({ version: 1, n: [1, 2] });
      expect(await mine('commits').json()).toEqual({ version: 1, n: [1, 2] });
      expect(await theirs('commits').json()).toBeNull();
      expect(existsSync(join(git, 'kuraa/work/features/words/commits.json'))).toBe(true);
      await mine('days/today').write('not JSON');
      expect(await mine('days/today').read()).toBe('not JSON');
      expect(await mine('days/today').json()).toBeNull();
      await mine('commits').remove();
      expect(await mine('commits').json()).toBeNull();
      for (const bad of ['../x', 'A', '', 'a//b', '.hidden', '_format']) expect(() => mine(bad)).toThrow(/not a name/);
    } finally {
      rmSync(git, { recursive: true, force: true });
    }
  });
});

// The contract's shape as a zod schema (0162): each way a feature can be wrong, in the words it is refused with.
describe('the feature contract, checked', () => {
  const room = marksFeature.room!;
  const wrong: [string, unknown, string][] = [
    ['not an object', 'marks', 'a feature is not a Kuraa feature: it should be made with defineHost().'],
    ['an id with capitals', { ...marksFeature, id: 'Marks' }, `the feature "Marks" needs an id of lower-case letters, digits and dashes, starting with a letter (from elsewhere: its publisher's, a dot, and its own, as acme.wordcloud).`],
    ['no id', { ...marksFeature, id: undefined }, `a feature needs an id of lower-case letters, digits and dashes, starting with a letter (from elsewhere: its publisher's, a dot, and its own, as acme.wordcloud).`],
    ['a name with a folder', { ...marksFeature, names: ['a/b'] }, 'the feature "marks": the names of files it writes are plain file names (no folders, not @ files).'],
    ['an @ name', { ...marksFeature, names: ['@x'] }, 'the feature "marks": the names of files it writes are plain file names (no folders, not @ files).'],
    ['the name ..', { ...marksFeature, names: ['..'] }, 'the feature "marks": the names of files it writes are plain file names (no folders, not @ files).'],
    ['a format that is not a whole number', { ...marksFeature, format: 1.5 }, 'the feature "marks": the format of what it keeps (format) is a whole number from 1.'],
    ['a suffix with no dot', { ...marksFeature, companions: ['marks'] }, 'the feature "marks": "marks" is not a companion suffix (a dot, then letters, digits, dots and dashes).'],
    ['a room in no companion', { ...marksFeature, room: { ...room, companion: '.other' } }, 'the feature "marks": its room is kept in ".other", which is not one of its companions.'],
    ['a room with no extension', { ...marksFeature, room: { ...room, extension: 'json' } }, 'the feature "marks": its room\'s files need an extension (".json").'],
    ['a room with no write()', { ...marksFeature, room: { ...room, write: 'yes' } }, 'the feature "marks": its room needs seed() and write().'],
  ];
  it.each(wrong)('%s', (_why, feature, message) => {
    expect(() => checkFeatures([feature])).toThrow(message);
  });

  it('takes features that keep to it, as they are', () => {
    const checked = checkFeatures([marksFeature, markLengthsFeature, searchFeature]);
    expect(checked[0]).toBe(marksFeature);
    expect(checked.map((f) => f.id)).toEqual(['marks', 'mark-lengths', 'search']);
    expect(() => checkFeatures([marksFeature, { ...markLengthsFeature, companions: marksFeature.companions }])).toThrow(/the companion suffix ".*" is the feature "marks"'s already/);
  });
});
