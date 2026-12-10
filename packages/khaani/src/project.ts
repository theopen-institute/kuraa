// A Khaani project as its views have it (0570): the dashboard's, a line's page's and a kind's page's (one each, drawn as
// it is shown). Its documents, kinds and next steps (the host's, PROJECT), its codes (Coding's codebook, step 2), kept up
// to date as the host says something changed; and what each of those views does: a document opened or made, a step
// done, a kind given, a code chosen or made, another of the project's views shown.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { openIn, type PageContext, type TabNavigation, type WindowChoice } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE, codesUnder, type CodebookCode } from '@kuraa-writer/coding/contract';
import { REFERENCE_SERVICE, type ReferenceItemView, type ReferenceMatch } from '@kuraa-writer/library/contract';
import { codeSteps, KIND, KINDS, LINES, mapCode, stepKind, type KhaaniDocument, type Kind, type LineId, type ProjectLibrary, type Step } from './method.js';
import { MAP_CODE, MOVE_KINDS, NEW_DOCUMENT, PROJECT, PROJECT_LIBRARY, SET_KIND } from './routes.js';
import { makeProjectCode, setProjectCode } from './store.js';
import { SHAPES } from './shapes.js';
import { S } from './strings.js';
import { dayString } from './words.js';

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** The pages a project's lines and kinds are seen on (client.ts's `shell.tabs` contributions), and what each is given. */
export const LINE_PAGE = 'line';
export const KIND_PAGE = 'kind';
export interface LineArg { folder: string; line: LineId; title: string }
export interface KindArg { folder: string; kind: Kind; title: string }

