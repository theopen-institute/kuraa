// Pages published (docs/decisions/0268-pages-published-from-a-server.md): what a server serves for a publication in
// a workspace's policy, made here from its own copy of the workspace, never through any of the host's routes.
//
// A page is the document as it was at the commit the publication names (its snapshot), rendered to HTML by the
// renderer that needs no environment (0107), once per version, and kept. It reads only what is in that commit of the
// document's own history, and, for a document in a space, the workspace's own files as they are now (everyone who
// reads the space reads those): never another space. A publication whose file is no longer in the space it names, or
// not a document this renders, is not served.
//
// A folder published (1159) is a book: its documents as they were at the commit, joined as Export joins them by the
// folder's own settings. Of the workspace's own files alone: one in a space is not in the commit, so not in the book.
import { hashing } from './base/crypto.js';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { unnameable, writeAtomic } from './base/files.js';
import { WORKSPACE_BIBLIOGRAPHY, formRead, isFormerLibraryChoice, notIncludedText, withIncludes, type ResolvedLinks } from '@kuraa-writer/kernel';
import type { HostPorts } from './host-ports.js';
import { hashedPath, type Publication } from './peers/index.js';
import { readOutput } from './renders.js';
import { inState, stateDirIn } from './base/stateFolder.js';

/** What a publication is made from (0792 R1: its port). */
type PublishedHost = Pick<HostPorts, 'git' | 'log' | 'runner' | 'spaceOf' | 'typeFor'> & { readonly features?: Pick<HostPorts['features'], 'toFormat' | 'compileFolder' | 'renderLinks'> };

/** What a page published may do: show itself, nothing more (no scripts, no requests, an origin of its own). */
export const PUBLISHED_CSP = "sandbox allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline' data:; font-src data:; media-src data:; base-uri 'none'; form-action 'none'";

/** The most a file a page reads may be. */
const MOST_READ = 256 * 1024 * 1024;

/** A page, or why there is none to show yet. */
export type PublishedPage =
  | { html: Buffer; version: string; path: string }
  /** Its version has not reached this server yet, or could not be rendered: said to whoever opens it. */
  | { waiting: string };

/** A folder's book: its text, the folders what it refers to is found in, and where the links in it go. */
interface Book {
  text: string;
  folders: string[];
  links: ResolvedLinks;
}

/** A folder's documents joined as they were at a commit (1159), as its settings say; a string says why there is no book. */
export async function bookAt(host: Pick<PublishedHost, 'git' | 'features'>, version: string, folder: string): Promise<Book | string> {
  if (!host.features) return 'Nothing here compiles folders.';
  const files = (await host.git.list(version, { recursive: true })).filter((e) => e.type === 'blob' && !unnameable(e.path)).map((e) => e.path);
  const book = await host.features.compileFolder(folder, null, 'html', {
    list: async () => files,
    read: async (p) => (await host.git.fileAt(version, p).catch(() => null))?.toString('utf8') ?? null,
  });
  if (typeof book === 'string') return book;
  const links = book.text.includes('doc:') ? await host.features.renderLinks({ text: book.text, path: null, anchors: book.anchors ?? {} }) : {};
  return { text: book.text, folders: book.folders, links };
}

/** The file a publication names, as this device knows it: its path in the clear; null if not found. */
export async function publishedPath(host: PublishedHost, workspace: string, pub: Publication): Promise<string | null> {
  if (!pub.path.startsWith('h:')) return pub.path;
  // By its hash (a file in a space): the file of that name in the commit it shows.
  const entries = await host.git.list(pub.version, { recursive: true, mayFail: true }).catch(() => []);
  return entries.map((e) => e.path).find((p) => hashedPath(workspace, p) === pub.path) ?? null;
}

/**
 * The page of a publication, made here if not already: null where it is not to be served (its file not where it
 * says, in another space now, or not a document this host renders to HTML).
 */
export async function publishedPage(host: PublishedHost, workspace: string, pub: Publication): Promise<PublishedPage | null> {
  if (!(await host.git.has(pub.version))) return { waiting: 'This page is on its way to this server. Try again in a minute.' };
  const path = await publishedPath(host, workspace, pub);
  // Not a path of the workspace's (0966): none to render, nor any place to render it.
  if (!path || !insideRender(sep, path)) return null;
  // In the space it was published from, still: a file moved where fewer read it is not shown through an old link.
  if ((host.spaceOf(path) ?? null) !== pub.space) return null;
  const text = await host.git.fileAt(pub.version, path).catch(() => null);
  const folder = !text && (await host.git.list(pub.version, { paths: [path], mayFail: true }))[0]?.type === 'tree';
  if (!text && !folder) return null;
  // Joined as a document in it (1159).
  const as = folder ? `${path}/book.md` : path;
  const renderer = host.runner.standaloneFor(as, host.typeFor(as));
  if (!renderer?.formats.includes('html') || (await renderer.unavailable('html'))) return null;
  const dir = inState(stateDirIn(await host.git.gitDir()), 'publications', pub.id);
  const kept = join(dir, `${pub.version}.html`);
  // eslint-disable-next-line kuraa/read-not-absent -- rendered again
  const had = await readFile(kept).catch(() => null);
  if (had) return { html: had, version: pub.version, path };
  const made = await render(host, pub, as, text, dir);
  if (!made) return { waiting: 'This page could not be shown. Whoever published it can publish it again.' };
  // Whole or not at all (0818): a page cut short would be served as it is from then on.
  await writeAtomic(kept, made);
  return { html: made, version: pub.version, path };
}

