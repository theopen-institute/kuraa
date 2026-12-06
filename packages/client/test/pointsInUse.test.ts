// The page's points the core reads (0417 §1, step 4): what a feature's page part contributes to the shell's points
// (`shell.menus`, `shell.settings`, `shell.tabs`, `shell.providers`), the shell's views, the editor's and file marks,
// where its manifest names the point; one not named, or of another major, refused and said.
import { describe, expect, it } from 'vitest';
import { contribute, extensionPoint, KURAA_FILE_MARKS, SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_TABS, type Contribution, type FeaturePoints, type FeatureStatus, type FileMarks, type ShellMenus } from '@kuraa-writer/feature-kit/client';
import { EDITOR_FOOTER } from '@kuraa-writer/editor/contract';
import { contributedTo, contributes, ownTo, pointRefusals, providersFor, settingsOf, tabsOf } from '../src/pointsInUse.js';
import type { ActiveFeature } from '../src/features.js';

const points = (p: Partial<FeaturePoints> = {}): FeaturePoints => ({ requires: {}, uses: {}, provides: {}, may: [], ...p });
const status = (id: string, p?: FeaturePoints): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null, ...(p ? { points: p } : {}) });
/** A feature in use whose page part contributed these, its manifest's points `p` (none: not said yet). */
const active = (id: string, contributions: readonly Contribution[], p?: FeaturePoints): ActiveFeature =>
  ({ feature: { id, navigation: false, contributes: contributions, services: () => null, start: () => () => undefined }, status: status(id, p), ctx: {} as never });

describe('the points the core reads', () => {
  it('take a feature’s own contributions where its manifest names the point', () => {
    const labels = active('labels', [contribute(KURAA_FILE_MARKS, { mark: (p) => (p === 'a.md' ? { label: 'Draft' } : null) })], points({ uses: { 'kuraa.file-marks': '1.0' } }));
    const notes = active('notes', [contribute(SHELL_MENUS, { group: 'Notes', commands: [{ id: 'note', label: 'Note' }] })], points({ requires: { 'shell.menus': '1.0' } }));
    expect(contributedTo([labels, notes], KURAA_FILE_MARKS).map(({ active: a, value }) => [a.feature.id, value.mark('a.md')?.label ?? null])).toEqual([['labels', 'Draft']]);
    expect(ownTo(notes, SHELL_MENUS).map((m) => m.group)).toEqual(['Notes']);
    expect(contributes(labels, KURAA_FILE_MARKS)).toBe(true);
    expect(contributes(labels, EDITOR_FOOTER)).toBe(false);
  });

  it('refuse a feature’s own contributions its manifest does not name, or of another major, and say so', () => {
    const unnamed = active('quiet', [contribute(KURAA_FILE_MARKS, { mark: () => ({ label: 'x' }) })], points());
    const other = active('later', [contribute(extensionPoint<FileMarks>('kuraa.file-marks', 2), { mark: () => ({ label: 'x' }) })], points({ uses: { 'kuraa.file-marks': '2.0' } }));
    const hushed = active('hush', [contribute(SHELL_MENUS, { commands: [{ id: 'hush', label: 'Hush' }] })], points());
    const shellLater = active('menus', [contribute(extensionPoint<ShellMenus>('shell.menus', 2), { group: 'Later' })], points({ requires: { 'shell.menus': '2.0' } }));
    expect(contributedTo([unnamed, other], KURAA_FILE_MARKS)).toEqual([]);
    expect(ownTo(hushed, SHELL_MENUS)).toEqual([]);
    expect(ownTo(shellLater, SHELL_MENUS)).toEqual([]);
    expect(pointRefusals([unnamed, other, hushed, shellLater]).map((r) => [r.feature, r.text])).toEqual([
      ['quiet', expect.stringContaining('its manifest does not name it ("uses": { "kuraa.file-marks": "1.0" })')],
      ['later', expect.stringContaining('written for kuraa.file-marks@2')],
      // A shell's point is named in "requires".
      ['hush', expect.stringContaining('its manifest does not name it ("requires": { "shell.menus": "1.0" })')],
      ['menus', expect.stringContaining('written for shell.menus@2')],
    ]);
    // Before the host has said a manifest (navigation as the page starts), a feature's own are taken.
    expect(contributedTo([active('quiet', unnamed.feature.contributes)], KURAA_FILE_MARKS)).toHaveLength(1);
  });

  it('fill a slot from the first feature in use that provides it; a feature’s settings panels and tabs by their places', () => {
    const shell = (...ids: string[]) => points({ requires: Object.fromEntries(ids.map((x) => [x, '1.0'])) });
    const first = active('a', [contribute(SHELL_PROVIDERS, { citing: () => ({ tag: 'a' }) as never })], shell('shell.providers'));
    const second = active('b', [contribute(SHELL_PROVIDERS, { citing: () => ({ tag: 'b' }) as never, folderText: (_f, names) => (names.includes('index.md') ? 'index.md' : null) })], shell('shell.providers'));
    const neither = active('c', [
      contribute(SHELL_SETTINGS, { place: 'workspace', label: 'C', mount: () => () => undefined }),
      contribute(SHELL_SETTINGS, { place: 'workspace', label: 'Later', mount: () => () => undefined }),
      contribute(SHELL_TABS, { shows: 'page', id: 'p', label: 'P', mount: () => () => undefined }),
      contribute(SHELL_TABS, { shows: 'folder', id: 'board', label: 'Board', mount: () => () => undefined }),
    ], shell('shell.settings', 'shell.tabs'));
    expect(providersFor([neither, first, second], 'citing').map((p) => p.active.feature.id)).toEqual(['a', 'b']);
    expect(providersFor([first, second], 'folderText')[0]!.given.folderText('ch', ['a.md', 'index.md'])).toBe('index.md');
    expect(settingsOf(neither).workspace?.label).toBe('C');
    expect(settingsOf(null)).toEqual({});
    const { folders, pages } = tabsOf([neither]);
    expect(pages.map((p) => p.key)).toEqual(['c:p']);
    expect(folders.map((t) => [t.key, t.view.label])).toEqual([['c:board', 'Board']]);
  });
});
