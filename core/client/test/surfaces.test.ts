// The shell's surfaces (0417 §2, step 3b): what the features in use contribute to `shell.surfaces`, each checked as its
// feature comes into use; the one in navigation drawing navigation; one in the dialog layer opened by its keys or by
// its id, told again while open, one at a time; keys others have refused, and said for Settings.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef } from 'vue';
import { contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES, SHELL_SURFACES_2, type Contribution, type FeaturePoints, type FeatureStatus, type Json, type Surface, type SurfaceFrame } from '@kuraa-writer/page-kit';
import { useFeatureHost } from '../src/featureHost.js';
import { pageAsServed } from '../src/pointsServed.js';
import { readSurfaces, surfaceCommand } from '../src/surfaces.js';
import { commandsOf } from '../src/commands.js';
import type { ActiveFeature } from '../src/features.js';
import type { HostApi } from '../src/api.js';

const points = (p: Partial<FeaturePoints> = {}): FeaturePoints => ({ requires: { 'shell.surfaces': '2.0' }, uses: {}, provides: {}, may: [], ...p });
const status = (id: string, p: FeaturePoints | null = points()): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null, ...(p ? { points: p } : {}) });
const surface = (s: Partial<Surface> & Pick<Surface, 'id'>): Surface => ({ label: s.id, place: { layer: 'dialog' }, mount: () => undefined, ...s });
/** A feature in use whose part contributed these surfaces, and these commands of its own (`shell.menus`). */
const active = (id: string, surfaces: Surface[], p?: FeaturePoints | null, commands: { id: string; label: string }[] = []): ActiveFeature => {
  const contributes: Contribution[] = [...surfaces.map((s) => contribute(SHELL_SURFACES_2, s)), ...(commands.length ? [contribute(SHELL_MENUS_2, { commands })] : [])];
  return { feature: { id, navigation: false, contributes, leftOut: [], services: () => null, start: () => () => undefined }, status: status(id, p), ctx: {} as never };
};
/** A page part contributing these surfaces. */
const surfacesPage = (id: string, ...surfaces: Surface[]) => definePage(id, () => ({ contributes: surfaces.map((x) => contribute(SHELL_SURFACES_2, x)) }));

