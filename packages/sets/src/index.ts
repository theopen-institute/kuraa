// Document sets (docs/decisions/0142-document-sets.md): a folder whose
// documents are seen as one, with properties (fields of each document's header,
// a default where one has none) shown as a list, filtered and sorted. What makes
// a folder a set is a file in it, `.kuraa-set.yml` (./set.ts). The host half
// says which folders are sets, gives a set's documents (their header's fields
// and the start of their text), keeps a set's file, and adds documents to a set.
// A document's field is set through the core (`documents.setHeader`), by the
// client half, only when someone sets it.
//
//   its routes   GET sets, set?folder=(&items=no); POST set, item; DELETE set?folder=
//   it writes    files named .kuraa-set.yml (`names`), in their folders; new documents (`create`)
//   it reads     the workspace's history, for a set showing a column from it (./history.ts, 0166)
import { defineFeature, type FeatureContext, type FeatureRequest, type FeatureResponse, type Json, type Person } from '@kuraa/feature-kit/host';
import { pathForTitle } from '@kuraa/kernel';
import { emptySet, isInnate, readFilter, titleAtOf, readProperty, readSet, SET_FILE, setFileOf, setFolder, writeSet, type DocumentSet, type Filter, type Property } from './set.js';
import { Histories } from './history.js';
import { fieldsFor, type SetItem } from './values.js';

export { SET_FILE, readSet, writeSet, type DocumentSet } from './set.js';
export type { SetItem } from './values.js';

/** How much of a document's text the list shows (its start, as a reader reads it). */
const BODY_CHARS = 400;

class Refused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const answer = async (fn: () => Promise<Json>): Promise<FeatureResponse> => {
  try {
    return { body: await fn() };
  } catch (e) {
    if (e instanceof Refused) return { status: e.status, body: { message: e.message } };
    throw e;
  }
};

/** A folder named by a request ('' the top level): a folder of the workspace, never above it. */
function folderParam(v: unknown): string {
  if (typeof v !== 'string') throw new Refused(400, 'folder: a folder of the workspace');
  const folder = v.replace(/^\/+|\/+$/g, '');
  if (folder.split('/').some((s) => s === '..' || s === '.')) throw new Refused(400, 'folder: a folder of the workspace');
  return folder;
}

/**
 * Markdown's prose (its type's `prose`, which keeps the marks that do not change a word count) as a line of text to
 * read in a list: headings', lists', quotes' and emphasis's marks taken away.
 */
