// Feature 5.0's page parts (0417 §3, step 4a): `definePage`'s function called with its context as the feature comes into
// use, its contributions joining what the core reads from contributions, its styles on the page while it is on, its
// `close` and every subscription undone as it goes out of use; what writes refused where its manifest's `may` lacks it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef } from 'vue';
import { contribute, definePage, contributionPoint, type FeaturePoints, type FeatureStatus, type PageContext } from '@kuraa-writer/page-kit';
import { useFeatureHost } from '../src/featureHost.js';
import type { HostApi } from '../src/api.js';

const points = (o: Partial<FeaturePoints> = {}): FeaturePoints => ({ requires: {}, uses: {}, provides: {}, may: [], ...o });
const status = (id: string, p: Partial<FeaturePoints> = {}, settings = {}): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings, mayChange: true, companions: [], me: null, points: points(p) });

const SHELF = contributionPoint<{ name: string }>('shelf.books', 1);

describe('a page part (definePage)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts as its feature comes into use, its contributions read as any feature’s, and stops as it goes', async () => {
    const heads: { css: string; feature: string }[] = [];
    vi.stubGlobal('document', {
      createElement: () => {
        const el = { dataset: {} as { feature?: string }, textContent: '', remove: () => heads.splice(heads.findIndex((h) => h.css === el.textContent), 1) };
        return el;
      },
      head: { append: (el: { dataset: { feature: string }; textContent: string }) => heads.push({ css: el.textContent, feature: el.dataset.feature }) },
    });
    let list = [status('shelf', { provides: { 'shelf.books': '1.0' } }), status('acme.page', { uses: { 'shelf.books': '1.0' } }, { colour: 'red' })];
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => list } as unknown as HostApi);
    let given: PageContext | null = null;
    const log: string[] = [];
    const page = definePage('acme.page', (ctx) => {
      given = ctx;
      log.push('started');
      ctx.onMessage(() => undefined);
      ctx.settings.onChanged((s) => log.push(`settings ${JSON.stringify(s)}`));
      return {
        contributes: [contribute(SHELF, { name: 'Middlemarch' })],
        styles: '.acme { color: red }',
        close: () => log.push('closed'),
      };
    });
    const shelf = definePage('shelf', () => ({}));
    const host = useFeatureHost({
      clients: () => ({ shelf, 'acme.page': page }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(host.features.value.length).toBe(2));
    await nextTick();
    expect(log).toEqual(['started']);
    expect(given!.settings.get()).toEqual({ colour: 'red' });
    expect(heads).toEqual([{ css: '.acme { color: red }', feature: 'acme.page' }]);
    // Its contribution reaches the point's feature.
    const shelfCtx = host.features.value.find((f) => f.feature.id === 'shelf')!.ctx;
    expect(shelfCtx.contributions(SHELF).map((c) => `${c.from} ${c.value.name}`)).toEqual(['acme.page Middlemarch']);

    // Its settings changed by someone: told. The same answer again: not.
    list = [list[0]!, status('acme.page', { uses: { 'shelf.books': '1.0' } }, { colour: 'blue' })];
    await host.load();
    await nextTick();
    await host.load();
    await nextTick();
    expect(log).toEqual(['started', 'settings {"colour":"blue"}']);

    // Turned off: closed, its styles gone, its contributions withdrawn, what it heard undone.
    list = [list[0]!];
    await host.load();
    await nextTick();
    expect(log).toEqual(['started', 'settings {"colour":"blue"}', 'closed']);
    expect(heads).toEqual([]);
    expect(shelfCtx.contributions(SHELF)).toEqual([]);
    // Back on: started again, with its contributions; its settings changing told once, to the new start alone.
    list = [list[0]!, status('acme.page', { uses: { 'shelf.books': '1.0' } }, { colour: 'blue' })];
    await host.load();
    await nextTick();
    expect(log.filter((l) => l === 'started')).toHaveLength(2);
    expect(shelfCtx.contributions(SHELF)).toHaveLength(1);
    list = [list[0]!, status('acme.page', { uses: { 'shelf.books': '1.0' } }, { colour: 'green' })];
    await host.load();
    await nextTick();
    expect(log.filter((l) => l.startsWith('settings'))).toEqual(['settings {"colour":"blue"}', 'settings {"colour":"green"}']);
    host.dispose();
    expect(log.at(-1)).toBe('closed');
  });

  it('moves, deletes, makes and arranges files only as its manifest says it may (0417 §9)', async () => {
    // Its files named (0434 §5: `kuraa.page.files`), each write as its `may` says.
    const files = { 'kuraa.page.files': '1.0' } as const;
    let list = [status('acme.page', { requires: files, may: ['workspace.move'] })];
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => list } as unknown as HostApi);
    const done: string[] = [];
    let given: PageContext | null = null;
    const page = definePage('acme.page', (ctx) => {
      given = ctx;
    });
    const host = useFeatureHost({
      clients: () => ({ 'acme.page': page }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, documentShown: () => false, typeOf: () => undefined,
      moveFile: async (from, to) => void done.push(`move ${from} ${to}`),
      deleteFile: async (path) => (done.push(`delete ${path}`), null),
      newFile: async (folder) => (done.push(`new ${folder}`), `${folder}/a.md`),
      place: async (path) => (done.push(`place ${path}`), true),
    });
    await vi.waitFor(() => expect(given).not.toBeNull());
    await given!.files.move('a.md', 'b.md');
    await expect(given!.files.delete('b.md')).rejects.toThrow('The feature acme.page deletes a file without its manifest saying it may ("may": ["workspace.delete"]).');
    await expect(given!.files.create('Inbox')).rejects.toThrow('"may": ["workspace.create"]');
    await expect(given!.files.place('b.md', '', ['b.md'])).rejects.toThrow('"may": ["workspace.edit"]');
    // Read as the host says it stands now: given them, it may.
    list = [status('acme.page', { requires: files, may: ['workspace.move', 'workspace.delete', 'workspace.create', 'workspace.edit'] })];
    await host.load();
    await given!.files.delete('b.md');
    expect(await given!.files.create('Inbox')).toBe('Inbox/a.md');
    expect(await given!.files.place('b.md', '', ['b.md'])).toBe(true);
    expect(done).toEqual(['move a.md b.md', 'delete b.md', 'new Inbox', 'place b.md']);
    host.dispose();
  });

  it('gives documents’ rooms (kuraa.rooms) only where its manifest names them, opened only where it may (0423 §4)', async () => {
    let list = [status('acme.page', { uses: { 'kuraa.rooms': '1.0' } }), status('acme.other'), status('acme.newer', { uses: { 'kuraa.rooms': '3.0' } })];
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => list } as unknown as HostApi);
    const given = new Map<string, PageContext>();
    const opened: string[] = [];
    const clients = {
      'acme.page': definePage('acme.page', (ctx) => void given.set('acme.page', ctx)),
      'acme.other': definePage('acme.other', (ctx) => void given.set('acme.other', ctx)),
      'acme.newer': definePage('acme.newer', (ctx) => void given.set('acme.newer', ctx)),
    };
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
      rooms: () => ({ open: (path) => (opened.push(path), { path } as never), opens: () => true }),
    });
    await vi.waitFor(() => expect(given.size).toBe(3));
    // Named in a newer major than this page has: none, not the older typed as the newer (1000 K6).
    expect(given.get('acme.newer')!.service('kuraa.rooms')).toBeNull();
    // Named, but not said it may: refused, saying the entry.
    expect(() => given.get('acme.page')!.service('kuraa.rooms').open('a.md')).toThrow('The feature acme.page opens a document live without its manifest saying it may ("may": ["workspace.live"]).');
    // Not named: not given.
    expect(() => given.get('acme.other')!.service('kuraa.rooms')).toThrow('uses the service kuraa.rooms without its manifest saying so');
    list = [status('acme.page', { uses: { 'kuraa.rooms': '1.0' }, may: ['workspace.live'] }), status('acme.other')];
    await host.load();
    expect(given.get('acme.page')!.service('kuraa.rooms').open('a.md').path).toBe('a.md');
    expect(opened).toEqual(['a.md']);
    host.dispose();
  });

  it('gives the core’s services by their points, only those its manifest names', async () => {
    const api = shallowRef<HostApi>({ slots: async () => ({}), features: async () => [status('acme.page', { uses: { 'kuraa.tools': '1.0' } })] } as unknown as HostApi);
    let given: PageContext | null = null;
    const page = definePage('acme.page', (ctx) => {
      given = ctx;
    });
    const host = useFeatureHost({
      clients: () => ({ 'acme.page': page }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(given).not.toBeNull());
    expect(typeof given!.service('kuraa.tools').list).toBe('function');
    expect(() => given!.service('kuraa.documents')).toThrow('"uses": { "kuraa.documents": "1.0" }');
    expect(() => given!.service('acme.other.thing')).toThrow('"uses": { "acme.other.thing": "1.0" }');
    host.dispose();
  });
});
