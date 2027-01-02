// The workspace's files as a document's editor module reaches them
// (format-kit's WorkspaceFiles; a page part's `ctx.files.of`, 0423 §4): its bibliography's text, its images, images
// and other files pasted or dropped into it, and who made a commit. Everything goes through the
// host, with the token in a header, never in an address: images are fetched and
// shown from addresses made for this page (object URLs), let go when it closes.
import type { DocumentFiles } from '@kuraa-writer/page-kit';
import { ApiError, type HostApi } from './api.js';
import { ASK_BYTES, confirmFiles } from './chooseImages.js';
import { onFilesChanged } from './filesChanged.js';
import { S } from './strings.js';

const SHOWN = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif', 'image/bmp']);

/**
 * Told on the window when the person's credentials change (0298: a key, a pairing, a token added or removed in
 * Settings), or what is kept beside them (a library switched on): whatever shows something of them looks again.
 */
export const CREDENTIALS_CHANGED = 'kuraa:credentials-changed';

/** The files as `doc` reaches them: asked of the host as it is now (`api`), images kept beside it as `by`. */
export function workspaceFiles(api: () => HostApi, doc: string, by: () => { name: string; email: string }): DocumentFiles {
  const urls = new Map<string, Promise<string | null>>();
  const commits = new Map<string, Promise<{ author: string; date: string } | null>>();
  let disposed = false;
  const missing = (e: unknown) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400 || e.status === 403 || e.status === 415)) return null;
    throw e;
  };
  /** A file's address, made for this page once: null for one of another kind. */
  const urlOf = (path: string, shows: (type: string) => boolean) => {
    let url = urls.get(path);
    if (!url) {
      url = api().rawFile(path).then((blob) => (disposed || !shows(blob.type) ? null : URL.createObjectURL(blob))).catch((e: unknown) => {
        urls.delete(path);
        return missing(e);
      });
      urls.set(path, url);
    }
    return url;
  };
  return {
    text: (path) => api().fileText(path).catch(missing),
    // Told as the workspace's files change (0882): the page's follow of the feed says so, by the host's address.
    changed: (listener) => onFilesChanged(api().baseUrl, listener),
    // Only images are shown, and an SVG only ever as an image (never in the page).
    imageUrl: (path) => urlOf(path, (type) => SHOWN.has(type)),
    mediaUrl: (path) => urlOf(path, (type) => /^(video|audio)\//.test(type)),
    arriving: () => api().arriving(),
    imageFile: (path) => api().rawFile(path).then((blob) => (SHOWN.has(blob.type) ? blob : null)).catch(missing),
    async uploadImage(file, name) {
      const r = await api().uploadImage(doc, name, file, by());
      return r.src;
    },
    // A file of any kind pasted or dropped into it (1111): large, asked about first, as one added to a folder is (0301).
    async uploadFile(file, name) {
      const asked = api();
      // A folder comes as a file that cannot be read.
      const bytes = await file.arrayBuffer().catch(() => {
        throw new Error(S.addFiles.notReadHere);
      });
      if (bytes.byteLength >= ASK_BYTES && !(await confirmFiles([{ path: name, size: bytes.byteLength }], () => asked.storage().then((r) => r.history, () => null)))) return null;
      return (await asked.addOwnFile(doc, name, new Blob([bytes]), by())).src;
    },
    commit(hash) {
      let c = commits.get(hash);
      if (!c) {
        c = api().commitInfo(hash).catch(missing);
        commits.set(hash, c);
      }
      return c;
    },
    close() {
      disposed = true;
      for (const u of urls.values()) void u.then((x) => x && URL.revokeObjectURL(x), () => undefined);
      urls.clear();
    },
  };
}
