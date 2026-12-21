// The page's points the core reads (0417 §1, step 4): what a feature's page part contributes to the shell's points
// (`shell.menus`, `shell.settings`, `shell.tabs`, `shell.document-surface`, a provider's point each: `shell.citing`, …),
// the shell's views, the editor's and file marks, where its manifest names the point; one not named, or of another
// major, refused and said. A component built against `shell.providers` 1 (retired, 0434 §5) gives to each provider's
// point through it; one built against `shell.tabs` 1 gives its document tabs as surfaces (0434 §5); one built against
// `shell.menus` 1 gives its menus as 2's, its manifest naming `kuraa.prosemirror` through it (0434 §5).
import { describe, expect, it } from 'vitest';
import { contribute, contributionsAsNewest, definePage, contributionPoint, KURAA_FILE_MARKS, SHELL_CITING, SHELL_FOLDER_TEXT, SHELL_MENUS, SHELL_MENUS_2, SHELL_OPEN_LINK, SHELL_PROVIDERS, SHELL_DOCUMENT_SURFACE, SHELL_SEARCH, SHELL_SETTINGS, SHELL_TABS, SHELL_TABS_2, type Contribution, type FeaturePoints, type FeatureStatus, type FileMarks, type ShellMenus } from '@kuraa-writer/page-kit';
import { EDITOR_FOOTER } from '@kuraa-writer/editor/contract';
import { contributedTo, contributes, folderTextFrom, ownTo, pointRefusals, providerFor, providersFor, settingsOf, slotProvided, surfaceToTurnOn, tabsOf } from '../src/pointsInUse.js';
import { PAGE_SERVED, pageAsServed } from '../src/pointsServed.js';
import { namesPoint, type ActiveFeature } from '../src/features.js';

const points = (p: Partial<FeaturePoints> = {}): FeaturePoints => ({ requires: {}, uses: {}, provides: {}, may: [], ...p });
const status = (id: string, p?: FeaturePoints): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null, ...(p ? { points: p } : {}) });
/** A feature in use whose page part contributed these, its manifest's points `p` (none: not said yet). */
const active = (id: string, contributions: readonly Contribution[], p?: FeaturePoints): ActiveFeature =>
  ({ feature: { id, navigation: false, contributes: contributions, leftOut: [], services: () => null, start: () => () => undefined }, status: status(id, p), ctx: {} as never });

