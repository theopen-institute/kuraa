// The frozen test components (0434 §7): for each kit, one small component built against its current major, its build
// committed (dev/tools/component-test/frozen/<kit>-<major>/built/) and never made again, run here against today's host
// and page, so that "the major it was built against still works" is a tested claim from now on. At a point's new major
// a new one is built beside the old (frozen/build.mjs), and the old kept: it is then served through the translation
// (0434 §4), and this test says whether it still runs. feature-kit, the base, has no point of its own: every frozen
// component with code uses it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EditorState } from 'prosemirror-state';
import type { Page } from '@kuraa-writer/page-kit';
import { SHELL_DOCUMENT_SURFACE, SHELL_FOLDER_TEXT, SHELL_MENUS_2, SHELL_OPEN_LINK, SHELL_SURFACES_2, SHELL_TABS_2 } from '@kuraa-writer/page-kit';
import { namedAs } from '@kuraa-writer/feature-kit';
import type { DocumentType } from '@kuraa-writer/format-kit';
import type { EditorFormat, EditorView } from '@kuraa-writer/prosemirror-kit';
import { loadComponents, startHost } from '../../../../core/host/test/kuraa-host.js';
import { PAGE_SERVED, pageAsServed } from '../../../../core/client/src/pointsServed.js';
import { checkComponent, startTestHost, type TestHost } from '../src/index.js';
import { contributionsOf, fakeDocumentTabFrame, fakeFooterDocument, fakePageContext, fakePlatform, fakeSurfaceDocument, fakeSurfaceFrame, PLAIN_PARAGRAPHS } from '../src/fakes.js';

const FROZEN = join(import.meta.dirname, '../frozen');
const DIRS = readdirSync(FROZEN, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(FROZEN, e.name)).sort();
const manifest = (name: string) => (JSON.parse(readFileSync(join(FROZEN, name, 'package.json'), 'utf8')) as { kuraa: { requires?: { [p: string]: string }; uses?: { [p: string]: string }; may?: string[] } }).kuraa;
/** A frozen component's built module, as the page or the host imports it. */
const built = async <T>(name: string, file: string): Promise<T> => ((await import(pathToFileURL(join(FROZEN, name, 'built', file)).href)) as { default: T }).default;

/** A ProseMirror view as a frozen half reads it (its state's document), over a fake document of paragraphs. */
const viewOf = (text: string) => ({ state: EditorState.create({ doc: PLAIN_PARAGRAPHS.parse(text).doc }) }) as unknown as EditorView;

let host: TestHost;
beforeAll(async () => {
  host = await startTestHost({ components: DIRS, files: { 'notes/a.frozen': 'one\ntwo\n', 'notes/b.frozenpm': 'three\n' } });
}, 60_000);
afterAll(async () => host?.close());

describe('the frozen components (0434 §7)', () => {
  it('are one for each kit with points, at its current major', () => {
    expect(DIRS.map((d) => d.slice(FROZEN.length + 1))).toEqual(['format-kit-5', 'host-kit-1', 'host-kit-1-person', 'language-kit-1', 'page-kit-1', 'page-kit-1-menus', 'page-kit-1-providers', 'page-kit-1-surfaces', 'page-kit-1-tabs', 'platform-kit-1', 'prosemirror-kit-1', 'run-kit-1', 'theme-kit-1']);
  });

  it('are each loaded by today’s host, as they were built', async () => {
    // Each given the host as one: none refused (the host started with them all), each by its id.
    const loaded = await loadComponents(DIRS, { tolerant: true, from: 'folder' });
    expect(loaded.components.map((c) => [c.id, c.problem]).sort()).toEqual(
      ['frozen.edited', 'frozen.format', 'frozen.host', 'frozen.language', 'frozen.menus', 'frozen.page', 'frozen.person', 'frozen.platform', 'frozen.providers', 'frozen.run', 'frozen.surfaces', 'frozen.tabs', 'frozen.theme'].map((id) => [id, null]),
    );
  });

  it('pass today’s check of their build and manifest (a major only served is said, not refused)', async () => {
    for (const dir of DIRS) {
      const problems = (await checkComponent(dir, { sources: false })).filter((p) => !p.includes('serves only through a translation'));
      expect(problems, dir).toEqual([]);
    }
  }, 60_000);
});

describe('host-kit 1 and feature-kit 6: a host half', () => {
  it('answers its route with what its context gives', async () => {
    expect(await host.json('/api/features/frozen.host/hello?name=Ada')).toEqual({ hello: 'Hello, Ada', id: 'frozen.host', settings: {} });
  });
});

