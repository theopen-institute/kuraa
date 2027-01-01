// Document sets (docs/decisions/0142-document-sets.md): a folder whose
// documents are seen as one, with properties (fields of each document's header,
// a default where one has none) shown as a list, filtered and sorted. What makes
// a folder a set is a file in it, `.kuraa-set.yml` (./set.ts). The host half
// says which folders are sets, gives a set's documents (their header's fields
// and the start of their text), keeps a set's file, and adds documents to a set.
// A document's field is set through the core (`documents.setHeader`), by the
// client half, only when someone sets it.
//
//   its routes   GET sets, set?folder=(&items=no); POST set, item; DELETE set?folder=: ./routes.ts
//   it writes    files named .kuraa-set.yml (`names`), in their folders; new documents (`create`)
//   it reads     the workspace's history, for a set showing a column from it (./history.ts, 0166)
import { routeError, type DocumentType, type RouteArgs } from '@kuraa-writer/feature-kit';
import { COMMIT_LINE, contribute, defineHost, route, type WorkspaceContext, type Person } from '@kuraa-writer/host-kit';
import { createTextType } from '@kuraa-writer/text-type';
import { filesFolderOf, pathForTitle, relativeTarget } from '@kuraa-writer/feature-kit/workspace';
import { emptySet, isInnate, readFilter, titleAtOf, readProperty, readSet, SET_FILE, setFileOf, setFolder, writeSet, type DocumentSet, type Filter, type Property } from './set.js';
import { mergeSet } from './merge.js';
import { Histories } from './history.js';
import { newFields, type SetItem } from './values.js';
import { readerStart, readsStart, shorten, type Start } from './reading.js';
import { ADD_ITEM, PICTURE_TYPES, SAVE_SET, SET, SETS, UNSET } from './routes.js';

export { SET_FILE, readSet, writeSet, type DocumentSet } from './set.js';
export type { SetItem } from './values.js';

/** How much of a document's text the list shows (its start, as a reader reads it). */
const BODY_CHARS = 400;

/** A folder named by a request ('' the top level): a folder of the workspace, never above it. */
function folderParam(v: string): string {
  const folder = v.replace(/^\/+|\/+$/g, '');
  if (folder.split('/').some((s) => s === '..' || s === '.')) throw routeError('bad-request', 'folder: a folder of the workspace');
  return folder;
}

/** The folders that are sets, by their files. */
export async function setFolders(ctx: WorkspaceContext): Promise<string[]> {
  return (await ctx.list()).map(setFolder).filter((f): f is string => f !== null).sort();
}

/** A document of a set as its text was read: kept until its text, or its type, is not that (Readings). */
interface Reading {
  /** Its file's stamp as it was read (1137): not read again while it has it. Null for one read from its room. */
  stamp: string | null;
  text: string;
  type: object;
  title: string | null;
  fields: SetItem['fields'];
  body: string;
  images?: number;
}

/**
 * What each document of a workspace's sets was read as, by path: a set is asked for again at every save anywhere, and
 * reading each of its documents' header and start (parsing it as its type does) is most of what that costs.
 */
export type Readings = Map<string, Reading>;

/** A document's start as a row has it: its words, and its images where it has any. */
const asRead = ({ words, images }: Start): Pick<Reading, 'body' | 'images'> => ({ body: words, images });

/** How many documents are read at once. */
const AT_ONCE = 16;

/** Whether a path is directly in a folder ('' the top level). */
const inFolder = (folder: string) => {
  const prefix = folder ? `${folder}/` : '';
  return (p: string) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/');
};

/** Of the workspace's files, a set's documents: directly in its folder, of a type with header fields, not kept beside another. */
const itemPaths = (ctx: WorkspaceContext, folder: string, files: readonly string[]): string[] => {
  const direct = inFolder(folder);
  return files.filter((p) => direct(p) && ctx.belongsTo(p) === null && !!ctx.typeOf(p)?.header);
};

