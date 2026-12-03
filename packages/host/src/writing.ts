// What the editor needs while people write (decision 0040): a workspace file as
// it is, to show an image the document points at; images pasted or dropped into
// a document, kept as its own files (0109) with their details removed (0108);
// how much the workspace's history takes; and who made a commit and when, for
// the labels on a conflict's versions.
//
// Every binary file the page shows is read through /api/raw (0108): the one
// place a file not yet fetched would be fetched, were devices one day to fetch
// large files only when needed.
//
// Files are read and written only inside the workspace, never through a
// symbolic link, and never in .git (host.resolvePath).
import type { IncomingMessage } from 'node:http';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, lstatSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import type { Host } from './host.js';
import { isoTime } from './repository.js';
import type { Context, Route } from './http.js';
import { z } from 'zod';
import { HttpError } from './errors.js';
import { given, personOf, query } from './input.js';
import { unportablePath } from './files.js';
import { cleanImage, filesFolderOf, MAX_IMAGE_BYTES, relativeTarget, sniffImage as sniff, type ImageDetail } from '@kuraa/kernel';

export { MAX_IMAGE_BYTES };

/** Types a workspace file is served as, by extension. Anything else is a download, never shown. */
const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', csv: 'text/plain; charset=utf-8', json: 'application/json',
};

const send = (c: Context, status: number, body: unknown) => {
  c.res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  c.res.end(JSON.stringify(body));
};

/**
 * A workspace path's file: resolvePath refuses one reached through a symbolic
 * link at any step (a link could lead outside the workspace), and here anything
 * but a plain file is refused too.
 */
export function workspaceFile(host: Host, path: string): { abs: string; rel: string } {
  const abs = host.resolvePath(path);
  let st;
  try {
    st = lstatSync(abs);
  } catch {
    throw new HttpError(404, 'No such file');
  }
  if (!st.isFile()) throw new HttpError(st.isSymbolicLink() ? 403 : 404, 'No such file');
  return { abs, rel: relative(host.dir, abs).split(sep).join('/') };
}

/** The image type its bytes say it is (by extension), or null. SVG must at least look like SVG. */
export function sniffImage(bytes: Buffer): string | null {
  return sniff(bytes);
}

/** A filename safe on every computer the workspace goes to: lowercase words joined by dashes, with the image's extension. */
export function safeImageName(name: string, ext: string): string {
  const stem = name
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  const safe = `${stem || 'image'}.${ext}`;
  return unportablePath(safe) ? `image-${stem}.${ext}` : safe;
}

const TOO_LARGE_IMAGE = 'The image is larger than 20 MB, the most an image may be.';

async function readBytes(req: IncomingMessage, max: number, tooLarge = TOO_LARGE_IMAGE): Promise<Buffer> {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > max) throw new HttpError(413, tooLarge);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new HttpError(413, tooLarge);
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}

/** An image added: where it is, its address from the document, how large it is as kept, and what was removed from it. */
export interface AddedImage {
  path: string;
  src: string;
  size: number;
  removed: ImageDetail[];
}

/**
 * Keep an image as one of a document's own files (0109): in `report.md.files/`
 * beside it, under a name not yet taken (or the same image's), with its details
 * removed (0108). Whatever the page did already, the host cleans it: what it
 * keeps is clean. Only someone who may change the document adds to its files,
 * and they are read by whoever reads it: in its space, where it is in one.
 */
