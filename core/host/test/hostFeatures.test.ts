// How the host runs features (0189), on a port of its own with no host behind it:
// in the order they are listed, an `open()` that answers later or fails, a name
// that would reach another's files, what each is told, closing, and refreshing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineRoute, SPEND, type Budget } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import { callRoute, COMPILE_FOLDER, contribute, defineHost, FOLDER_TEXT, NEW_DOCUMENT, route, type WorkspaceContext, type HostFeature } from '@kuraa-writer/host-kit';

const PING = defineRoute({ method: 'GET', path: 'ping', reply: { '~standard': { version: 1, vendor: 'test', validate: (value: unknown) => ({ value: value as string }) } } });
import { manifestOf } from './manifest-of.js';
import { HostFeatures, type FeaturePort } from '../src/features.js';
import { partLimits } from '../src/part-lifetime.js';
import { readPlainBytes } from '../src/feature-disk.js';
import type { Turn } from '../src/base/serial.js';

const ME = 'a'.repeat(64);
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  partLimits.closeMs = 10_000;
});

function setUp(features: HostFeature[], given: readonly unknown[] = []) {
  // Each on by default, as a manifest says (0417 §4): the test's, or one made for it.
  const named = new Set(given.flatMap((m) => (m as { brings: { features: string[] } }).brings.features));
  const manifests = [...given, ...features.filter((f) => !named.has(f.id)).map((f) => manifestOf(f.id, { onByDefault: true }))];
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-host-features-'));
  dirs.push(dir);
  mkdirSync(join(dir, '.kuraa'));
  const logs: string[] = [];
  const commits: string[] = [];
  /** What parts added (ctx.create), by path. */
  const created: string[] = [];
  /** Who listens to the budget (ctx.onBudget). */
  const budgetTold = new Set<(b: Budget) => void>();
  const port = {
    log: (m: string) => void logs.push(m),
    serial: <T>(fn: (turn: Turn) => Promise<T>) => fn({} as Turn),
    requireWritable: async () => undefined,
    ensureFormat: async () => undefined,
    resolvePath: (p: string) => join(dir, p),
    readPlainPath: (p: string, maxBytes?: number) => readPlainBytes(join(dir, p), maxBytes),
    writeAtomic: async (abs: string, text: string) => writeFileSync(abs, text),
    commitPaths: async (_turn: Turn, _paths: string[], message: string) => {
      commits.push(message);
      return null;
    },
    commitIntoSpace: async () => null,
    spaceOf: () => null,
    spaceForNewFile: async () => null,
    canWrite: async () => true,
    list: async () => [],
    typeFor: () => undefined,
    liveText: async () => undefined,
    history: {} as FeaturePort['history'],
    edited: async () => [],
    gitDir: async () => join(dir, '.git'),
    tell: () => undefined,
    roomOpen: () => false,
    person: async () => ME,
    convert: async () => ({ ok: false as const, message: 'no' }),
    create: async (files: { path: string }[]) => {
      created.push(...files.map((x) => x.path));
      return { created: files.map((x) => x.path), skipped: [] };
    },
    setHeader: async () => undefined,
    onBudget: (fn: (b: Budget) => void) => {
      budgetTold.add(fn);
      return () => void budgetTold.delete(fn);
    },
  } as unknown as FeaturePort;
  const host = new HostFeatures(port, features, manifests);
  /** What .kuraa/features.json says, then read again. */
  const say = async (entries: object) => {
    writeFileSync(join(dir, '.kuraa/features.json'), JSON.stringify(entries));
    await host.refresh();
  };
  /** What .kuraa/features.json says now. */
  const kept = () => JSON.parse(readFileSync(join(dir, '.kuraa/features.json'), 'utf8')) as Record<string, unknown>;
  return { dir, host, logs, say, commits, kept, created, budgetTold };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('the workspace’s slots (0417 §7)', () => {
  const ADA = { name: 'Ada', email: 'ada@example.org', color: '#000' };
  const giving = (id: string) => defineHost({ id, workspace: () => ({ contributes: [contribute(NEW_DOCUMENT, { fields: () => ({ [id]: true }) }), contribute(COMPILE_FOLDER, { compile: async () => id })] }) });
  const uses = { 'kuraa.new-document': '1.0', 'kuraa.compile-folder': '1.0' };
  const two = () => setUp([giving('kuraa'), giving('acme')], [manifestOf('kuraa', { uses, onByDefault: true, label: 'Kuraa' }), manifestOf('acme', { uses, onByDefault: true, label: 'Acme' })]);

  it('take the feature the workspace chose, else the first in use (Kuraa’s own, listed first); what asks all asks all', async () => {
    const { host, say } = two();
    await say({});
    expect(await host.compileFolder('', null, 'html')).toBe('kuraa');
    await say({ $slots: { compileFolder: 'acme' } });
    expect(await host.compileFolder('', null, 'html')).toBe('acme');
    expect(host.slotChoices()).toEqual({ compileFolder: 'acme' });
    // A new document's fields are asked of every feature in use, as before: not a slot.
    expect(host.newDocumentFields('new.md', '')).toEqual({ kuraa: true, acme: true });
    // The one chosen not in use: Kuraa's own.
    await say({ acme: { on: false }, $slots: { compileFolder: 'acme' } });
    expect(await host.compileFolder('', null, 'html')).toBe('kuraa');
    // One that is no slot, or names no feature, is passed over.
    await say({ $slots: { compileFolder: 7, nowhere: 'acme' } });
    expect(host.slotChoices()).toEqual({});
    expect(await host.compileFolder('', null, 'html')).toBe('kuraa');
  });

  it('are chosen for the workspace beside its features’ entries, committed, and kept as features are switched', async () => {
    const { host, say, commits, kept } = two();
    await say({ acme: { note: 'x' } });
    expect(await host.setSlot('compileFolder', 'acme', ADA)).toEqual({ compileFolder: 'acme' });
    expect(kept()).toEqual({ $slots: { compileFolder: 'acme' }, acme: { note: 'x' } });
    expect(commits).toEqual(['Choose Acme for compiling folders']);
    expect(await host.compileFolder('', null, 'html')).toBe('acme');
    // A feature switched writes its entry, and leaves the slots as they were.
    await host.setWorkspace('kuraa', { on: false }, ADA);
    expect(kept()).toEqual({ $slots: { compileFolder: 'acme' }, acme: { note: 'x' }, kuraa: { on: false } });
    // Kuraa's own again: nothing kept of it.
    await host.setWorkspace('kuraa', { on: true }, ADA);
    expect(await host.setSlot('compileFolder', null, ADA)).toEqual({});
    expect(kept()).toEqual({ acme: { note: 'x' } });
    expect(commits.at(-1)).toBe('Choose Kuraa’s own for compiling folders');
    await expect(host.setSlot('navigation', 'acme', ADA)).rejects.toThrow(/not one of a workspace's slots/);
    await expect(host.setSlot('search', '../x', ADA)).rejects.toThrow(/not a feature's id/);
  });

  it('a folder’s text: one choice for both halves, so the host asks the one the page does (1000 K10)', async () => {
    // "page" fills the page's half only (its manifest names shell.folder-text), listed first; "both" fills the host's
    // too. The page uses the first of those naming either half: so does the host, and "page" says no host half.
    const page = defineHost({ id: 'page', workspace: () => ({}) });
    const both = defineHost({ id: 'both', workspace: () => ({ contributes: [contribute(FOLDER_TEXT, { of: (_f, names) => (names.includes('index.md') ? 'index.md' : null) })] }) });
    const { host, say } = setUp([page, both], [
      manifestOf('page', { requires: { 'shell.folder-text': '1.0' }, onByDefault: true }),
      manifestOf('both', { requires: { 'shell.folder-text': '1.0' }, uses: { 'kuraa.folder-text': '1.0' }, onByDefault: true }),
    ]);
    await say({});
    expect(host.folderText('ch', ['a.md', 'index.md'])).toBeNull();
    await say({ $slots: { folderText: 'both' } });
    expect(host.folderText('ch', ['a.md', 'index.md'])).toBe('index.md');
    // The page's own off: the first naming either half, "both".
    await say({ page: { on: false } });
    expect(host.folderText('ch', ['a.md', 'index.md'])).toBe('index.md');
  });
});

describe('a feature’s settings, by its schema (0417 §8)', () => {
  const Shaped = z.object({ words: z.number().int().positive().default(500), note: z.string().optional() });
  const shapedFeature = (heard: unknown[]) => defineHost({
    id: 'shaped',
    settings: Shaped,
    workspace: (ctx) => {
      heard.push(ctx.settings());
      ctx.onSettings((s) => void heard.push(s));
      return {};
    },
  });

  it('refuses a save that does not match, saying why; its parts get them parsed, defaults filled in', async () => {
    const heard: unknown[] = [];
    const { host, say, logs, kept } = setUp([shapedFeature(heard)], [manifestOf('shaped', { onByDefault: true, label: 'Shaped' })]);
    await say({});
    expect(heard).toEqual([{ words: 500 }]);
    await expect(host.setWorkspace('shaped', { settings: { words: -3 } }, null)).rejects.toThrow(/These are not settings Shaped takes \(words: .+\)/);
    expect(kept()).toEqual({});
    await host.setWorkspace('shaped', { settings: { words: 800, note: 'draft' } }, null);
    expect(kept()).toEqual({ shaped: { words: 800, note: 'draft' } });
    await vi.waitFor(() => expect(heard).toHaveLength(2), { timeout: 5000, interval: 10 });
    expect(heard[1]).toEqual({ words: 800, note: 'draft' });
    expect(host.settings('shaped')).toEqual({ words: 800, note: 'draft' });
    // Kept as the workspace says them (a hand edit, another device's older Kuraa) and not matching: said once, and its
    // parts get the defaults rather than what does not match.
    await say({ shaped: { words: 'many' } });
    await say({ shaped: { words: 'many' } });
    expect(host.settings('shaped')).toEqual({ words: 500 });
    expect(logs.filter((l) => /the settings of Shaped are not as it says \(words: /.test(l))).toHaveLength(1);
  });
});

describe('the host’s features', () => {
  it('ask the features in use in the order they are listed, however they were turned off and on', async () => {
    // The core's own points (0417 §5), each contributed by a session, its manifest naming them.
    const giving = (id: string) => defineHost({ id, workspace: () => ({ contributes: [contribute(NEW_DOCUMENT, { fields: () => ({ 'document-id': id }) }), contribute(COMPILE_FOLDER, { compile: async () => id })] }) });
    const uses = { 'kuraa.new-document': '1.0', 'kuraa.compile-folder': '1.0' };
    const { host, say } = setUp([giving('first'), giving('second')], [manifestOf('first', { uses, onByDefault: true }), manifestOf('second', { uses, onByDefault: true })]);
    await say({});
    // Off and on again: opened after the other, and still asked first.
    await say({ first: { on: false } });
    await say({});
    expect(host.newDocumentFields('new.md', '')).toEqual({ 'document-id': 'first' });
    expect(await host.compileFolder('', null, 'html')).toBe('first');
  });

  it('take the part a workspace() written async gives, once it comes, and close it', async () => {
    let closed = 0;
    const later = defineHost({
      id: 'later',
      workspace: (async () => ({ routes: [route(PING, () => 'pong')], close: () => void closed++ })) as unknown as HostFeature['workspace'],
    });
    const { host, logs, say } = setUp([later]);
    await say({});
    await tick();
    const { route: found } = await host.findRoute('later', 'GET', 'ping');
    expect(await callRoute([found], PING)).toBe('pong');
    expect(logs.join('\n')).toMatch(/workspace\(\) answered later/);
    await host.close();
    expect(closed).toBe(1);
  });

  it('tell a feature that could not open nothing it listened to before it failed', async () => {
    const heard: string[] = [];
    const broken = defineHost({
      id: 'broken',
      workspace: (ctx) => {
        ctx.on('commit', () => void heard.push('commit'));
        throw new Error('cannot');
      },
    });
    const { host, logs, say } = setUp([broken]);
    await say({});
    await host.emit('commit', { commit: 'c', paths: [] });
    expect(heard).toEqual([]);
    expect(logs.join('\n')).toMatch(/broken: could not open \(cannot\)/);
  });

  it('let no name of a feature’s reach the core’s files or what another keeps beside a document', async () => {
    let ctx: WorkspaceContext | null = null;
    const greedy = defineHost({ id: 'greedy', names: ['*.json', '*'], workspace: (c) => ((ctx = c), {}) });
    const other = defineHost({ id: 'other', companions: ['.other'] });
    // It may write and move what it keeps (0417 §9): what it may not write is refused for its path, not its manifest.
    const { dir, host, say } = setUp([greedy, other], [manifestOf('greedy', { onByDefault: true, may: ['workspace.edit', 'workspace.move'] })]);
    await say({});
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    for (const path of ['.kuraa/features.json', '.kuraa/companions.json', 'chapter/.kuraa-order', `notes.md.other/@${'b'.repeat(64)}.json`, `notes.md.other/@${ME}.json`]) {
      await expect(ctx!.write(path, '{}'), path).rejects.toThrow(/writes only your own files/);
    }
    // Every file of the core's in .kuraa/, however the path is written: checked as the host will write it.
    for (const path of ['.kuraa/format.json', '.kuraa/workspace.json', '.kuraa/run.json', '.kuraa/references.json', 'x/../.kuraa/features.json', './.kuraa/format.json', '/.kuraa/run.json', '.kuraa//workspace.json', '.KURAA/Features.json', 'x\\..\\.kuraa\\companions.json', 'x/../../outside.json', 'chapter/./.kuraa-order']) {
      await expect(ctx!.write(path, '{}'), path).rejects.toThrow(/writes only your own files/);
    }
    await expect(ctx!.move('greedy.json', 'x/../.kuraa/run.json')).rejects.toThrow(/moves only the files it keeps/);
    // Its own names still its own, written where the path, worked out, says.
    await ctx!.write('greedy.json', '{}');
    await ctx!.write('x/../again.json', '{}');
    expect(existsSync(join(dir, 'again.json'))).toBe(true);
    expect(host.loaded.has('greedy')).toBe(true);
  });

  it('refuse what a feature does without its manifest saying it may (0417 §9), saying which entry it needs', async () => {
    let ctx: WorkspaceContext | null = null;
    const quiet = defineHost({ id: 'quiet', names: ['quiet.json'], workspace: (c) => ((ctx = c), {}) });
    const { dir, say } = setUp([quiet]);
    await say({});
    await expect(ctx!.write('quiet.json', '{}')).rejects.toThrow(/"may": \["workspace.edit"\]/);
    expect(existsSync(join(dir, 'quiet.json'))).toBe(false);
    expect(() => ctx!.notice({ kind: 'done', title: 'Hello' })).toThrow(/"may": \["notify"\]/);
  });

  it('take a notice only of a kind the feature’s manifest declares (1113 §4), and say its kinds in its status', async () => {
    let ctx: WorkspaceContext | null = null;
    const loud = defineHost({ id: 'loud', workspace: (c) => ((ctx = c), {}) });
    const kinds = [{ id: 'loud', label: 'Loud news' }, { id: 'loud.rare', label: 'Rare news', off: true }];
    const { host, say } = setUp([loud], [{ ...manifestOf('loud', { onByDefault: true, may: ['notify'] }), notices: { kinds } }]);
    await say({});
    expect(() => ctx!.notice({ kind: 'loud', title: 'Hello' })).not.toThrow();
    expect(() => ctx!.notice({ kind: 'loud.rare', title: 'Hello' })).not.toThrow();
    // The core's, another's and one it never declared: refused, saying what its manifest would say.
    for (const kind of ['done', 'comments', 'loud.other']) {
      expect(() => ctx!.notice({ kind, title: 'Hello' })).toThrow(`a kind its manifest does not declare ("${kind}"; "notices": { "kinds"`);
    }
    expect((await host.status()).find((f) => f.id === 'loud')?.noticeKinds).toEqual(kinds);
  });

  it('let a feature whose manifest declares no kinds say the four of before (1113: until 0.42)', async () => {
    let ctx: WorkspaceContext | null = null;
    const older = defineHost({ id: 'older', workspace: (c) => ((ctx = c), {}) });
    const { say } = setUp([older], [manifestOf('older', { onByDefault: true, may: ['notify'] })]);
    await say({});
    expect(() => ctx!.notice({ kind: 'done', title: 'Hello' })).not.toThrow();
    expect(() => ctx!.notice({ kind: 'older', title: 'Hello' })).toThrow('a kind its manifest does not declare ("older"');
  });

  it('give each feature its own copy of what it is told', async () => {
    const seen: string[][] = [];
    const mine = (id: string, change: boolean) => defineHost({
      id,
      workspace: (ctx) => {
        ctx.on('commit', ({ paths }) => {
          seen.push([...paths]);
          if (change) paths.splice(0, paths.length, 'changed.md');
        });
        return {};
      },
    });
    const { host, say } = setUp([mine('a', true), mine('b', false)]);
    await say({});
    const payload = { commit: 'c', paths: ['b.md', 'a.md'] };
    await host.emit('commit', payload);
    expect(seen).toEqual([['b.md', 'a.md'], ['b.md', 'a.md']]);
    expect(payload.paths).toEqual(['b.md', 'a.md']);
  });

  it('tell each feature without waiting for the one before, each its own handlers in turn (1000 K10)', async () => {
    const heard: string[] = [];
    let letGo: () => void = () => undefined;
    const hanging = defineHost({
      id: 'hanging',
      workspace: (ctx) => {
        ctx.on('commit', () => new Promise<void>((r) => (letGo = r)).then(() => void heard.push('hanging')));
        ctx.on('commit', () => void heard.push('hanging, second'));
        return {};
      },
    });
    const after = defineHost({ id: 'after', workspace: (ctx) => (ctx.on('commit', () => void heard.push('after')), {}) });
    const { host, say } = setUp([hanging, after]);
    await say({});
    const told = host.emit('commit', { commit: 'c', paths: [] });
    // The one listed after hears it while the first is still at it.
    await vi.waitFor(() => expect(heard).toEqual(['after']));
    letGo();
    await told;
    expect(heard).toEqual(['after', 'hanging', 'hanging, second']);
  });

  it('close the features the last opened first, so one is closed before what it uses (1000 K10)', async () => {
    const closed: string[] = [];
    const closing = (id: string) => defineHost({ id, workspace: () => ({ close: () => void closed.push(id) }) });
    const { host, say } = setUp([closing('provider'), closing('user'), closing('last')]);
    await say({});
    await host.close();
    expect(closed).toEqual(['last', 'user', 'provider']);
  });

  it('never wait on a feature that does not finish closing, and never open one again while it is still closing', async () => {
    partLimits.closeMs = 50;
    let live = 0;
    let most = 0;
    let opened = 0;
    const slow = defineHost({
      id: 'slow',
      workspace: () => {
        opened++;
        most = Math.max(most, ++live);
        return { close: () => new Promise<void>((r) => setTimeout(() => { live--; r(); }, 30)) };
      },
    });
    const stuck = defineHost({ id: 'stuck', workspace: () => ({ close: () => new Promise<void>(() => undefined) }) });
    const { host, logs, say } = setUp([slow, stuck]);
    await say({});
    // Off and on at once: opened again only once it has closed.
    await say({ slow: { on: false } });
    await say({});
    // Open again once it has closed, however long that takes on a busy machine; never two at once.
    await vi.waitFor(() => expect(opened).toBe(2), { timeout: 5000, interval: 10 });
    expect(live).toBe(1);
    expect(most).toBe(1);
    // The host closes, though one never finishes closing.
    await host.close();
    expect(logs.join('\n')).toMatch(/stuck: did not close cleanly \(still closing after/);
    // Nothing opened again after.
    await host.refresh();
    expect(live).toBe(0);
  });
});

describe('a closed part’s context (1000 K5)', () => {
  it('refuses a clock asked for after its part has closed, and stops what it listened to then', async () => {
    let ctx: WorkspaceContext | null = null;
    const heard: Budget[] = [];
    const rounds = defineHost({
      id: 'rounds',
      workspace: (c) => {
        ctx = c;
        c.onBudget((b) => void heard.push(b));
        return {};
      },
    });
    const { say, budgetTold } = setUp([rounds]);
    await say({});
    expect(budgetTold.size).toBe(1);
    // Turned off: its listener to the budget is its own, stopped with it, not the host's to keep.
    await say({ rounds: { on: false } });
    await vi.waitFor(() => expect(budgetTold.size).toBe(0));
    // A clock asked for now would never be stopped: refused, as its queues are.
    expect(() => ctx!.every({ ms: 1000, due: () => undefined })).toThrow(/closed: no more work is taken/);
    await expect(ctx!.serial()(() => 1)).rejects.toThrow(/closed/);
    // A listener asked for now is let go of: told nothing.
    ctx!.onBudget((b) => void heard.push(b));
    expect(budgetTold.size).toBe(0);
    for (const fn of budgetTold) fn(SPEND);
    expect(heard).toEqual([]);
  });

  it('commits nothing a round under way as its feature goes off would add or write', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let round: Promise<unknown> | null = null;
    const links = defineHost({
      id: 'links',
      names: ['links.json'],
      workspace: (ctx) => {
        // A round between asking elsewhere and writing what it brought, as the Library's link round is.
        round = (async () => {
          await gate;
          const out = await Promise.allSettled([
            (async () => ctx.create([{ path: 'notes/images.md', text: 'x' }], { message: 'Add images' }))(),
            ctx.write('links.json', '{}'),
          ]);
          return out.map((o) => (o.status === 'rejected' ? (o.reason as Error).message : 'done'));
        })();
        // Its close stops its clocks and returns at once: the round in flight goes on.
        return { close: () => undefined };
      },
    });
    const { say, created, commits } = setUp([links], [manifestOf('links', { onByDefault: true, may: ['workspace.create', 'workspace.edit'] })]);
    await say({});
    await say({ links: { on: false } });
    await tick();
    release();
    expect(await round).toEqual(['closed: no more work is taken', 'closed: no more work is taken']);
    expect(created).toEqual([]);
    expect(commits).toEqual([]);
  });
});

describe('a format’s own points (0906)', () => {
  it('gathers the contributions to one for what renders its documents: from the features in use naming it, in its major', async () => {
    const CALLOUTS = { id: 'format-x.callouts', version: 1 };
    const boxes = defineHost({ id: 'boxes', contributes: [contribute(CALLOUTS, { kinds: ['claude'] })] });
    const unnamed = defineHost({ id: 'unnamed', contributes: [contribute(CALLOUTS, { kinds: ['other'] })] });
    const format = { id: 'format-x', host: './host.js', brings: { formats: ['x'] }, requires: { 'kuraa.format': '4.0' }, provides: { 'format-x.callouts': '1.2' } };
    const { host, say } = setUp([boxes, unnamed], [manifestOf('boxes', { uses: { 'format-x.callouts': '1.0' }, onByDefault: true }), manifestOf('unnamed', { onByDefault: true }), format]);
    await say({});
    expect(host.toFormat(CALLOUTS)).toEqual([{ from: 'boxes', value: { kinds: ['claude'] } }]);
    // Another major, or a point no format here provides: none.
    expect(host.toFormat({ id: 'format-x.callouts', version: 2 })).toEqual([]);
    expect(host.toFormat({ id: 'format-y.callouts', version: 1 })).toEqual([]);
    // Off in the workspace: not asked.
    await say({ boxes: { on: false } });
    expect(host.toFormat(CALLOUTS)).toEqual([]);
  });
});
