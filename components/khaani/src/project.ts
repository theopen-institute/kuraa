// A Khaani project as its views have it (0570): the dashboard's, a line's page's and a kind's page's (one each, drawn as
// it is shown). Its documents, kinds and next steps (the host's, PROJECT), its codes (Coding's codebook, step 2), kept up
// to date as the host says something changed; and what each of those views does: a document opened or made, a step
// done, a kind given, a code chosen or made, another of the project's views shown.
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { dayString } from '@kuraa-writer/feature-kit';
import { openIn, type PageContext, type TabNavigation } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE, codesUnder, type CodebookCode, type CodedPassage } from '@kuraa-writer/coding/contract';
import { REFERENCE_SERVICE, type ReferenceItemView, type ReferenceMatch } from '@kuraa-writer/library/contract';
import { codeSteps, KIND, KINDS, latestFirst, LINES, makeStep, mapCode, stepKind, titleFrom, type KhaaniDocument, type Kind, type LineId, type ProjectLibrary, type Step } from './method.js';
import { FAVORITE, FOLD_MAP, MAP_CODE, MAP_NAME, NEW_DOCUMENT, PROJECT, SET_KIND, TAKE_DATES } from './routes.js';
import { lastSeen, makeProjectCode, setProjectCode } from './store.js';
import { SHAPES } from './shapes.js';
import { highest, mayGoUnder, sharedParent } from './codes.js';
import { S } from './strings.js';

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** The pages a project's lines and kinds are seen on (client.ts's `shell.tabs` contributions), and what each is given. */
export const LINE_PAGE = 'line';
export const KIND_PAGE = 'kind';
/** A project's codes' page (0609): `showPage(CODES_PAGE, { folder, title })`. */
export const CODES_PAGE = 'codes';
export interface CodesArg { folder: string; title: string }

/**
 * How often each code was followed by its map, or its map by it (0609: renamed in tandem), lately: a code followed
 * more than twice in ten seconds is followed no more until then, so that two views, or two devices, that see the
 * two names in different orders can never rename them back and forth.
 */
const followed = new Map<string, number[]>();
const FOLLOW = { times: 2, ms: 10_000 };
function mayFollow(code: string): boolean {
  const now = Date.now();
  const recent = (followed.get(code) ?? []).filter((t) => now - t < FOLLOW.ms);
  if (recent.length >= FOLLOW.times) return false;
  followed.set(code, [...recent, now]);
  return true;
}
/** Another workspace (the page part started again): what was followed in the last one forgotten. */
export function forgetNames() {
  followed.clear();
}
export interface LineArg { folder: string; line: LineId; title: string }
/** A code moved (0843), and what it was under (null: the codebook's top), so it can be put back. */
export interface Moved { id: string; was: string | null }
/** What a merge would do (0843), as its question says it: each code merged, with its passages, documents and maps. */
export interface MergeFacts {
  into: CodebookCode;
  each: { code: CodebookCode; passages: number; documents: number; maps: string[] }[];
  /** The codes under those merged (not merged themselves), which go under the code kept. */
  children: string[];
  /** The code kept's concept maps, by title. */
  intoMaps: string[];
}
export interface KindArg { folder: string; kind: Kind; title: string }