describe('surfaces read from the features in use', () => {
  it('are each under its feature’s id, one by an id, in a place there is, with a command not already the feature’s', () => {
    const { surfaces, refused } = readSurfaces([
      active('quickopen', [surface({ id: 'quickopen', opens: { keys: 'Mod-p' } })]),
      active('find', [surface({ id: 'find', place: { layer: 'over-editor' } }), surface({ id: 'find' }), surface({ id: 'quickopen' }), surface({ id: 'find.bar', place: { region: 'middle' } as never })]),
      active('acme', [surface({ id: 'other' }), surface({ id: 'acme.go', opens: {} })], points({ requires: { 'shell.surfaces': '2.0', 'shell.menus': '2.0' } }), [{ id: 'go', label: 'Go' }]),
      // Its manifest does not name the shell's point: none of its surfaces is used.
      active('quiet', [surface({ id: 'quiet' })], points({ requires: {} })),
    ]);
    expect(surfaces.map((s) => s.surface.id)).toEqual(['quickopen', 'find']);
    expect(refused.map((r) => [r.feature, r.text])).toEqual([
      ['find', expect.stringContaining('"find" is given twice')],
      ['find', expect.stringContaining('"quickopen" is not named by its own id')],
      ['find', expect.stringContaining('placed where the shell has no place')],
      ['acme', expect.stringContaining('"other" is not named by its own id')],
      ['acme', expect.stringContaining('the command "go", which is one of its own commands already')],
      ['quiet', expect.stringContaining('its manifest does not name it ("requires": { "shell.surfaces": "2.0" })')],
    ]);
  });

  it('are read from a component built against shell.surfaces 1, through the page’s harness, as 2’s (0434 §5)', () => {
    const named: FeaturePoints = points({ requires: { 'kuraa.page': '6.0', 'shell.surfaces': '1.2' } });
    const old = surface({ id: 'old', place: { region: 'beside' } });
    const contributes = pageAsServed(definePage('old', () => ({ contributes: [contribute(SHELL_SURFACES, old)] })), named).page({} as never)!.contributes!;
    expect(contributes.map((c) => c.point)).toEqual([SHELL_SURFACES_2]);
    const feature = (c: readonly Contribution[]): ActiveFeature => ({ feature: { id: 'old', navigation: false, contributes: c, leftOut: [], services: () => null, start: () => () => undefined }, status: status('old', named), ctx: {} as never });
    const { surfaces, refused } = readSurfaces([feature(contributes)]);
    expect([surfaces.map((s) => s.surface), refused]).toEqual([[old], []]);
    // Not through the harness: a surface of a major the page no longer reads.
    expect(readSurfaces([feature([contribute(SHELL_SURFACES, old)])]).refused.map((r) => r.text)).toEqual([expect.stringContaining('written for shell.surfaces@1')]);
  });

  it('are read before the host has said a feature’s manifest, for navigation as the page starts', () => {
    const nav = active('sidebar', [surface({ id: 'sidebar', place: { region: 'navigation' } })], null);
    expect(readSurfaces([nav]).surfaces.map((s) => s.surface.id)).toEqual(['sidebar']);
  });

  it('make a command for those opened by keys, by `opens.command`, else by the id after the feature’s', () => {
    expect(surfaceCommand(surface({ id: 'quickopen', opens: {} }), 'quickopen')).toBe('quickopen');
    expect(surfaceCommand(surface({ id: 'find.bar', opens: {} }), 'find')).toBe('bar');
    expect(surfaceCommand(surface({ id: 'quickopen', opens: { command: 'open' } }), 'quickopen')).toBe('open');
    // One from elsewhere (1000 K1): after its whole id, its publisher's with it; named by it alone, its id.
    expect(surfaceCommand(surface({ id: 'acme.words.panel', opens: {} }), 'acme.words')).toBe('panel');
    expect(surfaceCommand(surface({ id: 'acme.words', opens: {} }), 'acme.words')).toBe('acme.words');
    const s = surface({ id: 'quickopen', label: 'Go to file', opens: { command: 'open', keys: 'Mod-p', help: 'Go to a file' } });
    expect(commandsOf({ id: 'quickopen' }, 'Finding', { surfaces: [s, surface({ id: 'quickopen.quiet' })] }))
      .toEqual([{ feature: 'quickopen', id: 'open', label: 'Go to file', keys: 'Mod-p', about: 'workspace', group: 'Finding', help: 'Go to a file', surface: 'quickopen' }]);
    // One about the open document: its command too, offered only with one open.
    const words = surface({ id: 'words', label: 'Words', place: { region: 'foot' }, about: 'document', opens: { keys: 'Mod-Alt-w' } });
    expect(readSurfaces([active('words', [words])]).surfaces.map((x) => x.surface.id)).toEqual(['words']);
    expect(commandsOf({ id: 'words' }, 'Words', { surfaces: [words] })[0]).toMatchObject({ about: 'document', surface: 'words' });
  });
});