describe('the points the core reads', () => {
  it('take a feature’s own contributions where its manifest names the point', () => {
    const labels = active('labels', [contribute(KURAA_FILE_MARKS, { mark: (p) => (p === 'a.md' ? { label: 'Draft' } : null) })], points({ uses: { 'kuraa.file-marks': '1.0' } }));
    const notes = active('notes', [contribute(SHELL_MENUS_2, { group: 'Notes', commands: [{ id: 'note', label: 'Note' }] })], points({ requires: { 'shell.menus': '2.0' } }));
    expect(contributedTo([labels, notes], KURAA_FILE_MARKS).map(({ active: a, value }) => [a.feature.id, value.mark('a.md')?.label ?? null])).toEqual([['labels', 'Draft']]);
    expect(ownTo(notes, SHELL_MENUS_2).map((m) => m.group)).toEqual(['Notes']);
    expect(contributes(labels, KURAA_FILE_MARKS)).toBe(true);
    expect(contributes(labels, EDITOR_FOOTER)).toBe(false);
  });

  it('refuse a feature’s own contributions its manifest does not name, or of another major, and say so', () => {
    const unnamed = active('quiet', [contribute(KURAA_FILE_MARKS, { mark: () => ({ label: 'x' }) })], points());
    const other = active('later', [contribute(contributionPoint<FileMarks>('kuraa.file-marks', 2), { mark: () => ({ label: 'x' }) })], points({ uses: { 'kuraa.file-marks': '2.0' } }));
    const hushed = active('hush', [contribute(SHELL_MENUS_2, { commands: [{ id: 'hush', label: 'Hush' }] })], points());
    const shellLater = active('menus', [contribute(contributionPoint<ShellMenus>('shell.menus', 3), { group: 'Later' })], points({ requires: { 'shell.menus': '3.0' } }));
    expect(contributedTo([unnamed, other], KURAA_FILE_MARKS)).toEqual([]);
    expect(ownTo(hushed, SHELL_MENUS_2)).toEqual([]);
    expect(ownTo(shellLater, SHELL_MENUS_2)).toEqual([]);
    expect(pointRefusals([unnamed, other, hushed, shellLater]).map((r) => [r.feature, r.text])).toEqual([
      ['quiet', expect.stringContaining('its manifest does not name it ("uses": { "kuraa.file-marks": "1.0" })')],
      ['later', expect.stringContaining('written for kuraa.file-marks@2')],
      // A shell's point is named in "requires".
      ['hush', expect.stringContaining('its manifest does not name it ("requires": { "shell.menus": "2.0" })')],
      ['menus', expect.stringContaining('written for shell.menus@3')],
    ]);
    // Before the host has said a manifest (navigation as the page starts), a feature's own are taken.
    expect(contributedTo([active('quiet', unnamed.feature.contributes)], KURAA_FILE_MARKS)).toHaveLength(1);
  });

  it('a folder’s text: one choice for both halves, among those naming either, in the host’s order (1000 K10)', () => {
    // The host's half only (kuraa.folder-text), listed first; the page's (shell.folder-text) after; one naming neither.
    const all = [
      status('host-half', points({ uses: { 'kuraa.folder-text': '1.0' } })),
      status('other', points({})),
      status('page-half', points({ requires: { 'shell.folder-text': '1.0' } })),
      // The host has not said its manifest: taken where it gives the page's half.
      status('early'),
    ];
    const on = () => true;
    expect(folderTextFrom(all, on, ['page-half', 'early'])).toEqual({ candidates: ['host-half', 'page-half', 'early'], used: 'host-half' });
    expect(folderTextFrom(all, on, ['page-half'], 'page-half').used).toBe('page-half');
    // The chosen one not in use: the first that is.
    expect(folderTextFrom(all, (s) => s.id !== 'host-half', ['page-half'], 'host-half')).toEqual({ candidates: ['page-half'], used: 'page-half' });
    expect(folderTextFrom([], on, []).used).toBeUndefined();
  });

  it('fill a slot from the first feature in use that provides it; a feature’s settings panels and tabs by their places', () => {
    const shell = (...ids: string[]) => points({ requires: Object.fromEntries(ids.map((x) => [x, x === 'shell.tabs' ? '2.0' : '1.0'])) });
    const first = active('a', [contribute(SHELL_CITING, { citing: () => ({ tag: 'a' }) })], shell('shell.citing'));
    const second = active('b', [contribute(SHELL_CITING, { citing: () => ({ tag: 'b' }) }), contribute(SHELL_FOLDER_TEXT, { folderText: (_f, names) => (names.includes('index.md') ? 'index.md' : null) })], shell('shell.citing', 'shell.folder-text'));
    const neither = active('c', [
      contribute(SHELL_SETTINGS, { place: 'workspace', label: 'C', mount: () => () => undefined }),
      contribute(SHELL_SETTINGS, { place: 'workspace', label: 'Later', mount: () => () => undefined }),
      contribute(SHELL_TABS_2, { shows: 'page', id: 'p', label: 'P', mount: () => () => undefined }),
      contribute(SHELL_TABS_2, { shows: 'folder', id: 'board', label: 'Board', mount: () => () => undefined }),
      contribute(SHELL_DOCUMENT_SURFACE, { id: 'plain', label: 'Plain', mount: () => () => undefined }),
    ], shell('shell.settings', 'shell.tabs', 'shell.document-surface'));
    expect(providersFor([neither, first, second], 'citing').map((p) => p.active.feature.id)).toEqual(['a', 'b']);
    expect(providersFor([first, second], 'folderText')[0]!.given.folderText('ch', ['a.md', 'index.md'])).toBe('index.md');
    expect(slotProvided('folderText', providerFor([first, second], 'folderText')!.given)!('ch', ['index.md'])).toBe('index.md');
    expect(slotProvided('citing', providerFor([first, second], 'citing', 'b')!.given)!()).toEqual({ tag: 'b' });
    expect(settingsOf(neither).workspace?.label).toBe('C');
    expect(settingsOf(null)).toEqual({});
    const { folders, pages, documents } = tabsOf([neither]);
    expect(pages.map((p) => p.key)).toEqual(['c:p']);
    expect(folders.map((t) => [t.key, t.view.label])).toEqual([['c:board', 'Board']]);
    expect(documents.map((d) => d.key)).toEqual(['c:plain']);
  });

  it('take a document surface only from a feature whose manifest names shell.document-surface (0434 §5)', () => {
    const surface = contribute(SHELL_DOCUMENT_SURFACE, { id: 'plain', label: 'Plain', mount: () => () => undefined });
    const tabsOnly = active('tabs', [surface], points({ requires: { 'shell.tabs': '2.0' } }));
    expect(tabsOf([tabsOnly]).documents).toEqual([]);
    expect(pointRefusals([tabsOnly]).map((r) => r.text)).toEqual([expect.stringContaining('its manifest does not name it ("requires": { "shell.document-surface": "1.0" })')]);
  });

  it('read a component built against shell.tabs 1 as giving its document tabs as surfaces, its manifest naming the point through it (0434 §5)', () => {
    const named = { requires: { 'kuraa.page': '6.0', 'shell.tabs': '1.0' } };
    const mounted: string[] = [];
    const page = pageAsServed(definePage('old', () => ({
      contributes: [
        contribute(SHELL_TABS, { shows: 'folder', id: 'board', label: 'Board', mount: () => () => undefined }),
        contribute(SHELL_TABS, { shows: 'document', id: 'plain', label: 'Plain', opens: (type) => type.id === 'plain', mount: (_e, frame) => (mounted.push(frame.path), () => undefined) }),
      ],
    })), named);
    const contributes = page.page({} as never)!.contributes!;
    expect(contributes.map((c) => c.point)).toEqual([SHELL_TABS_2, SHELL_DOCUMENT_SURFACE]);
    const old = active('old', contributes, points(named));
    expect(pointRefusals([old])).toEqual([]);
    const { folders, documents } = tabsOf([old]);
    expect(folders.map((t) => t.key)).toEqual(['old:board']);
    expect(documents.map((d) => [d.key, d.tab.label, 'shows' in d.tab])).toEqual([['old:plain', 'Plain', false]]);
    expect(documents[0]!.tab.opens!({ id: 'plain' } as never)).toBe(true);
    documents[0]!.tab.mount({} as never, { path: 'a.txt' } as never);
    expect(mounted).toEqual(['a.txt']);
    // As the page reads any half's contributions: the same through the kits' tables.
    expect(contributionsAsNewest(PAGE_SERVED, [contribute(SHELL_TABS, { shows: 'page', id: 'p', label: 'P', mount: () => () => undefined })]).map((c) => c.point)).toEqual([SHELL_TABS_2]);
  });

  it('take a provider only for a point its manifest names (0434 §5)', () => {
    const search = { placeholder: 'Find', mount: () => () => undefined };
    const named = active('named', [contribute(SHELL_SEARCH, search)], points({ requires: { 'shell.search': '1.0' } }));
    // Names a provider's point, but not this one.
    const other = active('other', [contribute(SHELL_SEARCH, search)], points({ requires: { 'shell.citing': '1.0' } }));
    expect(providersFor([other, named], 'search').map((p) => p.active.feature.id)).toEqual(['named']);
    expect(pointRefusals([other]).map((r) => r.text)).toEqual([expect.stringContaining('its manifest does not name it ("requires": { "shell.search": "1.0" })')]);
  });

  it('read a component built against shell.providers 1 as giving to each provider’s point, its manifest naming them through it (0434 §5)', () => {
    const named = { requires: { 'kuraa.page': '5.0', 'shell.providers': '1.0' } };
    const page = pageAsServed(definePage('old', () => ({ contributes: [contribute(SHELL_PROVIDERS, { openLink: (href) => href === 'old:x', folderText: () => 'index.md' })] })), named);
    const contributes = page.page({} as never)!.contributes!;
    expect(contributes.map((c) => c.point)).toEqual([SHELL_OPEN_LINK, SHELL_FOLDER_TEXT]);
    const old = active('old', contributes, points(named));
    expect(pointRefusals([old])).toEqual([]);
    expect(providerFor([old], 'openLink')!.given.openLink('old:x', null)).toBe(true);
    expect(providerFor([old], 'folderText')!.given.folderText('ch', [])).toBe('index.md');
    expect(providersFor([old], 'citing')).toEqual([]);
    // As the page reads any half's contributions: the same through the kits' tables.
    expect(contributionsAsNewest(PAGE_SERVED, [contribute(SHELL_PROVIDERS, { openLink: () => false })]).map((c) => c.point.id)).toEqual(['shell.open-link']);
  });

  it('read a component built against shell.menus 1 as giving to 2, its manifest naming kuraa.prosemirror through it (0434 §5)', () => {
    const named = { requires: { 'kuraa.page': '6.0', 'shell.menus': '1.0' } };
    const menus: ShellMenus = { group: 'Old', commands: [{ id: 'old', label: 'Old' }], documentMenu: (doc) => [{ note: doc.view() ? 'a view' : 'no view' }] };
    const page = pageAsServed(definePage('old', () => ({ contributes: [contribute(SHELL_MENUS, menus)] })), named);
    const contributes = page.page({} as never)!.contributes!;
    expect(contributes.map((c) => c.point)).toEqual([SHELL_MENUS_2]);
    const old = active('old', contributes, points(named));
    expect(pointRefusals([old])).toEqual([]);
    // The same contribution, read as 2's: its ⋯ menu given the view as before.
    expect(ownTo(old, SHELL_MENUS_2)).toEqual([menus]);
    expect(namesPoint(points(named), 'kuraa.prosemirror')).toBe(true);
    expect(namesPoint(points({ requires: { 'shell.menus': '2.0' } }), 'kuraa.prosemirror')).toBe(false);
    // Not through the harness: an old contribution is of a major the page no longer reads.
    expect(pointRefusals([active('raw', [contribute(SHELL_MENUS, menus)], points(named))]).map((r) => r.text)).toEqual([expect.stringContaining('written for shell.menus@1')]);
  });
});

describe('where no surface opens a document', () => {
  it('Settings is opened at a component not in use whose manifest names the surface’s point, Kuraa’s own first (0613 §4.8)', () => {
    const surface = points({ requires: { 'shell.document-surface': '1.0' } });
    const list = [status('outline', points()), status('studio', surface), status('words', surface), status('editor', surface)];
    // Kuraa's own as their manifests are listed (its editor first), before another's; one in use is not offered.
    expect(surfaceToTurnOn(list, new Set(), ['editor', 'words'])).toBe('editor');
    expect(surfaceToTurnOn(list, new Set(['editor']), ['editor', 'words'])).toBe('words');
    expect(surfaceToTurnOn(list, new Set(['editor', 'words']), ['editor', 'words'])).toBe('studio');
    // Its points as its manifest passed with it say them, before the host has said.
    expect(surfaceToTurnOn([status('editor')], new Set(), ['editor'], () => surface)).toBe('editor');
    expect(surfaceToTurnOn([status('outline', points())], new Set(), [])).toBeNull();
  });
});