export function useProject(ctx: PageContext, folder: string, nav: TabNavigation) {
  const name = folder ? nameOf(folder) : nav.workspaceName() || S.top;

  type Reply = Awaited<ReturnType<typeof ask>>;
  const ask = () => ctx.route(PROJECT, { query: { folder } });
  // Drawn at once from what the project last was here (0603), while the host is asked again.
  const data = shallowRef<Reply | null>(lastSeen.get(folder) ?? null);

  // The workspace's codebook, where Coding is in use (step 2), kept up to date; how many passages each code has.
  const codebook = ctx.service(CODEBOOK_SERVICE);
  const allCodes = shallowRef<CodebookCode[]>(codebook?.codes() ?? []);
  const counts = shallowRef<Record<string, number>>({});

  // Asked once at a time (0603): each save says something changed, and a reply asked for meanwhile is asked once the
  // one on its way is in.
  let asked = 0;
  let loading = false;
  let again = false;
  async function load() {
    if (loading) {
      again = true;
      return;
    }
    loading = true;
    const n = ++asked;
    try {
      const [r, c] = await Promise.all([ask(), codebook ? codebook.counts().catch(() => ({})) : Promise.resolve({})]);
      if (n === asked) {
        data.value = r;
        counts.value = c;
        lastSeen.set(folder, r);
      }
    } catch (e) {
      if (n === asked) ctx.notify(ctx.explain(e).text, 'warn');
    } finally {
      loading = false;
      if (again && n === asked) {
        again = false;
        void load();
      }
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
  /** The project's library, where what a reading response reads is an item of another (1155); null where it is not, or not known yet. */
  function outsideOf(source: string): string | null {
    const it = items.value[source];
    const l = library.value;
    return it && l && (it.source.id !== l.source || it.library.id !== l.id) ? l.name : null;
  }
  /** Where the project's library is chosen (0600): Settings › Components › Kuraa Khaani. */
  const openLibrarySettings = () => ctx.window.openSettings({ section: 'components', kind: 'features', id: 'khaani' });
  /** Items of the project's library matching what was typed (of every library of the writer's, where it names none), and why none, where none can be. */
  async function findItems(text: string): Promise<{ items: ReferenceMatch[]; reason?: string }> {
    if (!refs) return { items: [] };
    const lib = library.value;
    return refs.search(text, lib ? { library: { source: lib.source, id: lib.id } } : undefined);
  }
  const stopCodes = codebook?.onChange(() => (allCodes.value = codebook.codes())) ?? (() => {});
  void codebook?.ready().then(() => (allCodes.value = codebook.codes()));
  void load();
  const stopMessage = ctx.onMessage(() => void load());
  // Not for one file edited alone (0834: a title typed, not yet the host's).
  const stopChange = nav.onChange((file) => {
    if (!file) void load();
  });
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
  /** A new document of a kind, opened; an observation dated `date`, else by the day it is here (`khaani-date`). Its path, or null where it was not made. */
  async function make(kind: Kind, title: string, o: { from?: string; argument?: string; code?: string; source?: string; copy?: boolean; date?: string } = {}): Promise<string | null> {
    const { from, argument, code, source, copy } = o;
    const date = kind === 'observation' ? (o.date ?? dayString(new Date())) : undefined;
    try {
      const r = await ctx.route(NEW_DOCUMENT, { body: { folder, kind, title, ...(from ? { from } : {}), ...(argument ? { argument } : {}), ...(code ? { code } : {}), ...(source ? { source } : {}), ...(date ? { date } : {}), ...(copy ? { copy } : {}) } });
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
  /** A step done: a document made from another, one opened, a map's code to choose, kinds copied (`copy`, the view's) or dates taken. */
  async function run(step: Step, e: MouseEvent, copy?: () => void) {
    if ('open' in step.action) return open(step.action.open, e);
    if ('copy' in step.action) return copy?.();
    if ('dates' in step.action) return takeDates(step.action.dates, step.id);
    if (!('make' in step.action)) return void (choosingCode.value = step.action.code);
    if (busy.value) return;
    busy.value = step.id;
    try {
      await make(step.action.make, step.action.title, { from: step.action.from, argument: step.action.argument, code: step.action.code });
    } finally {
      busy.value = null;
    }
  }

  /** A document of a kind written from another (an argument of a concept map taken up), as its step would, else by a title of its own; opened. */
  function writeFrom(from: KhaaniDocument, kind: Kind, e: MouseEvent, argument?: string) {
    const s = makeStep(everyStep.value, from.path, kind, argument);
    if (s) void run(s, e);
    else void make(kind, titleFrom(kind, from.title, argument), { from: from.path, argument });
  }
  /** What has been written from a document, of a kind, latest first. */
  const writtenOf = (d: KhaaniDocument, kind: Kind) => latestFirst(d.written.map((w) => byPath.value.get(w)).filter((w): w is KhaaniDocument => !!w && w.kind === kind));

  /** The project's observations not dated given the date `field` says, where it says one (0602). */
  async function takeDates(field: string, id = `dates:${field}`) {
    if (busy.value) return;
    busy.value = id;
    try {
      const r = await ctx.route(TAKE_DATES, { body: { folder, field } });
      ctx.notify(S.dated(r.dated, field));
      void load();
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    } finally {
      busy.value = null;
    }
  }
  /** A document made a favorite, or no longer one (1033): shown so at once, put back where it could not be. */
  async function setFavorite(path: string, favorite: boolean) {
    const show = (to: boolean) => {
      const now = data.value;
      if (now) data.value = { ...now, documents: now.documents.map((d) => (d.path === path ? { ...d, favorite: to } : d)) };
    };
    show(favorite);
    try {
      await ctx.route(FAVORITE, { body: { folder, path, favorite } });
      void load();
    } catch (e) {
      show(!favorite);
      ctx.notify(ctx.explain(e).text, 'warn');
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

  // ── The codes managed (0609) ──────────────────────────────────────────────
  const notify = (e: unknown) => ctx.notify(ctx.explain(e).text, 'warn');
  /**
   * What each code and each concept map (by its id, else its path) was called when this view last looked (0609): a
   * name changed since, here, is a rename to follow. This view's own, as its replies come in order (one asked at a
   * time, the latest kept): another view's older reply is never taken for a rename back.
   */
  const seenCodes = new Map<string, string>();
  const seenMaps = new Map<string, string>();
  /**
   * Renames this view has made, not yet seen in its own replies: a code's or a map's name awaited. Until it comes, what
   * this view sees of it (a reply asked before the rename) is no rename to follow.
   */
  const awaitedCodes = new Map<string, string>();
  const awaitedMaps = new Map<string, string>();
  const mapKey = (m: KhaaniDocument) => m.id ?? m.path;
  /** A code's concept maps: by its id, or by its name (as step 1 wrote it), or by a name it had (`was`). */
  const mapsNaming = (c: CodebookCode, was?: string) => ofKind('concept-map').filter((m) => {
    const said = m.code?.trim().toLowerCase();
    return !!said && (m.code === c.id || said === c.label.toLowerCase() || (!!was && said === was.toLowerCase()));
  });
  /** A concept map named as its code, and made to name it by its id. Where it is now, or null where it was not. */
  async function nameMap(path: string, title: string, code: string, o: { quiet?: boolean } = {}): Promise<string | null> {
    const m = byPath.value.get(path);
    if (m) awaitedMaps.set(mapKey(m), title);
    try {
      const r = await ctx.route(MAP_NAME, { body: { path, title, code } });
      ctx.files.changed();
      return r.path;
    } catch (e) {
      if (m) awaitedMaps.delete(mapKey(m));
      // Followed (`quiet`): another view, or the page that renamed the code, may have renamed and moved it already.
      if (!o.quiet) notify(e);
      return null;
    }
  }
  /** A code renamed, its concept map with it (one only: where it has several, they are said on the page, to be put right). */
  async function renameCode(c: CodebookCode, label: string): Promise<boolean> {
    const name = label.replace(/\s+/g, ' ').trim();
    if (!codebook || !name || name === c.label) return false;
    const maps = mapsNaming(c);
    awaitedCodes.set(c.id, name);
    if (!(await codebook.change(c.id, { label: name }))) {
      awaitedCodes.delete(c.id);
      return false;
    }
    if (maps.length === 1) await nameMap(maps[0]!.path, name, c.id);
    void load();
    return true;
  }
  /** A code put under another of the project's (or at its top: under the project's code). Whether it was moved. */
  async function moveCode(c: CodebookCode, under: string | null): Promise<boolean> {
    if (!codebook || !root.value) return false;
    const to = under ?? root.value.id;
    if (to === c.broader || to === c.id) return false;
    return codebook.change(c.id, { broader: to });
  }
  /**
   * Codes put under one (0843: dragged together, or chosen): those under another of them go with it, so only the highest
   * move. Each moved, with what it was under, for Undo.
   */
  async function moveCodes(ids: string[], under: string | null): Promise<Moved[]> {
    if (!codebook || !root.value) return [];
    const to = under ?? root.value.id;
    if (!mayGoUnder(codes.value, ids, to)) return [];
    const moved: Moved[] = [];
    for (const id of highest(codes.value, ids)) {
      const c = codes.value.find((x) => x.id === id);
      if (c && c.broader !== to && (await codebook.change(id, { broader: to }))) moved.push({ id, was: c.broader ?? null });
    }
    return moved;
  }
  /** Codes put back under what each was under (Undo of a move, 0843). */
  async function moveBack(moved: readonly Moved[]) {
    if (!codebook) return;
    for (const m of [...moved].reverse()) await codebook.change(m.id, { broader: m.was });
  }
  /**
   * Codes bundled under a new one (0843): made under the parent they share (else the project's top), they then put
   * under it. Its id, and what each was under, for Undo; null where it was not made.
   */
  async function groupCodes(ids: string[], label: string): Promise<{ id: string; moved: Moved[] } | null> {
    const name = label.replace(/\s+/g, ' ').trim();
    if (!codebook || !root.value || !name) return null;
    const top = highest(codes.value, ids);
    const id = await codebook.add(name, { broader: sharedParent(codes.value, top, root.value.id) });
    if (!id) return null;
    const moved: Moved[] = [];
    for (const x of top) {
      const was = codes.value.find((c) => c.id === x)?.broader ?? null;
      if (await codebook.change(x, { broader: id })) moved.push({ id: x, was });
    }
    return { id, moved };
  }
  /** What a merge would do (0843: said before it is made): each code's passages and documents, the codes under them, the maps. */
  async function mergeFacts(from: CodebookCode[], into: CodebookCode): Promise<MergeFacts> {
    const ids = new Set(from.map((c) => c.id));
    const each = await Promise.all(from.map(async (c) => {
      const ps = await passagesOf(c.id).catch((): CodedPassage[] => []);
      return { code: c, passages: ps.length, documents: new Set(ps.map((x) => x.path)).size, maps: mapsNaming(c).map((m) => m.title) };
    }));
    return {
      into, each,
      children: codes.value.filter((c) => c.broader && ids.has(c.broader) && !ids.has(c.id)).map((c) => c.label),
      intoMaps: mapsNaming(into).map((m) => m.title),
    };
  }
  /** A code merged into another made one of its own again (0843): back where it was, else beside the one it was merged into. */
  async function separateCode(id: string): Promise<boolean> {
    if (!codebook) return false;
    const ok = await codebook.separate(id);
    if (ok) void load();
    return ok;
  }
  /** A code deleted (0843), those under it moving up: their ids, for Undo; null where it was not deleted. */
  async function deleteCode(c: CodebookCode): Promise<string[] | null> {
    if (!codebook) return null;
    const children = codes.value.filter((x) => x.broader === c.id).map((x) => x.id);
    return (await codebook.remove(c.id)) ? children : null;
  }
  /** A code deleted brought back where it was, the codes once under it put back under it (Undo, 0843). */
  async function restoreCode(id: string, children: readonly string[]): Promise<boolean> {
    if (!codebook || !(await codebook.restore(id))) return false;
    for (const k of children) await codebook.change(k, { broader: id });
    void load();
    return true;
  }
  /**
   * A code merged into another, as its synonym (0609): its passages counted as the other's, the codes under it under the
   * other; its concept map folded into the other's (the other's kept), or, where the other has none, made the other's
   * (named as it). What was done, in words, and where the other's map is now: `kept` says it where it is known better
   * than this view's data (codes merged one after another, 0843).
   */
  async function mergeCode(c: CodebookCode, into: CodebookCode, kept?: string | null): Promise<{ said: string; kept: string | null } | null> {
    if (!codebook) return null;
    const mine = mapsNaming(c);
    const theirs = kept !== undefined ? (kept ? [kept] : []) : mapsNaming(into).map((m) => m.path);
    if (!(await codebook.merge(c.id, into.id))) return null;
    let said = S.merged(c.label, into.label);
    let map = theirs.length === 1 ? theirs[0]! : null;
    try {
      if (mine.length === 1 && theirs.length === 1) {
        const r = await ctx.route(FOLD_MAP, { body: { from: mine[0]!.path, into: theirs[0]! } });
        said = S.mergedMaps(c.label, into.label, r.pointed, r.left.length);
      } else if (mine.length === 1 && !theirs.length) {
        map = await nameMap(mine[0]!.path, into.label, into.id);
        said = S.mergedMapKept(c.label, into.label);
      }
    } catch (e) {
      notify(e);
    }
    ctx.files.changed();
    void load();
    return { said, kept: map };
  }
  /** Codes merged into one (0843), one after another, their maps folded into the one kept. What was done, in words; those merged. */
  async function mergeCodes(from: CodebookCode[], into: CodebookCode): Promise<{ said: string; merged: string[] }> {
    const merged: string[] = [];
    let said = '';
    let kept: string | null | undefined;
    for (const c of from) {
      const r = await mergeCode(c, into, kept);
      if (!r) break;
      merged.push(c.id);
      said = r.said;
      kept = r.kept;
    }
    return { said: merged.length > 1 ? S.mergedMany(merged.length, into.label) : said, merged };
  }
  /** New codes a code is split into (0609), under it (it becomes their category) or beside it: their ids, in order. */
  async function splitCode(c: CodebookCode, labels: string[], under: boolean): Promise<string[]> {
    if (!codebook) return [];
    const ids: string[] = [];
    for (const l of labels.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
      const id = await codebook.add(l, { broader: under ? c.id : (c.broader ?? root.value?.id) });
      if (id) ids.push(id);
    }
    return ids;
  }
  /** A code's passages, as Retrieve lists them (its own, not those under it). */
  const passagesOf = (id: string): Promise<CodedPassage[]> => (codebook ? codebook.passages(id) : Promise.resolve([]));
  /** Passages of yours given another code; those in documents open said. How many were. */
  async function recode(items: { path: string; id: string }[], into: CodebookCode): Promise<number> {
    if (!codebook || !items.length) return 0;
    try {
      const r = await codebook.recode(items, into.id);
      if (r.open.length) ctx.notify(S.recodeOpen(r.open.map(titleOf)), 'warn');
      void codebook.counts().then((c) => (counts.value = c), () => undefined);
      return r.recoded;
    } catch (e) {
      notify(e);
      return 0;
    }
  }
  /** A code made for a concept map naming none, named as it, and the map made to name it. */
  async function codeForMap(m: KhaaniDocument) {
    if (!codebook || !root.value) return;
    const found = codes.value.find((c) => c.label.toLowerCase() === m.title.toLowerCase());
    const id = found?.id ?? (await codebook.add(m.title, { broader: root.value.id }));
    if (id) await setMapCode(m.path, id);
  }
  /** A code's concept map written: titled as the code, naming it. */
  const writeMap = (c: CodebookCode) => make('concept-map', c.label, { code: c.id });

  // A code and its map renamed in tandem (0609), wherever one of them was renamed: the other after it, once.
  watch([allCodes, data], () => {
    if (!codebook || !data.value || !root.value) return;
    for (const c of codes.value) {
      const awaited = awaitedCodes.get(c.id);
      if (awaited !== undefined) {
        if (c.label !== awaited) continue;
        awaitedCodes.delete(c.id);
        seenCodes.set(c.id, c.label);
        continue;
      }
      const was = seenCodes.get(c.id);
      seenCodes.set(c.id, c.label);
      if (was === undefined || was === c.label) continue;
      const maps = mapsNaming(c, was).filter((m) => m.title === was);
      if (maps.length === 1 && mayFollow(c.id)) void nameMap(maps[0]!.path, c.label, c.id, { quiet: true });
    }
    for (const m of ofKind('concept-map')) {
      const key = mapKey(m);
      const awaited = awaitedMaps.get(key);
      if (awaited !== undefined) {
        if (m.title !== awaited) continue;
        awaitedMaps.delete(key);
        seenMaps.set(key, m.title);
        continue;
      }
      const was = seenMaps.get(key);
      seenMaps.set(key, m.title);
      if (was === undefined || was === m.title) continue;
      const c = mapCode(m, codes.value);
      if (c && c.label === was && mapsNaming(c).length === 1 && !awaitedCodes.has(c.id) && mayFollow(c.id)) {
        awaitedCodes.set(c.id, m.title);
        void codebook.change(c.id, { label: m.title }).then((ok) => ok || awaitedCodes.delete(c.id));
      }
    }
  });
  function showCodes(e?: MouseEvent) {
    ctx.window.showPage(CODES_PAGE, { folder, title: S.pageTitle(S.codes, name) } satisfies CodesArg, { in: e ? openIn(e) : 'here' });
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
    everyStep, colourOf, open, showDashboard, showLine, showKind, busy, make, writeFrom, writtenOf, choosingCode, chooseCode, run, setFavorite, setKind, setMapCode, takeDates,
    codeBusy, chooseProjectCode, makeOwnCode, addCode, writtenLine, allCodes, mapsNaming, nameMap, renameCode, moveCode, moveCodes, moveBack, groupCodes, mergeFacts, mergeCodes, separateCode, deleteCode, restoreCode, splitCode, passagesOf, recode, codeForMap, writeMap, showCodes, mapLine, refs, sourceLabel, outsideOf, library, findItems, openLibrarySettings,
  };
}

export type ProjectView = ReturnType<typeof useProject>;

/** A code's place under its parents, in a menu of codes. */
export const indent = (depth: number) => ' '.repeat(depth);
