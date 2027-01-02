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
import { hashing } from './base/crypto.js';
import { createReadStream, lstatSync } from 'node:fs';
import { access, lstat, mkdir, readFile } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import type { HostPorts } from './host-ports.js';
import { isoTime } from './repository.js';
import { bodyLimit, SENT, servedBy, withStatus, type Route } from './http-core.js';
import { HISTORY, WRITING } from '@kuraa-writer/core-routes';
import { z } from 'zod';
import { creditFor } from './committer.js';
import { HttpError } from './base/errors.js';
import { given, personOf } from './input.js';
import { absent, isThereAsync, MAX_FILE_BYTES, unportablePath, writeAtomic } from './base/files.js';
import { filesFolderOf, relativeTarget, shownTypeFor } from '@kuraa-writer/kernel';
import { IMAGE_MIME, MAX_IMAGE_BYTES, MEDIA_MIME, sniffImage as sniff, type ImageDetail } from '@kuraa-writer/kernel/images';
import { cleanBy, imageKindOf } from './image-check.js';

/** What adding files and pictures needs of the host (0792 R1: its port). */
type WritingHost = Pick<HostPorts, 'commitIntoSpace' | 'commitPaths' | 'createFiles' | 'dir' | 'git' | 'log' | 'peers' | 'relPath' | 'requireWritable' | 'resolvePath' | 'serial' | 'shown' | 'spaceOf'>;

export { MAX_IMAGE_BYTES };

/** Types a workspace file is served as, by extension. Anything else is a download, never shown. */
const TYPES: Record<string, string> = {
  // The images that can be added, as the kernel names their types; and others that may be in a workspace.
  ...IMAGE_MIME, ...MEDIA_MIME, jpeg: 'image/jpeg', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', csv: 'text/plain; charset=utf-8', json: 'application/json',
};

/**
 * A workspace path's file: resolvePath refuses one reached through a symbolic
 * link at any step (a link could lead outside the workspace), and here anything
 * but a plain file is refused too.
 */
