// The fakes a component's own tests use (0417 §12): each context as its part would have it, what it does recorded, and
// what the host and the page refuse refused the same way.
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { BYTES, contribute, defineRoute, offer, RouteError, servicePoint } from '@kuraa-writer/feature-kit';
import { defineHost, route } from '@kuraa-writer/host-kit';
import { definePage, KURAA_CODE, KURAA_PAGE_NOTIFICATIONS, SHELL_MENUS_2, type DocumentVersion, type NotificationListed, type PageContext } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS } from '@kuraa-writer/editor/contract';
import { TextSelection } from 'prosemirror-state';
import { contributionsOf, fakeBlocks, fakeCode, fakeDocumentTabFrame, fakeEditorDocument, fakeFormats, fakeHostContext, fakeNavigation, fakeOpenDocument, fakePageContext, fakePageNotifications, fakePersonContext, fakePlatform, fakeRooms, fakeRoomState, fakeSurfaceDocument, fakeSurfaceFrame, fakeSyncState, FAKE_ME, FAKE_REMOTE } from '../src/fakes.js';

describe('a host part’s fake context', () => {
  it('keeps the workspace’s files, and captures each commit, notice and message', async () => {
    const host = fakeHostContext({ id: 'acme.notes', files: { 'a.md': 'One.' } });
    await host.write('notes.json', '{}', { by: { name: 'Ana', email: 'ana@example.org', color: '#d33' } });
    expect(await host.edit('a.md', (t) => `${t} Two.`, { message: 'More' })).toBe(true);
    await host.move('notes.json', 'kept/notes.json');
    host.notice({ kind: 'done', title: 'Done' });
    host.tell({ hello: true }, 'a.md');
    expect(await host.list()).toEqual(['a.md', 'kept/notes.json']);
    expect(host.files.get('a.md')).toBe('One. Two.');
    expect(host.commits.map((c) => [c.paths, c.message, c.by?.name ?? null])).toEqual([
      [['notes.json'], 'Add notes.json', 'Ana'],
      [['a.md'], 'More', null],
      [['notes.json', 'kept/notes.json'], 'Move notes.json to kept/notes.json', null],
    ]);
    expect(host.notices).toEqual([{ kind: 'done', title: 'Done' }]);
    expect(host.told).toEqual([{ message: { hello: true }, path: 'a.md' }]);
  });

  it('refuses what its manifest’s may leaves out, saying the entry, as the host does', async () => {
    const host = fakeHostContext({ id: 'acme.notes', may: ['workspace.edit'] });
    await host.write('x.json', '1');
    await expect(host.write('x.json', null)).rejects.toThrow('"may": ["workspace.delete"]');
    expect(() => host.notice({ kind: 'done', title: 'Done' })).toThrow('"may": ["notify"]');
  });

  it('tells its handlers what the test emits, and its settings as they change', async () => {
    const host = fakeHostContext();
    const seen: string[] = [];
    host.on('rename', ({ from, to }) => void seen.push(`${from} → ${to}`));
    host.onSettings(async (s) => void seen.push(JSON.stringify(s)));
    await host.emit('rename', { from: 'a.md', to: 'b.md', folder: false });
    await host.setSettings({ on: 1 });
    expect(seen).toEqual(['a.md → b.md', '{"on":1}']);
  });

  it('gives its settings as its feature’s schema makes them, and refuses those it does not take (0417 §8)', async () => {
    const feature = defineHost({ id: 'acme.count', settings: z.object({ words: z.number().int().positive().default(500) }) });
    const host = fakeHostContext({ feature });
    expect(host.settings()).toEqual({ words: 500 });
    const seen: unknown[] = [];
    host.onSettings((s) => void seen.push(s));
    await host.setSettings({ words: 800 });
    await expect(host.setSettings({ words: -1 })).rejects.toThrow(/These are not settings acme.count takes \(words: /);
    expect(seen).toEqual([{ words: 800 }]);
    expect(() => fakeHostContext({ feature, settings: { words: 'many' } })).toThrow(/not settings acme.count takes/);
  });

  it('gives a person part its settings for the person, and tells it as they change (0205 part 4)', async () => {
    const ctx = fakePersonContext({ id: 'acme.mine', settings: { colour: 'red' } });
    const seen: unknown[] = [];
    ctx.onSettings((s) => void seen.push(s));
    expect(ctx.settings()).toEqual({ colour: 'red' });
    await ctx.setSettings({ colour: 'blue' });
    expect(ctx.settings()).toEqual({ colour: 'blue' });
    expect(seen).toEqual([{ colour: 'blue' }]);
  });

  it('runs its rounds on the test’s clock: paced by the budget, a nudge soon, none once closed', async () => {
    const host = fakeHostContext();
    let rounds = 0;
    const round = host.every({ ms: 60_000, due: () => void rounds++ });
    await host.advance(59_000);
    expect(rounds).toBe(0);
    await host.advance(1_000);
    expect(rounds).toBe(1);
    round.nudge();
    round.nudge();
    await host.advance(2_000);
    expect(rounds).toBe(2);
    // Offline, the clock's rounds wait; news still starts one.
    host.setBudget({ battery: 'spend', data: 'spend', online: false });
    await host.advance(120_000);
    expect(rounds).toBe(2);
    round.nudge();
    await host.advance(2_000);
    expect(rounds).toBe(3);
    const queue = host.serial();
    await host.close();
    await expect(queue(() => 1)).rejects.toThrow(/closed/);
    host.setBudget({ battery: 'spend', data: 'spend', online: true });
    await host.tick();
    expect(rounds).toBe(3);
  });

  it('keeps what a part keeps, by name, and what a person part keeps apart', async () => {
    const host = fakeHostContext({ kept: { index: '{"n":1}' } });
    expect(await host.kept('index').json()).toEqual({ n: 1 });
    expect(() => host.kept('Not A Name')).toThrow();
    const person = fakePersonContext({ id: 'acme.keys' });
    await person.kept('key').write('secret');
    expect(person.keptFiles.get('key')).toBe('secret');
    expect(host.me()).toBe(FAKE_ME);
  });
});

const SAY = defineRoute({ method: 'POST', path: 'say', body: z.object({ words: z.string().min(1) }), reply: z.object({ said: z.string() }) });
const FILE = defineRoute({ method: 'GET', path: 'file', reply: BYTES });

describe('a host part’s fake credentials and network (0417’s credentials step)', () => {
  const feature = { id: 'acme.cloud', credentials: [{ name: 'key', label: 'API key', hosts: ['api.example.org'], check: async () => ({ credential: 'k', account: { name: 'ana' } }) }] };

  it('gives the credentials the test gives, throws for one it does not declare, and tells as one changes', async () => {
    const host = fakePersonContext({ feature, credentials: { key: { secret: 'k-1', account: { name: 'ana' } } } });
    expect(await host.credential('key')).toEqual({ secret: 'k-1', account: { name: 'ana' } });
    await expect(host.credential('other')).rejects.toThrow(/does not declare/);
    let told = 0;
    host.onCredentialsChange(() => void told++);
    host.setCredential('key', null);
    expect(told).toBe(1);
    expect(await host.credential('key')).toBeNull();
  });

  it('lets through to the test’s network only what the host would, and records it', async () => {
    const host = fakeHostContext({ feature, hosts: ['*.images.example.org'], network: () => new Response('ok') });
    expect(await (await host.fetch('https://api.example.org/search')).text()).toBe('ok');
    expect(await (await host.fetch('https://a.images.example.org/p.jpg')).text()).toBe('ok');
    await expect(host.fetch('https://elsewhere.example.net/')).rejects.toThrow(/does not declare \("hosts": \["elsewhere\.example\.net"\]\)/);
    await expect(host.fetch('http://api.example.org/')).rejects.toThrow(/only https/);
    expect(host.fetched.map((r) => r.url)).toEqual(['https://api.example.org/search', 'https://a.images.example.org/p.jpg']);
    const refused = fakeHostContext({ feature, may: [], network: () => new Response('ok') });
    await expect(refused.fetch('https://api.example.org/')).rejects.toThrow(/\("may": \["network"\]\)/);
  });
});

describe('a page part’s fake context', () => {
  it('asks its routes as the host would answer them: what is sent and what comes back checked', async () => {
    const ctx = fakePageContext({ routes: [route(SAY, ({ body }) => ({ said: body.words })), route(FILE, () => ({ data: new TextEncoder().encode('%PDF'), type: 'application/pdf' }))] });
    expect(await ctx.route(SAY, { body: { words: 'hello' } })).toEqual({ said: 'hello' });
    await expect(ctx.route(SAY, { body: { words: '' } })).rejects.toBeInstanceOf(RouteError);
    expect(await (await ctx.route(FILE)).text()).toBe('%PDF');
    expect(ctx.asked.map((a) => a.def.path)).toEqual(['say', 'say', 'file']);
  });

  it('records what it says and what the window opens, and answers its questions as told', async () => {
    const ctx = fakePageContext({ answers: { confirm: () => true, choose: (items) => items[1]!.value } });
    ctx.notify('Saved.', 'info', { document: true });
    await ctx.window.menu({ x: 1, y: 2 }, [{ label: 'One', run: () => undefined }]);
    expect(await ctx.window.confirm('Sure?')).toBe(true);
    expect(await ctx.window.choose([{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }])).toBe('b');
    expect(await ctx.window.ask('Name?')).toBeNull();
    const told: string[] = [];
    const popover = ctx.window.popover({ x: 0, y: 0 }, () => (how) => void told.push(how), { label: 'Card' });
    ctx.window.dialog(() => undefined, { label: 'Dialog' });
    expect(popover.open()).toBe(false);
    expect(told).toEqual(['replaced']);
    ctx.window.open('acme.list', { at: 3 });
    expect(ctx.notified).toEqual([{ text: 'Saved.', kind: 'info', document: true }]);
    expect(ctx.menus[0]!.items.map((i) => i.label)).toEqual(['One']);
    expect(ctx.questions.map((q) => q.kind)).toEqual(['confirm', 'choose', 'ask']);
    expect(ctx.surfaces).toEqual([{ did: 'open', id: 'acme.list', arg: { at: 3 } }]);
  });

  it('refuses what its manifest’s may leaves out: notify throws, a file’s change rejects', async () => {
    const ctx = fakePageContext({ may: [] });
    expect(() => ctx.notify('Hi')).toThrow('"may": ["notify"]');
    await expect(ctx.files.create('')).rejects.toThrow('"may": ["workspace.create"]');
  });

  it('changes its files in memory, and tells who listens', async () => {
    const ctx = fakePageContext({ files: [{ path: 'a.md', type: 'pandoc-markdown', title: 'A' }] });
    let told = 0;
    ctx.files.onChange(() => void told++);
    const made = await ctx.files.create('notes');
    await ctx.files.move('a.md', 'b.md');
    expect(ctx.files.list().map((f) => f.path)).toEqual(['b.md', 'notes/Untitled.md']);
    expect(ctx.opened).toEqual([{ path: made }]);
    expect(told).toBe(2);
    // One file edited alone (0834): told with it, the list having it so.
    const edited: (string | null | undefined)[] = [];
    ctx.files.onChange((file) => void edited.push(file?.title));
    ctx.editFile({ path: 'b.md', type: 'pandoc-markdown', title: 'B typed' });
    expect(edited).toEqual(['B typed']);
    expect(ctx.files.list().find((f) => f.path === 'b.md')?.title).toBe('B typed');
  });

  it('starts a part, and undoes what it subscribed to as it stops', () => {
    const ctx = fakePageContext({ settings: { size: 1 } });
    const sizes: number[] = [];
    const page = definePage('test', (c: PageContext) => {
      c.settings.onChanged((s) => void sizes.push(s.size as number));
      return { contributes: [], close: () => void sizes.push(0) };
    });
    ctx.start(page);
    ctx.setSettings({ size: 2 });
    expect(ctx.listening()).toBe(1);
    ctx.stop();
    ctx.setSettings({ size: 3 });
    expect(sizes).toEqual([2, 0]);
    expect(ctx.listening()).toBe(0);
    expect(contributionsOf(ctx.start(definePage('test', () => ({ contributes: [] }))), SHELL_MENUS_2)).toEqual([]);
  });

  it('gives the services given, none where given none, and throws for one its manifest does not name', () => {
    const ctx = fakePageContext({ services: { 'acme.cloud.shapes': { shapes: 3 }, 'other.gone': null }, platform: fakePlatform({ lacks: ['haptics'] }) });
    expect(ctx.service('acme.cloud.shapes')).toEqual({ shapes: 3 });
    expect(ctx.service('other.gone')).toBeNull();
    expect(() => ctx.service('acme.unnamed')).toThrow(/manifest/);
    expect(ctx.platform('haptics')).toBeNull();
    expect(ctx.platform('share')?.can({ text: 'x' })).toBe(true);
  });

  it('reads what a part offers as the page does: its own, under its whole id, asked by itself (1000 K1)', () => {
    const COUNTS = servicePoint<{ count(): number }>('acme.words.counts', 1);
    const ctx = fakePageContext({ id: 'acme.words', status: { points: { requires: {}, uses: {}, provides: { 'acme.words.counts': '1.0' }, may: [] } } });
    expect(ctx.service(COUNTS)).toBeNull();
    ctx.start(definePage('acme.words', () => ({ services: [offer(COUNTS, { count: () => 3 })] })));
    expect(ctx.service(COUNTS)?.count()).toBe(3);
    ctx.stop();
    expect(ctx.service(COUNTS)).toBeNull();
    // Not its own, or of another major than its manifest provides: refused, as the page leaves it out.
    expect(() => fakePageContext({ id: 'acme.words' }).start(definePage('acme.words', () => ({ services: [offer(servicePoint<object>('acme.other.x', 1), {})] }))))
      .toThrow(/the feature acme\.words's service acme\.other\.x is not one of its own \(acme\.words\.…\)/);
    expect(() => fakePageContext({ id: 'acme.words', status: { points: { requires: {}, uses: {}, provides: { 'acme.words.counts': '2.0' }, may: [] } } }).start(definePage('acme.words', () => ({ services: [offer(COUNTS, { count: () => 3 })] }))))
      .toThrow(/built against acme\.words\.counts 1, but its manifest names acme\.words\.counts 2\.0/);
  });

  it('holds what a part gives to what the page kit says, as the page does: an async part, an entry that is no contribution, a command with no id refused (1000 K2)', () => {
    const start = (fn: () => unknown) => fakePageContext({ id: 'acme.words' }).start(definePage('acme.words', fn as never));
    expect(() => start(async () => ({}))).toThrow(/could not start: its page function returned a promise/);
    expect(() => start(() => ({ contributes: [false] }))).toThrow(/entry 1 is false, not a contribution/);
    expect(() => start(() => ({ contributes: [contribute(SHELL_MENUS_2, { commands: [{ label: 'Go' } as never] })] }))).toThrow(/a command \(the 1\., "Go"\) with no id/);
    expect(contributionsOf(start(() => ({ contributes: [contribute(SHELL_MENUS_2, { commands: [{ id: 'go', label: 'Go' }] })] })), SHELL_MENUS_2)[0]?.commands?.[0]?.id).toBe('go');
  });

  it('refuses settings saved that its host part’s schema does not take, as the host does (0417 §8)', async () => {
    const ctx = fakePageContext({ settings: { label: 'A' }, settingsSchema: z.object({ label: z.string().max(3) }) });
    await expect(ctx.settings.save({ label: 'Too long' })).rejects.toThrow(/These are not settings .* takes \(label: /);
    expect(ctx.settings.get()).toEqual({ label: 'A' });
    await ctx.settings.save({ label: 'B' });
    expect(ctx.settings.get()).toEqual({ label: 'B' });
  });

  it('gives how the workspace syncs (kuraa.sync-state), and tells as it changes', () => {
    const ctx = fakePageContext({ syncState: null });
    const sync = ctx.service('kuraa.sync-state');
    expect(sync.now()).toBeNull();
    const seen: unknown[] = [];
    const stop = sync.onChange((s) => void seen.push(s?.standings.map((x) => x.level) ?? null));
    ctx.setSyncState(fakeSyncState([{ kind: 'device', id: 'd', name: 'desk', level: 'behind', why: { reason: 'away' } }]));
    expect(sync.now()?.standings[0]?.name).toBe('desk');
    stop();
    ctx.setSyncState(null);
    expect(seen).toEqual([['behind']]);
    // Not given: not here, as any service its manifest does not name.
    expect(() => fakePageContext().service('kuraa.sync-state')).toThrow(/manifest/);
  });

  it('gives the device’s notifications (kuraa.page.notifications): seen and dismissed as the hub does, those listening told, what was made of them recorded', async () => {
    const listed = (key: string, nature: 'event' | 'condition', more: Partial<NotificationListed> = {}): NotificationListed => ({ key, id: key, source: 'comments', kind: 'comments', nature, importance: 'normal', title: key, at: 1000, ...more });
    const fake = fakePageNotifications([listed('c', 'condition'), listed('e', 'event', { unseen: true, about: { path: 'a.md' } }), listed('f', 'event')], { e: 'Field notes' });
    // Given to a part by its point's name, as any service its manifest names.
    expect(fakePageContext({ services: { 'kuraa.page.notifications': fake } }).service(KURAA_PAGE_NOTIFICATIONS).now()).toHaveLength(3);
    const told: string[][] = [];
    const stop = fake.onChange((list) => void told.push(list.map((n) => `${n.key}${n.unseen ? '*' : ''}${n.dismissed ? '-' : ''}`)));
    await fake.seen(['e']);
    await fake.dismiss('c');
    await fake.dismiss('f');
    await fake.act('c', 'go');
    expect(fake.open('e')).toBe(true);
    expect(fake.open('c')).toBe(false);
    expect(fake.workspaceOf('e')).toBe('Field notes');
    expect(fake.workspaceOf('c')).toBeNull();
    stop();
    fake.set([]);
    expect(told).toEqual([['c', 'e', 'f'], ['c-', 'e', 'f'], ['c-', 'e']]);
    expect(fake.done).toEqual([
      { call: 'seen', key: 'e' },
      { call: 'dismiss', key: 'c' },
      { call: 'dismiss', key: 'f' },
      { call: 'act', key: 'c', action: 'go' },
      { call: 'open', key: 'e' },
      { call: 'open', key: 'c' },
    ]);
  });

  it('gives documents’ rooms (kuraa.rooms), opened only where it may, replaced and gone as the test says', async () => {
    const notes = fakeRoomState({ entries: { a: 1 } });
    const rooms = fakeRooms({ texts: { 'a.md': '# A' }, states: { 'a.md': { notes: notes } } });
    const ctx = fakePageContext({ rooms });
    const room = ctx.service('kuraa.rooms').open('a.md');
    await room.ready;
    expect(await room.fileText()).toBe('# A');
    expect(room.state('notes')?.entries()).toEqual({ a: 1 });
    expect(room.state('other')).toBeNull();
    const told: string[] = [];
    room.onStanding((s) => void told.push(s.connection));
    room.onReplaced(() => void told.push('replaced'));
    room.onGone((to) => void told.push(`gone ${to}`));
    rooms.setStanding('a.md', { connection: 'disconnected' });
    rooms.replace('a.md');
    rooms.gone('a.md', 'b.md');
    expect(told).toEqual(['disconnected', 'replaced', 'gone b.md']);
    expect(room.standing().connection).toBe('disconnected');
    // Who may change it (0066), as the test says, each room told as it changes.
    expect(room.mayChange()).toBe(true);
    const may: boolean[] = [];
    room.onMayChange((m) => void may.push(m));
    rooms.setMayChange('a.md', false);
    expect([room.mayChange(), may]).toEqual([false, [false]]);
    expect(fakeRooms({ mayChange: { 'r.md': false } }).open('r.md').mayChange()).toBe(false);
    // ProseMirror's adapter, a plain one: remote only as marked.
    const doc = fakeEditorDocument();
    const pm = room.prosemirror({ schema: doc.schema });
    expect(pm.plugins()).toEqual([]);
    expect(pm.snapshot().type.schema).toBe(doc.schema);
    const tr = doc.view.state.tr;
    expect(pm.isRemote(tr)).toBe(false);
    expect(pm.isRemote(tr.setMeta(FAKE_REMOTE, true))).toBe(true);
    room.close();
    expect(rooms.rooms('a.md')).toEqual([]);
    expect(rooms.opened.map((r) => [r.path, r.closed()])).toEqual([['a.md', true]]);
    // Without "workspace.live" in its manifest's "may": refused, as the page refuses it.
    expect(() => fakePageContext({ rooms, may: [] }).service('kuraa.rooms').open('a.md')).toThrow('"may": ["workspace.live"]');
  });

  it('gives the editor’s services (kuraa.formats, kuraa.blocks, kuraa.code 1), each recording what it is asked', async () => {
    const formats = fakeFormats({ editors: { md: { plugins: () => [] } } });
    const blocks = fakeBlocks({ renderers: { mermaid: { label: 'Mermaid' } } });
    const code = fakeCode({ engines: ['r'] });
    const ctx = fakePageContext({ services: { 'kuraa.formats': formats, 'kuraa.blocks': blocks, 'kuraa.code': code }, rooms: fakeRooms() });
    // Formats: an editor module as given, turned off when the test says, those listening told.
    const f = ctx.service('kuraa.formats');
    expect(f.editor('md')).not.toBeNull();
    let changed = 0;
    const stop = f.onChange(() => void changed++);
    formats.setEditor('md', null);
    expect(f.editor('md')).toBeNull();
    stop();
    expect([changed, formats.listening()]).toEqual([1, 0]);
    // Blocks: claimed by a fence's first word, a chunk's left to an engine that runs it; drawn and kept recorded.
    const b = ctx.service('kuraa.blocks');
    expect(b.claims('mermaid')).toEqual({ renderer: 'mermaid', label: 'Mermaid', language: 'mermaid', edits: false });
    expect(b.claims('{mermaid}', (l) => l === 'mermaid')).toBeNull();
    expect(b.claims('python')).toBeNull();
    const claim = b.claims('{mermaid}')!;
    expect(await b.draw(claim, 'graph TD; a-->b', 300)).toEqual({ svg: expect.stringContaining('a--&gt;b') as string });
    b.keep(claim, 'graph TD; a-->b');
    expect([blocks.drawn.length, blocks.kept.map((k) => k.text)]).toEqual([1, ['graph TD; a-->b']]);
    // Code: a runner for each room, its chunks as set, runs recorded, how a chunk stands as the test says.
    const room = ctx.service('kuraa.rooms').open('a.Rmd');
    const runner = ctx.service(KURAA_CODE).runner(room)!;
    expect(ctx.service(KURAA_CODE).runner(room)).toBe(runner);
    const chunk = { pos: 4, index: 0, engine: 'r', label: null, header: '{r}', code: '1 + 1' };
    runner.setChunks([chunk]);
    expect([runner.indexAt(4), runner.canRun('r'), runner.canRun('python')]).toEqual([0, true, false]);
    let told = 0;
    runner.onChange(() => void told++);
    code.runners[0]!.setRun(4, { stale: true });
    expect([told, runner.stands(4)?.stale, runner.stands(9)]).toEqual([1, true, null]);
    await runner.run(chunk, '1');
    expect(code.runners[0]!.runs).toEqual([{ chunk, part: '1' }]);
    const stopDrawing = ctx.service(KURAA_CODE).drawChunks(() => () => undefined);
    expect(runner.drawer()).not.toBeNull();
    stopDrawing();
    expect(runner.drawer()).toBeNull();
  });

  it('gives what an editor reaches through its context: a document’s files, links, its layer, editor commands, providers, a modal open', async () => {
    const citing = (() => ({})) as never;
    const ctx = fakePageContext({ texts: { 'refs.bib': '@book{a}' }, editorCommands: [{ feature: 'acme', id: 'go', label: 'Go', keys: 'Mod-g' }], providers: { citing } });
    const files = ctx.files.of('notes/a.md');
    expect(await files.text('refs.bib')).toBe('@book{a}');
    expect(await files.text('none.bib')).toBeNull();
    expect(await files.uploadImage(new Blob(['x']), 'plot.png')).toBe('images/plot.png');
    expect(ctx.uploaded).toEqual([{ doc: 'notes/a.md', name: 'plot.png', path: 'notes/images/plot.png' }]);
    ctx.window.openLink('b.md', 'notes/a.md');
    expect(ctx.links).toEqual([{ href: 'b.md', from: 'notes/a.md' }]);
    expect(ctx.window.editorCommands().map((c) => c.id)).toEqual(['go']);
    let commands = 0;
    ctx.window.onEditorCommandsChange(() => void commands++);
    ctx.setEditorCommands([]);
    expect([commands, ctx.window.editorCommands()]).toEqual([1, []]);
    expect(ctx.provider('citing')).toBe(citing);
    expect(ctx.provider('openLink')).toBeNull();
    // A modal dialog over the page (0423 §3), as the test says.
    expect(ctx.window.modalOpen()).toBe(false);
    ctx.setModalOpen(true);
    expect(ctx.window.modalOpen()).toBe(true);
    const layer = { dataset: {} } as HTMLElement;
    ctx.window.overEditor(layer, fakeEditorDocument().view);
    expect(ctx.layers).toEqual([layer]);
    // Stopped with the part: its layer and its files let go of, as every subscription.
    ctx.stop();
    expect([ctx.layers, ctx.listening()]).toEqual([[], 0]);
  });
});

describe('the points’ fake contexts', () => {
  it('a surface’s frame: shown again by the test, closed and held recorded, the document beside it changed', () => {
    const document = fakeSurfaceDocument({ path: 'a.md', header: { title: 'A' } });
    const frame = fakeSurfaceFrame({ id: 'acme.list', document });
    const shown: unknown[] = [];
    frame.onShown((arg) => void shown.push(arg));
    frame.show({ at: 1 });
    frame.hold(true);
    frame.close();
    let changed = 0;
    frame.document!.onChange(() => void changed++);
    document.change({ path: 'b.md' });
    expect([shown, frame.arg(), frame.held, frame.closes]).toEqual([[{ at: 1 }], { at: 1 }, true, 1]);
    expect([frame.document!.path(), frame.document!.header()!.get('title'), changed]).toEqual(['b.md', 'A', 1]);
    // The open document as its surface gave it, none while a past version is shown in its place.
    const open = fakeOpenDocument({ path: 'b.md' });
    document.change({ opened: open });
    expect(frame.document!.opened()).toBe(open);
    frame.document!.showVersion({ id: 'h' } as DocumentVersion);
    expect(frame.document!.opened()).toBeNull();
  });

  it('a document tab’s frame: the pane’s state as the test says, what the surface keeps, gives back and says recorded', async () => {
    const frame = fakeDocumentTabFrame({ path: 'a.md', place: { at: 1 }, known: false });
    expect([frame.path, frame.tab, frame.draft(), frame.place(), frame.active(), frame.source(), frame.formatBar()]).toEqual(['a.md', 'tab', false, { at: 1 }, true, false, false]);
    let changed = 0;
    frame.onChange(() => void changed++);
    frame.set({ source: true });
    expect([frame.source(), changed]).toEqual([true, 1]);
    frame.keep({ at: 2 });
    frame.said({ title: 'A' });
    expect([frame.kept, frame.place(), frame.told]).toEqual([[{ at: 2 }], { at: 2 }, [{ title: 'A' }]]);
    let known = false;
    void frame.known.then(() => (known = true));
    await Promise.resolve();
    expect(known).toBe(false);
    frame.know();
    await frame.known;
    expect(known).toBe(true);
    const open = fakeOpenDocument({ path: 'a.md' });
    frame.opened(open);
    expect(frame.document()).toBe(open);
    frame.opened(null);
    expect(frame.document()).toBeNull();
  });

  it('an open document as its surface gives it: its reads as the test says, what is done to it recorded, its followers told', () => {
    const open = fakeOpenDocument({ path: 'a.md', text: 'one', selection: { from: 0, to: 3 }, header: { title: 'A' }, commands: { nextConflict: true } });
    let changed = 0;
    open.onChange(() => void changed++);
    expect([open.text(), open.selection(), open.view(), open.header()!.get('title'), open.state('notes')]).toEqual(['one', { from: 0, to: 3 }, null, 'A', null]);
    open.reveal({ kind: 'conflict' });
    expect([open.command('nextConflict'), open.command('insertTable'), open.run('acme', 'go')]).toEqual([true, false, false]);
    expect(open.replaceText('two')).toBe(true);
    open.focus();
    open.change({ selection: null });
    expect([open.revealed, open.commanded, open.ran, open.replaced, open.focused, open.text(), open.selection(), changed]).toEqual([[{ kind: 'conflict' }], ['nextConflict', 'insertTable'], ['acme:go'], ['two'], 1, 'two', null, 2]);
    expect(fakeOpenDocument({ text: null }).replaceText('x')).toBe(false);
  });

  it('an open document’s text replaced in part (0907): spliced at source positions, refused outside them', () => {
    const open = fakeOpenDocument({ text: 'one two three' });
    expect(open.replaceRange!(4, 7, '2')).toBe(true);
    expect([open.text(), open.replaced]).toEqual(['one 2 three', ['one 2 three']]);
    expect(() => open.replaceRange!(5, 99, 'x')).toThrow(RangeError);
    expect(() => open.replaceRange!(3, 2, 'x')).toThrow(RangeError);
    expect(fakeOpenDocument({ text: null }).replaceRange!(0, 0, 'x')).toBe(false);
  });

  it('a view’s navigation: what the view does recorded, and done to the files', async () => {
    const navigation = fakeNavigation({ files: [{ path: 'a.md', type: 'pandoc-markdown', title: 'A' }] });
    navigation.open('a.md');
    await navigation.newFile('drafts');
    navigation.move('a.md', 'drafts');
    expect(navigation.calls.map((c) => c.member)).toEqual(['open', 'newFile', 'move']);
    expect(navigation.files().map((f) => f.path)).toEqual(['drafts/a.md', 'drafts/Untitled.md']);
    expect(navigation.selected()).toBe('a.md');
    // One file edited alone (0834): the view told with it; anything else, without one.
    const told: (string | undefined)[] = [];
    navigation.onChange((file) => void told.push(file?.path));
    navigation.editFile({ path: 'drafts/a.md', type: 'pandoc-markdown', title: 'A typed' });
    navigation.select(null);
    expect(told).toEqual(['drafts/a.md', undefined]);
    expect(navigation.files()[0]?.title).toBe('A typed');
  });

  it('an open document for an editor plugin: its plugins in its view, its room’s state, what it is asked recorded', () => {
    const state = fakeRoomState();
    const document = fakeEditorDocument({ text: 'Kelp grows.\n\nFast.', state });
    const parts = document.open({
      open: (d) => ({
        commands: {
          keep: (view) => {
            d.state!.update({ set: { k: { from: d.state!.anchorAt(view.state.selection.from), quote: view.state.doc.textBetween(view.state.selection.from, view.state.selection.to) } } });
            d.redraw();
            return true;
          },
        },
      }),
    });
    const { view } = document;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)));
    expect(parts.commands!.keep!(view)).toBe(true);
    expect(state.entries()).toEqual({ k: { from: { pos: 1, assoc: 1 }, quote: 'Kelp' } });
    expect(document.redraws).toBe(1);
    // Its text and its document, place for place.
    const map = document.sourceMap(view.state.doc);
    expect([map.toText(1), map.toText(14), map.toDoc(13)]).toEqual([0, 13, 14]);
    expect(document.type.serialize(view.state.doc)).toBe('Kelp grows.\n\nFast.');
    expect(contributionsOf({ contributes: [] }, EDITOR_PLUGINS)).toEqual([]);
  });

  it('the device’s services: each call recorded, one given in place of the fake’s, one lacking', async () => {
    const platform = fakePlatform({ services: { open: { link: () => undefined } }, lacks: ['speech'] });
    platform.get('haptics')!.impact('light');
    await platform.get('keyStore')!.set('k', 's');
    expect(await platform.get('keyStore')!.get('k')).toBe('s');
    platform.get('open')!.link('https://example.org');
    expect(platform.calls.map((c) => `${c.service}.${c.member}`)).toEqual(['haptics.impact', 'keyStore.set', 'keyStore.get']);
    expect([platform.has('speech'), platform.get('speech'), platform.version('speech'), platform.offered().includes('speech')]).toEqual([false, null, null, false]);
    expect(platform.serves('haptics', '1.0')).toBe(true);
  });
});