export async function addImage(host: Host, doc: string, name: string, given: Buffer, by?: { name: string; email: string; color: string } | null): Promise<AddedImage> {
  const { bytes, ext, removed } = cleaned(given);
  const docPath = host.relPath(doc);
  if (host.peers && !(await host.peers.access(docPath)).canWrite) throw new HttpError(403, `You may not change ${docPath}, so you cannot add to its files.`);
  const folder = filesFolderOf(docPath);
  const base = safeImageName(name, ext);
  const stem = base.slice(0, -(ext.length + 1));
  const hash = createHash('sha256').update(bytes).digest('hex');
  return host.serial(async () => {
    // Not while git is busy outside the app (a rebase, a merge): 409 until it is done.
    await host.requireWritable();
    let path: string;
    for (let n = 1; ; n++) {
      path = `${folder}/${n === 1 ? stem : `${stem}-${n}`}.${ext}`;
      // resolvePath refuses the folder or file if it is (or goes through) a link.
      const abs = host.resolvePath(path);
      let existing: Buffer | null = null;
      try {
        existing = lstatSync(abs).isFile() ? readFileSync(abs) : Buffer.alloc(0);
      } catch { /* free */ }
      if (existing === null) {
        await mkdir(host.resolvePath(folder), { recursive: true });
        await writeFile(abs, bytes, { flag: 'wx' });
        // In the document's space (a document of its own audience), else where a file made there goes (0069).
        const space = host.spaceOf(docPath) ?? (host.peers ? await host.peers.spaceForNew(path) : null);
        const coAuthors = by && by.email ? [by] : [];
        if (space) await host.commitIntoSpace(space, [path], `Add image ${path}`, coAuthors);
        else await host.commitPaths([path], `Add image ${path}`, coAuthors);
        break;
      }
      // The same image already there: use it.
      if (createHash('sha256').update(existing).digest('hex') === hash) break;
    }
    // As the document writes it: relative to its folder (spaces and the like made safe).
    const src = encodeURI(relativeTarget(docPath, path));
    return { path, src, size: bytes.length, removed };
  });
}

/** An image checked and cleaned (0108): its bytes as kept and their kind, and what was removed; or refused, with why. */
function cleaned(given: Buffer): { bytes: Buffer; ext: string; removed: ImageDetail[] } {
  if (!given.length) throw new HttpError(400, 'The image is empty.');
  if (!sniffImage(given)) throw new HttpError(415, 'Only PNG, JPEG, GIF, WebP and SVG images can be added.');
  const clean = cleanImage(given);
  if (!clean) throw new HttpError(415, 'The image could not be read: its file may be damaged.');
  const bytes = Buffer.from(clean.bytes.buffer, clean.bytes.byteOffset, clean.bytes.byteLength);
  if (bytes.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'The image is larger than 20 MB, the most an image may be.');
  return { bytes, ext: clean.type, removed: clean.removed };
}

/** An image added to a folder as a file of its own: where it is, how large it is as kept, what was removed, and whether it was there already. */
export interface AddedFile {
  path: string;
  size: number;
  removed: ImageDetail[];
  /** The same image was in the folder already under this name: nothing was added. */
  existed: boolean;
}

/**
 * The name an image added to a folder is kept under (0209), its extension its kind's: the name it came with where it
 * is a name every computer the workspace goes to can keep (`Bay at dusk.jpg`), else a safe one (`bay-at-dusk.jpg`).
 */
export function folderImageName(name: string, ext: string): string {
  const stem = name.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
  const kept = `${stem}.${ext}`;
  return stem && !stem.startsWith('.') && !unportablePath(kept) ? kept : safeImageName(name, ext);
}

/**
 * Keep an image in a folder of the workspace ('' for the top) as a file of its own (0209: an image shown as it
 * is): cleaned as one added to a document is (0108), under a name not yet taken in the folder; the same image there
 * already under that name, it is kept once. Made as any new file is (`createFiles`): only where this person may
 * add files, into the space a file made there goes to, the other pages told.
 */
export async function addImageToFolder(host: Host, folder: string, name: string, given: Buffer, by?: { name: string; email: string; color: string } | null): Promise<AddedFile> {
  const { bytes, ext, removed } = cleaned(given);
  const dir = folder.replace(/^\/+|\/+$/g, '') ? host.relPath(folder.replace(/\/+$/, '')) : '';
  const base = folderImageName(name, ext);
  const stem = base.slice(0, -(ext.length + 1));
  const hash = createHash('sha256').update(bytes).digest('hex');
  // `Bay at dusk 2.jpg`, `bay-at-dusk-2.jpg`: numbered as it is named.
  const join = stem.includes(' ') ? ' ' : '-';
  for (let n = 1; n < 1000; n++) {
    const path = `${dir ? `${dir}/` : ''}${n === 1 ? stem : `${stem}${join}${n}`}.${ext}`;
    // resolvePath refuses the folder or file if it is (or goes through) a link.
    const abs = host.resolvePath(path);
    let existing: Buffer | null = null;
    try {
      existing = lstatSync(abs).isFile() ? readFileSync(abs) : Buffer.alloc(0);
    } catch { /* free */ }
    if (existing !== null) {
      // The same image already there: kept once.
      if (createHash('sha256').update(existing).digest('hex') === hash) return { path, size: bytes.length, removed, existed: true };
      continue;
    }
    try {
      await host.createFiles([{ path, bytes }], { message: `Add image ${path}`, by: by ?? null });
    } catch (e) {
      // Taken meanwhile (another page added one there): the next name.
      if (e instanceof HttpError && e.status === 409 && existsSync(abs)) continue;
      throw e;
    }
    return { path, size: bytes.length, removed, existed: false };
  }
  throw new HttpError(409, `Too many images named ${base} in ${dir || 'the top of the workspace'}.`);
}

