// Kuraa Khaani (docs/decisions/0570-kuraa-khaani.md): a research method's six kinds of writing, each a document whose
// header names its kind, linked by what each was written from, in a project (a folder with `.kuraa-khaani.yml` in it),
// seen whole on the project's dashboard with the next steps its documents leave. Its host half says which folders are
// projects, reads a project's documents (their kinds, links and a concept map's sections: ./method.ts), makes a new
// document of a kind (written from another, its `from` filled in), gives a document a kind, and keeps each document of
// a kind in its kind's folder (./arrange.ts, 0599).
//
//   its routes   GET projects, project?folder=, words?folder=, written?path=; POST project, new, kind, project-code, project-library, favorite, map-code, copy-kinds, take-dates; DELETE project?folder=: ./routes.ts
//   it keeps     what each commit wrote in a project's folder (./wordlog.ts), on this device
//   it writes    files named .kuraa-khaani.yml and .kuraa-khaani-favorites (`names`), in their folders; new documents (`create`); a document's
//                `khaani-type` field, a concept map's `code`, an observation's `khaani-date` taken from another field (0602),
//                and an id where one written from it has none (`setHeader`)
//   it moves     a project's document of a kind into its kind's folder (`rename`, 0599)
import { routeError } from '@kuraa-writer/feature-kit';
import { COMMIT_LINE, contribute, defineHost, route, WORKSPACE_INDEX_SERVICE, type FileChange, type Json, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { foldMap, linksPointed, pathRetitled } from './codes.js';
import { documentHref, documentIdFields, documentIdIn, documentIdOf, newDocumentId, pathForTitle, proseWords } from '@kuraa-writer/feature-kit/workspace';
import { historiesFrom, withEdited } from '@kuraa-writer/sets/contract';
import { bodyFor, DATE_FIELD, dateFields, datedBy, datesSaid, isKind, KIND, KIND_FIELD, LOCATION_FIELD, newProjectFile, FAVORITES_FILE, favoritesFileOf, favoritesFolder, favoritesMoved, readFavorites, writeFavorites, PROJECT_FILE, projectFileOf, projectFolder, fieldValues, kindFrom, conceptMapFrom, readProject, withKindsFrom, withProjectCode, withProjectLibrary, workflow, type Step, type KhaaniDocument, type Kind, type Project, type ProjectLibrary } from './method.js';
import { COPY_KINDS, FAVORITE, TAKE_DATES, MAKE_PROJECT, MAP_CODE, MAP_NAME, FOLD_MAP, MAPS, NEW_DOCUMENT, PROJECT, PROJECT_CODE, PROJECT_LIBRARY, PROJECT_WORDS, PROJECTS, SET_KIND, UNMAKE_PROJECT, WRITTEN_FROM } from './routes.js';
import { ProjectWords } from './wordlog.js';
import { arrange } from './arrange.js';
import { basesOf, checkShape, inFolders, SHAPE_DEFINITIONS, shapeInPlaceOf, SHAPES_SERVICE, starterFields, type Shape } from '@kuraa-writer/shapes/contract';
import type { DocumentType } from '@kuraa-writer/format-kit';
import { readsBody, SHAPE_VALUES, shapeId, shapeName, SHAPES, starterBody } from './shapes.js';

export * from './method.js';
export { ARRANGING, freeName } from './arrange.js';

/**
 * How long a project's reply waits for its documents' last changes before going without (0603), and how long after the
 * workspace opens its projects are read beforehand (negative: never). Tests may change them.
 */
export const LATE = { waitMs: 150, warmMs: 3000 };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const stemOf = (p: string) => nameOf(p).replace(/\.[^.]+$/, '');

/** A folder named by a request ('' the top level): a folder of the workspace, never above it. */
function folderParam(v: string): string {
  const folder = v.replace(/^\/+|\/+$/g, '');
  if (folder.split('/').some((s) => s === '..' || s === '.')) throw routeError('bad-request', 'folder: a folder of the workspace');
  return folder;
}

/** The folders that are projects. */
export async function projectFolders(ctx: WorkspaceContext): Promise<string[]> {
  return (await ctx.list()).map(projectFolder).filter((f): f is string => f !== null).sort();
}

/** A field's values as a list of strings (one value, or a list). */
const strings = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).filter((s): s is string | number => typeof s === 'string' || typeof s === 'number').map((s) => String(s).trim()).filter(Boolean);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);

/** A document read: its header's fields and its body, where its type has a header. */
interface Read {
  path: string;
  title: string;
  fields: Record<string, unknown>;
  body: string;
  /** Its words, as its type counts them (nought for a type without prose). */
  words: number;
  /** Its text, and its type: read again by its kind's shape (0586). */
  text: string;
  type: DocumentType;
  /** Its text parsed, for its kind's shape: once, when first asked. */
  doc(): ReturnType<DocumentType['parse']>['doc'];
}