export function workspaceFile(host: Pick<HostPorts, 'dir' | 'resolvePath'>, path: string): { abs: string; rel: string } {
  const abs = host.resolvePath(path);
  let st;
  try {
    st = lstatSync(abs);
    // eslint-disable-next-line kuraa/read-not-absent -- 404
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

export { cleanBy } from './image-check.js';

/**
 * A file's bytes as the workspace keeps it when it is added (0683): made fixed by the shown type of this host that
 * keeps a file of its name (the office format: its system colours made the colours they stand for); as given where
 * none does, nothing changes, or it fails.
 */
export async function keptBy(host: Pick<HostPorts, 'shown' | 'log'>, name: string, bytes: Buffer): Promise<Buffer> {
  const type = shownTypeFor(host.shown.filter((t) => t.kept), name);
  if (!type?.kept) return bytes;
  try {
    const kept = await type.kept(bytes);
    return kept ? Buffer.from(kept.buffer, kept.byteOffset, kept.byteLength) : bytes;
  } catch (e) {
    host.log(`${type.id}: ${name} kept as it was given: ${(e as Error).message}`);
    return bytes;
  }
}

/** Said where no format here cleans an image (0630): the core keeps none it cannot clean (0108). */
export const NO_CLEANER = 'Images cannot be added here: none of its formats can remove their details.';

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

const TOO_LARGE_IMAGE = 'The image is larger than 20 MB, the limit.';

export async function readBytes(req: IncomingMessage, max: number, tooLarge = TOO_LARGE_IMAGE): Promise<Buffer> {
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
export async function addImage(host: WritingHost, doc: string, name: string, given: Buffer, by?: { name: string; email: string; color: string } | null): Promise<AddedImage> {
  const { bytes, ext, removed } = cleaned(host, given);
  return { ...(await keepOwn(host, doc, safeImageName(name, ext), bytes, 'image', by)), size: bytes.length, removed };
}

/** Keep a file of any kind as one of a document's own files (1111), as `addImage` keeps an image: under its own name. */
export async function addOwnFile(host: WritingHost, doc: string, name: string, given: Buffer, by?: { name: string; email: string; color: string } | null): Promise<{ path: string; src: string }> {
  const kept = folderFileName(name);
  const bytes = documentImage(kept, given) ? cleaned(host, given).bytes : await keptBy(host, kept, given);
  return keepOwn(host, doc, kept, bytes, 'file', by);
}

/** Bytes kept in a document's own files' folder under a name not yet taken, or the same file's: where, and its address from the document. */
async function keepOwn(host: WritingHost, doc: string, base: string, bytes: Buffer, what: 'image' | 'file', by?: { name: string; email: string; color: string } | null): Promise<{ path: string; src: string }> {
  const docPath = host.relPath(doc);
  if (host.peers && !(await host.peers.access(docPath)).canWrite) throw new HttpError(403, `You can’t change ${docPath}, so you can’t add to its files.`);
  const folder = filesFolderOf(docPath);
  const ext = /\.[A-Za-z0-9]{1,10}$/.exec(base)?.[0] ?? '';
  const stem = base.slice(0, base.length - ext.length);
  const hash = hashing('sha256').update(bytes).digest('hex');
  return host.serial(async (turn) => {
    // Not while git is busy outside the app (a rebase, a merge): 409 until it is done.
    await host.requireWritable();
    let path: string;
    for (let n = 1; ; n++) {
      path = `${folder}/${n === 1 ? stem : `${stem}${stem.includes(' ') ? ' ' : '-'}${n}`}${ext}`;
      // resolvePath refuses the folder or file if it is (or goes through) a link.
      const abs = host.resolvePath(path);
      const there = await whatIsAt(abs, bytes.length, hash);
      if (there === 'free') {
        await mkdir(host.resolvePath(folder), { recursive: true });
        // Never over a file made there meanwhile, nor seen half written (0613 L7).
        await writeAtomic(abs, bytes, { exclusive: true });
        // In the document's space (a document of its own audience), else where a file made there goes (0069).
        const space = host.spaceOf(docPath) ?? (host.peers ? await host.peers.spaceForNew(path) : null);
        const coAuthors = creditFor(by);
        if (space) await host.commitIntoSpace(turn, space, [path], `Add ${what} ${path}`, coAuthors);
        else await host.commitPaths(turn, [path], `Add ${what} ${path}`, coAuthors);
        break;
      }
      // The same one already there: use it.
      if (there === 'same') break;
    }
    // As the document writes it: relative to its folder (spaces and the like made safe).
    return { path, src: encodeURI(relativeTarget(docPath, path)) };
  });
}

/**
 * What is at a name an image might be kept under (`abs`, resolved): nothing ('free'), the same bytes (by their `hash`:
 * 'same'), or something else ('taken'). Looked at without stopping the host: its size first, the whole file read and
 * hashed only where the size is the image's. Anything but a plain file is as an empty one; one that cannot be looked at, thrown (0832).
 */
async function whatIsAt(abs: string, size: number, hash: string): Promise<'free' | 'same' | 'taken'> {
  // Free only where nothing is there (0832): a name that could not be looked at is thrown, never written to.
  const st = await lstat(abs).catch((e) => absent(e, null));
  if (!st) return 'free';
  if ((st.isFile() ? st.size : 0) !== size) return 'taken';
  let existing: Buffer;
  try {
    existing = st.isFile() ? await readFile(abs) : Buffer.alloc(0);
  } catch (e) {
    // Gone meanwhile: free; one that could not be read, thrown.
    return absent(e, 'free');
  }
  return hashing('sha256').update(existing).digest('hex') === hash ? 'same' : 'taken';
}

/**
 * Whether the plain file at `abs` (resolved) holds the bytes of this `hash`: its size first, read and hashed only where
 * it is `size`. Its errors thrown (it was there a moment ago).
 */
async function sameBytes(abs: string, size: number, hash: string): Promise<boolean> {
  const st = await lstat(abs);
  return st.isFile() && st.size === size && hashing('sha256').update(await readFile(abs)).digest('hex') === hash;
}

/** An image checked and cleaned (0108): its bytes as kept and their kind, and what was removed; or refused, with why. */
function cleaned(host: Pick<HostPorts, 'shown'>, given: Buffer): { bytes: Buffer; ext: string; removed: ImageDetail[] } {
  if (!given.length) throw new HttpError(400, 'The image is empty.');
  const kind = sniff(given);
  if (!kind) throw new HttpError(415, 'Only PNG, JPEG, GIF, WebP and SVG images can be added.');
  const clean = cleanBy(host.shown, `image.${kind}`, given);
  if (clean === 'none') throw new HttpError(415, NO_CLEANER);
  if (!clean) throw new HttpError(415, 'The image could not be read: its file may be damaged.');
  const bytes = Buffer.from(clean.bytes.buffer, clean.bytes.byteOffset, clean.bytes.byteLength);
  if (bytes.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'The image is larger than 20 MB, the limit.');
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
export async function addImageToFolder(host: WritingHost, folder: string, name: string, given: Buffer, by?: { name: string; email: string; color: string } | null): Promise<AddedFile> {
  const { bytes, ext, removed } = cleaned(host, given);
  const dir = folder.replace(/^\/+|\/+$/g, '') ? host.relPath(folder.replace(/\/+$/, '')) : '';
  const base = folderImageName(name, ext);
  const stem = base.slice(0, -(ext.length + 1));
  const hash = hashing('sha256').update(bytes).digest('hex');
  // `Bay at dusk 2.jpg`, `bay-at-dusk-2.jpg`: numbered as it is named.
  const join = stem.includes(' ') ? ' ' : '-';
  for (let n = 1; n < 1000; n++) {
    const path = `${dir ? `${dir}/` : ''}${n === 1 ? stem : `${stem}${join}${n}`}.${ext}`;
    // resolvePath refuses the folder or file if it is (or goes through) a link.
    const abs = host.resolvePath(path);
    const there = await whatIsAt(abs, bytes.length, hash);
    if (there !== 'free') {
      // The same image already there: kept once.
      if (there === 'same') return { path, size: bytes.length, removed, existed: true };
      continue;
    }
    try {
      await host.createFiles([{ path, bytes }], { message: `Add image ${path}`, by: by ?? null });
    } catch (e) {
      // Taken meanwhile (another page added one there): the next name.
      if (e instanceof HttpError && e.status === 409 && (await access(abs).then(() => true, () => false))) continue;
      throw e;
    }
    return { path, size: bytes.length, removed, existed: false };
  }
  throw new HttpError(409, `Too many images named ${base} in ${dir || 'the top of the workspace'}.`);
}

export const TOO_LARGE_FILE = 'The file is larger than 50 MB, the limit.';

/**
 * Whether a file added to a folder is an image a document may show (0108), cleaned and held to the images' limit here:
 * by its bytes, not its name (0976: image-check.ts). Every other image (HEIC, AVIF, TIFF…) is cleaned, or left out,
 * by `createFiles`, as every file the app adds is.
 */
const documentImage = (name: string, bytes: Uint8Array): boolean => {
  const kind = imageKindOf(name, bytes);
  return kind === 'png' || kind === 'jpg' || kind === 'gif' || kind === 'webp' || kind === 'svg';
};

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

/** The most one request adding files to a folder may carry (0301): several files, or one of the largest. */
export const MAX_FILES_REQUEST_BYTES = MAX_FILE_BYTES + 4 * 1024 * 1024;
/** The most files one request may add. */
const MAX_FILES_REQUEST = 500;

/** A file to add to a folder: where under it ('/' between a dropped folder's names), and its bytes. */
export interface FileToAdd {
  path: string;
  bytes: Buffer;
}

/** Files added to a folder: each added (or there already), and each left out, with why; `from`, the path it was sent with. */
export interface AddedFiles {
  added: { from: string; path: string; size: number; existed: boolean }[];
  skipped: { path: string; why: string }[];
}

/**
 * Keep files of any kind in a folder of the workspace ('' for the top), as they are (0297, 0301: dropped on the
 * file list, or chosen by a folder's Add files…), in one commit (one for each space they go into): images cleaned
 * (0108), anything else byte for byte, whether the app opens its kind or not. Each name is kept where every computer
 * can keep it, else made safe, a folder's as a file's.
 *
 * - **A file on its own** (`Budget.xlsx`): a name taken numbered (`Budget 2.xlsx`); the same file already there under
 *   it kept once.
 * - **A file in a dropped folder** (`Notes/2026/a.md`): there, the folder made, or merged into the one there (1111),
 *   which the page asks about first; named as one on its own is, so that nothing there is written over.
 * - **An empty folder** (`folders`: a dropped folder with nothing in it, or one in a dropped folder, `Notes/drafts`):
 *   made there with a `.gitkeep`, as a new folder is, as git keeps no empty folders; one there already left out, said.
 *
 * One too large, or not an image though named as one, is left out and said; the others are added. Made
 * as any new file is (`createFiles`): only where this person may add files, into the space a file made there goes to.
 */
export async function addFilesToFolder(host: WritingHost, folder: string, files: FileToAdd[], by?: { name: string; email: string; color: string } | null, folders: string[] = []): Promise<AddedFiles> {
  const dir = folder.replace(/^\/+|\/+$/g, '') ? host.relPath(folder.replace(/\/+$/, '')) : '';
  const under = (p: string) => (dir ? `${dir}/${p}` : p);
  const added: AddedFiles['added'] = [];
  const skipped: AddedFiles['skipped'] = [];
  // `folder`: an empty folder's, made by its `.gitkeep` (`path`).
  const ready: { from: string; path: string; bytes: Buffer; folder?: string }[] = [];
  // Paths this request makes, by their lowercase (two names one on a computer that does not tell case apart).
  const claimed = new Set<string>();
  const free = async (path: string) => !claimed.has(path.toLowerCase()) && !(await lstat(host.resolvePath(path)).then(() => true, (e) => absent(e, false)));
  for (const f of files) {
    const names = f.path.split('/').filter((n) => n !== '');
    if (!names.length || names.some((n) => n === '.' || n === '..')) throw new HttpError(400, `${f.path} is not a name a file can have`);
    const safe = names.map(folderFileName);
    let bytes = f.bytes;
    if (documentImage(safe[safe.length - 1]!, bytes)) {
      try {
        bytes = cleaned(host, bytes).bytes;
      } catch (e) {
        skipped.push({ path: f.path, why: e instanceof HttpError ? e.message : String(e) });
        continue;
      }
    } else if (bytes.length > MAX_FILE_BYTES) {
      skipped.push({ path: f.path, why: TOO_LARGE_FILE });
      continue;
    } else bytes = await keptBy(host, safe[safe.length - 1]!, bytes);
    // Numbered as it is named where the name is taken; the same file there already, kept once.
    const base = safe.pop()!;
    const into = safe.map((n) => `${n}/`).join('');
    const ext = /\.[A-Za-z0-9]{1,10}$/.exec(base)?.[0] ?? '';
    const stem = base.slice(0, base.length - ext.length);
    const join = stem.includes(' ') ? ' ' : '-';
    const hash = hashing('sha256').update(bytes).digest('hex');
    for (let n = 1; ; n++) {
      if (n === 1000) throw new HttpError(409, `Too many files named ${base} in ${under(into) || 'the top of the workspace'}.`);
      const path = under(into + (n === 1 ? base : `${stem}${join}${n}${ext}`));
      if (await free(path)) {
        claimed.add(path.toLowerCase());
        ready.push({ from: f.path, path, bytes });
        break;
      }
      const abs = host.resolvePath(path);
      if (!claimed.has(path.toLowerCase()) && (await sameBytes(abs, bytes.length, hash))) {
        added.push({ from: f.path, path, size: bytes.length, existed: true });
        break;
      }
    }
  }
  for (const given of folders) {
    const names = given.split('/').filter((n) => n !== '');
    if (!names.length || names.some((n) => n === '.' || n === '..')) throw new HttpError(400, `${given} is not a name a folder can have`);
    const path = under(names.map(folderFileName).join('/'));
    if (!(await free(path))) {
      skipped.push({ path: given, why: claimed.has(path.toLowerCase()) ? `${path} is named twice` : `${path} is there already` });
      continue;
    }
    claimed.add(path.toLowerCase());
    ready.push({ from: given, path: `${path}/.gitkeep`, bytes: Buffer.alloc(0), folder: path });
  }
  if (ready.length) {
    const made = await host.createFiles(ready, { message: addedMessage(ready, dir), by: by ?? null });
    const made1 = new Set(made.created);
    for (const f of ready) if (made1.has(f.path)) added.push({ from: f.from, path: f.folder ?? f.path, size: f.bytes.length, existed: false });
    for (const f of made.skipped) skipped.push({ path: ready.find((r) => r.path === f.path)?.from ?? f.path, why: f.why });
  }
  return { added, skipped };
}

/** The commit's message for files and empty folders added to a folder (`dir`, '' the top). */
function addedMessage(ready: { path: string; folder?: string }[], dir: string): string {
  const files = ready.filter((r) => !r.folder);
  const folders = ready.filter((r) => r.folder);
  if (!folders.length && files.length === 1) return `Add file ${files[0]!.path}`;
  if (!files.length && folders.length === 1) return `Create folder ${folders[0]!.folder}`;
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const what = [files.length ? count(files.length, 'file') : '', folders.length ? count(folders.length, 'empty folder') : ''].filter(Boolean).join(' and ');
  return `Add ${what} to ${dir || 'the top of the workspace'}`;
}

/**
 * The files a request carries (0301): a line of JSON saying each one's path and size, in order, then their bytes,
 * one after another. `{"files":[{"path":"Notes/a.md","size":120},…]}\n<bytes>…`; and the empty folders to make, by
 * path, where there are any (`"folders":["Notes/drafts"]`), which a request may carry alone.
 */
export function filesOfRequest(body: Buffer): { files: FileToAdd[]; folders: string[] } {
  const end = body.indexOf(10);
  if (end < 0) throw new HttpError(400, 'The files were not said');
  let said: unknown;
  try {
    said = JSON.parse(body.subarray(0, end).toString('utf8'));
  } catch {
    throw new HttpError(400, 'The files were not said');
  }
  const list = z.object({
    files: z.array(z.object({ path: z.string().min(1).max(1024), size: z.number().int().nonnegative() })).max(MAX_FILES_REQUEST),
    folders: z.array(z.string().min(1).max(1024)).max(MAX_FILES_REQUEST).default([]),
  }).refine((l) => l.files.length + l.folders.length >= 1 && l.files.length + l.folders.length <= MAX_FILES_REQUEST).safeParse(said);
  if (!list.success) throw new HttpError(400, 'The files were not said');
  let at = end + 1;
  const files = list.data.files.map((f) => {
    const bytes = body.subarray(at, at + f.size);
    at += f.size;
    return { path: f.path, bytes };
  });
  if (at !== body.length) throw new HttpError(400, 'The files are not as large as they were said to be');
  return { files, folders: list.data.folders };
}

/**
 * How much the workspace's git objects take on this computer, in bytes: its
 * history (every version of every file, run outputs, spaces), loose and packed.
 */
export async function historySize(host: WritingHost): Promise<number> {
  return (await host.git.size()) ?? 0;
}

/** What a workspace file is served with, by its name: its type where a page shows it, else a download. */
export const fileHeaders = (name: string): Record<string, string> => {
  const type = TYPES[/\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''];
  return {
    'content-type': type ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
    // An SVG opened on its own runs nothing; elsewhere, only a download.
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
    ...(type ? {} : { 'content-disposition': 'attachment' }),
  };
};

/** An image added: the document it is for, its name, and who added it (a name, an email), if said. */
const ImageQuery = z.object({ doc: given('doc'), name: z.string().catch('image'), by: z.string().optional(), email: z.string().optional() });
/** An image added to a folder (0209): the folder ('' for the top), its name, and who added it, if said. */
const FolderImageQuery = z.object({ folder: z.string().catch(''), name: z.string().catch('image'), by: z.string().optional(), email: z.string().optional() });

/** Files added to a folder (0297, 0301): the folder ('' for the top), and who added them, if said. */
const FolderFilesQuery = z.object({ folder: z.string().catch(''), by: z.string().optional(), email: z.string().optional() });

/** A core route served from its definition (0831 R10e), answering through the host's ports. */
const served = servedBy<HostPorts>();

export const writingRoutes: Route[] = [
  served(WRITING.raw, async ({ host, res, q }) => {
    // A picture a draft began with, not copied beside it yet (1143): the one it is to be a copy of.
    const asked = String(q.get('path') ?? '');
    const there = await isThereAsync(host.resolvePath(asked));
    const { abs, rel } = workspaceFile(host, there ? asked : (host.begunFrom(asked) ?? asked));
    // Opened before anything is said (1000 B3): a file that cannot be read (gone since the look, not this user's to read,
    // a disk's error) is answered, never an error nothing listens for, which stops a server; one failing as it is sent
    // ends its answer.
    const file = createReadStream(abs);
    await new Promise<void>((resolve, reject) => file.once('open', () => resolve()).once('error', reject)).catch((e: NodeJS.ErrnoException) => {
      throw e.code === 'ENOENT' || e.code === 'ENOTDIR' ? new HttpError(404, 'No such file') : new HttpError(500, 'The file could not be read');
    });
    res.writeHead(200, fileHeaders(rel));
    file.on('error', () => res.destroy()).pipe(res);
    return SENT;
  }),
  served(WRITING.image, { body: { max: MAX_IMAGE_BYTES } }, async (c) => {
    // The image is the body; what it is for, and who added it, the query.
    const { doc, name, by, email } = c.query(ImageQuery);
    const bytes = await readBytes(c.req, bodyLimit(c.req));
    return withStatus(201, await addImage(c.host, doc, name, bytes, by ? personOf({ name: by, email }) : null));
  }),
  // A file of any kind pasted or dropped in a document's text (1111): one of its own.
  served(WRITING.ownFile, { body: { max: MAX_FILE_BYTES } }, async (c) => {
    const { doc, name, by, email } = c.query(ImageQuery);
    const bytes = await readBytes(c.req, bodyLimit(c.req), TOO_LARGE_FILE);
    return withStatus(201, await addOwnFile(c.host, doc, name, bytes, by ? personOf({ name: by, email }) : null));
  }),
  // An image added to a folder as a file of its own (0209): dropped on the file list.
  served(WRITING.folderImage, { body: { max: MAX_IMAGE_BYTES } }, async (c) => {
    const { folder, name, by, email } = c.query(FolderImageQuery);
    const bytes = await readBytes(c.req, bodyLimit(c.req));
    const added = await addImageToFolder(c.host, folder, name, bytes, by ? personOf({ name: by, email }) : null);
    return withStatus(added.existed ? 200 : 201, added);
  }),
  // Files of any kind added to a folder as they are (0297, 0301): dropped on the file list (a folder's too), or chosen by Add files….
  served(WRITING.folderFiles, { body: { max: MAX_FILES_REQUEST_BYTES } }, async (c) => {
    const { folder, by, email } = c.query(FolderFilesQuery);
    const { files, folders } = filesOfRequest(await readBytes(c.req, bodyLimit(c.req), TOO_LARGE_FILE));
    const done = await addFilesToFolder(c.host, folder, files, by ? personOf({ name: by, email }) : null, folders);
    return withStatus(done.added.some((f) => !f.existed) ? 201 : 200, done);
  }),
  served(HISTORY.storage, async (c) => ({ history: await historySize(c.host) })),
  served(HISTORY.commit, async (c) => {
    const commit = await c.host.git.commit(c.params.hash);
    if (!commit) throw new HttpError(404, 'No such commit');
    return { author: commit.author.name, date: isoTime(commit.author) };
  }),
];

