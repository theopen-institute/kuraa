// How features stand, asked of the host: no answer is not "no features" (0189).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef } from 'vue';
import { contribute, definePage, POINTS, SHELL_CITING, SHELL_MENUS_2, SHELL_OPEN_LINK, SHELL_POPUP_MENUS, SHELL_SURFACES_2, SHELL_VIEWS, type FeatureStatus } from '@kuraa-writer/page-kit';
import { offeredSlots, useFeatureHost } from '../src/featureHost.js';
import { useComponentClients } from '../src/componentClients.js';
import type { HostApi } from '../src/api.js';

const status = (id: string): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null });

describe('the features in use, as the host says', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stay as they were while the host does not answer, and are asked for again until it does', async () => {
    let answers: (FeatureStatus[] | Error)[] = [[status('a')]];
    let asked = 0;
    const api = shallowRef<HostApi>({
      slots: async () => ({}),
      // No page parts: none asked for again (every timer is run below).
      componentClients: async () => [],
      features: async () => {
        asked++;
        const next = answers.shift() ?? new Error('still down');
        if (next instanceof Error) throw next;
        return next;
      },
    } as unknown as HostApi);
    let started = 0;
    let stopped = 0;
    const a = definePage('a', () => {
      started++;
      return { close: () => void stopped++ };
    });
    const host = useFeatureHost({
      clients: () => ({ a }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.runAllTimersAsync();
    await nextTick();
    expect(host.features.value.map((f) => f.feature.id)).toEqual(['a']);
    expect(started).toBe(1);

    // Asked again (a setting saved, say), and the host does not answer: nothing stops, and it is asked again later.
    answers = [new Error('down'), new Error('down')];
    await host.load();
    await nextTick();
    expect(host.features.value.map((f) => f.feature.id)).toEqual(['a']);
    expect(host.known.value).toBe(true);
    expect(stopped).toBe(0);
    const before = asked;
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked).toBe(before + 1);
    // It answers at last: taken, and the feature was never stopped and started again.
    answers = [[status('a')]];
    await vi.advanceTimersByTimeAsync(2000);
    await nextTick();
    expect(host.features.value.map((f) => f.feature.id)).toEqual(['a']);
    expect(started).toBe(1);
    expect(stopped).toBe(0);
    // And it is not asked again for nothing.
    const settled = asked;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toBe(settled);
    host.dispose();
  });

  it('do not start again at every change after their page function throws, until they go out of use and come back (0189)', async () => {
    let attempts = 0;
    let starts = false;
    const a = definePage('a', (ctx) => {
      attempts++;
      // Undone with it, though it never got to say how to stop.
      ctx.onMessage(() => undefined);
      if (!starts) throw new Error('cannot start\n  at its second line');
      return {};
    });
    const b = definePage('b', () => ({}));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let list = [status('a')];
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => list } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({ a, b }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    const settle = async (now: FeatureStatus[]) => {
      list = now;
      await host.load();
      await nextTick();
    };
    await settle([status('a')]);
    expect(attempts).toBe(1);
    // Said on its page in Settings (1000 K2), its error's first line.
    expect(host.relations.value.get('a')?.couldNotStart).toBe('cannot start');
    // Another feature turned on: not started again.
    await settle([status('a'), status('b')]);
    expect(attempts).toBe(1);
    // Out of use and back: tried again.
    await settle([status('b')]);
    await settle([status('a'), status('b')]);
    expect(attempts).toBe(2);
    expect([...host.relations.value].map(([id, x]) => [id, x.couldNotStart])).toEqual([['a', 'cannot start'], ['b', null]]);
    // Started at last: no longer said.
    starts = true;
    await settle([status('b')]);
    await settle([status('a'), status('b')]);
    expect([attempts, host.relations.value.get('a')?.couldNotStart]).toEqual([3, null]);
    expect(errors).toHaveBeenCalled();
    host.dispose();
  });

  it('take what a part gives as the page kit says it: an entry that is no contribution, or a menu’s command with no id, left out and said, the rest of it and the others used; an async part could not start (1000 K2)', async () => {
    const run = () => undefined;
    // `false` where a contribution was meant (`wide && contribute(…)`), and a menu whose command has no id.
    const faulty = definePage('faulty', () => ({
      contributes: [
        false as never,
        contribute(SHELL_MENUS_2, { commands: [{ label: 'Go', run } as never] }),
        contribute(SHELL_VIEWS, { id: 'list', label: 'List', mount: () => () => undefined }),
      ],
    }));
    const good = definePage('good', () => ({ contributes: [contribute(SHELL_MENUS_2, { commands: [{ id: 'hello', label: 'Hello', run }] })] }));
    let slowRan = false;
    const slow = definePage('slow', (async () => {
      slowRan = true;
      return { contributes: [contribute(SHELL_MENUS_2, { commands: [{ id: 'later', label: 'Later', run }] })] };
    }) as never);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => [status('faulty'), status('good'), status('slow')] } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({ faulty, good, slow }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await host.load();
    await nextTick();
    // The others' commands, and what the faulty part gave rightly.
    expect(host.commands.value.map((c) => `${c.feature}:${c.id}`)).toEqual(expect.arrayContaining(['good:hello', 'faulty:view:list']));
    expect(host.commands.value.some((c) => c.feature === 'slow' || c.label === 'Go')).toBe(false);
    // Said: in the console and beside the component in Settings.
    const refused = host.relations.value.get('faulty')?.refused ?? [];
    expect(refused).toEqual([expect.stringContaining('entry 1'), expect.stringContaining('no id')]);
    expect(slowRan).toBe(true);
    expect(errors.mock.calls.map((c) => String(c[0]))).toEqual(expect.arrayContaining([expect.stringContaining('slow could not start')]));
    host.dispose();
  });

  it('give the core’s own menu where the navigation surface could not draw itself, not an empty column (0189)', async () => {
    const nav = definePage('nav', () => ({
      contributes: [contribute(SHELL_SURFACES_2, { id: 'nav.side', label: 'Side', place: { region: 'navigation' }, mount: () => { throw new Error('cannot draw'); } })],
    }), { navigation: true });
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => [status('nav')] } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({ nav }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await host.load();
    await nextTick();
    expect(host.navigation.value?.active.feature.id).toBe('nav');
    expect(host.fallback.value).toBe(false);
    host.layoutCouldNotDraw('surface:nav.side');
    expect(host.fallback.value).toBe(true);
    host.dispose();
  });
});