/**
 * Each document as last read, by workspace and path: read again (its header, its words, its text parsed) only once its
 * text has changed, as most of a project's documents have not since the dashboard last asked (0603). Held as long as the
 * workspace is.
 */
const readsOf = new WeakMap<WorkspaceContext, Map<string, Read>>();

/** A document's text read, from what was read before where its text is the same. */
function readOf(ctx: WorkspaceContext, p: string, type: DocumentType, t: string): Read {
  let reads = readsOf.get(ctx);
  if (!reads) readsOf.set(ctx, (reads = new Map()));
  const was = reads.get(p);
  if (was && was.text === t && was.type === type) return was;
  const fields = type.header?.read(t) ?? {};
  let parsed: ReturnType<Read['doc']> | null = null;
  const read: Read = {
    path: p,
    title: text(fields.title) ?? stemOf(p),
    fields,
    body: type.header?.body(t) ?? t,
    words: proseWords(type, t) ?? 0,
    text: t,
    type,
    doc: () => (parsed ??= type.parse(t).doc),
  };
  reads.set(p, read);
  return read;
}

/** The documents in a project's folder (in folders inside it too) whose type has header fields, read as they are now. */
async function readAll(ctx: WorkspaceContext, folder: string): Promise<Read[]> {
  const prefix = folder ? `${folder}/` : '';
  const paths = (await ctx.list()).filter((p) => p.startsWith(prefix) && ctx.belongsTo(p) === null && !!ctx.typeOf(p)?.header);
  const out: Read[] = [];
  for (const p of paths) {
    const type = ctx.typeOf(p);
    if (!type?.header) continue;
    const t = (await ctx.live(p)) ?? (await ctx.read(p, { maxBytes: 4_000_000 }));
    if (t === null) continue;
    out.push(readOf(ctx, p, type, t));
  }
  // Those no longer there forgotten.
  const reads = readsOf.get(ctx);
  const there = new Set(paths);
  if (reads) for (const p of reads.keys()) if (p.startsWith(prefix) && !there.has(p)) reads.delete(p);
  return out;
}

/**
 * What each commit changed is kept on this device between starts (0991), as the project's words are (`wordlog.ts`): by
 * the commit's id, which never changes. `CHANGES` is raised when what is kept of a commit would be read otherwise, and
 * what was kept before is then read anew.
 */
const CHANGES = 1;
const CHANGES_KEPT = 'changes';
/** How long after a reading what it read is written (more commits read meanwhile written with it). */
export const CHANGES_SAVE_MS = { ms: 2000 };

/** What was kept of the commits' changes, where it is of this version: each commit's id and what it changed. */
function keptChanges(saved: unknown): Map<string, FileChange[]> {
  const out = new Map<string, FileChange[]>();
  const v = saved as { version?: unknown; commits?: unknown } | null;
  if (!v || v.version !== CHANGES || !v.commits || typeof v.commits !== 'object') return out;
  const path = (p: unknown) => p === null || typeof p === 'string';
  for (const [id, cs] of Object.entries(v.commits as Record<string, unknown>)) {
    if (!/^[0-9a-f]{40}$/.test(id) || !Array.isArray(cs)) continue;
    const ok = cs.every((c: { from?: unknown; to?: unknown; copiedFrom?: unknown } | null) => !!c && typeof c === 'object' && path(c.from) && path(c.to) && (c.copiedFrom === undefined || typeof c.copiedFrom === 'string'));
    if (ok) out.set(id, cs as FileChange[]);
  }
  return out;
}

/**
 * What each commit changed, kept (a commit never changes): those not read yet read, then what each of them changed.
 * Kept on this device too (0991), so a start reads only the commits made since the last; asked with the whole history
 * (`whole`), what is kept of commits no longer in it is let go of.
 */
