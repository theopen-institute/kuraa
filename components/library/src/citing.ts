// The editors' citing (0177, 0215; the core's until 0298): what an editor's @ searches and puts in the bibliography,
// through the Library's routes, and the editors open that can cite or quote at their cursor, so an item cited from the
// Library (its row, its page, a PDF's Quote) goes into the document last written in. One set for the page, whichever
// context made the citing: the Library gives every editor theirs (shell.citing).
import type { EditorReferences, Quotation } from './contract.js';
import type { PageContext } from '@kuraa-writer/page-kit';
import { CITE, SEARCH } from './routes.js';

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
export async function quoteInOpenDocument(ctx: PageContext, q: Quotation): Promise<boolean> {
  const quote = async () => {
    const best = lastWrittenIn((x) => !!x.quote);
    return best?.quote ? best.quote(q, cursorOf(best)) : false;
  };
  if (await quote()) return true;
  const doc = lastQuotable;
  if (!doc) return false;
  // Opened again for this: its editor quotes where its cursor was as it closed, though opening it put its cursor (and
  // the focus) at the end of its text (0641, 0905), which cursorOf would take as the person's.
  const kept = cursors.get(doc);
  const since = registered;
  ctx.files.open(doc, undefined, { in: 'beside' });
  for (let tries = 0; tries < 50; tries++) {
    await new Promise((r) => setTimeout(r, 100));
    const opened = [...inserters].find((x) => x.quote && x.path === doc && x.at > since);
    if (opened?.quote) {
      if (await opened.quote(q, kept)) return true;
    } else if (await quote()) return true;
  }
  return false;
}

/** The citing an editor is given (shell.citing), through the Library's routes. */
export function citing(ctx: PageContext): EditorReferences {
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
      const r = await ctx.route(SEARCH, { query: { q: text, limit: 8, ...(file ? { file } : {}) } }).catch(() => ({ items: [], label: undefined, reason: undefined }));
      return { label: r.label ?? '', items: r.items, ...(r.reason ? { reason: r.reason } : {}) };
    },
    async cite(id, file) {
      const { key, file: into } = await ctx.route(CITE, { body: { item: id, file: file ?? '' } });
      return { key, file: into };
    },
  };
}
