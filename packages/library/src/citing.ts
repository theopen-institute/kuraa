// The editors' citing (0177, 0215; the core's until 0298): what an editor's @ searches and puts in the bibliography,
// through the Library's routes, and the editors open that can cite or quote at their cursor, so an item cited from the
// Library (its row, its page, a PDF's Quote) goes into the document last written in. One set for the page, whichever
// context made the citing: the Library gives every editor theirs (ClientFeature.citing).
import type { EditorReferences, Quotation } from '@kuraa/editor-kit';
import type { FeatureClientContext, Json } from '@kuraa/feature-kit/client';
import type { ReferenceMatch } from '@kuraa/editor-kit';

/** The editors open that can cite an item at their cursor (0177, step 2), each with when it last had focus. */
interface Inserter {
  insert: (id: string, at?: number) => Promise<boolean>;
  quote?: (q: Quotation, at?: number) => Promise<boolean>;
  lastFocused: () => number;
  at: number;
  path?: string;
}
const inserters = new Set<Inserter>();
let registered = 0;
/** Where the cursor was in each document as its editor last closed (0179: an item's page shown in its place), by path. */
const cursors = new Map<string, number>();
/** The document whose editor, one that writes quotations, closed last (0215): to open again to quote in. */
let lastQuotable: string | null = null;

/** The editor last in focus (of those never in focus, the last opened), among those `fit` takes. */
const lastWrittenIn = (fit: (x: Inserter) => boolean = () => true) =>
  [...inserters].filter(fit).sort((a, b) => b.lastFocused() - a.lastFocused() || b.at - a.at)[0];
/** Where to put it in a document opened again and not yet written in: where its cursor was as it last closed (0179). */
const cursorOf = (x: Inserter) => (x.lastFocused() === 0 && x.path !== undefined ? cursors.get(x.path) : undefined);

/**
 * Cite an item in the document last written in (the editor last in focus; of those never in focus, the last opened),
 * at its cursor: whether there was one. One opened again and not yet written in cites where its cursor was as it last
 * closed (0179). Rejects, saying why, if citing failed.
 */
export async function citeInOpenDocument(id: string): Promise<boolean> {
  const best = lastWrittenIn();
  if (!best) return false;
  return best.insert(id, cursorOf(best));
}

/**
 * Quote words in the document last written in, at its cursor, with their citation (0215), as citeInOpenDocument cites:
 * whether there was one whose editor writes quotations. Where none is open (the PDF shown in its place), the last one
 * written in is opened beside it, and the words quoted once it is there. Rejects, saying why, if citing failed.
 */
export async function quoteInOpenDocument(ctx: FeatureClientContext, q: Quotation): Promise<boolean> {
  const quote = async () => {
    const best = lastWrittenIn((x) => !!x.quote);
    return best?.quote ? best.quote(q, cursorOf(best)) : false;
  };
  if (await quote()) return true;
  const doc = lastQuotable;
  if (!doc) return false;
  ctx.openFile(doc, undefined, { in: 'beside' });
  for (let tries = 0; tries < 50; tries++) {
    await new Promise((r) => setTimeout(r, 100));
    if (await quote()) return true;
  }
  return false;
}

/** The citing an editor is given (ClientFeature.citing), through the Library's routes. */
export function citing(ctx: FeatureClientContext): EditorReferences {
  return {
    onInsert(insert, lastFocused, where, quote) {
      const it: Inserter = { insert, lastFocused, at: ++registered, ...(quote ? { quote } : {}), ...(where?.path ? { path: where.path } : {}) };
      inserters.add(it);
      return () => {
        // Closing: where its cursor was is kept, for a citation asked for once it is open again.
        if (where?.path) {
          try {
            cursors.set(where.path, where.position());
          } catch { /* gone already */ }
          if (quote) lastQuotable = where.path;
        }
        inserters.delete(it);
      };
    },
    async search(text, file) {
      const q = `search?q=${encodeURIComponent(text)}&limit=8${file ? `&file=${encodeURIComponent(file)}` : ''}`;
      const r = (await ctx.request('GET', q).catch(() => ({ items: [] }))) as unknown as { items: ReferenceMatch[]; label?: string; reason?: string };
      return { label: r.label ?? '', items: r.items, ...(r.reason ? { reason: r.reason } : {}) };
    },
    async cite(id, file) {
      return (await ctx.request('POST', 'cite', { item: id, file: file ?? '' } as Json)) as unknown as { key: string; file: string };
    },
  };
}