export function commitChanges(ctx: WorkspaceContext) {
  const changed = new Map<string, FileChange[]>();
  const reading = ctx.serial();
  let dirty = false;
  let saving: ReturnType<typeof setTimeout> | undefined;
  const write = () => {
    dirty = false;
    void ctx.kept(CHANGES_KEPT).setJson({ version: CHANGES, commits: Object.fromEntries(changed) } as unknown as Json).catch(() => undefined);
  };
  const save = () => {
    if (!dirty || saving !== undefined) return;
    saving = setTimeout(() => {
      saving = undefined;
      write();
    }, CHANGES_SAVE_MS.ms);
  };
  const loaded = reading(async () => {
    const saved = await ctx.kept(CHANGES_KEPT).json().catch(() => null);
    for (const [id, cs] of keptChanges(saved)) if (!changed.has(id)) changed.set(id, cs);
  }).catch(() => undefined);
  const of = async (ids: readonly string[], o: { whole?: boolean } = {}): Promise<(id: string) => FileChange[]> => {
    await loaded;
    await reading(async () => {
      const todo = ids.filter((id) => !changed.has(id));
      if (todo.length) {
        const asked = await ctx.history.changes(todo);
        for (const id of todo) changed.set(id, asked[id] ?? []);
        dirty = true;
      }
      if (o.whole) {
        const there = new Set(ids);
        for (const id of changed.keys()) if (!there.has(id) && changed.delete(id)) dirty = true;
      }
      save();
    });
    return (id) => changed.get(id) ?? [];
  };
  /** Whether what each of some commits changed is read already. */
  of.known = (ids: readonly string[]) => ids.every((id) => changed.has(id));
  /** What was read since it was last written, written now (the workspace closing). */
  of.close = () => {
    clearTimeout(saving);
    saving = undefined;
    if (dirty) write();
  };
  return of;
}

/**
 * When each of some documents last changed (the dashboard's latest three of each kind): their last commits, as a set's
 * *Modified* column reads them (Document sets' contract), or now for one changed and not committed yet. What each commit
 * changed is kept (a commit never changes), so only new commits are read again.
 *
 * The dashboard is not kept waiting for a long history read the first time (0603: a second or more for a few hundred
 * commits): what is not known within `waitMs` (at once, for 0) is answered without (each document's own date orders it
 * meanwhile), the reading goes on, and `late` is called once it is done, for the dashboard to ask again.
 */
export function lastChanges(ctx: WorkspaceContext, changesOf = commitChanges(ctx), o: { waitMs?: number; late?: () => void } = {}) {
  let reading: Promise<unknown> | null = null;
  return async (paths: readonly string[]): Promise<Map<string, string | null>> => {
    // No history (a folder that is no repository): the dashboard's order falls back on the documents' own dates.
    const log = await ctx.history.log({ merges: false }).catch(() => null);
    if (!log) return new Map();
    const ids = log.map((c) => c.id);
    const wait = o.waitMs === undefined || changesOf.known(ids) ? Infinity : o.waitMs;
    const none = changesOf(ids, { whole: true }).catch(() => null);
    const got = wait === Infinity ? await none : wait <= 0 ? 'late' : await Promise.race([none, new Promise<'late'>((r) => setTimeout(() => r('late'), wait))]);
    if (got === 'late') {
      if (!reading) reading = none.then((w) => w && o.late?.()).finally(() => (reading = null));
      return new Map();
    }
    if (!got) return new Map();
    const h = withEdited(historiesFrom(paths, log, got), await ctx.edited().catch(() => []));
    return new Map(paths.map((p) => [p, h.get(p)?.modified?.date ?? null]));
  };
}

