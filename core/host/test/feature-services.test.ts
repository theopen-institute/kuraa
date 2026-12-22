// What the feature contract gained for moving references and devices into their features (0196, step 10, part 1):
// services a feature says it uses (the core's, and those another feature's workspace part provides, while it is on,
// 0417 §4); changing any
// file the person may (`ctx.edit`, declared), through its room where it is open; and a route answering with a file,
// sent so that it runs nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { BYTES, defineRoute, ASKED_BY } from '@kuraa-writer/feature-kit';
import { defineHost, route, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { startHost, type RunningHost } from './kuraa-host.js';
import { partLimits } from '../src/part-lifetime.js';
import { manifestOf } from './manifest-of.js';

const ADA = { name: 'Ada', email: 'ada@example.org', color: '#123456' };

const GREET = defineRoute({ method: 'GET', path: 'greet', query: z.object({ name: z.string().default('') }), reply: z.string().nullable() });
const CITE = defineRoute({ method: 'POST', path: 'cite', body: z.object({ path: z.string(), line: z.string() }), reply: z.object({ changed: z.boolean() }) });
const PICTURE = defineRoute({ method: 'GET', path: 'picture', reply: BYTES });
const STREAM = defineRoute({ method: 'GET', path: 'stream', reply: BYTES });
const ODD_TYPE = defineRoute({ method: 'GET', path: 'odd-type', reply: BYTES });
const WHICH = defineRoute({ method: 'GET', path: 'which', reply: z.object({ part: z.string() }) });

/** A greeting service, as a feature provides one. */
interface Greeter {
  greet(name: string): string;
}

let ctxOf: Record<string, WorkspaceContext> = {};
const provider = defineHost({
  id: 'greeter',
  workspace: (ctx) => {
    ctxOf.greeter = ctx;
    // Made for the workspace, as the part is; and one under another's id, left out.
    return { services: { 'greeter.hello': { greet: (name: string) => `Hello, ${name}` } satisfies Greeter, 'other.thing': {} } };
  },
});
const user = defineHost({
  id: 'caller',
  workspace: (ctx) => {
    ctxOf.caller = ctx;
    return {
      routes: [
        route(GREET, ({ query }) => ctx.service<Greeter>('greeter.hello')?.greet(query.name) ?? null),
        route(CITE, async ({ body: b, person }) => ({ changed: await ctx.edit(b.path, (text) => `${text ?? '[]\n'}${b.line}\n`, { message: `Add to ${b.path}`, by: person }) })),
        route(PICTURE, () => ({ data: new TextEncoder().encode('<svg onload="alert(1)"/>'), type: 'image/svg+xml', name: 'p\u0000ic/ture.svg', size: 24 })),
        route(STREAM, () => ({
          type: 'text/plain',
          data: (async function* () {
            yield new TextEncoder().encode('one ');
            yield new TextEncoder().encode('two');
          })(),
        })),
        route(ODD_TYPE, () => ({ data: new Uint8Array([1, 2]), type: 'text/html\r\nx-evil: 1' })),
      ],
    };
  },
});
const adder = defineHost({
  id: 'adder',
  workspace: (ctx) => {
    ctxOf.adder = ctx;
    return {};
  },
});
const unsaid = defineHost({
  id: 'unsaid',
  workspace: (ctx) => {
    ctxOf.unsaid = ctx;
    return {};
  },
});

describe('services, edits and files, for features (0196, step 10)', () => {
  let dir: string;
  let running: RunningHost;
  let logged: string[];
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const api = (path: string, init: RequestInit = {}) => fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const feature = (path: string, body?: unknown) =>
    body === undefined
      ? api(`/api/features/caller/${path}`)
      : fetch(`${running.url}/api/features/caller/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', [ASKED_BY]: encodeURIComponent(JSON.stringify(ADA)) } });

  beforeEach(async () => {
    ctxOf = {};
    logged = [];
    dir = mkdtempSync(join(tmpdir(), 'kuraa-feature-services-'));
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'refs.json'), '[]\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    const on = { onByDefault: true };
    running = await startHost({ dir, features: [provider, user, adder, unsaid], manifests: [manifestOf('greeter', { provides: { 'greeter.hello': '1.0' }, ...on }), manifestOf('caller', { uses: { 'greeter.hello': '1.0', 'acme.nobody': '1.0', 'core.thing': '1.0' }, may: ['workspace.edit'], ...on }), manifestOf('adder', { may: ['workspace.create'], ...on }), manifestOf('unsaid', on)], run: { engines: [], components: [] }, log: (m) => void logged.push(m) });
    running.host.coreServices.set('core.thing', () => ({ core: true }));
  });
  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('are given only where a feature says it uses them: a feature’s while it is on, the core’s, none for no one', async () => {
    expect(await (await feature('greet?name=Ada')).json()).toBe('Hello, Ada');
    expect(ctxOf.caller!.service('core.thing')).toEqual({ core: true });
    expect(ctxOf.caller!.service('acme.nobody')).toBeNull();
    expect(() => ctxOf.unsaid!.service('greeter.hello')).toThrow(/uses the service greeter\.hello without its manifest saying so/);
    expect(logged).toContainEqual(expect.stringMatching(/^greeter: the services it provides are objects, each by a name under its own id \(greeter\.…\); not other\.thing/));
    // Off, the feature providing it provides nothing.
    await api('/api/features/greeter', { method: 'PATCH', body: JSON.stringify({ on: false, by: ADA }) });
    expect(await (await feature('greet?name=Ada')).json()).toBeNull();
  });

  it('of the core’s, as a part is given them, are its own: what it listens to stopped as it closes, and none asked for after (1000 K5)', async () => {
    const told = new Set<() => void>();
    running.host.coreServices.set('core.thing', () => ({
      on: (fn: () => void) => {
        told.add(fn);
        return () => void told.delete(fn);
      },
    }));
    const caller = ctxOf.caller!;
    caller.service<{ on(fn: () => void): () => void }>('core.thing')!.on(() => undefined);
    expect(told.size).toBe(1);
    await api('/api/features/caller', { method: 'PATCH', body: JSON.stringify({ on: false, by: ADA }) });
    await vi.waitFor(() => expect(told.size).toBe(0));
    expect(() => caller.service('core.thing')).toThrow(/closed: no more work is taken/);
  });

  it('change any file the person may, declared, committed and credited; made where it is not there', async () => {
    expect(await (await feature('cite', { path: 'refs.json', line: 'one' })).json()).toEqual({ changed: true });
    expect(readFileSync(join(dir, 'refs.json'), 'utf8')).toBe('[]\none\n');
    expect(git('log', '-1', '--format=%s%n%b')).toMatch(/^Add to refs\.json\n[\s\S]*Co-authored-by: Ada <ada@example\.org>/);
    expect(await (await feature('cite', { path: 'new/more.json', line: 'two' })).json()).toEqual({ changed: true });
    expect(readFileSync(join(dir, 'new/more.json'), 'utf8')).toBe('[]\ntwo\n');
    expect(git('log', '-1', '--format=%s')).toBe('Add to new/more.json');
    // Not .git, and not without saying so.
    expect((await feature('cite', { path: '.git/config', line: 'x' })).status).toBe(403);
    // Nor the core's own files, however named (0613 L2): its components, run.json, a folder's order; nor out of the
    // workspace. The workspace's bibliography is what it is there for.
    for (const path of ['.kuraa/features.json', 'notes/../.kuraa/run.json', '.KURAA/Features.json', '.kuraa-order', 'notes/.kuraa-order', '.GIT/config']) {
      expect((await feature('cite', { path, line: 'x' })).status, path).toBe(403);
    }
    expect((await feature('cite', { path: '../outside.json', line: 'x' })).status).toBe(400);
    expect(await (await feature('cite', { path: '.kuraa/references.json', line: 'one' })).json()).toEqual({ changed: true });
    await expect(ctxOf.unsaid!.edit('refs.json', () => 'x', { message: 'x' })).rejects.toThrow(/"may": \["workspace\.edit"\]/);
  });

  it('add new files where they may, never the core’s own (1000 K4): what runs, what is on, however named', async () => {
    const add = (path: string) => ctxOf.adder!.create([{ path, text: '{"access":{"network":true,"workspace":"write"}}\n' }], { message: `Add ${path}`, by: ADA });
    for (const path of ['.kuraa/run.json', '.kuraa/features.json', 'notes/../.kuraa/run.json', '.KURAA/Run.json', '.kuraa/companions.json', '.kuraa/format.json', '.kuraa/workspace.json', '.kuraa/references.json']) {
      expect(() => add(path), path).toThrow(/adder may not add/);
    }
    // Nothing of them made, nor committed.
    expect(git('status', '--porcelain')).toBe('');
    expect(git('ls-files', '.kuraa/run.json', '.kuraa/features.json', '.kuraa/references.json')).toBe('');
    // What it is there to add, a folder's order and a file of its own under .kuraa/ among them.
    expect((await add('notes/new.json')).created).toEqual(['notes/new.json']);
    expect((await add('notes/.kuraa-order')).created).toEqual(['notes/.kuraa-order']);
    expect((await add('.kuraa/styles/plain.css')).created).toEqual(['.kuraa/styles/plain.css']);
    // And a part that may not add, refused for that first.
    expect(() => ctxOf.unsaid!.create([{ path: 'x.json', text: '' }], { message: 'x' })).toThrow(/"may": \["workspace\.create"\]/);
  });

  it('answer with a file that, opened alone, runs nothing, its type as it says or bytes', async () => {
    const picture = await feature('picture');
    expect(picture.headers.get('content-type')).toBe('image/svg+xml');
    expect(picture.headers.get('content-security-policy')).toMatch(/^sandbox; default-src 'none'/);
    expect(picture.headers.get('x-content-type-options')).toBe('nosniff');
    expect(picture.headers.get('content-disposition')).toBe('inline; filename=picture.svg');
    expect(await picture.text()).toBe('<svg onload="alert(1)"/>');
    expect(await (await feature('stream')).text()).toBe('one two');
    const odd = await feature('odd-type');
    expect(odd.headers.get('content-type')).toBe('application/octet-stream');
    expect(odd.headers.get('x-evil')).toBeNull();
  });
});

describe('the core’s services, as a feature opens', () => {
  it('are there already: one that starts work as it opens (keeping links in step) has them then', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-feature-services-open-'));
    const seen: Record<string, boolean> = {};
    const early = defineHost({
      id: 'early',
      workspace: (ctx) => {
        for (const name of ['document-types', 'rendered', 'linked-documents']) seen[name] = ctx.service(name) !== null;
        return {};
      },
    });
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      const host = await startHost({ dir, managePerson: true, features: [early], manifests: [manifestOf('early', { uses: { 'kuraa.document-types': '1.0', 'kuraa.rendered': '1.0', 'kuraa.linked-documents': '1.0' }, onByDefault: true })], run: { engines: [], components: [] } });
      await host.close();
      expect(seen).toEqual({ 'document-types': true, rendered: true, 'linked-documents': true });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a feature’s definition', () => {
  it('is refused a migrate with no format', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-feature-services-bad-'));
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      const bad = (f: object) => startHost({ dir, features: [defineHost({ id: 'bad', ...f })], run: { engines: [], components: [] } });
      await expect(bad({ migrate: () => undefined })).rejects.toThrow(/migrates what it kept \(migrate\) but says no format/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a feature’s part for the person (0298, step 1)', () => {
  afterEach(() => {
    partLimits.closeMs = 10_000;
  });

  it('starts once for the hosts that manage their person, answers on each whether or not the workspace has it on, and moves to another as its host closes', async () => {
    const dirs = [0, 1, 2].map((i) => mkdtempSync(join(tmpdir(), `kuraa-person-part-${i}-`)));
    const started: string[] = [];
    let closed = 0;
    const theirs = defineHost({
      id: 'theirs',
      person: () => {
        const n = String(started.length + 1);
        started.push(n);
        return {
          routes: [route(WHICH, () => ({ part: n }))],
          close: () => void closed++,
        };
      },
    });
    const hosts: RunningHost[] = [];
    try {
      for (const d of dirs) execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: d });
      // Two of the person's own, and one that is not theirs (a host open to others: no part, no route).
      hosts.push(await startHost({ dir: dirs[0]!, managePerson: true, features: [theirs], manifests: [manifestOf('theirs', { requires: { 'kuraa.host.person': '1.0' }, uses: { 'kuraa.document-types': '1.0' } })], run: { engines: [], components: [] } }));
      hosts.push(await startHost({ dir: dirs[1]!, managePerson: true, features: [theirs], manifests: [manifestOf('theirs', { requires: { 'kuraa.host.person': '1.0' }, uses: { 'kuraa.document-types': '1.0' } })], run: { engines: [], components: [] } }));
      hosts.push(await startHost({ dir: dirs[2]!, features: [theirs], manifests: [manifestOf('theirs', { requires: { 'kuraa.host.person': '1.0' }, uses: { 'kuraa.document-types': '1.0' } })], run: { engines: [], components: [] } }));
      const which = async (h: RunningHost) => {
        const r = await fetch(`${h.url}/api/features/theirs/which`, { headers: { authorization: `Bearer ${h.token}` } });
        return r.ok ? ((await r.json()) as { part: string }).part : r.status;
      };
      // Off by default in each workspace: the part is theirs all the same, started once.
      expect(started).toEqual(['1']);
      expect(await which(hosts[0]!)).toBe('1');
      expect(await which(hosts[1]!)).toBe('1');
      // Not the person's host: asked of the workspace's feature, which is off there.
      expect(await which(hosts[2]!)).toBe(409);
      // Its host closes while the other runs: started again through that one.
      await hosts.shift()!.close();
      expect(closed).toBe(1);
      expect(started).toEqual(['1', '2']);
      expect(await which(hosts[0]!)).toBe('2');
      // The last of the person's closes: closed, and not started again.
      await hosts.shift()!.close();
      expect(closed).toBe(2);
      expect(started).toEqual(['1', '2']);
    } finally {
      for (const h of hosts) await h.close();
      for (const d of dirs) rmSync(d, { recursive: true, force: true });
    }
  });

  it('reads its feature’s settings for the person, and is told as they change, not as another’s do (0205 part 4)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-person-part-settings-'));
    let yours: { features: Record<string, unknown> } = { features: { mine: { colour: 'red' } } };
    const heard: unknown[] = [];
    const mine = defineHost({
      id: 'mine',
      person: (ctx) => {
        heard.push(ctx.settings());
        ctx.onSettings((s) => void heard.push(s));
        return {};
      },
    });
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      const running = await startHost({ dir, managePerson: true, features: [mine], manifests: [manifestOf('mine', { requires: { 'kuraa.host.person': '1.0' } })], run: { engines: [], components: [] }, yourSettings: async () => yours });
      try {
        expect(heard).toEqual([{ colour: 'red' }]);
        yours = { features: { mine: { colour: 'blue' }, other: { x: 1 } } };
        running.host.yourSettingsChanged?.();
        await expect.poll(() => heard.length).toBe(2);
        expect(heard[1]).toEqual({ colour: 'blue' });
        // Another feature's changed: this one is not told.
        yours = { features: { mine: { colour: 'blue' }, other: { x: 2 } } };
        running.host.yourSettingsChanged?.();
        // Then its own taken away: none.
        yours = { features: {} };
        running.host.yourSettingsChanged?.();
        await expect.poll(() => heard.length).toBe(3);
        expect(heard[2]).toEqual({});
      } finally {
        await running.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is refused a service it does not say it uses', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-person-part-uses-'));
    let refused: string | null = null;
    const sly = defineHost({
      id: 'sly',
      person: (ctx) => {
        try {
          ctx.service('references');
        } catch (e) {
          refused = (e as Error).message;
        }
        return {};
      },
    });
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      const host = await startHost({ dir, managePerson: true, features: [sly], manifests: [manifestOf('sly', { requires: { 'kuraa.host.person': '1.0' } })], run: { engines: [], components: [] } });
      await host.close();
      expect(refused).toMatch(/uses the service references without its manifest saying so/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('written async is taken once it comes, said so, and closed with the others, as a workspace part is (1000 A8)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-person-part-later-'));
    let closed = 0;
    const later = defineHost({
      id: 'later',
      person: (async () => ({ routes: [route(WHICH, () => ({ part: 'later' }))], close: () => void closed++ })) as unknown as NonNullable<Parameters<typeof defineHost>[0]['person']>,
    });
    const logs: string[] = [];
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      const running = await startHost({ dir, managePerson: true, features: [later], manifests: [manifestOf('later', { requires: { 'kuraa.host.person': '1.0' } })], run: { engines: [], components: [] }, log: (m) => void logs.push(m) });
      const r = await fetch(`${running.url}/api/features/later/which`, { headers: { authorization: `Bearer ${running.token}` } });
      expect(await r.json()).toEqual({ part: 'later' });
      expect(logs.join('\n')).toMatch(/later: person\(\) answered later \(a promise\)/);
      await running.close();
      expect(closed).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('that never finishes closing, or hearing of its settings, holds neither the host’s closing nor its turn: the rooms are saved (1000 A8)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-person-part-stuck-'));
    partLimits.closeMs = 200;
    let yours: { features: Record<string, unknown> } = { features: { stuck: { n: 1 } } };
    const stuck = defineHost({
      id: 'stuck',
      person: (ctx) => {
        ctx.onSettings(() => new Promise<void>(() => undefined));
        return { close: () => new Promise<void>(() => undefined) };
      },
    });
    const logs: string[] = [];
    let client: HeadlessClient | null = null;
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
      execFileSync('git', ['config', 'user.name', 'T'], { cwd: dir });
      execFileSync('git', ['config', 'user.email', 't@example.org'], { cwd: dir });
      writeFileSync(join(dir, 'notes.md'), '# Notes\n\nLight rain.\n');
      execFileSync('git', ['add', '-A'], { cwd: dir });
      execFileSync('git', ['commit', '-q', '-m', 'Initial'], { cwd: dir });
      // Written only as the host closes: nothing saves it before.
      const timings = { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 120_000 };
      const running = await startHost({ dir, managePerson: true, timings, features: [stuck], manifests: [manifestOf('stuck', { requires: { 'kuraa.host.person': '1.0' } })], run: { engines: [], components: [] }, yourSettings: async () => yours, log: (m) => void logs.push(m) });
      const api = (path: string) => fetch(running.url + path, { headers: { authorization: `Bearer ${running.token}` } });
      const { room } = (await (await api(`/api/rooms?path=notes.md`)).json()) as { room: string };
      client = connectHeadless({ url: `${running.url.replace(/^http/, 'ws')}/collab`, room, token: running.token, user: ADA, schema: pandocMarkdown.schema });
      await client.ready;
      const c = client;
      let at = -1;
      c.read().descendants((node, pos) => {
        if (at < 0 && node.isTextblock && node.textContent.includes('Light rain')) at = pos + 1;
        return at < 0;
      });
      c.write(new Transform(c.read()).insert(at, pandocMarkdown.schema.text('No more than ')).doc);
      await vi.waitFor(async () => expect(await running.host.liveTextOf('notes.md')).toContain('No more than Light rain'), { timeout: 5000 });
      expect(readFileSync(join(dir, 'notes.md'), 'utf8')).not.toContain('No more than');
      // Told of its settings, it never finishes: the turn goes on all the same.
      yours = { features: { stuck: { n: 2 } } };
      running.host.yourSettingsChanged?.();
      await vi.waitFor(() => expect(logs.join('\n')).toMatch(/stuck: told of its settings for you: still going after 0\.2s/), { timeout: 5000 });
      await running.close();
      expect(logs.join('\n')).toMatch(/stuck: its part for you did not close cleanly: still closing after 0\.2s/);
      expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toContain('No more than Light rain');
    } finally {
      client?.destroy();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