/** A set's documents: those directly in its folder whose type has header fields, not a file kept beside another. */
export async function itemsOf(ctx: WorkspaceContext, folder: string, readings: Readings = new Map()): Promise<SetItem[]> {
  const direct = inFolder(folder);
  const paths = itemPaths(ctx, folder, await ctx.list());
  const one = async (p: string): Promise<SetItem | null> => {
    const type = ctx.typeOf(p);
    if (!type?.header) return null;
    let r = readings.get(p);
    // As its room has it, where it is open: what was typed a moment ago. Else its file, read only where it has changed.
    const live = await ctx.live(p);
    const stamp = live === null ? await ctx.stamp(p) : null;
    const text = live ?? (r && stamp !== null && r.stamp === stamp ? r.text : await ctx.read(p)) ?? '';
    if (r) r.stamp = stamp;
    if (!r || r.text !== text || r.type !== type) {
      const fields = type.header.read(text) ?? {};
      r = {
        stamp,
        text,
        type,
        title: typeof fields.title === 'string' && fields.title.trim() ? fields.title.trim() : null,
        // As JSON has them (a date YAML read as one, as its text).
        fields: JSON.parse(JSON.stringify(fields)) as SetItem['fields'],
        ...(readsStart(type) ? asRead(readerStart(type, text, BODY_CHARS)) : { body: shorten(type.prose?.(text) ?? '', BODY_CHARS) }),
      };
      readings.set(p, r);
    }
    return { path: p, title: r.title, fields: r.fields, body: r.body, ...(r.images ? { images: r.images } : {}) };
  };
  const items: SetItem[] = [];
  for (let i = 0; i < paths.length; i += AT_ONCE) {
    for (const item of await Promise.all(paths.slice(i, i + AT_ONCE).map(one))) if (item) items.push(item);
  }
  // Those no longer in it, forgotten.
  const here = new Set(paths);
  for (const p of readings.keys()) if (direct(p) && !here.has(p)) readings.delete(p);
  return items;
}

/** The fields of the files in a set's folder that are not documents (a PDF, a picture: 0766, 1115), by path: those that have any. */
export async function fileFieldsOf(ctx: WorkspaceContext, folder: string): Promise<Record<string, SetItem['fields']>> {
  const direct = inFolder(folder);
  const paths = (await ctx.list()).filter((p) => direct(p) && ctx.belongsTo(p) === null && !ctx.typeOf(p));
  const out: Record<string, SetItem['fields']> = {};
  for (let i = 0; i < paths.length; i += AT_ONCE) {
    await Promise.all(paths.slice(i, i + AT_ONCE).map(async (p) => {
      const fields = await ctx.fields(p);
      if (fields && Object.keys(fields).length) out[p] = fields;
    }));
  }
  return out;
}

/** A set as a request gives it: its properties, its list and what it is shown as, each read as the file is (what will not do is passed over). */
function setFromBody(folder: string, body: RouteArgs<typeof SAVE_SET>['body'], was: DocumentSet): DocumentSet {
  const next: DocumentSet = { ...was, list: { ...was.list } };
  if (body.properties) {
    const seen = new Set<string>();
    next.properties = body.properties.map(readProperty).filter((p): p is Property => {
      if (!p || seen.has(p.key)) return false;
      seen.add(p.key);
      return true;
    });
  }
  const list = body.list ?? {};
  if (list.body !== undefined) next.list.body = list.body;
  if ('titleAt' in list) next.list.titleAt = titleAtOf(list.titleAt);
  if (list.hideFinished !== undefined) next.list.hideFinished = list.hideFinished;
  if (list.open !== undefined) next.list.open = list.open;
  if (list.openAdded !== undefined) {
    if (list.openAdded) next.list.openAdded = true;
    else delete next.list.openAdded;
  }
  if ('filters' in list) next.list.filters = (list.filters ?? []).map(readFilter).filter((f): f is Filter => !!f);
  if ('sort' in list) {
    const s = list.sort;
    const then = s?.then?.key && s.then.key !== s.key ? { then: { key: s.then.key, descending: s.then.descending === true } } : {};
    next.list.sort = s?.key ? { key: s.key, descending: s.descending === true, ...then } : null;
  }
  // One of the two at a time (1117), or neither: its list.
  if (body.board !== undefined || body.calendar) delete next.board;
  if (body.calendar !== undefined || body.board) delete next.calendar;
  if (body.board) next.board = body.board;
  else if (body.calendar) next.calendar = body.calendar;
  return { ...next, folder };
}