/** A project's documents of a kind, their links resolved, the next steps they leave; and those of no kind. */
export async function projectOf(ctx: WorkspaceContext, project: Project, changes?: (paths: readonly string[]) => Promise<Map<string, string | null>>) {
  const shapesService = ctx.service(SHAPES_SERVICE);
  // Templates are set aside (0591 §3): a concept map saved as a template is no concept map of the project.
  const aside = (await shapesService?.setAside?.().catch(() => null)) ?? [];
  const all = (await readAll(ctx, project.folder)).filter((r) => !inFolders(r.path, aside));
  const byId = new Map<string, string>();
  for (const r of all) {
    const id = documentIdIn(r.fields);
    if (id) byId.set(id, r.path);
  }
  const known = new Set(all.map((r) => r.path));
  // Each document's kind's shape (0586): its own, or the workspace's in its place where Shapes says one is (a project's
  // concept map extending Khaani's, step 4), with the ids it answers to for a link (its own and those it extends).
  const inEffect = await shapesService?.shapes().catch(() => null);
  const shapeOf = new Map<string, { shape: Shape; ids: string[] }>();
  for (const r of all) {
    const kind = r.fields[KIND_FIELD];
    if (!isKind(kind)) continue;
    const there = inEffect ? shapeInPlaceOf(inEffect, shapeId(kind), { path: r.path, fields: r.fields, type: r.type.id }) : null;
    shapeOf.set(r.path, there && inEffect ? { shape: there, ids: [there.id, ...basesOf(inEffect, there.id)] } : { shape: SHAPES[kind], ids: [shapeId(kind)] });
  }
  // A link's document, by its id or a path written by hand, and its shapes: null where it is not in the project.
  const lookup = (target: string) => {
    const id = documentIdOf(target);
    const p = id ? byId.get(id) : known.has(target) ? target : undefined;
    if (!p) return null;
    return { shapes: shapeOf.get(p)?.ids ?? [] };
  };
  const favorites = readFavorites(await ctx.read(favoritesFileOf(project.folder)));
  const inProject = (p: string) => (project.folder ? p.slice(project.folder.length + 1) : p);
  const documents: KhaaniDocument[] = [];
  const unkinded: { path: string; title: string; words: number; fields: Record<string, string[]> }[] = [];
  for (const r of all) {
    const kind = r.fields[KIND_FIELD];
    if (!isKind(kind)) {
      unkinded.push({ path: r.path, title: r.title, words: r.words, fields: Object.fromEntries(Object.entries(r.fields).map(([k, v]): [string, string[]] => [k, fieldValues(v)]).filter(([, v]) => v.length)) });
      continue;
    }
    // What it was written from: links by id, or a path written by hand.
    const from: string[] = [];
    let fromMissing = 0;
    for (const f of strings(r.fields.from)) {
      const id = documentIdOf(f.replace(/^<|>$/g, ''));
      const p = id ? byId.get(id) : known.has(f) ? f : undefined;
      if (p && p !== r.path && !from.includes(p)) from.push(p);
      else if (!p) fromMissing++;
    }
    // Its kind's shape (0586): a concept map's sections read from what it matched, and what does not fit, said.
    const shape = shapeOf.get(r.path)!.shape;
    const checked = checkShape(shape, {
      doc: readsBody(shape) ? r.doc() : r.type.schema.topNodeType.createAndFill()!,
      semantics: r.type.semantics ?? {},
      isHeader: (n) => r.type.header?.block?.is(n) ?? false,
      fields: r.fields,
      lookup,
      shapeName: (id) => shapeName(id) ?? inEffect?.get(id)?.name,
    });
    documents.push({
      path: r.path,
      title: r.title,
      kind,
      id: documentIdIn(r.fields),
      from,
      fromMissing,
      written: [],
      argument: kind === 'theory-memo' ? text(r.fields.argument) : null,
      source: kind === 'reading-response' ? text(r.fields.source) : null,
      code: kind === 'concept-map' ? text(r.fields.code) : null,
      map: kind === 'concept-map' ? conceptMapFrom(checked, shape) : null,
      findings: checked.findings.map((f) => ({ code: f.code, says: f.says, part: f.part, ...(f.field ? { field: f.field } : {}) })),
      changed: null,
      dated: datedBy(kind, r.fields),
      datesSaid: kind === 'observation' ? datesSaid(r.fields) : null,
      words: r.words,
      location: kind === 'observation' ? text(r.fields[LOCATION_FIELD]) : null,
      favorite: favorites.has(inProject(r.path)),
    });
  }
  if (changes) {
    const when = await changes(documents.map((d) => d.path));
    for (const d of documents) d.changed = when.get(d.path) ?? null;
  }
  const done = workflow(documents);
  // Documents of no kind whose field says one, as the project copies kinds from it: copied at a click.
  const from = project.kindsFrom;
  const said = from ? unkinded.filter((u) => kindFrom(u.fields, from)).length : 0;
  const copy: Step[] = said && from ? [{ id: `copy:${from.field}`, text: `${said} ${said === 1 ? 'document says its' : 'documents say their'} kind in “${from.field}”`, about: project.folder, label: 'Copy their kinds', action: { copy: from.field } }] : [];
  // Observations not dated whose other field says when (0602: an import's `created-time`): dated from the likeliest at a click.
  const dateField = dateFields(done.documents)[0];
  const dates: Step[] = dateField ? [{ id: `dates:${dateField.field}`, text: `${dateField.documents} ${dateField.documents === 1 ? 'observation has' : 'observations have'} no date, and “${dateField.field}” says ${dateField.documents === 1 ? 'one' : 'theirs'}`, about: project.folder, label: `Date ${dateField.documents === 1 ? 'it' : 'them'} so`, action: { dates: dateField.field } }] : [];
  const steps: Step[] = [...copy, ...dates, ...done.steps];
  return { documents: done.documents, steps, unkinded };
}