describe('surfaces in the shell', () => {
  afterEach(() => vi.restoreAllMocks());

  const host = (clients: Record<string, ReturnType<typeof definePage>>, list: FeatureStatus[], more: { takenKeys?: () => { keys: string; by: string }[] } = {}) => {
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => list } as unknown as HostApi);
    const closed: string[] = [];
    const h = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: { closeTransients: () => void closed.push('transients') } as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined,
      documentShown: () => false, typeOf: () => undefined, ...more,
    });
    return { h, closed };
  };

  it('give navigation from one in the navigation region; the core’s menu where it could not draw itself', async () => {
    const sidebar = definePage('sidebar', () => ({ contributes: [contribute(SHELL_SURFACES_2, surface({ id: 'sidebar', place: { region: 'navigation' } }))] }), { navigation: true });
    const { h } = host({ sidebar }, [status('sidebar')]);
    // Before the host has said: assumed, so the page does not start without navigation.
    expect(h.navigation.value?.key).toBe('surface:sidebar');
    await h.load();
    await nextTick();
    expect(h.navigation.value?.surface?.id).toBe('sidebar');
    expect(h.fallback.value).toBe(false);
    h.layoutCouldNotDraw('surface:sidebar');
    expect(h.fallback.value).toBe(true);
    h.dispose();
  });

  it('open one in the dialog layer by its keys or its id, with what it is opened with, told again while open, one at a time', async () => {
    const shown: (Json | undefined)[] = [];
    const quick = surface({ id: 'quick', opens: { command: 'open', keys: 'Mod-Alt-y' } });
    const other = surface({ id: 'other' });
    const clients = {
      quick: surfacesPage('quick', quick),
      other: surfacesPage('other', other),
    };
    // `other` opens it through its window (0434 §5: `kuraa.page.window`).
    const { h, closed } = host(clients, [status('quick'), status('other', points({ requires: { 'shell.surfaces': '2.0', 'kuraa.page.window': '1.0' } }))]);
    await h.load();
    await nextTick();
    expect(h.commands.value.map((c) => [c.feature, c.id, c.keys, c.surface])).toEqual([['quick', 'open', 'Mod-Alt-y', 'quick']]);

    const ctx = h.features.value[1]!.ctx;
    ctx.window.open('quick', { commands: true });
    expect(h.dialogPanels.value.map((d) => d.panel.label)).toEqual(['quick']);
    expect(h.surfaceOpen('quick')).toBe(true);
    expect(closed).toEqual(['transients']);
    // Drawn as a panel is: its frame gives what it was opened with, and tells it of being opened again.
    let frame: SurfaceFrame | null = null;
    const spy = vi.spyOn(quick, 'mount').mockImplementation((_el, f) => {
      frame = f;
      f.onShown((arg) => shown.push(arg));
    });
    const asks = new Set<() => void>();
    const down = h.dialogPanels.value[0]!.panel.mount({} as HTMLElement, { onAsk: (fn: () => void) => (asks.add(fn), () => asks.delete(fn)), close: () => undefined } as never);
    expect(spy).toHaveBeenCalled();
    expect(frame!.arg()).toEqual({ commands: true });
    ctx.window.open('quick', { again: 1 });
    for (const fn of asks) fn();
    expect(shown).toEqual([{ again: 1 }]);
    expect(frame!.arg()).toEqual({ again: 1 });

    // Another in the dialog layer: the first closed, in its place.
    ctx.window.open('other');
    expect(h.dialogPanels.value.map((d) => d.panel.label)).toEqual(['other']);
    down();
    ctx.window.close('other');
    expect(h.dialogPanels.value).toEqual([]);
    h.dispose();
  });

  it('give the editor’s view in their frames only where their manifests name kuraa.prosemirror, or shell.surfaces 1, which gave it (1000 K4)', async () => {
    const frames: Record<string, SurfaceFrame> = {};
    const of = (id: string) => surface({ id, mount: (_el, f) => void (frames[id] = f) });
    const clients = { pm: surfacesPage('pm', of('pm')), old: surfacesPage('old', of('old')), plain: surfacesPage('plain', of('plain')) };
    const { h } = host(clients, [
      status('pm', points({ requires: { 'shell.surfaces': '2.0', 'kuraa.prosemirror': '1.2' } })),
      status('old', points({ requires: { 'shell.surfaces': '1.0' } })),
      status('plain'),
    ]);
    await h.load();
    await nextTick();
    const view = { pm: true };
    const doc = { path: 'a.md', view: () => view, source: () => false };
    const panelCtx = { onAsk: () => () => undefined, close: () => undefined, view: () => view, open: () => doc } as never;
    for (const id of ['pm', 'old', 'plain']) {
      h.openSurface(id);
      h.dialogPanels.value[0]!.panel.mount({} as HTMLElement, panelCtx);
    }
    expect(() => frames.plain!.document!.view()).toThrow(/^The feature plain reads the editor’s view without its manifest saying so \("requires": \{ "kuraa\.prosemirror": "1\.\d+" \}\)\.$/);
    expect(() => frames.plain!.document!.opened()!.view()).toThrow(/plain reads the editor’s view without/);
    expect(frames.plain!.document!.opened()!.path).toBe('a.md');
    for (const id of ['pm', 'old']) {
      expect(frames[id]!.document!.view(), id).toBe(view);
      expect(frames[id]!.document!.opened()!.view(), id).toBe(view);
    }
    h.dispose();
  });

  it('refuse keys something else has, said for Settings › Components', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const quick = surfacesPage('quick', surface({ id: 'quick', label: 'Quick', opens: { keys: 'Mod-Alt-y' } }));
    const { h } = host({ quick }, [status('quick')], { takenKeys: () => [{ keys: 'Alt-Mod-Y', by: 'the app (Yes)' }] });
    await h.load();
    await nextTick();
    expect(h.commands.value[0]!.keys).toBeUndefined();
    expect(h.relations.value.get('quick')!.refused).toEqual([expect.stringContaining('the app (Yes) has those keys')]);
    h.dispose();
  });
});
