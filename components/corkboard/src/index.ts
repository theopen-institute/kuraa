// The corkboard and the outline (docs/decisions/0096-corkboard-and-outline.md):
// a folder's documents and folders, in the file tree's order, as index cards or
// as rows, in the main area. Its host half gives what they show of each: a
// document's synopsis, label and status (its header: Document details', 0094),
// its words and its target; a folder's documents and words, all through it.
// It tells its client halves when a document there is saved, or files move.
//
//   its routes   GET cards?folder= (./routes.ts)
import { defineHost, route, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { detailsOf, detailsOfText } from '@kuraa-writer/details/contract';
import { proseWords, targetOf } from '@kuraa-writer/feature-kit/workspace';
import { CARDS } from './routes.js';

/** A document's card: its details, words and target. */
export interface DocumentCard {
  synopsis: string | null;
  label: string | null;
  status: string | null;
  words: number;
  target: number | null;
}

/** A folder's card: its documents and their words, all through it; its own text's synopsis, where it has text (0147). */
export interface FolderCard {
  documents: number;
  words: number;
  synopsis?: string | null;
}

/** What a folder's cards show ('' the top level): its documents', and its folders'. */
export async function cards(ctx: WorkspaceContext, folder: string): Promise<{ documents: Record<string, DocumentCard>; folders: Record<string, FolderCard> }> {
  const prefix = folder ? `${folder}/` : '';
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
    if (!p.startsWith(prefix) || ctx.belongsTo(p) !== null) continue;
    const type = ctx.typeOf(p);
    const rest = p.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (!type?.prose) {
      // Any other file (a PDF, a picture): the details it was given (0766, 1113), where it was.
      const fields = slash < 0 ? await ctx.fields(p) : null;
      const { synopsis, label, status } = detailsOf((k) => fields?.[k]);
      if (synopsis || label || status) documents[p] = { synopsis, label, status, words: 0, target: null };
      continue;
    }
    const text = (await ctx.read(p)) ?? '';
    const words = proseWords(type, text) ?? 0;
    if (slash < 0) {
      const d = detailsOfText(type, text);
      documents[p] = { synopsis: d.synopsis, label: d.label, status: d.status, words, target: targetOf(type.header?.read(text)?.['target-words']) };
    } else {
      const sub = prefix + rest.slice(0, slash);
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
      routes: [route(CARDS, ({ query }) => cards(ctx, (query.folder ?? '').replace(/^\/+|\/+$/g, '')))],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default corkboardFeature;
