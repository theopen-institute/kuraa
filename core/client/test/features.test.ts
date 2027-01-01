import { describe, expect, it, vi } from 'vitest';
import { contribute, definePage, contributionPoint, offer, POINTS, servicePoint, SPEND, type FeaturePoints, type FeatureStatus, type FormatsService, type OpenDocument, type PageContext, type PagePart, type RoomsService } from '@kuraa-writer/page-kit';
import { activeFeatures, chosenOn, contributionsFor, defaultOn, FeatureContexts, fixedOn, featureRelations, FeatureMessages, namesPoint, pageFeatures, partsOf, prosemirrorHold, READS_VIEW, servicesFor, trackedContext, type ActiveFeature, type FeatureApp } from '../src/features.js';
import type { CoreHost } from '@kuraa-writer/page-kit';
import { makePlatform } from '@kuraa-writer/platform-kit';
import { S } from '../src/strings.js';

const status = (id: string, on: boolean): FeatureStatus => ({ id, label: id, description: '', on, host: true, workspace: on, settings: {}, mayChange: true, companions: [], me: null });
/** A manifest's points (0403), as the host says them: what is not said, none. */
const points = (p: Partial<FeaturePoints>): FeaturePoints => ({ requires: {}, uses: {}, provides: {}, may: [], ...p });
/** How a feature stands, its manifest's points with it. */
const named = (id: string, on: boolean, p: Partial<FeaturePoints>): FeatureStatus => ({ ...status(id, on), points: points(p) });
const app = { api: () => { throw new Error('no host'); }, person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined, window: {} as FeatureApp['window'], openSurface: () => undefined, closeSurface: () => undefined, setPageAlone: () => undefined, pageAlone: () => false, onPageAlone: () => () => undefined, openFile: () => undefined, commandList: () => [], onCommandListChange: () => () => undefined, moment: () => undefined, budget: () => SPEND, onBudget: () => () => undefined, files: () => [], onFilesChange: () => () => undefined, recentFiles: () => [], openMatch: () => undefined, host: {} as FeatureApp['host'], explain: () => ({ text: '', details: null }), keyLabel: (k: string) => k, moveFile: async () => undefined, showFolder: () => false, showFiles: () => false, filesChanged: () => undefined, marksChanged: () => undefined, changed: () => undefined, typeOf: () => undefined, contributions: () => [], onContributions: () => () => undefined, folderText: () => null, newExtension: () => null, order: () => null, place: async () => false, newFile: async () => null, addFiles: async () => [], deleteFile: async () => null, showPage: () => false, shownPage: () => null, openSettings: () => undefined, youSettings: () => ({}), setYouSettings: () => undefined, onYouSettings: () => () => undefined } as FeatureApp;
/** A page part as the core holds it (definePage, 0417 §3), its part what its page function gives. */
const asFeature = pageFeatures();
const page = (id: string, part: PagePart | ((ctx: PageContext) => PagePart) = {}) => asFeature(definePage(id, typeof part === 'function' ? part : () => part));
/** The parts in use started, as the core starts them: their contributions and services what each gave. */
const started = (list: ActiveFeature[]): ActiveFeature[] => {
  for (const f of list) f.feature.start(f.ctx);
  return list;
};

