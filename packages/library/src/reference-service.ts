// The person's reference libraries in the page (0177; `CoreHost.references` until 0298): the service the Library's
// client half offers (`library.references`, ./contract), made from its own context and asking its own routes (its
// workspace part's, references.ts and links.ts; its part for the person's, person-part.ts).
import type { FeatureClientContext, Json } from '@kuraa/feature-kit/client';
import { citeInOpenDocument, quoteInOpenDocument } from './citing.js';
import type { CitedEntryView, ReferenceCollectionView, ReferenceItemView, ReferenceLinkView, ReferenceListItem, ReferenceNoteEditing, ReferenceNoteReadView, ReferenceNoteSaved, ReferenceNoteView, ReferenceService, YourReferenceLibrary } from './contract.js';

/** A source as its person part lists it (GET sources). */
interface SourceListed {
  id: string;
  label: string;
  account: { name: string; libraries: YourReferenceLibrary[] } | null;
}

const q = encodeURIComponent;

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
  const get = async <T>(path: string, o?: { signal?: AbortSignal }) => (await ctx.request('GET', path, undefined, o)) as unknown as T;
  const post = async <T>(path: string, body: object = {}) => (await ctx.request('POST', path, body as Json)) as unknown as T;
  return {
    sources: async () => (await get<{ sources: SourceListed[] }>('sources')).sources.map((s) => ({
      id: s.id,
      label: s.label,
      account: s.account?.name ?? null,
      libraries: (s.account?.libraries ?? []).filter((l) => l.on).map((l) => ({ id: l.id, name: l.name, size: l.copy?.size ?? 0, updated: l.copy?.updated ?? null })),
    })),
    collections: (source, library) => get<{ collections: ReferenceCollectionView[]; updated: string | null; size: number; problem: string | null }>(`collections?source=${q(source)}&library=${q(library)}`),
    items: (source, library, o) => {
      const p = new URLSearchParams({ source, library, start: String(o.start), limit: String(o.limit) });
      if (o.collection) p.set('collection', o.collection);
      if (o.text) p.set('q', o.text);
      if (o.sort) p.set('sort', o.sort);
      return get<{ total: number; items: ReferenceListItem[] }>(`items?${p}`);
    },
    item: (id) => get<ReferenceItemView>(`item?id=${q(id)}`),
    cited: async () => (await get<{ cited: CitedEntryView[] }>('cited')).cited,
    updateCited: async (entries) => (await post<{ updated: number }>('cited/update', entries ? { entries } : {})).updated,
    citeInDocument: (id) => citeInOpenDocument(id),
    quoteInDocument: (quote) => quoteInOpenDocument(ctx, quote),
    notes: (item) => get<{ notes: ReferenceNoteView[]; read: boolean }>(`notes?item=${q(item)}`),
    libraryNotes: async (source, library) => (await get<{ notes: ReferenceNoteView[] }>(`notes?source=${q(source)}&library=${q(library)}`)).notes,
    file: (item, key, o) => fileOf(ctx, `file?item=${q(item)}&key=${q(key)}`, o),
    note: (id) => get<ReferenceNoteReadView>(`note?id=${q(id)}`),
    copyNote: (id, folder) => post<{ path: string; lost: string[] }>('note/copy', { id, folder: folder ?? '' }),
    newNote: (item, path) => post<{ note: ReferenceNoteView; linked: string | null }>('note/new', { item, file: path }),
    startNote: async (item) => (await post<{ note: ReferenceNoteView }>('note/start', { item })).note,
    linkNote: (id, folder) => post<{ path: string; already?: boolean }>('note/link', { id, folder: folder ?? '' }),
    links: async (now) => (now ? await post<{ links: ReferenceLinkView[] }>('links/sync') : await get<{ links: ReferenceLinkView[] }>('links')).links,
    unlink: async (path) => {
      await post('links/unlink', { path });
    },
    takeOver: async (path) => (await post<{ links: ReferenceLinkView[] }>('links/take-over', { path })).links,
    editNote: (id) => get<ReferenceNoteEditing>(`note/edit?id=${q(id)}`),
    saveNote: (id, text, base, version) => post<ReferenceNoteSaved>('note/save', { id, text, base, version }),
    search: async (text) => {
      const r = await get<{ label?: string; items: { id: string; key: string | null; authors: string[]; year: string; title: string; library?: string }[] }>(`search?q=${q(text)}&limit=8`);
      return { label: r.label ?? '', items: r.items };
    },
    noteKey: async (item) => (await get<{ key: string }>(`note/key?item=${q(item)}`)).key,
    linkDocument: (id, path) => post<{ path: string }>('note/link-document', { id, path }),
    onChange: (fn) => onChanged(ctx, fn),
  };
}

/** One of an item's files, as it comes: `progress` told (bytes so far, and of how many where known), `signal` stops it. */
async function fileOf(ctx: FeatureClientContext, path: string, o: { progress?(got: number, total: number | null): void; signal?: AbortSignal } = {}): Promise<Blob> {
  const res = await ctx.fetch(path, o.signal ? { signal: o.signal } : {});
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
