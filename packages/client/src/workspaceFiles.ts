// The workspace's files as a document's editor module reaches them
// (editor-kit's WorkspaceFiles): its bibliography's text, its images, images
// pasted or dropped into it, and who made a commit. Everything goes through the
// host, with the token in a header, never in an address: images are fetched and
// shown from addresses made for this page (object URLs), let go when it closes.
import type { EditorReferences, Quotation, WorkspaceFiles } from '@kuraa/editor-kit';
import { ApiError, type HostApi } from './api.js';

const SHOWN = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif', 'image/bmp']);

/** Told on the window when the person's reference keys or libraries change (Settings), to whatever shows them. */
export const REFERENCES_CHANGED = 'kuraa:references-changed';
/** A key to a cloud voice added or removed (Settings › Components › Voices, 0254). */
export const VOICES_CHANGED = 'kuraa:voices-changed';
/** A device paired or its pairing removed (Settings › Components › Devices): what shows it, and what sends to it, look again. */
export const DEVICES_CHANGED = 'kuraa:devices-changed';
/** The person's PDF links (0251) made, ended or kept in step from this page: their views look again. */
export const PDF_LINKS_CHANGED = 'kuraa:pdf-links-changed';
/** A device paired here says it changed (0181: a tablet synced; the host tells each open document): marks may be others. */
export const DEVICE_MARKS_CHANGED = 'kuraa:device-marks-changed';

/** The editors open that can cite an item at their cursor (0177, step 2), each with when it last had focus. */
const inserters = new Set<{ insert: (id: string, at?: number) => Promise<boolean>; quote?: (q: Quotation, at?: number) => Promise<boolean>; lastFocused: () => number; at: number; path?: string }>();
let registered = 0;
/** Where the cursor was in each document as its editor last closed (0179: an item's page shown in its place), by path. */
const cursors = new Map<string, number>();
/** The document whose editor, one that writes quotations, closed last (0215): to open again to quote in. */
let lastQuotable: string | null = null;
/** The document last written in whose editor has since closed, where its editor writes quotations; null for none. */
export const lastClosedForQuoting = () => lastQuotable;

/**
 * Cite an item in the document last written in (the editor last in focus; of those never in focus, the last
 * opened), at its cursor: whether there was one. One opened again and not yet written in cites where its cursor
 * was as it last closed (0179). Rejects, saying why, if citing failed.
 */
export async function citeInOpenDocument(id: string): Promise<boolean> {
  const best = lastWrittenIn();
  if (!best) return false;
  return best.insert(id, cursorOf(best));
}

/**
 * Quote words in the document last written in, at its cursor, with their citation (0215), as citeInOpenDocument cites:
 * whether there was one whose editor writes quotations. Rejects, saying why, if citing failed.
 */
export async function quoteInOpenDocument(q: Quotation): Promise<boolean> {
  const best = lastWrittenIn((x) => !!x.quote);
  if (!best?.quote) return false;
  return best.quote(q, cursorOf(best));
}

/** The editor last in focus (of those never in focus, the last opened), among those `fit` takes. */
const lastWrittenIn = (fit: (x: typeof inserters extends Set<infer T> ? T : never) => boolean = () => true) =>
  [...inserters].filter(fit).sort((a, b) => b.lastFocused() - a.lastFocused() || b.at - a.at)[0];
/** Where to put it in a document opened again and not yet written in: where its cursor was as it last closed (0179). */
const cursorOf = (x: { lastFocused: () => number; path?: string }) => (x.lastFocused() === 0 && x.path !== undefined ? cursors.get(x.path) : undefined);

/** This person's reference libraries (0177), through the host, with their own key. */
export function workspaceReferences(api: HostApi, by: () => { name: string; email: string }): EditorReferences {
  return {
    onInsert(insert, lastFocused, where, quote) {
      const it = { insert, lastFocused, at: ++registered, ...(quote ? { quote } : {}), ...(where?.path ? { path: where.path } : {}) };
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
      const r = await api.searchReferences(text, file).catch(() => ({ items: [], label: undefined, reason: undefined }));
      return { label: r.label ?? '', items: r.items, ...(r.reason ? { reason: r.reason } : {}) };
    },
    async cite(id, file) {
      try {
        return await api.cite(id, file, by());
      } catch (e) {
        throw new Error(e instanceof ApiError ? e.message : String(e), { cause: e });
      }
    },
  };
}

export interface DisposableFiles extends WorkspaceFiles {
  /** Let go of the images' addresses. */
  dispose(): void;
}

export function workspaceFiles(api: HostApi, doc: string, by: () => { name: string; email: string }): DisposableFiles {
  const urls = new Map<string, Promise<string | null>>();
  const commits = new Map<string, Promise<{ author: string; date: string } | null>>();
  let disposed = false;
  const missing = (e: unknown) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400 || e.status === 403 || e.status === 415)) return null;
    throw e;
  };
  return {
    text: (path) => api.fileText(path).catch(missing),
    imageUrl(path) {
      let url = urls.get(path);
      if (!url) {
        url = api.rawFile(path).then((blob) => {
          // Only images are shown, and an SVG only ever as an image (never in the page).
          if (disposed || !SHOWN.has(blob.type)) return null;
          return URL.createObjectURL(blob);
        }).catch((e: unknown) => {
          urls.delete(path);
          return missing(e);
        });
        urls.set(path, url);
      }
      return url;
    },
    async uploadImage(file, name) {
      const r = await api.uploadImage(doc, name, file, by());
      return r.src;
    },
    commit(hash) {
      let c = commits.get(hash);
      if (!c) {
        c = api.commitInfo(hash).catch(missing);
        commits.set(hash, c);
      }
      return c;
    },
    dispose() {
      disposed = true;
      for (const u of urls.values()) void u.then((x) => x && URL.revokeObjectURL(x), () => undefined);
      urls.clear();
    },
  };
}