/** The extension a new document of a set is given: that of most of its documents (by their paths), else Markdown's. */
function extensionFor(paths: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const p of paths) {
    const ext = /\.[^./]+$/.exec(p)?.[0];
    if (ext) counts.set(ext, (counts.get(ext) ?? 0) + 1);
  }
  const best = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ?? '.md';
}

/** A set's file: YAML text, merged by its settings (1087), whether or not the workspace has sets on. */
const setType: DocumentType = {
  ...createTextType({ id: 'document-set', label: 'Document set', description: 'How a folder’s documents are listed', files: [{ extensions: ['.yml'], language: 'yaml' }], priority: 4, version: 1 }),
  match: (path) => setFolder(path) !== null,
  merge: mergeSet,
  mergeByTime: true,
};

export const setsFeature = defineHost({
  id: 'sets',
  types: [setType],
  names: [SET_FILE],
  contributes: [contribute(COMMIT_LINE, { line: ({ path, before, after }) => {
    const folder = setFolder(path);
    if (folder === null) return null;
    const where = folder || 'the top level';
    if (before === null) return `Make ${where} a document set`;
    if (after === null) return `${where} no longer a document set`;
    return `Document set ${where}`;
  } })],
  workspace(ctx) {
    // Told again: a document saved (its fields, its text), files moved, brought in or committed.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['save', 'rename', 'delete', 'merge', 'commit'] as const).map((e) => ctx.on(e, changed));
    // One change of a set's file at a time: each reads it, changes it and writes it, and two at once would lose one.
    const one = ctx.serial();
    // Documents' histories, for the innate columns (0166): what each commit changed kept while the workspace is open.
    const histories = new Histories(ctx);
    const readings: Readings = new Map();
    let warmed = false;
    const warm = async (sets: string[]) => {
      try {
        for (const folder of sets) {
          const text = await ctx.read(setFileOf(folder));
          if (text !== null && readSet(folder, text).properties.some((p) => isInnate(p.key))) return await histories.warm();
        }
      } catch {
        // Read when a set is shown, as before; said there if it fails.
      }
    };
    const save = async (s: DocumentSet, by?: Person | null) => {
      const file = setFileOf(s.folder);
      const was = await ctx.read(file);
      const text = writeSet(s, was);
      if (text !== was) await ctx.write(file, text, { by });
    };
    return {
      routes: [
        route(SETS, async () => {
          const sets = await setFolders(ctx);
          // The page has come: the history read now, where a set shows a column from it, before one is opened.
          if (!warmed) {
            warmed = true;
            void warm(sets);
          }
          return { sets };
        }),
        // A set and its documents: null for a folder that is not one. `items=no`: the set alone, its documents not
        // read (the line under a document's title, 0375, asked again at every save).
        route(SET, async ({ query }) => {
          const folder = folderParam(query.folder);
          const text = await ctx.read(setFileOf(folder));
          if (text === null) return { set: null, items: [] };
          const set = readSet(folder, text);
          if (query.items === 'no') return { set, items: [] };
          const [items, files] = await Promise.all([itemsOf(ctx, folder, readings), fileFieldsOf(ctx, folder)]);
          // Their histories, only where a column shows them: the history is read for nothing else.
          if (set.properties.some((p) => isInnate(p.key))) {
            const of = await histories.of(items.map((i) => i.path));
            for (const i of items) i.history = of.get(i.path);
          }
          return { set, items, ...(Object.keys(files).length ? { files } : {}) };
        }),
        // A set made, with no columns (where the folder is not one yet: the folder made if it is not there), or its
        // properties and list changed (what the body names).
        route(SAVE_SET, ({ body, person }) => one(async () => {
          const folder = folderParam(body.folder);
          const text = await ctx.read(setFileOf(folder));
          const files = text === null && folder ? await ctx.list() : [];
          if (files.some((p) => p === folder)) throw routeError('bad-request', `${folder} is a file, not a folder`);
          // A new set asked for by name (`new`): never a folder that is there already.
          if (body.new === true && (text !== null || files.some((p) => p.startsWith(`${folder}/`)))) throw routeError('conflict', `There is a folder called ${folder} already`);
          const was = text === null ? emptySet(folder) : readSet(folder, text);
          const next = setFromBody(folder, body, was);
          // A new set's file made as new files are (its folder too, where there is none yet: a new set by name).
          // A new folder kept by a .gitkeep, as New folder… makes one (0571): the file list shows no folder holding the app's own files alone.
          const keep = body.new === true && folder ? [{ path: `${folder}/.gitkeep`, text: '' }] : [];
          if (text === null) await ctx.create([{ path: setFileOf(folder), text: writeSet(next) }, ...keep], { message: `Make ${folder || 'the top level'} a document set`, by: person });
          else await save(next, person);
          ctx.tell({ changed: true });
          return { set: next };
        })),
        // A folder no longer a set: its file removed, its documents and their fields as they are.
        route(UNSET, ({ query, person }) => one(async () => {
          const folder = folderParam(query.folder);
          if ((await ctx.read(setFileOf(folder))) === null) throw routeError('not-found', `${folder || 'The top level'} is not a document set`);
          await ctx.write(setFileOf(folder), null, { by: person });
          ctx.tell({ changed: true });
          return { folder };
        })),
        // A new document in a set, by its title: its header the title and what the list's conditions set (0278), or the
        // column of its board (1116) or the day of its calendar (1117) it is added in,
        // so it is shown where it was added (nothing a property would only take by default is written), its file
        // named from it, as a new document's is.
        // Its extension that of most of the set's documents, by their names alone (not each read, as the list reads them).
        // Taking a second or more, each step's time said in the log: what a busy phone made slow.
        route(ADD_ITEM, async ({ body, person }) => {
          const started = Date.now();
          const steps: string[] = [];
          const step = (name: string) => steps.push(`${name} ${Date.now() - started}`);
          const folder = folderParam(body.folder);
          const title = body.title.trim().replace(/\s+/g, ' ');
          if (!title) throw routeError('bad-request', 'title: what the new document is called');
          const text = await ctx.read(setFileOf(folder));
          if (text === null) throw routeError('not-found', `${folder || 'The top level'} is not a document set`);
          step('read');
          const files = await ctx.list();
          step('listed');
          const path = pathForTitle(title, extensionFor(itemPaths(ctx, folder, files)), folder ? `${folder}/` : '', files);
          const type = ctx.typeOf(path);
          if (!type?.header) throw routeError('bad-request', `This kind of document can’t be made here (${path.slice(path.lastIndexOf('.'))})`);
          const set = readSet(folder, text);
          const fields = newFields(set.list.filters, set.properties, title, body.field);
          // A picture pasted (0679): kept beside it as one pasted into its text is, and shown in its text (Markdown's).
          const picture = body.picture ? { path: `${filesFolderOf(path)}/pasted-${new Date().toISOString().slice(0, 10)}.${PICTURE_TYPES[body.picture.type]}`, bytes: fromBase64(body.picture.data) } : null;
          if (picture && !/\.(md|markdown|qmd)$/i.test(path)) throw routeError('bad-request', 'Pictures go only in Markdown documents');
          const src = picture ? relativeTarget(path, picture.path) : '';
          const start = picture ? `![](${/[\s()<>]/.test(src) ? `<${src}>` : src})\n` : '';
          const made = await ctx.create([{ path, text: type.header.write(start, { title, ...fields }) }, ...(picture ? [picture] : [])], { message: `Add ${title} to ${folder || 'the top level'}`, by: person });
          step('made');
          if (!made.created.length) throw routeError('conflict', made.skipped[0]?.why ?? `${path} was not made`);
          ctx.tell({ changed: true });
          if (Date.now() - started >= 1000) ctx.log(`slow: a document added to ${folder || 'the top level'} in ${Date.now() - started} ms (ms from the start: ${steps.join(', ')})`);
          return { path };
        }),
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

/** Bytes from base64, as a picture pasted is sent (0679). */
function fromBase64(data: string): Uint8Array {
  try {
    return Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  } catch {
    throw routeError('bad-request', 'picture: its bytes, in base64');
  }
}

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default setsFeature;