function plainMarkdown(prose: string): string {
  return prose
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+)/gm, '')
    .replace(/(\*\*|__|\*|_|~~|\^|~)(?=\S)([^\n]*?\S)\1/g, '$2')
    .replace(/\\([\\`*_{}[\]()#+\-.!~^])/g, '$1');
}

/** The folders that are sets, by their files. */
export async function setFolders(ctx: FeatureContext): Promise<string[]> {
  return (await ctx.list()).map(setFolder).filter((f): f is string => f !== null).sort();
}

/** A set's documents: those directly in its folder whose type has header fields, not a file kept beside another. */
export async function itemsOf(ctx: FeatureContext, folder: string): Promise<SetItem[]> {
  const prefix = folder ? `${folder}/` : '';
  const items: SetItem[] = [];
  for (const p of await ctx.list()) {
    if (!p.startsWith(prefix) || p.slice(prefix.length).includes('/') || ctx.belongsTo(p) !== null) continue;
    const type = ctx.typeOf(p);
    if (!type?.header) continue;
    // As its room has it, where it is open: what was typed a moment ago.
    const text = (await ctx.live(p)) ?? (await ctx.read(p)) ?? '';
    const fields = type.header.read(text) ?? {};
    const prose = (type.markdown ? plainMarkdown : (s: string) => s)(type.prose?.(text) ?? '').replace(/\s+/g, ' ').trim();
    items.push({
      path: p,
      title: typeof fields.title === 'string' && fields.title.trim() ? fields.title.trim() : null,
      // As JSON has them (a date YAML read as one, as its text).
      fields: JSON.parse(JSON.stringify(fields)) as SetItem['fields'],
      body: prose.length > BODY_CHARS ? `${prose.slice(0, BODY_CHARS).replace(/\s+\S*$/, '')}…` : prose,
    });
  }
  return items;
}

/** A set as a request gives it: its properties and its list, each read as the file is (what will not do is passed over). */
function setFromBody(folder: string, body: Record<string, unknown>, was: DocumentSet): DocumentSet {
  const next: DocumentSet = { ...was, list: { ...was.list } };
  if ('properties' in body) {
    if (!Array.isArray(body.properties)) throw new Refused(400, 'properties: a list of properties');
    const seen = new Set<string>();
    next.properties = body.properties.map(readProperty).filter((p): p is Property => {
      if (!p || seen.has(p.key)) return false;
      seen.add(p.key);
      return true;
    });
  }
  const list = (body.list ?? {}) as Record<string, unknown>;
  if (typeof list.body === 'boolean') next.list.body = list.body;
  if ('titleAt' in list) next.list.titleAt = titleAtOf(list.titleAt);
  if (typeof list.hideFinished === 'boolean') next.list.hideFinished = list.hideFinished;
  if ('filters' in list) next.list.filters = Array.isArray(list.filters) ? list.filters.map(readFilter).filter((f): f is Filter => !!f) : [];
  if ('sort' in list) {
    const s = list.sort as { key?: unknown; descending?: unknown } | null;
    next.list.sort = s && typeof s.key === 'string' && s.key ? { key: s.key, descending: s.descending === true } : null;
  }
  return { ...next, folder };
}

/** The extension a new document of a set is given: that of most of its documents (whose type has header fields), else Markdown's. */
function extensionFor(items: SetItem[]): string {
  const counts = new Map<string, number>();
  for (const i of items) {
    const ext = /\.[^./]+$/.exec(i.path)?.[0];
    if (ext) counts.set(ext, (counts.get(ext) ?? 0) + 1);
  }
  const best = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ?? '.md';
}

export const setsFeature = defineFeature({
  id: 'sets',
  label: 'Document sets',
  description: 'A folder’s documents seen as one: a list of them with properties from their headers (a checkbox, a date, a choice…), filtered and sorted.',
  onByDefault: true,
  names: [SET_FILE],
  describe: ({ path, before, after }) => {
    const folder = setFolder(path);
    if (folder === null) return null;
    const where = folder || 'the top level';
    if (before === null) return `Make ${where} a document set`;
    if (after === null) return `${where} no longer a document set`;
    return `Document set ${where}`;
  },
  open(ctx) {
    // Told again: a document saved (its fields, its text), files moved, brought in or committed.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['save', 'rename', 'delete', 'merge', 'commit'] as const).map((e) => ctx.on(e, changed));
    // One change of a set's file at a time: each reads it, changes it and writes it, and two at once would lose one.
    let last: Promise<unknown> = Promise.resolve();
    // Documents' histories, for the innate columns (0166): what each commit changed kept while the workspace is open.
    const histories = new Histories(ctx);
    const one = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = last.then(fn, fn);
      last = next.catch(() => undefined);
      return next;
    };
    const save = async (s: DocumentSet, by?: Person | null) => {
      const file = setFileOf(s.folder);
      const was = await ctx.read(file);
      const text = writeSet(s, was);
      if (text !== was) await ctx.write(file, text, { by });
    };
    return {
      routes: [
        {
          method: 'GET',
          path: 'sets',
          handle: () => answer(async () => ({ sets: await setFolders(ctx) })),
        },
        {
          // A set and its documents: null for a folder that is not one. `items=no`: the set alone, its documents not
          // read (the line under a document's title, 0373, asked again at every save).
          method: 'GET',
          path: 'set',
          handle: (req: FeatureRequest) => answer(async () => {
            const folder = folderParam(req.query.get('folder') ?? '');
            const text = await ctx.read(setFileOf(folder));
            if (text === null) return { set: null, items: [] };
            const set = readSet(folder, text);
            if (req.query.get('items') === 'no') return { set: set as unknown as Json, items: [] };
            const items = await itemsOf(ctx, folder);
            // Their histories, only where a column shows them: the history is read for nothing else.
            if (set.properties.some((p) => isInnate(p.key))) {
              const of = await histories.of(items.map((i) => i.path));
              for (const i of items) i.history = of.get(i.path);
            }
            return { set: set as unknown as Json, items: items as unknown as Json };
          }),
        },
        {
          // A set made, with no columns (where the folder is not one yet: the folder made if it is not there), or its
          // properties and list changed (what the body names).
          method: 'POST',
          path: 'set',
          handle: (req: FeatureRequest) => one(() => answer(async () => {
            const body = (req.body ?? {}) as Record<string, unknown>;
            const folder = folderParam(body.folder);
            const text = await ctx.read(setFileOf(folder));
            const files = text === null && folder ? await ctx.list() : [];
            if (files.some((p) => p === folder)) throw new Refused(400, `${folder} is a file, not a folder`);
            // A new set asked for by name (`new`): never a folder that is there already.
            if (body.new === true && (text !== null || files.some((p) => p.startsWith(`${folder}/`)))) throw new Refused(409, `There is a folder called ${folder} already`);
            const was = text === null ? emptySet(folder) : readSet(folder, text);
            const next = setFromBody(folder, body, was);
            // A new set's file made as new files are (its folder too, where there is none yet: a new set by name).
            if (text === null) await ctx.create([{ path: setFileOf(folder), text: writeSet(next) }], { message: `Make ${folder || 'the top level'} a document set`, by: req.person });
            else await save(next, req.person);
            ctx.tell({ changed: true });
            return { set: next as unknown as Json };
          })),
        },
        {
          // A folder no longer a set: its file removed, its documents and their fields as they are.
          method: 'DELETE',
          path: 'set',
          handle: (req: FeatureRequest) => one(() => answer(async () => {
            const folder = folderParam(req.query.get('folder') ?? '');
            if ((await ctx.read(setFileOf(folder))) === null) throw new Refused(404, `${folder || 'The top level'} is not a document set`);
            await ctx.write(setFileOf(folder), null, { by: req.person });
            ctx.tell({ changed: true });
            return { folder };
          })),
        },
        {
          // A new document in a set, by its title: its header the title and what the list's conditions set (0278),
          // so it is shown where it was added (nothing a property would only take by default is written), its file
          // named from it, as a new document's is.
          method: 'POST',
          path: 'item',
          handle: (req: FeatureRequest) => answer(async () => {
            const body = (req.body ?? {}) as Record<string, unknown>;
            const folder = folderParam(body.folder);
            const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ') : '';
            if (!title) throw new Refused(400, 'title: what the new document is called');
            const text = await ctx.read(setFileOf(folder));
            if (text === null) throw new Refused(404, `${folder || 'The top level'} is not a document set`);
            const files = await ctx.list();
            const path = pathForTitle(title, extensionFor(await itemsOf(ctx, folder)), folder ? `${folder}/` : '', files);
            const type = ctx.typeOf(path);
            if (!type?.header) throw new Refused(400, `Documents of this kind cannot be made here (${path.slice(path.lastIndexOf('.'))})`);
            const set = readSet(folder, text);
            const fields = fieldsFor(set.list.filters, set.properties, title);
            const made = await ctx.create([{ path, text: type.header.write('', { title, ...fields }) }],{ message: `Add ${title} to ${folder || 'the top level'}`, by: req.person });
            if (!made.created.length) throw new Refused(409, made.skipped[0]?.why ?? `${path} was not made`);
            ctx.tell({ changed: true });
            return { path };
          }),
        },
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default setsFeature;