export const khaaniFeature = defineHost({
  id: 'khaani',
  names: [PROJECT_FILE, FAVORITES_FILE],
  contributes: [contribute(COMMIT_LINE, { line: ({ path, before, after }) => {
    const starred = favoritesFolder(path);
    if (starred !== null) return `Favorites of ${starred || 'the top level'}`;
    const folder = projectFolder(path);
    if (folder === null) return null;
    const where = folder || 'the top level';
    if (before === null) return `Make ${where} a Khaani project`;
    if (after === null) return `${where} no longer a Khaani project`;
    return `Khaani project ${where}`;
  } }),
  // Its six kinds' shapes (0586), for Shapes to show under each document's title: data, nothing run.
  contribute(SHAPE_DEFINITIONS, { shapes: SHAPE_VALUES })],
  workspace(ctx) {
    // Told again: a document saved (its kind, its links, a map's sections), files moved, brought in or committed.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['save', 'rename', 'delete', 'merge', 'commit'] as const).map((e) => ctx.on(e, changed));
    const one = ctx.serial();
    // Favorites follow their documents (1033): renamed or moved here, or in a folder that was.
    stops.push(ctx.on('rename', ({ from, to }) => {
      void one(async () => {
        for (const folder of await projectFolders(ctx)) {
          const file = favoritesFileOf(folder);
          const text = await ctx.read(file);
          if (text === null) continue;
          const was = readFavorites(text);
          const now = favoritesMoved(was, folder, from, to);
          if (now !== was) await ctx.write(file, writeFavorites(now));
        }
      }).catch((e) => console.warn(`[khaani] favorites not followed from ${from} to ${to}: ${(e as Error).message}`));
    }));
    /** A concept map of the workspace, as it is now (its room's text where it is open): its text, header fields and title; refused where it is none. */
    const conceptMap = async (path: string) => {
      const type = ctx.typeOf(path);
      const t = type?.header && (await ctx.list()).includes(path) ? ((await ctx.live(path)) ?? (await ctx.read(path))) : null;
      const fields = t === null || !type ? null : readOf(ctx, path, type, t).fields;
      if (t === null || !fields || fields[KIND_FIELD] !== 'concept-map') throw routeError('not-found', `${path} is not a concept map`);
      return { text: t, fields, title: text(fields.title) ?? stemOf(path) };
    };
    const changesOf = commitChanges(ctx);
    // When each document last changed, not waited for long (0603): the dashboard told again once it is known.
    const changes = lastChanges(ctx, changesOf, {
      get waitMs() {
        return LATE.waitMs;
      },
      late: changed,
    });
    const words = new ProjectWords(ctx, changesOf);
    // Each document of a kind kept in its kind's folder (0599).
    const arranging = arrange(ctx, one);
    const projectAt = async (folder: string): Promise<Project> => {
      const t = await ctx.read(projectFileOf(folder));
      if (t === null) throw routeError('not-found', `${folder || 'The top level'} is not a Khaani project`);
      return readProject(folder, t);
    };
    // Each project read beforehand, once the workspace has settled (0603): its documents read and parsed, its history's
    // changes read, so that its dashboard, first shown, need read only what changed since.
    let closed = false;
    const warming = LATE.warmMs >= 0 ? setTimeout(() => void (async () => {
      for (const folder of await projectFolders(ctx).catch(() => [])) {
        if (closed) return;
        const t = await ctx.read(projectFileOf(folder)).catch(() => null);
        if (t !== null) await projectOf(ctx, readProject(folder, t), lastChanges(ctx, changesOf)).catch(() => undefined);
      }
    })(), LATE.warmMs) : null;
    return {
      routes: [
        route(PROJECTS, async () => {
          const projects = await projectFolders(ctx);
          const codes: Record<string, string> = {};
          const libraries: Record<string, ProjectLibrary> = {};
          for (const folder of projects) {
            const { code, library } = readProject(folder, (await ctx.read(projectFileOf(folder))) ?? '');
            if (code) codes[folder] = code;
            if (library) libraries[folder] = library;
          }
          return { projects, codes, libraries };
        }),
        // Each project's concept maps (0589), their headers alone: links to them in its documents made codes.
        route(MAPS, async () => {
          const folders = await projectFolders(ctx);
          // A concept map saved as a template is none of the project's (0591 §3).
          const aside = (await ctx.service(SHAPES_SERVICE)?.setAside?.().catch(() => null)) ?? [];
          const maps: { folder: string; path: string; id: string; title: string; code: string | null }[] = [];
          for (const p of await ctx.list()) {
            if (inFolders(p, aside)) continue;
            const folder = folders.filter((f) => !f || p.startsWith(`${f}/`)).sort((a, b) => b.length - a.length)[0];
            const type = folder === undefined || ctx.belongsTo(p) !== null ? null : ctx.typeOf(p);
            if (folder === undefined || !type?.header) continue;
            const t = (await ctx.live(p)) ?? (await ctx.read(p, { maxBytes: 4_000_000 }));
            const fields = t === null ? null : readOf(ctx, p, type, t).fields;
            const id = fields ? documentIdIn(fields) : null;
            if (!fields || !id || fields[KIND_FIELD] !== 'concept-map') continue;
            maps.push({ folder, path: p, id, title: text(fields.title) ?? stemOf(p), code: text(fields.code) });
          }
          return { maps };
        }),
        route(PROJECT, async ({ query }) => {
          const folder = folderParam(query.folder);
          const t = await ctx.read(projectFileOf(folder));
          if (t === null) return { project: null, documents: [], steps: [], unkinded: [] };
          const project = readProject(folder, t);
          return { project, ...(await projectOf(ctx, project, changes)) };
        }),
        // The words in a project's documents, and those written in them each day (the dashboard's figures).
        route(PROJECT_WORDS, async ({ query }) => {
          const folder = folderParam(query.folder);
          if ((await ctx.read(projectFileOf(folder))) === null) throw routeError('not-found', `${folder || 'The top level'} is not a Khaani project`);
          return words.of(folder);
        }),
        route(MAKE_PROJECT, ({ body, person }) => one(async () => {
          const folder = folderParam(body.folder);
          if (!folder) throw routeError('bad-request', 'A Khaani project is a folder: make one from a folder’s menu');
          // A new project asked for by name (0571): never where a file or folder of that name is.
          if (body.new === true && (await ctx.list()).some((p) => p === folder || p.startsWith(`${folder}/`))) throw routeError('conflict', `There is a folder called ${folder} already`);
          if ((await ctx.read(projectFileOf(folder))) === null) {
            // A new folder kept by a .gitkeep, as New folder… makes one (0571): the file list shows no folder holding the app's own files alone.
            const keep = body.new === true ? [{ path: `${folder}/.gitkeep`, text: '' }] : [];
            await ctx.create([{ path: projectFileOf(folder), text: newProjectFile() }, ...keep], { message: `Make ${folder} a Khaani project`, by: person });
          }
          ctx.tell({ changed: true });
          return { folder };
        })),
        route(UNMAKE_PROJECT, ({ query, person }) => one(async () => {
          const folder = folderParam(query.folder);
          if ((await ctx.read(projectFileOf(folder))) === null) throw routeError('not-found', `${folder || 'The top level'} is not a Khaani project`);
          await ctx.write(projectFileOf(folder), null, { by: person });
          ctx.tell({ changed: true });
          return { folder };
        })),
        // A new document of a kind, in the kind's folder in the project: its header its title, its kind, what it was
        // written from (by id: given one where it has none), what it reads (a reading response's) and the day it is dated (the client's, whose day it is), its
        // body what the kind begins with.
        route(NEW_DOCUMENT, ({ body, person }) => one(async () => {
          const project = await projectAt(folderParam(body.folder));
          const kind: Kind = body.kind;
          const title = body.title.trim().replace(/\s+/g, ' ');
          if (!title) throw routeError('bad-request', 'title: what the new document is called');
          const files = await ctx.list();
          let from: string | null = null;
          // A copy (0604): the text it was written from, after its header, and its file's extension (an R Markdown observation copied as one).
          let copied: { body: string; extension: string } | null = null;
          if (body.copy && !body.from) throw routeError('bad-request', 'from: the document to copy');
          if (body.from) {
            const source = body.from;
            const type = ctx.typeOf(source);
            if (!files.includes(source) || !type?.header) throw routeError('not-found', `${source} is not a document of the workspace`);
            const t = (await ctx.live(source)) ?? (await ctx.read(source)) ?? '';
            if (body.copy) copied = { body: type.header.body(t), extension: /\.[^./]+$/.exec(source)?.[0] ?? '.md' };
            let id = documentIdIn(type.header.read(t));
            if (!id) {
              id = newDocumentId();
              await ctx.setHeader(source, documentIdFields(id), { message: `Give ${nameOf(source)} an id, for what is written from it`, by: person });
            }
            from = documentHref(id);
          }
          const inner = project.folders[kind];
          const where = [project.folder, inner].filter(Boolean).join('/');
          const path = pathForTitle(title, copied?.extension ?? '.md', where ? `${where}/` : '', files);
          const type = ctx.typeOf(path);
          if (!type?.header) throw routeError('bad-request', copied ? `${nameOf(body.from!)} cannot be copied: its kind of file has no header` : 'Markdown documents cannot be made here');
          const fields: Record<string, unknown> = { title, [KIND_FIELD]: kind };
          if (from) fields.from = [from];
          if (body.argument) fields.argument = body.argument.trim();
          if (body.code && kind === 'concept-map') fields.code = body.code;
          if (body.source?.trim() && kind === 'reading-response') fields.source = body.source.trim();
          if (body.date) fields[DATE_FIELD] = body.date;
          // Begun from its kind's shape, or the workspace's in its place where one applies to it (0586 step 4), and
          // recording its version where that shape says so.
          const inEffect = await ctx.service(SHAPES_SERVICE)?.shapes().catch(() => null);
          const shape = (inEffect && shapeInPlaceOf(inEffect, shapeId(kind), { path, fields, type: type.id })) || SHAPES[kind];
          const head = type.header.write('', { ...fields, ...starterFields(shape) });
          const initial = copied ? copied.body : bodyFor(kind, { argument: body.argument }) + starterBody(type, kind, shape);
          const message = copied ? `Write ${KIND[kind].one.toLowerCase()} ${title}, copied from ${body.from}` : `Write ${KIND[kind].one.toLowerCase()} ${title}`;
          // A copy says so (kuraa.host 6.3), so its words are counted against its observation, not as written (0604 §3).
          const made = await ctx.create([{ path, text: initial ? type.header.withBody(head, initial) : head, ...(copied ? { copiedFrom: body.from! } : {}) }], { message, by: person });
          if (!made.created.length) throw routeError('conflict', made.skipped[0]?.why ?? `${path} was not made`);
          ctx.tell({ changed: true });
          return { path };
        })),
        // What has been written from a document (0604), in the project it is in: the documents whose `from` names it,
        // by its id or its path written by hand. Templates set aside are none of the project's (0591 §3).
        route(WRITTEN_FROM, async ({ query }) => {
          const path = query.path;
          const folder = (await projectFolders(ctx)).filter((f) => !f || path.startsWith(`${f}/`)).sort((a, b) => b.length - a.length)[0];
          if (folder === undefined) return { folder: null, written: [] };
          const aside = (await ctx.service(SHAPES_SERVICE)?.setAside?.().catch(() => null)) ?? [];
          const all = (await readAll(ctx, folder)).filter((r) => !inFolders(r.path, aside));
          const self = all.find((r) => r.path === path);
          const id = self ? documentIdIn(self.fields) : null;
          const names = (f: string) => {
            const target = documentIdOf(f.replace(/^<|>$/g, ''));
            return target ? target === id : f === path;
          };
          const written = all
            .filter((r) => r.path !== path && isKind(r.fields[KIND_FIELD]) && strings(r.fields.from).some(names))
            .map((r) => ({ path: r.path, title: r.title, kind: r.fields[KIND_FIELD] as Kind }))
            .sort((a, b) => a.title.localeCompare(b.title));
          const favorite = readFavorites(await ctx.read(favoritesFileOf(folder))).has(folder ? path.slice(folder.length + 1) : path);
          const { library } = readProject(folder, (await ctx.read(projectFileOf(folder))) ?? '');
          return { folder, favorite, unkinded: !!self && !isKind(self.fields[KIND_FIELD]), library, written };
        }),
        route(PROJECT_CODE, ({ body, person }) => one(async () => {
          const folder = folderParam(body.folder);
          const file = projectFileOf(folder);
          const was = await ctx.read(file);
          if (was === null) throw routeError('not-found', `${folder || 'The top level'} is not a Khaani project`);
          let text: string;
          try {
            text = withProjectCode(was, body.code);
          } catch (e) {
            throw routeError('conflict', (e as Error).message);
          }
          if (text !== was) await ctx.write(file, text, { by: person });
          ctx.tell({ changed: true });
          return { folder };
        })),
        route(PROJECT_LIBRARY, ({ body, person }) => one(async () => {
          const folder = folderParam(body.folder);
          const file = projectFileOf(folder);
          const was = await ctx.read(file);
          if (was === null) throw routeError('not-found', `${folder || 'The top level'} is not a Khaani project`);
          let text: string;
          try {
            text = withProjectLibrary(was, body.library);
          } catch (e) {
            throw routeError('conflict', (e as Error).message);
          }
          if (text !== was) await ctx.write(file, text, { by: person });
          ctx.tell({ changed: true });
          return { folder };
        })),
        // A document made a favorite, or no longer one (1033): the project's list alone written, never the document.
        route(FAVORITE, ({ body, person }) => one(async () => {
          const project = await projectAt(folderParam(body.folder));
          const prefix = project.folder ? `${project.folder}/` : '';
          const files = new Set(await ctx.list());
          if (!body.path.startsWith(prefix) || !files.has(body.path)) throw routeError('not-found', `${body.path} is not a document of the project`);
          const file = favoritesFileOf(project.folder);
          const was = await ctx.read(file);
          // Those deleted since let go of, so that another document of the name is none.
          const now = new Set([...readFavorites(was)].filter((f) => files.has(prefix + f)));
          if (body.favorite) now.add(body.path.slice(prefix.length));
          else now.delete(body.path.slice(prefix.length));
          const text = writeFavorites(now);
          if (text !== was) await ctx.write(file, text, { by: person });
          ctx.tell({ changed: true });
          return { path: body.path, favorite: body.favorite };
        })),
        route(MAP_CODE, async ({ body, person }) => {
          const type = ctx.typeOf(body.path);
          if (!type?.header || !(await ctx.list()).includes(body.path)) throw routeError('not-found', `${body.path} is not a document with header fields`);
          await ctx.setHeader(body.path, { code: body.code }, { message: `${nameOf(body.path)}: the code it explains`, by: person });
          ctx.tell({ changed: true });
          return { path: body.path };
        }),
        // A concept map named as its code (0609), its filename following where it followed its title.
        route(MAP_NAME, ({ body, person }) => one(async () => {
          const map = await conceptMap(body.path);
          const title = body.title.trim().replace(/\s+/g, ' ');
          if (body.code && map.fields.code !== body.code) await ctx.setHeader(body.path, { code: body.code }, { message: `${nameOf(body.path)}: the code it explains`, by: person });
          if (title === map.title) return { path: body.path };
          const to = pathRetitled(body.path, map.title, title, await ctx.list());
          await ctx.rename(body.path, to, { title, message: `Rename concept map ${map.title} to ${title}, as its code`, by: person });
          ctx.tell({ changed: true });
          return { path: to };
        })),
        // One concept map folded into another (0609), links to it pointed at the other, it deleted.
        route(FOLD_MAP, ({ body, person }) => one(async () => {
          if (body.from === body.into) throw routeError('bad-request', 'A concept map is folded into another, not itself');
          const from = await conceptMap(body.from);
          const into = await conceptMap(body.into);
          const fromId = documentIdIn(from.fields);
          const intoId = documentIdIn(into.fields);
          const point = (t: string) => (fromId && intoId ? linksPointed(t, fromId, intoId) : t);
          await ctx.edit(body.into, (t) => (t === null ? null : point(foldMap(t, from.text, from.title))), { message: `${into.title}: concept map ${from.title} folded in`, by: person });
          // Links to it elsewhere, by its id, pointed at the one it went into; those by its path are left, and said.
          const index = ctx.service(WORKSPACE_INDEX_SERVICE);
          const linking = index ? (await index.linksTo(body.from)).map((d) => d.path) : [];
          let pointed = 0;
          const left: string[] = [];
          for (const p of linking) {
            if (p === body.from || p === body.into) continue;
            const changed = await ctx.edit(p, (t) => (t === null ? null : point(t)), { message: `${nameOf(p)}: links to ${from.title} now to ${into.title}`, by: person });
            if (changed) pointed++;
            else left.push(p);
          }
          await ctx.remove(body.from, { message: `Delete concept map ${from.title}, folded into ${into.title}`, by: person });
          ctx.tell({ changed: true });
          return { pointed, left };
        })),
        route(COPY_KINDS, ({ body, person }) => one(async () => {
          const folder = folderParam(body.folder);
          const file = projectFileOf(folder);
          const was = await ctx.read(file);
          if (was === null) throw routeError('not-found', `${folder || 'The top level'} is not a Khaani project`);
          let text: string;
          try {
            text = withKindsFrom(was, body.from);
          } catch (e) {
            throw routeError('conflict', (e as Error).message);
          }
          if (text !== was) await ctx.write(file, text, { by: person });
          const { unkinded } = await projectOf(ctx, readProject(folder, text));
          const changes = unkinded.flatMap((u) => {
            const kind = kindFrom(u.fields, body.from);
            return kind ? [{ path: u.path, fields: { [KIND_FIELD]: kind } }] : [];
          });
          if (changes.length) await ctx.setHeaders(changes, { message: `Khaani kinds copied from “${body.from.field}” into ${changes.length} ${changes.length === 1 ? 'document' : 'documents'}`, by: person });
          ctx.tell({ changed: true });
          return { copied: changes.length };
        })),
        route(TAKE_DATES, ({ body, person }) => one(async () => {
          const project = await projectAt(folderParam(body.folder));
          const { documents } = await projectOf(ctx, project);
          const changes = documents.flatMap((d) => {
            const date = d.kind === 'observation' ? d.datesSaid?.[body.field] : undefined;
            return date ? [{ path: d.path, fields: { [DATE_FIELD]: date } }] : [];
          });
          if (changes.length) await ctx.setHeaders(changes, { message: `Khaani observations dated from “${body.field}”: ${changes.length} ${changes.length === 1 ? 'document' : 'documents'}`, by: person });
          ctx.tell({ changed: true });
          return { dated: changes.length };
        })),
        route(SET_KIND, async ({ body, person }) => {
          const type = ctx.typeOf(body.path);
          if (!type?.header || !(await ctx.list()).includes(body.path)) throw routeError('not-found', `${body.path} is not a document with header fields`);
          await ctx.setHeader(body.path, { [KIND_FIELD]: body.kind }, { message: body.kind ? `${nameOf(body.path)}: a ${KIND[body.kind].one.toLowerCase()}` : `${nameOf(body.path)}: of no Khaani kind`, by: person });
          ctx.tell({ changed: true });
          return { path: body.path };
        }),
      ],
      close: () => {
        closed = true;
        if (warming) clearTimeout(warming);
        stops.forEach((s) => s());
        arranging.close();
        changesOf.close();
      },
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default khaaniFeature;