/**
 * The most a file added to a folder may be (0297): 50 MB, where GitHub starts to warn of a file, since git keeps every
 * version of it for good, on every device the workspace goes to.
 */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const TOO_LARGE_FILE = 'The file is larger than 50 MB, the most a file added to a folder may be.';

/** The kinds kept as images, cleaned (0108), when added to a folder: by name, as `createFiles` knows them. */
const IMAGE_NAME = /\.(png|jpe?g|gif|webp|svg)$/i;

/**
 * The name a file added to a folder is kept under (0297): the name it came with where every computer the workspace
 * goes to can keep it (`Budget 2026.xlsx`), else a safe one (`budget-2026.xlsx`), its extension kept.
 */
export function folderFileName(name: string): string {
  const kept = name.split(/[\\/]/).pop()!.replace(/\s+/g, ' ').trim().slice(0, 120).trim();
  if (kept && !kept.startsWith('.') && !unportablePath(kept)) return kept;
  const ext = /\.([A-Za-z0-9]{1,10})$/.exec(kept)?.[1]?.toLowerCase();
  const stem = kept
    .replace(/\.[A-Za-z0-9]{1,10}$/, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  const safe = `${stem || 'file'}${ext ? `.${ext}` : ''}`;
  return unportablePath(safe) ? `file-${safe}` : safe;
}

/**
 * Keep a file of any kind in a folder of the workspace ('' for the top), as it is (0297: dropped on the file list,
 * or chosen by a folder's Add files…): an image cleaned, as `addImageToFolder` keeps one; anything else byte for byte,
 * whether the app opens its kind or not. Named as it came where it can be, else a safe name; a name taken numbered
 * (`Budget 2026 2.xlsx`), the same file already there under it kept once. Made as any new file is (`createFiles`).
 */
export async function addFileToFolder(host: Host, folder: string, name: string, bytes: Buffer, by?: { name: string; email: string; color: string } | null): Promise<AddedFile> {
  if (IMAGE_NAME.test(name)) return addImageToFolder(host, folder, name, bytes, by);
  if (bytes.length > MAX_FILE_BYTES) throw new HttpError(413, TOO_LARGE_FILE);
  const dir = folder.replace(/^\/+|\/+$/g, '') ? host.relPath(folder.replace(/\/+$/, '')) : '';
  const base = folderFileName(name);
  const ext = /\.[A-Za-z0-9]{1,10}$/.exec(base)?.[0] ?? '';
  const stem = base.slice(0, base.length - ext.length);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const join = stem.includes(' ') ? ' ' : '-';
  for (let n = 1; n < 1000; n++) {
    const path = `${dir ? `${dir}/` : ''}${n === 1 ? stem : `${stem}${join}${n}`}${ext}`;
    // resolvePath refuses the folder or file if it is (or goes through) a link.
    const abs = host.resolvePath(path);
    let existing: Buffer | null = null;
    try {
      existing = lstatSync(abs).isFile() ? readFileSync(abs) : Buffer.alloc(0);
    } catch { /* free */ }
    if (existing !== null) {
      // The same file already there: kept once.
      if (lstatSync(abs).isFile() && createHash('sha256').update(existing).digest('hex') === hash) return { path, size: bytes.length, removed: [], existed: true };
      continue;
    }
    try {
      await host.createFiles([{ path, bytes }], { message: `Add file ${path}`, by: by ?? null });
    } catch (e) {
      // Taken meanwhile (another page added one there): the next name.
      if (e instanceof HttpError && e.status === 409 && existsSync(abs)) continue;
      throw e;
    }
    return { path, size: bytes.length, removed: [], existed: false };
  }
  throw new HttpError(409, `Too many files named ${base} in ${dir || 'the top of the workspace'}.`);
}

/**
 * How much the workspace's git objects take on this computer, in bytes: its
 * history (every version of every file, run outputs, spaces), loose and packed.
 */
export async function historySize(host: Host): Promise<number> {
  return (await host.git.size()) ?? 0;
}

/** An image added: the document it is for, its name, and who added it (a name, an email), if said. */
const ImageQuery = z.object({ doc: given('doc'), name: z.string().catch('image'), by: z.string().optional(), email: z.string().optional() });
/** An image added to a folder (0209): the folder ('' for the top), its name, and who added it, if said. */
const FolderImageQuery = z.object({ folder: z.string().catch(''), name: z.string().catch('image'), by: z.string().optional(), email: z.string().optional() });

/** A file added to a folder (0297): the folder ('' for the top), its name, and who added it, if said. */
const FolderFileQuery = z.object({ folder: z.string().catch(''), name: z.string().catch('file'), by: z.string().optional(), email: z.string().optional() });

export const writingRoutes: Route[] = [
  {
    method: 'GET',
    path: '/api/raw',
    handle: ({ host, res, q }) => {
      const { abs, rel } = workspaceFile(host, String(q.get('path') ?? ''));
      const ext = /\.([A-Za-z0-9]+)$/.exec(rel)?.[1]?.toLowerCase() ?? '';
      const type = TYPES[ext];
      res.writeHead(200, {
        'content-type': type ?? 'application/octet-stream',
        'x-content-type-options': 'nosniff',
        'cache-control': 'no-store',
        // An SVG opened on its own runs nothing; elsewhere, only a download.
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        ...(type ? {} : { 'content-disposition': 'attachment' }),
      });
      createReadStream(abs).pipe(res);
    },
  },
  {
    method: 'POST',
    path: '/api/images',
    handle: async (c) => {
      // The image is the body; what it is for, and who added it, the query.
      const { doc, name, by, email } = query(ImageQuery, c.q);
      const bytes = await readBytes(c.req, MAX_IMAGE_BYTES);
      send(c, 201, await addImage(c.host, doc, name, bytes, by ? personOf({ name: by, email }) : null));
    },
  },
  {
    // An image added to a folder as a file of its own (0209): dropped on the file list.
    method: 'POST',
    path: '/api/folder-images',
    handle: async (c) => {
      const { folder, name, by, email } = query(FolderImageQuery, c.q);
      const bytes = await readBytes(c.req, MAX_IMAGE_BYTES);
      const added = await addImageToFolder(c.host, folder, name, bytes, by ? personOf({ name: by, email }) : null);
      send(c, added.existed ? 200 : 201, added);
    },
  },
  {
    // A file of any kind added to a folder as it is (0297): dropped on the file list, or chosen by Add files….
    method: 'POST',
    path: '/api/folder-files',
    handle: async (c) => {
      const { folder, name, by, email } = query(FolderFileQuery, c.q);
      const bytes = await readBytes(c.req, IMAGE_NAME.test(name) ? MAX_IMAGE_BYTES : MAX_FILE_BYTES, IMAGE_NAME.test(name) ? TOO_LARGE_IMAGE : TOO_LARGE_FILE);
      const added = await addFileToFolder(c.host, folder, name, bytes, by ? personOf({ name: by, email }) : null);
      send(c, added.existed ? 200 : 201, added);
    },
  },
  {
    method: 'GET',
    path: '/api/storage',
    handle: async (c) => send(c, 200, { history: await historySize(c.host) }),
  },
  {
    method: 'GET',
    path: /^\/api\/commits\/([0-9a-f]{4,40})$/,
    handle: async (c) => {
      const commit = await c.host.git.commit(c.params[0]!);
      if (!commit) throw new HttpError(404, 'No such commit');
      send(c, 200, { author: commit.author.name, date: isoTime(commit.author) });
    },
  },
];