export function useProject(ctx: PageContext, folder: string, nav: TabNavigation) {
  const name = folder ? nameOf(folder) : nav.workspaceName() || S.top;

  type Reply = Awaited<ReturnType<typeof ask>>;
  const ask = () => ctx.route(PROJECT, { query: { folder } });
  const data = shallowRef<Reply | null>(null);

  // The workspace's codebook, where Coding is in use (step 2), kept up to date; how many passages each code has.
  const codebook = ctx.service(CODEBOOK_SERVICE);
  const allCodes = shallowRef<CodebookCode[]>(codebook?.codes() ?? []);
  const counts = shallowRef<Record<string, number>>({});

  let asked = 0;
  async function load() {
    const n = ++asked;
    try {
      const [r, c] = await Promise.all([ask(), codebook ? codebook.counts().catch(() => ({})) : Promise.resolve({})]);
      if (n === asked) {
        data.value = r;
        counts.value = c;
      }
    } catch (e) {
      if (n === asked) ctx.notify(ctx.explain(e).text, 'warn');
    }
  }
  // The person's reference libraries, where the Library is in use: a reading response's source, where it is one of their
  // items (its address), named as people know it, each looked up once.
  const refs = ctx.service(REFERENCE_SERVICE);
  const items = ref<Record<string, ReferenceItemView | null>>({});
  /** What a reading response reads, in words: an item of the person's libraries by its authors, year and title, else as its header says. */
  function sourceLabel(source: string): string {
    if (!refs || !/^https?:\/\//.test(source)) return source;
    if (!(source in items.value)) {
      items.value = { ...items.value, [source]: null };
      void refs.item(source).then((it) => (items.value = { ...items.value, [source]: it }), () => undefined);
    }
    const it = items.value[source];
    return it ? S.itemLabel(it.authors, it.year, it.title) : source;
  }
  /** The library the project's reading responses read from (0600: a Zotero group); null: every library of the writer's. */
  const library = computed((): ProjectLibrary | null => data.value?.project?.library ?? null);
  /** Items of the project's library matching what was typed (of every library of the writer's, where it names none), and why none, where none can be. */
  async function findItems(text: string): Promise<{ items: ReferenceMatch[]; reason?: string }> {
    if (!refs) return { items: [] };
    const lib = library.value;
    return refs.search(text, lib ? { library: { source: lib.source, id: lib.id } } : undefined);
  }
  /** The project's library chosen among the writer's switched on (or every one of theirs, `null`), by `at`; written into the project's file. */
  async function chooseLibrary(at: HTMLElement | null) {
    if (!refs) return;
    let sources: Awaited<ReturnType<typeof refs.sources>>;
    try {
      sources = await refs.sources();
    } catch (e) {
      return ctx.notify(ctx.explain(e).text, 'warn');
    }
    const now = library.value;
    const several = sources.length > 1;
    // Each choice by a key of its own: `choose` gives null for none chosen.
    const EVERY = '*';
    const keyOf = (l: { source: string; id: string }) => `${l.source}\n${l.id}`;
    const named = new Map<string, ProjectLibrary>();
    const choices: WindowChoice<string>[] = [{ label: S.everyLibrary, value: EVERY, checked: !now, testid: 'khaani-library:every' }];
    for (const src of sources) {
      src.libraries.forEach((l, i) => {
        const lib = { source: src.id, id: l.id, name: l.name };
        named.set(keyOf(lib), lib);
        choices.push({ label: several ? `${l.name} (${src.label})` : l.name, value: keyOf(lib), checked: !!now && keyOf(now) === keyOf(lib), divided: i === 0, testid: `khaani-library:${l.name}` });
      });
    }
    // The library named, though this writer's key does not reach it (or it is off here): kept, said as it was named.
    if (now && !named.has(keyOf(now))) {
      named.set(keyOf(now), now);
      choices.splice(1, 0, { label: S.unreached(now.name), value: keyOf(now), checked: true, divided: true, testid: `khaani-library:${now.name}` });
    }
    const chosen = await ctx.window.choose(choices, at ? { at } : undefined);
    if (chosen === null || chosen === (now ? keyOf(now) : EVERY)) return;
    const next = chosen === EVERY ? null : named.get(chosen)!;
    try {
      await ctx.route(PROJECT_LIBRARY, { body: { folder, library: next } });
      void load();
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    }
  }
  const stopCodes = codebook?.onChange(() => (allCodes.value = codebook.codes())) ?? (() => {});
  void codebook?.ready().then(() => (allCodes.value = codebook.codes()));
  void load();
  const stopMessage = ctx.onMessage(() => void load());
  const stopChange = nav.onChange(() => void load());
  onBeforeUnmount(() => {
    stopMessage();
    stopChange();
    stopCodes();
    asked++;
  });

  /** The project's code, as the codebook has it now (merged codes followed); null for none, or one not there. */
  const root = computed(() => {
    void allCodes.value;
    const id = data.value?.project?.code;
    return id && codebook ? codebook.resolve(id) : null;
  });
  /** The project's codes: those under its code, each with how deep it is under it. */
  const codes = computed(() => {
    const r = root.value;
    if (!r) return [];
    const list = codesUnder(allCodes.value, r.id);
    const byId = new Map(list.map((c) => [c.id, c]));
    const depth = (c: CodebookCode) => {
      let d = 0;
      for (let up = c.broader ? byId.get(c.broader) : undefined; up && d < 20; up = up.broader ? byId.get(up.broader) : undefined) d++;
      return d;
    };
    return list.map((c) => ({ ...c, depth: depth(c) }));
  });
  /** The codebook's top codes, to choose a project's code from. */
  const topCodes = computed(() => allCodes.value.filter((c) => !c.broader));

  const documents = computed(() => data.value?.documents ?? []);
  const byPath = computed(() => new Map(documents.value.map((d) => [d.path, d])));
  const kindOf = (p: string) => byPath.value.get(p)?.kind;
  const ofKind = (k: Kind) => documents.value.filter((d) => d.kind === k).sort((a, b) => a.title.localeCompare(b.title));
  const titleOf = (p: string) => byPath.value.get(p)?.title ?? nameOf(p);
  const mapsOf = (id: string) => ofKind('concept-map').filter((m) => mapCode(m, codes.value)?.id === id);

  /** Every next step: the documents' (the host's), the codes' among them before the concept maps' (step 2). */
  const everyStep = computed(() => {
    const s = data.value?.steps ?? [];
    if (!data.value || !root.value) return s;
    const theirs = codeSteps(data.value.documents, codes.value, counts.value);
    const at = s.findIndex((x) => kindOf(x.about) === 'concept-map' || kindOf(x.about) === 'theory-memo');
    return at < 0 ? [...s, ...theirs] : [...s.slice(0, at), ...theirs, ...s.slice(at)];
  });
  /** The kind a step is coloured by. */
  const colourOf = (s: Step) => stepKind(s, kindOf) ?? undefined;

  function open(path: string, e?: MouseEvent) {
    nav.open(path, { in: e ? openIn(e) : 'here' });
  }
  // The project's other views: its dashboard, a line's page, a kind's page (⌘-click: in a tab of its own).
  function showDashboard(e?: MouseEvent) {
    ctx.window.showFolder(folder, 'khaani:dashboard', { in: e ? openIn(e) : 'here' });
  }
  function showLine(line: LineId, e?: MouseEvent) {
    const l = LINES.find((x) => x.id === line)!;
    ctx.window.showPage(LINE_PAGE, { folder, line, title: S.pageTitle(l.label, name) } satisfies LineArg, { in: e ? openIn(e) : 'here' });
  }
  function showKind(kind: Kind, e?: MouseEvent) {
    ctx.window.showPage(KIND_PAGE, { folder, kind, title: S.pageTitle(KIND[kind].many, name) } satisfies KindArg, { in: e ? openIn(e) : 'here' });
  }

  const busy = ref<string | null>(null);
  /** A new document of a kind, opened; an observation dated by the day it is here (`khaani-date`). Its path, or null where it was not made. */
  async function make(kind: Kind, title: string, o: { from?: string; argument?: string; code?: string; source?: string } = {}): Promise<string | null> {
    const { from, argument, code, source } = o;
    const date = kind === 'observation' ? dayString(new Date()) : undefined;
    try {
      const r = await ctx.route(NEW_DOCUMENT, { body: { folder, kind, title, ...(from ? { from } : {}), ...(argument ? { argument } : {}), ...(code ? { code } : {}), ...(source ? { source } : {}), ...(date ? { date } : {}) } });
      ctx.files.changed();
      open(r.path);
      return r.path;
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
      return null;
    }
  }
  /** The concept map whose code is being chosen (a step's, or its card's). */
  const choosingCode = ref<string | null>(null);
  const chooseCode = (path: string) => (choosingCode.value = path);
  /** A step done: a document made from another, one opened, a map's code to choose, kinds copied (`copy`, the view's) or moved to the field 0597 named. */
  async function run(step: Step, e: MouseEvent, copy?: () => void) {
    if ('open' in step.action) return open(step.action.open, e);
    if ('copy' in step.action) return copy?.();
    if ('move' in step.action) return moveKinds(step);
    if (!('make' in step.action)) return void (choosingCode.value = step.action.code);
    if (busy.value) return;
    busy.value = step.id;
    try {
      await make(step.action.make, step.action.title, { from: step.action.from, argument: step.action.argument, code: step.action.code });
    } finally {
      busy.value = null;
    }
  }

  async function moveKinds(step: Step) {
    if (busy.value) return;
    busy.value = step.id;
    try {
      const r = await ctx.route(MOVE_KINDS, { body: { folder } });
      ctx.notify(S.moved(r.moved));
      void load();
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    } finally {
      busy.value = null;
    }
  }
  async function setKind(path: string, kind: string) {
    if (!(KINDS as readonly string[]).includes(kind)) return;
    try {
      await ctx.route(SET_KIND, { body: { path, kind: kind as Kind } });
      void load();
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    }
  }
  async function setMapCode(path: string, code: string) {
    choosingCode.value = null;
    if (!code) return;
    try {
      await ctx.route(MAP_CODE, { body: { path, code } });
      void load();
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    }
  }

  // The project's code chosen or made; a code made under it.
  const codeBusy = ref(false);
  async function chooseProjectCode(id: string) {
    if (!id) return;
    try {
      await setProjectCode(ctx, folder, id);
      void load();
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    }
  }
  async function makeOwnCode() {
    codeBusy.value = true;
    try {
      await makeProjectCode(ctx, folder);
      void load();
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    } finally {
      codeBusy.value = false;
    }
  }
  async function addCode(label: string) {
    if (label && codebook && root.value) await codebook.add(label, { broader: root.value.id });
  }

  /** What has been written from a document, by kind, in words. */
  function writtenLine(d: KhaaniDocument): string | null {
    const by = new Map<Kind, number>();
    for (const p of d.written) {
      const k = kindOf(p);
      if (k) by.set(k, (by.get(k) ?? 0) + 1);
    }
    return by.size ? [...by].map(([k, x]) => S.written(x, KIND[k].one, KIND[k].many)).join(', ') : null;
  }
  /** A concept map's sections, counted, in words. */
  function mapLine(d: KhaaniDocument): string | null {
    const m = d.map;
    if (!m) return null;
    return S.map(m.observations.filter((o) => o.category !== null).length, m.observations.reduce((x, o) => x + o.count, 0), m.arguments.length, m.nextSteps.filter((s) => s.done).length, m.nextSteps.length);
  }

  /**
   * What a new document of a kind is written from, where its shape requires it (0586: a field memo's observation):
   * chosen among the project's documents of that kind, by `at`. Null where its shape requires none or the project has
   * none to choose (the document then lacks it, and says so under its title); false where the choice was put away.
   */
  async function chooseFrom(kind: Kind, at: HTMLElement | null): Promise<string | null | false> {
    const source = KIND[kind].from;
    if (!source || !SHAPES[kind].fields.some((f) => f.id === 'from' && f.required)) return null;
    const docs = ofKind(source);
    if (!docs.length) return null;
    const chosen = await ctx.window.choose(docs.map((d) => ({ label: d.title, value: d.path, title: d.path })), at ? { at } : undefined);
    return chosen ?? false;
  }

  return {
    ctx, folder, name, data, load, chooseFrom, codebook, counts, root, codes, topCodes, documents, byPath, kindOf, ofKind, titleOf, mapsOf,
    everyStep, colourOf, open, showDashboard, showLine, showKind, busy, make, choosingCode, chooseCode, run, setKind, setMapCode,
    codeBusy, chooseProjectCode, makeOwnCode, addCode, writtenLine, mapLine, refs, sourceLabel, library, findItems, chooseLibrary,
  };
}

export type ProjectView = ReturnType<typeof useProject>;

/** A code's place under its parents, in a menu of codes. */
export const indent = (depth: number) => ' '.repeat(depth);