describe('host-kit 1 before kuraa.host’s split (0434 §5): a person part, a credential and a download', () => {
  it('are given its workspace part through kuraa.host 5, as before (a credential none kept here, a download not fetched)', async () => {
    expect(await host.json('/api/features/frozen.person/workspace-given')).toEqual({ part: 'workspace', credential: null, download: 'absent' });
  });

  it('has its part for the person made, where a host manages its person, and given them too', async () => {
    const before = process.env.KURAA_PERSON;
    const person = mkdtempSync(join(tmpdir(), 'kuraa-frozen-person-'));
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-frozen-person-ws-'));
    process.env.KURAA_PERSON = join(person, 'person.json');
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const running = await startHost({ dir, managePerson: true, features: [], run: { engines: [], components: [join(FROZEN, 'host-kit-1-person')] } });
    try {
      const r = await fetch(`${running.url}/api/features/frozen.person/person-given`, { headers: { authorization: `Bearer ${running.token}` } });
      expect(await r.json()).toEqual({ part: 'person', credential: null, download: 'absent' });
    } finally {
      await running.close();
      if (before === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = before;
      rmSync(dir, { recursive: true, force: true });
      rmSync(person, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('format-kit 5 and prosemirror-kit 1: formats', () => {
  it('give today’s host their types', async () => {
    const { files } = await host.json<{ files: { path: string; type: string | null }[] }>('/api/tree');
    expect(files.filter((f) => f.path.startsWith('notes/')).map((f) => [f.path, f.type])).toEqual([['notes/a.frozen', 'frozen.notes'], ['notes/b.frozenpm', 'frozen.edited']]);
  });

  it('give today’s editor a module whose plugins run', async () => {
    const format = await built<EditorFormat>('prosemirror-kit-1', 'client.js');
    const type = format.type as DocumentType;
    const ctx = { schema: type.schema, readOnly: false, history: { undo: () => false, redo: () => false }, isRemote: () => false, ui: {} as never, service: () => null };
    const plugins = format.editor!.plugins!(ctx);
    let state = EditorState.create({ doc: type.parse('three\n').doc, plugins });
    state = state.apply(state.tr.insertText('x', 1));
    expect(plugins[0]!.getState(state)).toBe(1);
  });
});

describe('page-kit 1 and platform-kit 1: page halves', () => {
  it('are served to the page by today’s host', async () => {
    const { clients } = await host.json<{ clients: { id: string; requires: { [p: string]: string } }[] }>('/api/component-clients');
    expect(clients.map((c) => [c.id, c.requires]).sort()).toEqual([
      ['frozen.edited', manifest('prosemirror-kit-1').requires],
      ['frozen.menus', manifest('page-kit-1-menus').requires],
      ['frozen.page', manifest('page-kit-1').requires],
      ['frozen.platform', manifest('platform-kit-1').requires],
      ['frozen.providers', manifest('page-kit-1-providers').requires],
      ['frozen.surfaces', manifest('page-kit-1-surfaces').requires],
      ['frozen.tabs', manifest('page-kit-1-tabs').requires],
    ]);
  });

  it('contribute to the shell’s menus, as today’s page runs a page half (through its harness, 0434 §4)', async () => {
    const page = pageAsServed(await built<Page>('page-kit-1', 'client.js'), manifest('page-kit-1'));
    const ctx = fakePageContext({ id: 'frozen.page', may: manifest('page-kit-1').may });
    const [menus] = contributionsOf(ctx.start(page), SHELL_MENUS_2);
    menus!.commands!.find((c) => c.id === 'frozen-say')!.run!();
    expect(ctx.notified).toEqual([{ text: 'From a frozen page half.', kind: 'info', document: false }]);
    expect(menus!.documentMenu!(fakeFooterDocument({ path: 'a.md' }))).toEqual([{ note: 'Frozen, at a.md', testid: 'frozen-page' }]);
  });

  it('give the page’s slots through shell.providers 1, retired, as contributions to each provider’s point (0434 §5)', async () => {
    const page = pageAsServed(await built<Page>('page-kit-1-providers', 'client.js'), manifest('page-kit-1-providers'));
    const ctx = fakePageContext({ id: 'frozen.providers', may: manifest('page-kit-1-providers').may });
    const part = ctx.start(page);
    expect((part?.contributes ?? []).map((c) => c.point.id)).toEqual(['shell.open-link', 'shell.folder-text']);
    const [text] = contributionsOf(part, SHELL_FOLDER_TEXT);
    expect(text!.folderText('ch', ['a.md', 'frozen.md'])).toBe('frozen.md');
    expect(text!.folderText('ch', ['a.md'])).toBeNull();
    const [links] = contributionsOf(part, SHELL_OPEN_LINK);
    expect(links!.openLink('https://example.org', null)).toBe(false);
    expect(links!.openLink('frozen:here', 'a.md')).toBe(true);
    expect(ctx.notified).toEqual([{ text: 'Opened frozen:here', kind: 'info', document: false }]);
  });

  it('give a document’s surface through shell.tabs 1 as a contribution to shell.document-surface, a folder’s view to shell.tabs 2 (0434 §5)', async () => {
    const page = pageAsServed(await built<Page>('page-kit-1-tabs', 'client.js'), manifest('page-kit-1-tabs'));
    const ctx = fakePageContext({ id: 'frozen.tabs' });
    const part = ctx.start(page);
    expect((part?.contributes ?? []).map((c) => c.point)).toEqual([SHELL_TABS_2, SHELL_DOCUMENT_SURFACE]);
    const [folder] = contributionsOf(part, SHELL_TABS_2);
    const shown = { textContent: '' } as HTMLElement;
    folder!.mount(shown, { folder: () => 'notes' } as never);
    expect([folder!.shows, folder!.id, shown.textContent]).toEqual(['folder', 'list', 'Folder notes']);
    const [surface] = contributionsOf(part, SHELL_DOCUMENT_SURFACE);
    expect([surface!.id, surface!.label, surface!.opens!({ id: 'frozen-plain' } as DocumentType), surface!.opens!({ id: 'markdown' } as DocumentType)]).toEqual(['plain', 'Frozen surface', true, false]);
    const frame = fakeDocumentTabFrame({ path: 'notes/a.txt' });
    const drawn = { textContent: '' } as HTMLElement;
    const stop = surface!.mount(drawn, frame);
    expect(frame.document()?.path).toBe('notes/a.txt');
    expect(frame.document()?.text()).toBe('Document notes/a.txt');
    stop();
    expect(frame.document()).toBeNull();
  });

  it('give surfaces through shell.surfaces 1 that read the editor’s views, named kuraa.prosemirror 1.2 through it (0434 §5)', async () => {
    const named = manifest('page-kit-1-surfaces');
    expect(namedAs(PAGE_SERVED, named.requires!)).toMatchObject({ 'shell.surfaces': '1.2', 'kuraa.prosemirror': '1.2' });
    const part = fakePageContext({ id: 'frozen.surfaces' }).start(pageAsServed(await built<Page>('page-kit-1-surfaces', 'client.js'), named));
    expect((part?.contributes ?? []).map((c) => c.point)).toEqual([SHELL_SURFACES_2, SHELL_SURFACES_2]);
    const [beside, over] = contributionsOf(part, SHELL_SURFACES_2);
    const view = viewOf('one two\n\nthree');
    // Beside the document: its view, and none while it has none.
    const document = fakeSurfaceDocument({ path: 'a.txt', view });
    const drawn = { textContent: '' } as HTMLElement;
    const stop = beside!.mount(drawn, fakeSurfaceFrame({ id: 'frozen.surfaces', document }));
    expect(drawn.textContent).toBe('Beside: one twothree');
    document.change({ view: null });
    expect(drawn.textContent).toBe('Beside: none');
    if (typeof stop === 'function') stop('done');
    // Over an editor: its frame's editor.
    const shown = { textContent: '' } as HTMLElement;
    over!.mount(shown, fakeSurfaceFrame({ id: 'frozen.surfaces.over', editor: view }));
    expect([over!.place, shown.textContent]).toEqual([{ layer: 'over-editor' }, 'Over: one twothree']);
  });

  it('give the ⋯ menu a line through shell.menus 1 that reads the editor’s view, named kuraa.prosemirror 1.2 through it (0434 §5)', async () => {
    const named = manifest('page-kit-1-menus');
    expect(namedAs(PAGE_SERVED, named.requires!)).toMatchObject({ 'shell.menus': '1.0', 'kuraa.prosemirror': '1.2' });
    const part = fakePageContext({ id: 'frozen.menus' }).start(pageAsServed(await built<Page>('page-kit-1-menus', 'client.js'), named));
    const [menus] = contributionsOf(part, SHELL_MENUS_2);
    expect(menus!.group).toBe('Frozen menus');
    expect(menus!.documentMenu!(fakeFooterDocument({ path: 'a.txt', view: viewOf('one two\n\nthree') }))).toEqual([{ note: '2 words in a.txt', testid: 'frozen-menus' }]);
    expect(menus!.documentMenu!(fakeFooterDocument({ path: 'a.txt' }))).toEqual([{ note: 'No view of a.txt', testid: 'frozen-menus' }]);
  });

  it('ask the device’s service in the version they name', async () => {
    const platform = fakePlatform();
    const ctx = fakePageContext({ id: 'frozen.platform', platform });
    ctx.start(pageAsServed(await built<Page>('platform-kit-1', 'client.js'), manifest('platform-kit-1')));
    ctx.moment('dropped');
    ctx.moment('refused');
    expect(platform.calls.map((c) => [c.member, ...c.args])).toEqual([['impact', 'light'], ['notice', 'error']]);
  });
});

describe('theme-kit 1 and language-kit 1: data', () => {
  it('a theme, offered by today’s host', async () => {
    const { themes } = await host.json<{ themes: { id: string; theme: { label: string } }[] }>('/api/themes');
    expect(themes.find((t) => t.id === 'frozen.theme')?.theme.label).toBe('Frozen');
  });

  it('a language pack, offered by today’s host', async () => {
    const { languages } = await host.json<{ languages: { id: string; locale: string }[] }>('/api/languages');
    expect(languages).toContainEqual(expect.objectContaining({ id: 'frozen.language', locale: 'fr' }));
  });
});

describe('run-kit: a device’s contribution', () => {
  it('a tool, listed by today’s host', async () => {
    const listed = JSON.stringify(await host.json('/api/tools'));
    expect(listed).toContain('"frozen.tool"');
  });
});