describe('features in the client', () => {
  it('are used where the host has them on, the workspace too, and a person’s where they have it on', () => {
    const a = page('a');
    const b = page('b');
    const old = page('c');
    const all = [status('a', true), { ...status('b', true), scope: 'person' as const }, named('c', true, { requires: { 'kuraa.page': '99.0' } }), status('d', true), status('e', false)];
    const list = activeFeatures({ a, b, c: old }, all, new FeatureContexts(app, new FeatureMessages(), () => all), { person: { b: false }, device: {} });
    expect(list.map((f) => f.feature.id)).toEqual(['a']);
    // What they are told of how they stand is as it is now.
    let now = [status('a', true)];
    const [f] = activeFeatures({ a }, now, new FeatureContexts(app, new FeatureMessages(), () => now));
    now = [{ ...status('a', true), settings: { label: 'x' } }];
    expect(f!.ctx.status().settings).toEqual({ label: 'x' });
    expect(f!.status.settings).toEqual({ label: 'x' });
  });

  it('keep one context each while how they stand changes (0091)', () => {
    const a = page('a');
    let now = [status('a', true)];
    const contexts = new FeatureContexts(app, new FeatureMessages(), () => now);
    const [first] = activeFeatures({ a }, now, contexts);
    now = [{ ...status('a', true), settings: { more: true } }, status('b', true)];
    const [again] = activeFeatures({ a }, now, contexts);
    expect(again).toBe(first);
    expect(again!.ctx).toBe(first!.ctx);
    // Assumed (the host has not said yet): what it was assumed to be, until the host says.
    const assumed = new FeatureContexts(app, new FeatureMessages(), () => []);
    const [x] = activeFeatures({ a }, [{ ...status('a', true), label: 'assumed' }], assumed);
    expect(x!.status.label).toBe('assumed');
  });

  it('are given only the host services their manifests name (0091, 0403)', async () => {
    const host = { tools: { list: async () => ({ tools: [] }) }, renders: {} } as unknown as CoreHost;
    const given = servicesFor({ id: 'finder' }, () => points({ uses: { 'kuraa.tools': '1.0' } }), host);
    expect(await given.tools.list()).toEqual({ tools: [] });
    expect(() => given.renders).toThrow(/finder uses the host's renders without its manifest saying so/);
  });

  it('have the services other page parts in use offer, where their manifests name them (0298, 0403)', () => {
    interface Greeter {
      greet(name: string): string;
      onGreet(fn: () => void): () => void;
    }
    const made: string[] = [];
    const listeners = new Set<() => void>();
    const greeter = page('greeter', (ctx) => {
      made.push(ctx.status().id);
      return { services: { 'greeter.hello': { greet: (n: string) => `Hello, ${n}`, onGreet: (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn)) } satisfies Greeter } };
    });
    const caller = page('caller');
    const calling = named('caller', true, { uses: { 'greeter.hello': '1.0', 'acme.none': '1.0' } });
    const quiet = page('quiet');
    let now = [status('greeter', true), calling, status('quiet', true)];
    let inUse: ReturnType<typeof activeFeatures> = [];
    const contexts = new FeatureContexts(app, new FeatureMessages(), () => now, () => inUse);
    const use = () => (inUse = activeFeatures({ greeter, caller, quiet }, now, contexts));
    started(use());
    const ctx = inUse.find((f) => f.feature.id === 'caller')!.ctx;
    // Made once, by the provider's page function, and the same each time it is asked.
    expect(ctx.service<Greeter>('greeter.hello')?.greet('Ada')).toBe('Hello, Ada');
    expect(ctx.service('greeter.hello')).toBe(ctx.service('greeter.hello'));
    expect(made).toEqual(['greeter']);
    // One no feature offers: none. One its manifest does not name: refused, saying so.
    expect(ctx.service('acme.none')).toBeNull();
    expect(() => inUse.find((f) => f.feature.id === 'quiet')!.ctx.service('greeter.hello')).toThrow(/quiet uses the service greeter\.hello without its manifest saying so/);
    // Its `on…` undone with the rest of a tracked context's subscriptions.
    const tracked = trackedContext(ctx);
    tracked.ctx.service<Greeter>('greeter.hello')!.onGreet(() => undefined);
    expect(listeners.size).toBe(1);
    tracked.undo();
    expect(listeners.size).toBe(0);
    // The provider out of use (off for the workspace): none, until it is in use again.
    now = [status('greeter', false), calling, status('quiet', true)];
    use();
    expect(ctx.service('greeter.hello')).toBeNull();
    now = [status('greeter', true), calling, status('quiet', true)];
    use();
    expect(ctx.service<Greeter>('greeter.hello')?.greet('Bo')).toBe('Hello, Bo');
    // Stopped, its services go with it.
    const stop = greeter.start(inUse.find((f) => f.feature.id === 'greeter')!.ctx);
    stop();
    expect(ctx.service('greeter.hello')).toBeNull();
  });

  it('have their own services before the host has said how features stand (a view kept over a reload, 0403)', () => {
    const made: string[] = [];
    const library = page('library', (ctx) => (made.push(ctx.status().id), { services: { 'library.references': { list: () => ['a'] } } }));
    const other = page('other');
    // As assumed until the host says: no manifest's points, none in use as the host has it.
    const assumed = [status('library', true), status('other', true)];
    const contexts = new FeatureContexts(app, new FeatureMessages(), () => [], () => []);
    const [mine, theirs] = started(activeFeatures({ library, other }, assumed, contexts));
    const own = mine!.ctx.service<{ list(): string[] }>('library.references');
    expect(own?.list()).toEqual(['a']);
    expect(mine!.ctx.service('library.references')).toBe(own);
    expect(made).toEqual(['library']);
    // Another's still only where its manifest names it.
    expect(() => theirs!.ctx.service('library.references')).toThrow(/other uses the service library\.references without its manifest saying so/);
  });

  it('from elsewhere (acme.words) offer and are asked for their services by their whole id, as its points are (1000 K1)', () => {
    const COUNTS = servicePoint<{ count(): number }>('acme.words.counts', 1);
    const SHAPES = contributionPoint<object>('acme.words.shapes', 1);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const words = page('acme.words', { services: [offer(COUNTS, { count: () => 3 })] });
    const reader = page('acme.reader', { contributes: [contribute(SHAPES, {})] });
    const all: FeatureStatus[] = [
      { ...named('acme.words', true, { provides: { 'acme.words.counts': '1.0', 'acme.words.shapes': '1.0' } }), label: 'Words' },
      { ...named('acme.reader', true, { uses: { 'acme.words.counts': '1.0', 'acme.words.shapes': '1.0' } }), label: 'Reader', contributes: [] },
    ];
    let inUse: ActiveFeature[] = [];
    const contexts = new FeatureContexts(app, new FeatureMessages(), () => all, () => inUse);
    inUse = started(activeFeatures({ 'acme.words': words, 'acme.reader': reader }, all, contexts));
    expect(errors).not.toHaveBeenCalled();
    expect(Object.keys(words.services() ?? {})).toEqual(['acme.words.counts']);
    // Its own, asked by itself, its manifest naming no use of it.
    expect(inUse.find((f) => f.feature.id === 'acme.words')!.ctx.service(COUNTS)?.count()).toBe(3);
    const asker = inUse.find((f) => f.feature.id === 'acme.reader')!.ctx;
    expect(asker.service(COUNTS)?.count()).toBe(3);
    // What it adds to, and what builds on it, as Settings › Components says them.
    const r = featureRelations(all, { 'acme.words': words, 'acme.reader': reader });
    expect(r.get('acme.reader')!.addsTo).toEqual(['Words']);
    expect(r.get('acme.words')!.builtOnBy).toEqual(['Reader']);
    expect(S.components.passedOver('acme.words.shapes', 2, 'Words', [1])).toMatch(/^Made for version 2 of Words’s shapes,/);
    errors.mockRestore();
  });

  it('are given drags only where their manifests name kuraa.drag, or kuraa.page 5, which gave them (0434 §5)', () => {
    const all = [
      named('rows', true, { requires: { 'kuraa.page': '6.0', 'kuraa.drag': '1.0' } }),
      named('old', true, { requires: { 'kuraa.page': '5.0' } }),
      named('plain', true, { requires: { 'kuraa.page': '6.0' } }),
    ];
    const list = activeFeatures({ rows: page('rows'), old: page('old'), plain: page('plain'), unsaid: page('unsaid') }, [...all, status('unsaid', true)], new FeatureContexts(app, new FeatureMessages(), () => [...all, status('unsaid', true)]));
    const ctx = (id: string) => list.find((f) => f.feature.id === id)!.ctx;
    expect(list.map((f) => f.feature.id)).toEqual(['rows', 'old', 'plain', 'unsaid']);
    // Refused, saying so, as each is used: the rest of its context is as it was.
    expect(() => ctx('plain').drag.onDrag(() => undefined)).toThrow(/^The feature plain drags without its manifest saying so \("requires": \{ "kuraa\.drag": "1\.\d+" \}\)\.$/);
    expect(() => ctx('plain').drag.item({} as HTMLElement, { data: 1 })).toThrow(/plain drags without its manifest saying so/);
    // Named, or named by kuraa.page 5's step (its translation's `names`), or a manifest the host has not said yet: given.
    expect(namesPoint(all[0]!.points, 'kuraa.drag')).toBe(true);
    expect(namesPoint(all[1]!.points, 'kuraa.drag')).toBe(true);
    expect(namesPoint(all[2]!.points, 'kuraa.drag')).toBe(false);
    for (const id of ['rows', 'old', 'unsaid']) expect(() => ctx(id).drag.onDrag(() => undefined), id).not.toThrow();
  });

  it('are given the files and the window only where their manifests name them, or kuraa.page 5, which gave them (0434 §5)', () => {
    const all = [
      named('both', true, { requires: { 'kuraa.page': '6.0', 'kuraa.page.files': '1.0', 'kuraa.page.window': '1.0' } }),
      named('old', true, { requires: { 'kuraa.page': '5.0' } }),
      named('plain', true, { requires: { 'kuraa.page': '6.0' } }),
    ];
    const list = activeFeatures({ both: page('both'), old: page('old'), plain: page('plain'), unsaid: page('unsaid') }, [...all, status('unsaid', true)], new FeatureContexts(app, new FeatureMessages(), () => [...all, status('unsaid', true)]));
    const ctx = (id: string) => list.find((f) => f.feature.id === id)!.ctx;
    // Refused, saying so, as each is used (its file drags with its files), the rest of its context as it was.
    // Its point's version as it is now (1.1 since 0297's empty folders).
    expect(() => ctx('plain').files.list()).toThrow(/^The feature plain uses the workspace’s files without its manifest saying so \("requires": \{ "kuraa\.page\.files": "1\.\d+" \}\)\.$/);
    expect(() => ctx('plain').files.dragFile({} as HTMLElement, 'a.md')).toThrow(/plain uses the workspace’s files without/);
    expect(() => ctx('plain').window.pageAlone()).toThrow(/^The feature plain uses the window without its manifest saying so \("requires": \{ "kuraa\.page\.window": "\d+\.\d+" \}\)\.$/);
    expect(() => ctx('plain').window.showFolder('')).toThrow(/plain uses the window without/);
    expect(ctx('plain').keyLabel('Mod-b')).toBeTypeOf('string');
    // Named, or named by kuraa.page 5's step (with the window's ProseMirror view, kuraa.prosemirror's), or unsaid: given.
    for (const point of ['kuraa.page.files', 'kuraa.page.window', 'kuraa.prosemirror']) expect(namesPoint(all[1]!.points, point), point).toBe(true);
    expect(namesPoint(all[2]!.points, 'kuraa.page.files')).toBe(false);
    for (const id of ['both', 'old', 'unsaid']) {
      expect(() => ctx(id).files.list(), id).not.toThrow();
      expect(() => ctx(id).window.pageAlone(), id).not.toThrow();
    }
  });

  it('are given what is ProseMirror’s only where their manifests name kuraa.prosemirror, or a major that gave it (1000 K4)', () => {
    const view = { pm: true } as never;
    const bound = { plugins: [] } as never;
    const editorModule = { module: true } as never;
    const pmApp: FeatureApp = {
      ...app,
      overEditor: () => () => undefined,
      formats: () => ({ editor: () => editorModule, format: () => null, source: () => null, type: () => null, languages: () => ({}), onChange: () => () => undefined }),
      rooms: () => ({ open: (path) => ({ path, prosemirror: () => bound }) as never, opens: () => true }),
    };
    const uses = { 'kuraa.formats': '2.0', 'kuraa.rooms': '2.0' };
    const all = [
      named('pm', true, { requires: { 'kuraa.page': '6.0', 'kuraa.page.window': '1.0', 'kuraa.prosemirror': '1.2' }, uses, may: ['workspace.live'] }),
      named('old', true, { requires: { 'kuraa.page': '5.0' }, uses, may: ['workspace.live'] }),
      named('plain', true, { requires: { 'kuraa.page': '6.0', 'kuraa.page.window': '1.0' }, uses, may: ['workspace.live'] }),
    ];
    const list = activeFeatures({ pm: page('pm'), old: page('old'), plain: page('plain') }, all, new FeatureContexts(pmApp, new FeatureMessages(), () => all));
    const ctx = (id: string) => list.find((f) => f.feature.id === id)!.ctx;
    const formats = (id: string) => ctx(id).service<FormatsService>('kuraa.formats')!;
    const room = (id: string) => ctx(id).service<RoomsService>('kuraa.rooms')!.open('a.md');
    // Refused, saying so, as each is used; the rest of the service as it was.
    expect(() => ctx('plain').window.overEditor({} as HTMLElement, view)).toThrow(/^The feature plain draws over the editor without its manifest saying so \("requires": \{ "kuraa\.prosemirror": "1\.\d+" \}\)\.$/);
    expect(() => formats('plain').editor('markdown')).toThrow(/plain reads a format’s editor module without/);
    expect(formats('plain').languages()).toEqual({});
    expect(() => room('plain').prosemirror({ schema: {} as never })).toThrow(/plain binds a room to ProseMirror without/);
    expect(room('plain').path).toBe('a.md');
    // Named, or named by kuraa.page 5, which gave them: given.
    for (const id of ['pm', 'old']) {
      expect(ctx(id).window.overEditor({} as HTMLElement, view), id).toBeTypeOf('function');
      expect(formats(id).editor('markdown'), id).toBe(editorModule);
      expect(room(id).prosemirror({ schema: {} as never }), id).toBe(bound);
    }
  });

  it('close the rooms a part opened with the part, once each, where it did not close them itself (1000 K5)', () => {
    const closed: string[] = [];
    const roomsApp: FeatureApp = {
      ...app,
      // Each open a room of its own, as the core gives a page part a view of its room (rooms.ts).
      rooms: () => ({ open: (path) => ({ path, close: () => void closed.push(path) }) as never, opens: () => true }),
    };
    const all = [named('reader', true, { requires: { 'kuraa.page': '6.0' }, uses: { 'kuraa.rooms': '2.0' }, may: ['workspace.live'] })];
    let given: RoomsService | null = null;
    const reader = page('reader', (ctx) => ((given = ctx.service<RoomsService>('kuraa.rooms')), {}));
    const [f] = activeFeatures({ reader }, all, new FeatureContexts(roomsApp, new FeatureMessages(), () => all));
    const stop = f!.feature.start(f!.ctx);
    const kept = given!.open('kept.md');
    given!.open('left.md');
    const shut = given!.open('shut.md');
    shut.close();
    shut.close();
    expect(closed).toEqual(['shut.md']);
    // Stopped (turned off, the workspace let go of): what it left open closed with it, nothing twice.
    stop();
    expect(closed.sort()).toEqual(['kept.md', 'left.md', 'shut.md']);
    kept.close();
    expect(closed).toHaveLength(3);
  });

  it('hold an open document’s view to kuraa.prosemirror, the rest as its surface gives it, the same object each time (1000 K4)', () => {
    let manifest: FeaturePoints | undefined = points({ requires: { 'kuraa.page': '6.0' } });
    const pm = prosemirrorHold('plain', () => manifest);
    const doc = { path: 'a.md', view: () => ({ pm: true }), source: () => false } as unknown as OpenDocument;
    const given = pm.opened(doc)!;
    expect(pm.opened(doc)).toBe(given);
    expect(pm.opened(null)).toBeNull();
    expect(given.path).toBe('a.md');
    expect(given.source()).toBe(false);
    expect(() => given.view()).toThrow(/^The feature plain reads the editor’s view without its manifest saying so/);
    expect(() => pm.held(READS_VIEW, () => 1)()).toThrow(/plain reads the editor’s view without/);
    // Its manifest not said yet: given.
    manifest = undefined;
    expect(given.view()).toEqual({ pm: true });
    manifest = points({ requires: { 'kuraa.prosemirror': '1.2' } });
    expect(given.view()).toEqual({ pm: true });
  });

  it('hear what their host parts tell them, each its own', () => {
    const bus = new FeatureMessages();
    const heard: unknown[] = [];
    const off = bus.on('a', (m, p) => heard.push([m, p]));
    bus.emit('a', { n: 1 }, 'x.md');
    bus.emit('b', { n: 2 }, null);
    off();
    bus.emit('a', { n: 3 }, null);
    expect(heard).toEqual([[{ n: 1 }, 'x.md']]);
  });

  it('are not used while a feature they require is switched off for this person (0146)', () => {
    const a = page('a');
    const b = page('b');
    const c = page('c');
    // b requires a, c requires b: the host has them all on; a, a person's, switched off takes b and c out of use here.
    const all = [{ ...status('a', true), scope: 'person' as const, onByDefault: true }, { ...status('b', true), requires: ['a'] }, { ...status('c', true), requires: ['b'] }];
    const contexts = new FeatureContexts(app, new FeatureMessages(), () => all);
    expect(activeFeatures({ a, b, c }, all, contexts).map((f) => f.feature.id)).toEqual(['a', 'b', 'c']);
    expect(activeFeatures({ a, b, c }, all, contexts, { person: { a: false }, device: {} }).map((f) => f.feature.id)).toEqual([]);
    // Settings says what they wait for.
    expect(featureRelations(all, { a, b, c }, { person: { a: false }, device: {} }).get('b')!.waitingFor).toEqual(['a']);
    // A required feature the host does not list (not loaded) keeps it out of use too.
    expect(activeFeatures({ c }, [{ ...status('c', true), requires: ['gone'] }], contexts)).toEqual([]);
  });
  it('say a point nothing here provides by the point, not as an empty name (1000 K10)', () => {
    // The host says a point no component provides as a feature that is never on (''): the voice needs read-aloud's
    // voices 1.2, and this Read aloud has 1.1; a point of a component not here by its name.
    const all: FeatureStatus[] = [
      { ...status('read-aloud', true), label: 'Read aloud', points: { requires: {}, uses: {}, provides: { 'read-aloud.voices': '1.1' }, may: [] } },
      { ...status('voice', false), requires: ['', ''], points: { requires: { 'read-aloud.voices': '1.2', 'acme.tts.engines': '1.0', 'kuraa.page': '6.0' }, uses: {}, provides: {}, may: [] } },
    ];
    const r = featureRelations(all, {}).get('voice')!;
    expect(r).toMatchObject({ needs: [], waitingFor: [], unprovided: ['Read aloud’s voices 1.2', 'acme.tts.engines 1.0'] });
    // One served by a component here is not said.
    const served = [{ ...all[0]!, points: { requires: {}, uses: {}, provides: { 'read-aloud.voices': '1.3' }, may: [] } }, all[1]!];
    expect(featureRelations(served, {}).get('voice')!.unprovided).toEqual(['acme.tts.engines 1.0']);
  });

  it('read what the features in use contribute to their own points through their context (0146)', () => {
    const ROWS = contributionPoint<{ badge(path: string): string }>('rows.badges', 1);
    const rows = page('rows');
    const stars = page('stars', { contributes: [contribute(ROWS, { badge: (p: string) => `★ ${p}` })] });
    const broken = page('broken', { contributes: [contribute(ROWS, { badge: () => { throw new Error('no'); } })] });
    const all = [named('rows', true, { provides: { 'rows.badges': '1.0' } }), { ...named('stars', true, { uses: { 'rows.badges': '1.0' } }), scope: 'person' as const, onByDefault: true }, named('broken', true, { uses: { 'rows.badges': '1.3' } }), status('unsaid', true)];
    const unsaid = page('unsaid', { contributes: [contribute(ROWS, { badge: () => 'not asked' })] });
    const failed: string[] = [];
    let inUse: ActiveFeature[] = [];
    const withPoints: FeatureApp = { ...app, contributions: (f, point) => contributionsFor(f, all.find((s) => s.id === f.id)!.points, point, inUse, (from) => failed.push(from)) };
    const list = started(activeFeatures({ rows, stars, broken, unsaid }, all, new FeatureContexts(withPoints, new FeatureMessages(), () => all)));
    inUse = list;
    const ctx = list[0]!.ctx;
    expect(ctx.contributions!(ROWS).map((c) => [c.from, c.value.badge('a.md')])).toEqual([['stars', '★ a.md'], ['broken', undefined]]);
    expect(failed).toEqual(['broken']);
    // Switched off for this person, a feature's contributions are not asked for; nor one whose manifest does not name the point.
    inUse = activeFeatures({ rows, stars, broken, unsaid }, all, new FeatureContexts(withPoints, new FeatureMessages(), () => all), { person: { stars: false }, device: {} });
    expect(ctx.contributions!(ROWS).map((c) => c.from)).toEqual(['broken']);
    // A point its manifest does not provide is not its to read.
    expect(() => list[1]!.ctx.contributions!(ROWS)).toThrow(/stars asks for the contributions to rows\.badges 1\.0, which its manifest does not provide/);
  });

  it('say how each stands with the others: what it needs, adds to, and what builds on it (0146)', () => {
    const ROWS = contributionPoint<object>('files.rows', 2);
    const OLD = contributionPoint<object>('files.rows', 1);
    const files = page('files');
    const nest = page('nest', { contributes: [contribute(ROWS, {})] });
    const old = page('old', { contributes: [contribute(OLD, {}), contribute(contributionPoint<object>('nowhere.x', 1), {})] });
    const all: FeatureStatus[] = [
      { ...named('files', false, { provides: { 'files.rows': '2.0' } }), label: 'Files' },
      { ...named('nest', true, { requires: { 'files.rows': '2.0' }, provides: { 'nest.split': '1.0' } }), label: 'Nesting', requires: ['files'] },
      { ...status('old', true), label: 'Old', contributes: ['nest.split@1'] },
    ];
    // What a part contributes is what it gave as it started (nest is not in use, files being off: started here).
    const contexts = new FeatureContexts(app, new FeatureMessages(), () => all);
    for (const f of [nest, old]) f.start(contexts.of(f, all.find((s) => s.id === f.id)!).ctx);
    const r = featureRelations(all, { files, nest, old });
    expect(r.get('nest')).toEqual({ needs: ['Files'], waitingFor: ['Files'], addsTo: ['Files'], builtOnBy: ['Old'], passedOver: [], otherVersion: null, lacks: [], refused: [], couldNotStart: null, unprovided: [] });
    expect(r.get('files')!.builtOnBy).toEqual(['Nesting']);
    expect(r.get('old')!.addsTo).toEqual(['Nesting']);
    expect(r.get('old')!.passedOver).toEqual([
      { point: 'files.rows', version: 1, offered: [2], owner: 'Files' },
      { point: 'nowhere.x', version: 1, offered: [], owner: null },
    ]);
  });

  it('take a format’s own points as offered (0906): a contribution to one is not passed over', () => {
    const CALLOUTS = contributionPoint<object>('format-pandoc.callouts', 1);
    const boxes = page('boxes', { contributes: [contribute(CALLOUTS, { kinds: [] })] });
    const all: FeatureStatus[] = [{ ...named('boxes', true, { uses: { 'format-pandoc.callouts': '1.0' } }), label: 'Boxes', contributes: ['format-pandoc.callouts@1'] }];
    boxes.start(new FeatureContexts(app, new FeatureMessages(), () => all).of(boxes, all[0]!).ctx);
    expect(featureRelations(all, { boxes }).get('boxes')!.passedOver).toHaveLength(2);
    const formats = new Map([['format-pandoc', { requires: {}, uses: {}, provides: { 'format-pandoc.callouts': '1.0' }, may: [], label: 'Pandoc Markdown' }]]);
    expect(featureRelations(all, { boxes }, undefined, undefined, formats).get('boxes')).toMatchObject({ passedOver: [], addsTo: ['Pandoc Markdown'] });
  });

  it('are given what the device offers that they use, and not started where it lacks what they need (0369)', async () => {
    const said: unknown[][] = [];
    const mac = makePlatform({ speech: 1 }, async (service, method, args) => {
      said.push([service, method, ...args]);
      return method === 'voices' ? [{ id: 'v', name: 'V', language: 'en', quality: 'default' }] : null;
    });
    const onMac: FeatureApp = { ...app, platform: () => mac };
    const reader = page('reader');
    const speller = page('speller');
    const newer = page('newer');
    const quiet = page('quiet');
    const all = [named('reader', true, { uses: { 'platform.speech': '1.0' } }), named('speller', true, { requires: { 'platform.spelling': '1.0' } }), named('newer', true, { requires: { 'platform.teleport': '1.0' } }), status('quiet', true)];
    const list = activeFeatures({ reader, speller, newer, quiet }, all, new FeatureContexts(onMac, new FeatureMessages(), () => all));
    // What it needs this device lacks (the spell checker), or this page does not know (a newer contract's): not started.
    expect(list.map((f) => f.feature.id)).toEqual(['reader', 'quiet']);
    const [r, q] = list;
    expect(await r!.ctx.platform('speech')!.voices()).toEqual([{ id: 'v', name: 'V', language: 'en', quality: 'default' }]);
    expect(said).toEqual([['speech', 'voices']]);
    // The same by its name as a service; and none where the device has none.
    expect(r!.ctx.service('platform.speech')).toBe(r!.ctx.platform('speech'));
    expect(() => r!.ctx.platform('spelling')).toThrow(/reader uses the device's spelling without its manifest saying so/);
    expect(() => q!.ctx.platform('speech')).toThrow(/quiet uses the device's speech without its manifest saying so/);
    // Settings says why, in people's words.
    const relations = featureRelations(all, { reader, speller, newer, quiet }, undefined, mac);
    expect(relations.get('speller')!.lacks).toEqual(["the system's spell checker"]);
    expect(relations.get('newer')!.lacks).toEqual(["the system's teleport"]);
    expect(relations.get('reader')!.lacks).toEqual([]);
    // A device offering a service at an older minor than the manifest names (0403): not started, the version said.
    const older = makePlatform({ popupMenus: '1.0' }, async () => null);
    const menus = [named('menus', true, { requires: { 'platform.popupMenus': '1.1' } })];
    expect(activeFeatures({ menus: page('menus') }, menus, new FeatureContexts({ ...app, platform: () => older }, new FeatureMessages(), () => menus))).toEqual([]);
    expect(featureRelations(menus, { menus: page('menus') }, undefined, older).get('menus')!.lacks).toEqual(["the system's menus 1.1"]);
    // In a browser that offers nothing: the reader is used, and has no system voices.
    const inBrowser = activeFeatures({ reader }, [status('reader', true)], new FeatureContexts(app, new FeatureMessages(), () => all));
    expect(inBrowser[0]!.ctx.platform('speech')).toBeNull();
  });

  it("give the app's player the address of their own route to ask, never the page, and only where the app asks it (0811)", async () => {
    const said: unknown[][] = [];
    const call = async (service: string, method: string, args: unknown[]) => {
      said.push([service, method, ...args]);
      return null;
    };
    const listen = () => () => undefined;
    const api = { featureRouteAddress: (id: string, def: { path: string }, _input: unknown, by: { name: string }) => ({ url: `http://127.0.0.1:47213/api/features/${id}/${def.path}`, headers: { authorization: 'Bearer secret', asked: by.name } }) };
    const reading = { id: 'r1', passages: ['One.', 'Two.'], passage: 0, at: 0, rate: 1, title: 'Notes' };
    const ask = { route: { method: 'POST', path: 'say' }, bodies: [{ text: 'One.' }, { text: 'Two.' }] };
    const reader = (version: string) => {
      const device = makePlatform({ speech: version }, call, {}, listen);
      const all = [named('reader', true, { uses: { 'platform.speech': '1.1' } })];
      return activeFeatures({ reader: page('reader') }, all, new FeatureContexts({ ...app, api: () => api as never, platform: () => device }, new FeatureMessages(), () => all))[0]!.ctx;
    };
    // An app at 1.2: the route's address and headers, made here, a body of JSON for each passage.
    const ctx = reader('1.2');
    const player = ctx.platform('speech')!.player!;
    expect(ctx.platform('speech')).toBe(ctx.platform('speech'));
    await player.read({ ...reading, ask });
    expect(said.at(-1)).toEqual([
      'speech',
      'read',
      { ...reading, host: { url: 'http://127.0.0.1:47213/api/features/reader/say', headers: { authorization: 'Bearer secret', asked: 'Ada', 'content-type': 'application/json' }, bodies: ['{"text":"One."}', '{"text":"Two."}'] } },
    ]);
    // What a page passes in its place, and a path out of its own routes: never given.
    await player.read({ ...reading, host: { url: 'http://elsewhere/', headers: {}, bodies: [] } } as never);
    expect(said.at(-1)).toEqual(['speech', 'read', reading]);
    await player.read({ ...reading, ask: { ...ask, route: { method: 'POST', path: '../../api/settings' } } });
    expect(said.at(-1)).toEqual(['speech', 'read', reading]);
    // An app at 1.1: nothing to ask; the page answers `want`.
    await reader('1.1').platform('speech')!.player!.read({ ...reading, ask });
    expect(said.at(-1)).toEqual(['speech', 'read', reading]);
  });

  it('say of a feature whose manifest requires a kuraa.page this page does not serve that it is not used (0189, 0403)', () => {
    const part = page('x');
    const relation = (requires: { [point: string]: string }) => featureRelations([{ ...named('x', true, { requires }), label: 'X' }], { x: part }).get('x')!.otherVersion;
    const [major, minor] = POINTS['kuraa.page'].split('.').map(Number) as [number, number];
    expect(relation({ 'kuraa.page': '99.0' })).toBe('99.0');
    // A newer minor (0196): written for what this page does not have yet.
    expect(relation({ 'kuraa.page': `${major}.${minor + 1}` })).toBe(`${major}.${minor + 1}`);
    // This page's, or an older minor of its major: served.
    expect(relation({ 'kuraa.page': `${major}.${minor}` })).toBeNull();
    expect(relation({ 'kuraa.page': `${major}.0` })).toBeNull();
    // Nothing said (no manifest here): nothing to refuse.
    expect(featureRelations([status('a', true)], { a: page('a') }).get('a')!.otherVersion).toBeNull();
  });
});

// 0585, step 1: what only serves another feature is listed with it in Settings › Components.
describe('parts of features', () => {
  const needing = (id: string, ...requires: string[]): FeatureStatus => ({ ...status(id, true), requires });
  it('are the features that are nothing without one other, the editor left out', () => {
    const parts = partsOf([
      needing('editor'), needing('annotations', 'editor'), needing('references'), needing('read-aloud'),
      needing('references-zotero', 'references'), needing('voice-kokoro', 'read-aloud'),
      // Comments needs Annotations and the editor: the editor is where it shows, not what it belongs to.
      needing('comments', 'annotations', 'editor'),
      // Drawing in the editor alone makes no part.
      needing('find', 'editor'),
      // Two features it is nothing without: a part of neither.
      needing('both', 'references', 'read-aloud'),
      // One not here (''), or itself: none.
      needing('lost', ''), needing('self', 'self'),
    ]);
    expect(Object.fromEntries(parts)).toEqual({ 'references-zotero': 'references', 'voice-kokoro': 'read-aloud', comments: 'annotations' });
  });
  it('of a part are given the first that is not one, and a loop folds nothing', () => {
    const parts = partsOf([needing('a'), needing('b', 'a'), needing('c', 'b'), needing('x', 'y'), needing('y', 'x')]);
    expect(Object.fromEntries(parts)).toEqual({ b: 'a', c: 'a' });
  });});

// 0667: a feature listed with another (its manifest's `listedWith`) is that one's, and switched with it.
describe('a feature listed with another', () => {
  const person = (id: string, more: Partial<FeatureStatus> = {}): FeatureStatus => ({ ...status(id, true), scope: 'person', onByDefault: true, ...more });
  const library = person('library', { label: 'Library' });
  const sources = person('references', { label: 'Library sources', listedWith: 'library' });
  const zotero = person('zotero', { requires: ['references'] });
  it('is a part of it, whatever it requires, and so are its own parts', () => {
    expect(Object.fromEntries(partsOf([library, sources, zotero]))).toEqual({ references: 'library', zotero: 'library' });
    // What it names is not here: listed as any other, its parts its own.
    expect(Object.fromEntries(partsOf([sources, zotero]))).toEqual({ zotero: 'references' });
  });
  it('is on where that one is chosen on: your default, a workspace’s exception, this device’s', () => {
    const none = { person: {}, device: {} };
    expect(chosenOn(sources, none)).toBe(true);
    expect(chosenOn(sources, { person: { library: false }, device: {} })).toBe(false);
    expect(defaultOn(sources, { person: { library: false }, device: {} })).toBe(false);
    // Its own choice, from before it was listed with it, is not read.
    expect(chosenOn(sources, { person: { references: false }, device: {} })).toBe(true);
    expect(chosenOn(sources, { person: {}, device: {}, workspace: { library: false } })).toBe(false);
    expect(chosenOn(sources, { person: { library: false }, device: {}, here: { library: true } })).toBe(true);
  });
  it('is named as that one where another needs it', () => {
    const r = featureRelations([library, sources, zotero], {}, { person: { library: false }, device: {} });
    expect(r.get('zotero')).toMatchObject({ needs: ['Library'], waitingFor: ['Library'] });
  });
});

describe('a component as the server keeping your identity sets it (0699)', () => {
  const library: FeatureStatus = { ...status('library', true), scope: 'person', onByDefault: true, label: 'Library' };
  const sources: FeatureStatus = { ...library, id: 'references', label: 'Library sources', listedWith: 'library' };
  it('on or off at first, under every switch of yours', () => {
    const off = { library: { on: false, fixed: false } };
    expect(chosenOn(library, { person: {}, device: {}, server: off })).toBe(false);
    expect(defaultOn(library, { person: {}, device: {}, server: off })).toBe(false);
    expect(fixedOn(library, { person: {}, device: {}, server: off })).toBeNull();
    // Your own switch, a workspace's, this device's: each above it.
    expect(chosenOn(library, { person: { library: true }, device: {}, server: off })).toBe(true);
    expect(chosenOn(library, { person: {}, device: {}, workspace: { library: true }, server: off })).toBe(true);
    expect(chosenOn(library, { person: {}, device: {}, here: { library: true }, server: off })).toBe(true);
  });
  it('always, over every switch of yours; and for what is listed with it', () => {
    const always = { library: { on: false, fixed: true } };
    const yours = { person: { library: true }, device: {}, workspace: { library: true }, here: { library: true }, server: always };
    expect(chosenOn(library, yours)).toBe(false);
    expect(defaultOn(library, yours)).toBe(false);
    expect(fixedOn(library, yours)).toBe(false);
    expect(chosenOn(sources, yours)).toBe(false);
    expect(fixedOn(library, { person: {}, device: {}, server: { library: { on: true, fixed: true } } })).toBe(true);
  });
});