describe("components' page parts (0196, step 6)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('are asked for again, a little later each time, until the host lists them and each has loaded (0613 L17)', async () => {
    const realWait = globalThis.setTimeout;
    /** Until a module is read from the disk (real time), the host's timers held. */
    const until = async (cond: () => boolean) => {
      for (let i = 0; i < 500 && !cond(); i++) await new Promise((r) => realWait(r, 10));
      expect(cond()).toBe(true);
    };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const warned = (what: string) => warn.mock.calls.filter((c) => String(c[0]).includes(what)).length;
    // A module of this page's origin (a file's, here) not there yet: the host restarting, say.
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-page-part-'));
    const url = pathToFileURL(join(dir, 'part.mjs')).href;
    vi.stubGlobal('location', { origin: new URL(url).origin });
    let asked = 0;
    const api = shallowRef<HostApi>({
      baseUrl: 'http://host/',
      slots: async () => ({}),
      features: async () => [],
      componentClients: async () => {
        if (++asked === 1) throw new Error('down');
        return [{ id: 'c', url }];
      },
    } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({}), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toBe(1);
    // The list not given: asked for again.
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked).toBe(2);
    await until(() => warned('could not be loaded') === 1);
    // Its module not loaded: not taken as tried, so loaded again later.
    await vi.advanceTimersByTimeAsync(2000);
    expect(asked).toBe(3);
    await until(() => warned('could not be loaded') === 2);
    writeFileSync(join(dir, 'part.mjs'), 'export default {};\n');
    await vi.advanceTimersByTimeAsync(4000);
    expect(asked).toBe(4);
    await until(() => warned('neither a page part') === 1);
    // Loaded: not asked for again.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toBe(4);
    expect(warned('could not be loaded')).toBe(2);
    host.dispose();
    rmSync(dir, { recursive: true, force: true });
  });

  it('are each held to a feature its manifest brings: one its definePage names otherwise is not used, and said (1000 K3)', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-page-part-'));
    // A module of a component that brings acme.words and acme.count, one of its parts naming another's id, one Kuraa's own.
    const part = (id: string) => `{ id: ${JSON.stringify(id)}, page: () => ({}) }`;
    writeFileSync(join(dir, 'words.mjs'), `export default [${['acme.words', 'acme.count', 'acme.notes', 'files'].map(part).join(', ')}];\n`);
    // One from a host that does not say what it brings: held to its manifest's id.
    writeFileSync(join(dir, 'older.mjs'), `export default [${['acme.older', 'acme.other'].map(part).join(', ')}];\n`);
    const url = (name: string) => pathToFileURL(join(dir, name)).href;
    vi.stubGlobal('location', { origin: new URL(url('words.mjs')).origin });
    const requires = { 'kuraa.page': POINTS['kuraa.page'] };
    const api = shallowRef<HostApi>({
      baseUrl: 'http://host/',
      componentClients: async () => [
        { id: 'acme.words', url: url('words.mjs'), requires, features: ['acme.words', 'acme.count'] },
        { id: 'acme.older', url: url('older.mjs'), requires },
      ],
    } as unknown as HostApi);
    const loaded = useComponentClients({ clients: () => ({}), api, ready: ref(true) });
    const said = (id: string) => errors.mock.calls.some((c) => String(c[0]).includes(`gives a page part for ${id}, which its manifest does not bring`));
    for (let i = 0; i < 500 && !said('acme.other'); i++) await new Promise((r) => setTimeout(r, 10));
    expect(Object.keys(loaded.clients()).sort()).toEqual(['acme.count', 'acme.older', 'acme.words']);
    expect(['acme.notes', 'files', 'acme.other'].map(said)).toEqual([true, true, true]);
    loaded.stop();
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('a newer version of one of the app’s own components, come after the one built in was started (0944, 1034)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is started in its place, the one built in stopped first; also where that one could not start', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-page-part-'));
    const said: string[] = [];
    vi.stubGlobal('saidByParts', said);
    writeFileSync(join(dir, 'a.mjs'), "export default { id: 'a', page: () => { saidByParts.push('newer a started'); return { contributes: [], close: () => saidByParts.push('newer a stopped') }; } };\n");
    writeFileSync(join(dir, 'b.mjs'), "export default { id: 'b', page: () => { saidByParts.push('newer b started'); return {}; } };\n");
    const url = (name: string) => pathToFileURL(join(dir, name)).href;
    vi.stubGlobal('location', { origin: new URL(url('a.mjs')).origin });
    const requires = { 'kuraa.page': POINTS['kuraa.page'] };
    let list: (v: object[]) => void = () => undefined;
    const api = shallowRef<HostApi>({
      baseUrl: 'http://host/',
      slots: async () => ({}),
      features: async () => [status('a'), status('b')],
      componentClients: () => new Promise((r) => (list = r as typeof list)),
    } as unknown as HostApi);
    const clients = {
      a: definePage('a', () => {
        said.push('built-in a started');
        return { close: () => void said.push('built-in a stopped') };
      }),
      b: definePage('b', () => {
        throw new Error('no');
      }),
    };
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(said).toEqual(['built-in a started']));
    list([{ id: 'a', url: url('a.mjs'), requires }, { id: 'b', url: url('b.mjs'), requires }]);
    await vi.waitFor(() => expect(said).toEqual(['built-in a started', 'built-in a stopped', 'newer a started', 'newer b started']));
    host.dispose();
    expect(said.at(-1)).toBe('newer a stopped');
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("a menu of the page's drawn another way (0369, step 4)", () => {
  afterEach(() => vi.restoreAllMocks());

  it('is drawn by the feature this device chose (0417 §7), else the first that draws it; the page draws it where that one does not', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => [status('a'), status('b'), status('c')] } as unknown as HostApi);
    const chosen = ref<Record<string, string>>({});
    const device = { choices: () => ({}), keptByHub: () => false, set: async () => undefined, slots: () => chosen.value, setSlot: async () => undefined, here: () => null, setHere: async () => undefined, stop: () => undefined };
    const drawers = { a: () => null as Promise<string | null> | null, b: (): Promise<string | null> | null => { throw new Error('no'); }, c: (): Promise<string | null> | null => Promise.resolve('1') };
    const clients = {
      a: definePage('a', () => ({ contributes: [contribute(SHELL_POPUP_MENUS, { draw: () => drawers.a() })] })),
      b: definePage('b', () => ({ contributes: [contribute(SHELL_POPUP_MENUS, { draw: () => drawers.b() })] })),
      c: definePage('c', () => ({ contributes: [contribute(SHELL_POPUP_MENUS, { draw: () => drawers.c() })] })),
    };
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
      device,
    });
    await vi.waitFor(() => expect(host.features.value.length).toBe(3));
    const menu = { at: { x: 1, y: 2 }, items: [{ id: '0', label: 'Cut' }, { id: '1', label: 'Copy' }] };
    // None chosen: the first, a, draws none, and the page draws it (b and c are not asked).
    expect(host.drawMenu(menu)).toBeNull();
    // This device chose c: c's.
    chosen.value = { popupMenus: 'c' };
    expect(await host.drawMenu(menu)).toBe('1');
    // b, which fails: said, and the page draws it.
    chosen.value = { popupMenus: 'b' };
    expect(host.drawMenu(menu)).toBeNull();
    expect(console.error).toHaveBeenCalledTimes(1);
    // One not in use: the first's again.
    chosen.value = { popupMenus: 'gone' };
    drawers.a = () => Promise.resolve('0');
    expect(await host.drawMenu(menu)).toBe('0');
    // Offered in Settings › Host, three to choose from, the one used said.
    expect(host.slotOffers.value.find((o) => o.slot === 'popupMenus')).toEqual({ slot: 'popupMenus', scope: 'device', candidates: [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }, { id: 'c', label: 'c' }], used: 'a' });
  });
});

