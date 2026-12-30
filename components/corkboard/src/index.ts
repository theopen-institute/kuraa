// The corkboard and the outline (docs/decisions/0096-corkboard-and-outline.md):
// a folder's documents and folders, in the file tree's order, as index cards or
// as rows, in the main area. Its host half gives what they show of each: a
// document's synopsis, label, status and keywords (its header: Document details', 0094),
// its words and its target; a folder's documents and words, all through it.
// It tells its client halves when a document there is saved, or files move.
//
//   its routes   GET cards?folder=&fields=, and POST chosen-cards for the files and folders chosen together (./routes.ts)
import { defineHost, route, type Json, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { detailsOf, detailsOfText } from '@kuraa-writer/details/contract';
import { proseWords, targetOf } from '@kuraa-writer/feature-kit/workspace';
import { CARDS, CHOSEN_CARDS } from './routes.js';

/** A document's card: its details, words and target; and the fields of its header that were asked for, as YAML has them. */
export interface DocumentCard {
  synopsis: string | null;
  label: string | null;
  status: string | null;
  keywords: string[];
  words: number;
  target: number | null;
  fields: { [key: string]: Json };
}

/** A folder's card: its documents and their words, all through it; its own text's synopsis, where it has text (0147). */
export interface FolderCard {
  documents: number;
  words: number;
  synopsis?: string | null;
}

/** The card a file is shown by: its own (its path), or that of the folder it is in (its path, ending in `/`); null for none. */
type CardOf = (path: string) => string | null;

/** In a folder shown ('' the top level): each file directly in it its own, any other the folder's there that it is in. */
function inFolder(folder: string): CardOf {
  const prefix = folder ? `${folder}/` : '';
  return (p) => {
    if (!p.startsWith(prefix)) return null;
    const slash = p.indexOf('/', prefix.length);
    return slash < 0 ? p : p.slice(0, slash + 1);
  };
}

/** Of those chosen together (1117; a folder's path ending in `/`): the outermost folder chosen that it is in, else its own if it is chosen. */
function ofChosen(chosen: readonly string[]): CardOf {
  const set = new Set(chosen);
  return (p) => {
    for (let slash = p.indexOf('/'); slash >= 0; slash = p.indexOf('/', slash + 1)) if (set.has(p.slice(0, slash + 1))) return p.slice(0, slash + 1);
    return set.has(p) ? p : null;
  };
}

/** Of a file's fields, those asked for that it has a value for, made plain data. */
const asked = (fields: { readonly [key: string]: unknown }, keys: readonly string[]) =>
  JSON.parse(JSON.stringify(Object.fromEntries(keys.filter((k) => Object.hasOwn(fields, k) && fields[k] !== null && fields[k] !== undefined).map((k) => [k, fields[k]])))) as DocumentCard['fields'];

/** What cards show: the documents', with these fields of their headers, and the folders'. */
async function cards(ctx: WorkspaceContext, cardOf: CardOf, keys: readonly string[] = []): Promise<{ documents: Record<string, DocumentCard>; folders: Record<string, FolderCard> }> {
  const documents: Record<string, DocumentCard> = {};
  const folders: Record<string, FolderCard> = {};
  const all = await ctx.list();
  // Each folder's own text (0147), as the core says: by folder, asked once.
  const texts = new Map<string, string | null>();
  const textOf = (sub: string): string | null => {
    if (!texts.has(sub)) {
      const names = [...new Set(all.filter((p) => p.startsWith(`${sub}/`)).map((p) => p.slice(sub.length + 1).split('/')[0]!))];
      const name = ctx.folderText(sub, names);
      texts.set(sub, name === null ? null : `${sub}/${name}`);
    }
    return texts.get(sub)!;
  };
  for (const p of all) {
    // Documents of prose (0123): those whose type says what a reader reads. Not a file kept beside a document (0124:
    // any feature's companion, a document's own files; belongsTo, 0136: documentOf knows only this feature's, and it has none).
    const card = cardOf(p);
    if (card === null || ctx.belongsTo(p) !== null) continue;
    const type = ctx.typeOf(p);
    if (!type?.prose) {
      // Any other file (a PDF, a picture): the details it was given (0766, 1115), where it was.
      const fields = card === p ? await ctx.fields(p) : null;
      if (fields && Object.keys(fields).length) documents[p] = { ...detailsOf((k) => fields[k]), words: 0, target: null, fields: asked(fields, keys) };
      continue;
    }
    const text = (await ctx.read(p)) ?? '';
    const words = proseWords(type, text) ?? 0;
    if (card === p) {
      const d = detailsOfText(type, text);
      const header = type.header?.read(text) ?? {};
      documents[p] = { ...d, words, target: targetOf(header['target-words']), fields: asked(header, keys) };
    } else {
      const sub = card.slice(0, -1);
      const f = folders[sub] ?? { documents: 0, words: 0 };
      f.documents++;
      f.words += words;
      if (textOf(sub) === p) f.synopsis = detailsOfText(type, text).synopsis;
      folders[sub] = f;
    }
  }
  return { documents, folders };
}

export const corkboardFeature = defineHost({
  id: 'corkboard',
  workspace(ctx) {
    // Told again: a document saved (its synopsis, its words), files moved or brought in.
    const changed = () => ctx.tell({ changed: true });
    const stops = (['save', 'rename', 'delete', 'merge', 'commit'] as const).map((e) => ctx.on(e, changed));
    return {
      routes: [
        route(CARDS, ({ query }) => cards(ctx, inFolder((query.folder ?? '').replace(/^\/+|\/+$/g, '')), (query.fields ?? '').split(',').filter(Boolean))),
        route(CHOSEN_CARDS, ({ body }) => cards(ctx, ofChosen(body.paths), body.fields)),
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default corkboardFeature;
