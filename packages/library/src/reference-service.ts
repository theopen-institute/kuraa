// The person's reference libraries in the page (0177; `CoreHost.references` until 0298): the service the Library's
// client half offers (`library.references`, ./contract), made from its own context and asking its own routes (its
// workspace part's, references.ts and links.ts; its part for the person's, person-part.ts).
import type { FeatureClientContext } from '@kuraa/feature-kit/client';
import { citeInOpenDocument, quoteInOpenDocument } from './citing.js';
import type { ReferenceService } from './contract.js';
import { CITED, COLLECTIONS, COPY_NOTE, EDIT_NOTE, FILE, ITEM, ITEMS, LINK_DOCUMENT, LINK_NOTE, LINKS, NEW_NOTE, NOTE, NOTE_KEY, NOTES, SAVE_NOTE, SEARCH, START_NOTE, SYNC_LINKS, TAKE_OVER, UNLINK, UPDATE_CITED, YOUR_SOURCES } from './routes.js';

/** Told when the person's settings kept with a credential change here (its settings panel): one set for the page. */
const settingsListeners = new Set<() => void>();

/** Its settings changed (a switch in its panel): whatever its service told of changes looks again. */
export function settingsChanged(): void {
  for (const fn of [...settingsListeners]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] a view failed on a change of settings', e);
    }
  }
}

/** Told of a credential's change, or of its settings'. Returns how to stop. */
function onChanged(ctx: FeatureClientContext, fn: () => void): () => void {
  settingsListeners.add(fn);
  const stop = ctx.onCredentialsChange(fn);
  return () => {
    settingsListeners.delete(fn);
    stop();
  };
}

export function referenceService(ctx: FeatureClientContext): ReferenceService {
  return {
    sources: async () => (await ctx.route(YOUR_SOURCES)).sources.map((s) => ({
      id: s.id,
      label: s.label,
      account: s.account?.name ?? null,
      libraries: (s.account?.libraries ?? []).filter((l) => l.on).map((l) => ({ id: l.id, name: l.name, size: l.copy?.size ?? 0, updated: l.copy?.updated ?? null })),
    })),
    collections: (source, library) => ctx.route(COLLECTIONS, { query: { source, library } }),
    items: (source, library, o) =>
      ctx.route(ITEMS, { query: { source, library, start: o.start, limit: o.limit, ...(o.collection ? { collection: o.collection } : {}), ...(o.text ? { q: o.text } : {}), ...(o.sort ? { sort: o.sort } : {}) } }),
    item: (id) => ctx.route(ITEM, { query: { id } }),
    cited: async () => (await ctx.route(CITED)).cited,
    updateCited: async (entries) => (await ctx.route(UPDATE_CITED, { body: entries ? { entries } : {} })).updated,
    citeInDocument: (id) => citeInOpenDocument(id),
    quoteInDocument: (quote) => quoteInOpenDocument(ctx, quote),
    notes: (item) => ctx.route(NOTES, { query: { item } }),
    libraryNotes: async (source, library) => (await ctx.route(NOTES, { query: { source, library } })).notes,
    file: (item, key, o) => fileOf(ctx, item, key, o),
    note: (id) => ctx.route(NOTE, { query: { id } }),
    copyNote: (id, folder) => ctx.route(COPY_NOTE, { body: { id, folder: folder ?? '' } }),
    newNote: (item, path) => ctx.route(NEW_NOTE, { body: { item, file: path } }),
    startNote: async (item) => (await ctx.route(START_NOTE, { body: { item } })).note,
    linkNote: (id, folder) => ctx.route(LINK_NOTE, { body: { id, folder: folder ?? '' } }),
    links: async (now) => (now ? await ctx.route(SYNC_LINKS) : await ctx.route(LINKS)).links,
    unlink: async (path) => {
      await ctx.route(UNLINK, { body: { path } });
    },
    takeOver: async (path) => (await ctx.route(TAKE_OVER, { body: { path } })).links,
    editNote: (id) => ctx.route(EDIT_NOTE, { query: { id } }),
    saveNote: (id, text, base, version) => ctx.route(SAVE_NOTE, { body: { id, text, base, version } }),
    search: async (text) => {
      const r = await ctx.route(SEARCH, { query: { q: text, limit: 8 } });
      return { label: r.label ?? '', items: r.items };
    },
    noteKey: async (item) => (await ctx.route(NOTE_KEY, { query: { item } })).key,
    linkDocument: (id, path) => ctx.route(LINK_DOCUMENT, { body: { id, path } }),
    onChange: (fn) => onChanged(ctx, fn),
  };
}

/** One of an item's files, as it comes: `progress` told (bytes so far, and of how many where known), `signal` stops it. */
async function fileOf(ctx: FeatureClientContext, item: string, key: string, o: { progress?(got: number, total: number | null): void; signal?: AbortSignal } = {}): Promise<Blob> {
  const res = await ctx.route(FILE, { query: { item, key }, ...(o.signal ? { signal: o.signal } : {}) });
  const said = Number(res.headers.get('content-length'));
  const total = res.headers.has('content-length') && Number.isFinite(said) ? said : null;
  const type = res.headers.get('content-type') ?? '';
  if (!res.body) return res.blob();
  const reader = res.body.getReader();
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  o.progress?.(0, total);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pieces.push(value);
      got += value.length;
      o.progress?.(got, total);
    }
  } catch (e) {
    if (o.signal?.aborted) throw e;
    throw new Error(`The file stopped coming: ${(e as Error).message}`, { cause: e });
  }
  // Shorter than it was said to be: the source failed midway.
  if (total !== null && got < total) throw new Error('The file stopped coming before it was whole.');
  return new Blob(pieces, { type });
}