// A page part's drags, faked (0426 H4): kept apart from the other fakes' tests, as they are from the fakes' other code.
describe('a page part’s fake drags (ctx.drag)', () => {
  const el = () => ({ dataset: {} }) as HTMLElement;

  it('plays its own item onto its target where the test says it lands, its listeners told, and nothing once let go of', () => {
    const ctx = fakePageContext();
    const row = el();
    const list = el();
    const seen: string[] = [];
    const overs: (string | null)[] = [];
    const drops: { data: unknown; file: string | null; edge: string | null }[] = [];
    ctx.drag.item(row, { data: () => ({ row: 'b.md' }), file: 'b.md' });
    ctx.drag.target(list, {
      hitbox: 'vertical',
      accepts: (d) => d.data !== undefined,
      over: (where) => void overs.push(where?.edge ?? null),
      drop: (d, where) => void drops.push({ data: d.data, file: d.file, edge: where.edge }),
    });
    ctx.drag.onDrag((d) => void seen.push(`${d.phase}${d.phase === 'end' ? `:${d.dropped}` : ''}`));
    expect(ctx.carried(row)).toEqual({ data: { row: 'b.md' }, file: 'b.md' });
    expect(ctx.dragOnto(list, { item: row }, { where: 'top' })).toBe(true);
    expect(drops).toEqual([{ data: { row: 'b.md' }, file: 'b.md', edge: 'top' }]);
    expect(overs).toEqual(['top', null]);
    expect(seen).toEqual(['start', 'move', 'end:true']);
    // Where it lands is the hitbox's: a vertical one's top or bottom, never a side.
    expect(() => ctx.dragOnto(list, { item: row }, { where: 'left' })).toThrow(/top or bottom/);
    // Another component's file drag carries the file alone, which this target does not take; given up, nothing dropped.
    expect(ctx.dragOnto(list, { file: 'c.md' }, { where: 'bottom' })).toBe(false);
    expect(ctx.dragOnto(list, { item: row }, { where: 'bottom', cancel: true })).toBe(false);
    expect(drops).toHaveLength(1);
    expect(ctx.listening()).toBe(3);
    ctx.stop();
    expect([ctx.listening(), ctx.carried(row)]).toEqual([0, null]);
    expect(() => ctx.dragOnto(list, { item: row }, { where: 'top' })).toThrow(/not a drop target/);
  });

  it('gives a tree’s row its instruction, the computer’s files only to a target taking them, and lists scrolled', () => {
    const ctx = fakePageContext();
    const row = el();
    const scroller = el();
    const got: unknown[] = [];
    ctx.drag.target(row, { hitbox: () => ({ tree: { indent: 14, level: 1, mode: 'standard' } }), drop: (d, where) => void got.push([d.file, where.instruction?.type]) });
    const reparent = { type: 'reparent', currentLevel: 1, indentPerLevel: 14, desiredLevel: 0 } as const;
    expect(ctx.dragOnto(row, { file: 'notes/a.md' }, { where: reparent })).toBe(true);
    expect(() => ctx.dragOnto(row, { file: 'notes/a.md' }, { where: 'top' })).toThrow(/instruction/);
    // Files from the computer: not to a target that does not say it takes them.
    expect(ctx.dragOnto(row, { outside: [new File(['x'], 'x.txt')] }, { where: reparent })).toBe(false);
    const folder = el();
    ctx.drag.target(folder, { outside: true, drop: (d) => void got.push(d.items.map((i) => i.file?.name)) });
    expect(ctx.dragOnto(folder, { outside: [new File(['x'], 'x.txt'), new File(['y'], 'y.png')] })).toBe(true);
    expect(got).toEqual([['notes/a.md', 'reparent'], ['x.txt', 'y.png']]);
    // An item carrying nothing now is no drag.
    const handle = el();
    ctx.drag.item(handle, { file: () => null });
    expect(ctx.carried(handle)).toBeNull();
    ctx.drag.scroll(scroller);
    expect(ctx.scrolled).toEqual([scroller]);
    ctx.stop();
    expect(ctx.scrolled).toEqual([]);
  });
});