describe("the workspace's slots (0417 §7)", () => {
  afterEach(() => vi.restoreAllMocks());

  it('take the feature the workspace chose, else the first in use; a slot one feature fills offers no choice', async () => {
    let slots: Record<string, string> = {};
    const setSlot = vi.fn(async (slot: string, feature: string | null) => {
      const { [slot]: _, ...rest } = slots;
      return (slots = feature === null ? rest : { ...rest, [slot]: feature });
    });
    const api = shallowRef<HostApi>({ slots: async () => slots, setSlot, features: async () => [status('kuraa'), status('acme'), status('lone')] } as unknown as HostApi);
    const asked: string[] = [];
    const link = (id: string) => () => {
      asked.push(id);
      return true;
    };
    const clients = {
      kuraa: definePage('kuraa', () => ({ contributes: [contribute(SHELL_OPEN_LINK, { openLink: link('kuraa') })] })),
      acme: definePage('acme', () => ({ contributes: [contribute(SHELL_OPEN_LINK, { openLink: link('acme') })] })),
      lone: definePage('lone', () => ({ contributes: [contribute(SHELL_CITING, { citing: () => ({}) })] })),
    };
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(host.features.value.length).toBe(3));
    // None chosen: the first in use, Kuraa's own here, is asked, and no other.
    expect(host.openLink('https://example.org', null)).toBe(true);
    expect(asked).toEqual(['kuraa']);
    expect(host.slotOffers.value.find((o) => o.slot === 'openLink')).toMatchObject({ scope: 'workspace', used: 'kuraa' });
    // The workspace chooses acme: asked of the host (kept in the workspace, for everyone in it), and used.
    await host.setSlot('openLink', 'acme');
    expect(setSlot).toHaveBeenCalledWith('openLink', 'acme', expect.objectContaining({ name: 'Ada' }));
    expect(host.openLink('https://example.org', null)).toBe(true);
    expect(asked).toEqual(['kuraa', 'acme']);
    expect(host.slotOffers.value.find((o) => o.slot === 'openLink')).toMatchObject({ used: 'acme' });
    // Citing has one candidate: offered with one, so Settings shows no choice for it, only openLink's.
    expect(host.slotOffers.value.find((o) => o.slot === 'citing')!.candidates).toEqual([{ id: 'lone', label: 'lone' }]);
    expect(host.citing.value).toBeTypeOf('function');
    expect(offeredSlots(host.slotOffers.value, 'workspace').map((o) => o.slot)).toEqual(['openLink']);
    host.dispose();
  });

  it('give a slot’s provider to a part whose manifest names its point, guarded: one that throws gives nothing for that call, said once (1000 K4)', async () => {
    const named = (id: string, requires: Record<string, string>): FeatureStatus => ({ ...status(id), points: { requires: { 'kuraa.page': '6.0', ...requires }, uses: {}, provides: {}, may: [] } });
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => [named('lone', { 'shell.citing': '1.0' }), named('editor', { 'shell.citing': '1.0' }), named('plain', {})] } as unknown as HostApi);
    let calls = 0;
    const clients = {
      lone: definePage('lone', () => ({ contributes: [contribute(SHELL_CITING, { citing: () => {
        calls++;
        throw new Error('no library');
      } })] })),
      editor: definePage('editor', () => ({})),
      plain: definePage('plain', () => ({})),
    };
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(host.features.value.length).toBe(3));
    const ctx = (id: string) => host.features.value.find((f) => f.feature.id === id)!.ctx;
    // Its citing throws: nothing cited, for each call, the asker going on; said once.
    expect(ctx('editor').provider('citing')!()).toBeUndefined();
    expect(ctx('editor').provider('citing')!()).toBeUndefined();
    expect(calls).toBe(2);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toMatch(/lone.*citing/);
    // Asked by a part whose manifest does not name shell.citing: refused, saying so, as a service is.
    expect(() => ctx('plain').provider('citing')).toThrow(/^The feature plain asks for what provides citing without its manifest saying so \("requires": \{ "shell\.citing": "1\.0" \}\)\.$/);
    host.dispose();
  });
});

describe('moments a person may feel (0369, step 4)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('are told to every feature in use that hears them, one that fails passed over, as the core or a feature says them', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => [status('a'), status('b'), status('c')] } as unknown as HostApi);
    const heard: string[] = [];
    const clients = {
      a: definePage('a', (ctx) => ({ close: ctx.onMoment((m) => void heard.push(`a ${m}`)) })),
      b: definePage('b', (ctx) => ({ close: ctx.onMoment(() => { throw new Error('no'); }) })),
      c: definePage('c', (ctx) => ({ close: ctx.onMoment((m) => void heard.push(`c ${m}`)) })),
    };
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(host.features.value.length).toBe(3));
    host.moment('menu');
    host.features.value[0]!.ctx.moment('dropped');
    expect(heard).toEqual(['a menu', 'c menu', 'a dropped', 'c dropped']);
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