/**
 * Where a workspace path is under `root` (the render's folder standing for the workspace), or null where it is not a
 * path of the workspace's (0966): an empty name, `.`, `..`, a backslash (which Windows' `join` takes for a separator,
 * so that `..\..\x.md`, one name in a tree, was written outside the render's folder) or a control character; and
 * never anywhere but inside `root`, whatever the path.
 */
export function insideRender(root: string, path: string): string | null {
  const parts = path.split('/');
  if (unnameable(path) || parts.some((p) => !p || p === '.' || p === '..')) return null;
  const at = join(root, ...parts);
  const rel = relative(root, at);
  return !rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) ? null : at;
}

/** Pages being made: one render of each version at a time, however many ask. */
const making = new Map<string, Promise<Buffer | null>>();

function render(host: PublishedHost, pub: Publication, path: string, text: Buffer | null, dir: string): Promise<Buffer | null> {
  const key = `${dir}\0${pub.version}`;
  let p = making.get(key);
  if (!p) {
    p = renderOnce(host, pub, path, text, dir).finally(() => making.delete(key));
    making.set(key, p);
  }
  return p;
}

/** `text`, the document's; null, a folder's book, as a document in it. */
async function renderOnce(host: PublishedHost, pub: Publication, path: string, text: Buffer | null, dir: string): Promise<Buffer | null> {
  const renderer = host.runner.standaloneFor(path, host.typeFor(path))!;
  const work = join(dir, `render-${hashing('sha1').update(pub.version).digest('hex').slice(0, 12)}`);
  await rm(work, { recursive: true, force: true });
  // The document alone in a folder standing for the workspace; what it refers to is read as the snapshot has it.
  const root = join(work, 'workspace');
  const scratch = join(work, 'scratch');
  const input = insideRender(root, path);
  if (!input) return null;
  await mkdir(dirname(input), { recursive: true });
  await mkdir(scratch, { recursive: true });
  const read = snapshotReader(host, pub);
  const book = text ? null : await bookAt(host, pub.version, dirname(path));
  if (typeof book === 'string') {
    host.log(`publication ${pub.id}: ${book}`);
    return null;
  }
  // With the documents it includes put in (1158), as the snapshot has them; one that is not there is left out.
  const written = book?.text ?? text!.toString('utf8');
  const { text: source, missing } = book ? { text: written, missing: [] } : await withIncludes(path, written, { typeOf: (p) => host.typeFor(p), read: async (p) => (await read(p))?.toString('utf8') ?? null });
  if (missing.length) host.log(`publication ${pub.id}: ${notIncludedText(missing)}`);
  // In a form the renderer reads (0428 §4), where its type writes it otherwise.
  const converted = formRead(host.typeFor(path), renderer.reads)?.(source) ?? source;
  // eslint-disable-next-line kuraa/write-whole -- the render's input, made afresh in its own folder, read once
  await writeFile(input, converted === written && text ? text : converted);
  // The workspace's own bibliography (0195), as the snapshot has it.
  const refs = await read(WORKSPACE_BIBLIOGRAPHY);
  const bibliography: { bibliography?: string[] } = {};
  if (refs && !isFormerLibraryChoice(refs.toString('utf8'))) {
    const at = join(root, ...WORKSPACE_BIBLIOGRAPHY.split('/'));
    await mkdir(dirname(at), { recursive: true });
    // eslint-disable-next-line kuraa/write-whole -- the render's input, made afresh in its own folder, read once
    await writeFile(at, refs);
    bibliography.bibliography = [at];
  }
  const within = book ? { resources: book.folders.map((f) => join(root, ...f.split('/'))), links: book.links } : {};
  const controller = new AbortController();
  const limit = host.runner.renderTimeLimitMs;
  const timer = setTimeout(() => controller.abort(), limit + 30_000);
  try {
    const result = await renderer.render({
      scratch, workspace: root, read, timeLimitMs: limit, signal: controller.signal,
      log: (m) => host.log(`publication ${pub.id}: ${m}`), status: () => undefined,
      // The contributions to its format's own points (0906: the callout kinds components add), as for any render.
      contributions: (point) => host.features?.toFormat(point) ?? [],
    }, { input, format: 'html', ...within, ...bibliography });
    if (!result.ok || !result.output) {
      host.log(`publication ${pub.id} could not be rendered: ${result.message}`);
      return null;
    }
    return await readOutput(scratch, result.output);
  } catch (e) {
    host.log(`publication ${pub.id} could not be rendered: ${(e as Error).message}`);
    return null;
  } finally {
    clearTimeout(timer);
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * What a page reads: a file of the commit it shows; for a document in a space, else a file of the workspace's own as
 * this device has it now, never one of a space.
 */
function snapshotReader(host: PublishedHost, pub: Publication): (file: string) => Promise<Buffer | null> {
  return async (file) => {
    if (!file || unnameable(file) || file.split('/').some((p) => !p || p === '.' || p === '..' || p === '.git')) return null;
    const mine = await host.git.fileAt(pub.version, file).catch(() => null);
    if (mine) return mine.length > MOST_READ ? null : mine;
    if (!pub.space || host.spaceOf(file) !== null) return null;
    const head = await host.git.commitAt('HEAD').catch(() => null);
    const theirs = head ? await host.git.fileAt(head, file).catch(() => null) : null;
    return theirs && theirs.length <= MOST_READ ? theirs : null;
  };
}
