// The shell's points beside its surfaces (0417 §1, step 4b): what a feature contributes to `shell.menus`,
// `shell.settings`, `shell.tabs` and `shell.providers`, its own where its manifest names the point (one made from its
// context once), and feature 4's members read as contributions to the same points.
import { describe, expect, it, vi } from 'vitest';
import { contribute, contributeOpened, defineClientFeature, extensionPoint, SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_TABS, type ClientFeature, type FeatureClientContext, type FeaturePoints, type FeatureStatus, type ShellMenus } from '@kuraa/feature-kit/client';
import { providersFor, settingsOf, shellOf, shellRefusals, tabsOf, themeEditorOf } from '../src/shellPoints.js';
import type { ActiveFeature } from '../src/features.js';

const points = (requires: { [point: string]: string } = {}): FeaturePoints => ({ requires, uses: {}, provides: {}, may: [] });
const status = (id: string, p: FeaturePoints): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null, points: p });
const active = (feature: ClientFeature, p: FeaturePoints = points(), ctx = {} as FeatureClientContext): ActiveFeature => ({ feature, status: status(feature.id, p), ctx });

describe('the shell’s points', () => {
  it('take a feature’s own contributions where its manifest names the point, and refuse them, saying so, where not', () => {
    const named = active(defineClientFeature({ id: 'notes', contributes: [contribute(SHELL_MENUS, { group: 'Notes', commands: [{ id: 'note', label: 'Note' }] })] }), points({ 'shell.menus': '1.0' }));
    const unnamed = active(defineClientFeature({ id: 'quiet', contributes: [contribute(SHELL_MENUS, { commands: [{ id: 'hush', label: 'Hush' }] })] }));
    const other = active(defineClientFeature({ id: 'later', contributes: [{ point: extensionPoint<ShellMenus>('shell.menus', 2), contribution: { group: 'Later' } }] }), points({ 'shell.menus': '2.0' }));
    expect(shellOf(named, SHELL_MENUS).map((m) => m.group)).toEqual(['Notes']);
    expect(shellOf(unnamed, SHELL_MENUS)).toEqual([]);
    expect(shellOf(other, SHELL_MENUS)).toEqual([]);
    expect(shellRefusals([named, unnamed, other]).map((r) => [r.feature, r.text])).toEqual([
      ['quiet', expect.stringContaining('its manifest does not name shell.menus')],
      ['later', expect.stringContaining('written for shell.menus@2')],
    ]);
  });

  it('make a contribution from the feature’s context once, the first time it is read', () => {
    const ctx = { route: vi.fn() } as unknown as FeatureClientContext;
    const make = vi.fn((c: FeatureClientContext) => ({ openLink: (href: string) => c === ctx && href.startsWith('doc:') }));
    const f = active(defineClientFeature({ id: 'links', contributes: [contributeOpened(SHELL_PROVIDERS, make)] }), points({ 'shell.providers': '1.0' }), ctx);
    expect(providersFor([f], 'openLink').map((p) => p.given.openLink('doc:1', null))).toEqual([true]);
    expect(providersFor([f], 'openLink')).toHaveLength(1);
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('read feature 4’s members as contributions, each given its context with what the point gives', () => {
    const ctx = { person: () => ({ name: 'Ada' }) } as unknown as FeatureClientContext;
    const ran: unknown[] = [];
    const feature = defineClientFeature({
      id: 'old',
      helpGroup: 'Old ways',
      commands: [{ id: 'go', label: 'Go', about: 'document', run: (c, doc) => ran.push([c, doc]) }],
      documentMenu: (c) => [{ label: `${c.path} ${c.source}`, run: () => ran.push(c.person) }],
      fileMenu: (path, c) => [{ label: path, run: () => ran.push(c) }],
      settings: { you: { label: 'Yours', mount: (el, c, at) => { ran.push([c, at ?? null]); return () => undefined; } } },
      folderViews: [{ id: 'board', label: 'Board', offers: (folder) => folder !== '', mount: (el, c) => { ran.push([c.folder(), c.viewKey(), c.person === ctx.person]); return () => undefined; } }],
      pages: [{ id: 'item', label: 'Item', mount: (el, c) => { ran.push(c.arg()); return () => undefined; } }],
      search: { placeholder: 'Find', keys: 'Mod-Shift-f', mount: (el, c) => { ran.push(c.field.query()); return () => undefined; } },
      folderText: (folder, names) => (names.includes('index.md') ? 'index.md' : null),
      themeEditor: { label: 'Theme', mount: () => () => undefined },
    });
    const f = active(feature, points(), ctx);
    const [menus] = shellOf(f, SHELL_MENUS);
    expect(menus!.group).toBe('Old ways');
    menus!.commands![0]!.run!({ path: 'a.md' });
    expect(ran.pop()).toEqual([ctx, { path: 'a.md' }]);
    expect(menus!.documentMenu!({ path: 'a.md', type: {} as never, source: true, view: () => null, header: () => null }).map((e) => (e as { label: string }).label)).toEqual(['a.md true']);
    expect(menus!.fileMenu!('b.md').map((e) => (e as { label: string }).label)).toEqual(['b.md']);

    const el = {} as HTMLElement;
    settingsOf(f).you!.mount(el, { beside: null });
    expect(ran.pop()).toEqual([ctx, null]);
    settingsOf(f).you!.mount(el, { beside: { kind: 'references', component: 'zotero' } });
    expect(ran.pop()).toEqual([ctx, { kind: 'references', component: 'zotero' }]);

    const { folders, pages } = tabsOf([f]);
    expect(folders.map((t) => [t.key, t.view.label, t.view.offers?.('')])).toEqual([['old:board', 'Board', false]]);
    folders[0]!.view.mount(el, { folder: () => 'Book', selection: () => null, folderViews: () => [], viewKey: () => 'old:board', navigation: {} as never });
    expect(ran.pop()).toEqual(['Book', 'old:board', true]);
    pages[0]!.page.mount(el, { arg: () => ({ id: 7 }), navigation: {} as never });
    expect(ran.pop()).toEqual({ id: 7 });

    const [search] = providersFor([f], 'search');
    search!.given.search.mount(el, { query: () => 'words', onQuery: () => () => undefined, focus: () => undefined, onDown: () => () => undefined });
    expect(ran.pop()).toBe('words');
    expect(providersFor([f], 'folderText')[0]!.given.folderText('ch', ['a.md', 'index.md'])).toBe('index.md');
    // A theme editor is offered where its feature is loaded, in use or not.
    expect(themeEditorOf(feature)?.label).toBe('Theme');
  });

  it('fill a slot from the first feature in use that provides it', () => {
    const first = active(defineClientFeature({ id: 'a', citing: () => ({ tag: 'a' }) as never }));
    const second = active(defineClientFeature({ id: 'b', contributes: [contribute(SHELL_PROVIDERS, { citing: () => ({ tag: 'b' }) as never })] }), points({ 'shell.providers': '1.0' }));
    const neither = active(defineClientFeature({ id: 'c', contributes: [contribute(SHELL_SETTINGS, { place: 'workspace', label: 'C', mount: () => () => undefined }), contribute(SHELL_TABS, { shows: 'page', id: 'p', label: 'P', mount: () => () => undefined })] }), points({ 'shell.settings': '1.0', 'shell.tabs': '1.0' }));
    expect(providersFor([neither, first, second], 'citing').map((p) => p.active.feature.id)).toEqual(['a', 'b']);
    expect(settingsOf(neither).workspace?.label).toBe('C');
    expect(tabsOf([neither]).pages.map((p) => p.key)).toEqual(['c:p']);
  });
});
