// A document of another workspace imported into this one (decision 0415): a copy of it as it was at one commit there,
// kept in `.kuraa/imports/<workspace key>/<document id>.<extension>` with its own files beside it, its header saying
// where it is from. A link to it is a link to the copy (it keeps the document's id), which everyone here reads, as
// they would a document sent to them; nothing changes it after, but a person updating it by hand (0415, step 2).

import { lstat, readdir } from 'node:fs/promises';
import { absent } from './base/files.js';
import { documentIdIn, filesFolderOf, isAppPath } from '@kuraa-writer/kernel';
import { importFields, importOf, IMPORTS_FOLDER, isImportPath, type Imported } from '@kuraa-writer/kernel/imported';
import { ownerOf } from '@kuraa-writer/feature-kit';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { HttpError } from './base/errors.js';
import type { HostPorts } from './host-ports.js';
import { workspaceIdAt } from './base/workspaceFile.js';

/** What imports need of each host (0792 R1: its port). */
type ImportsHost = Pick<HostPorts, 'belongsTo' | 'commitOpenRoom' | 'commitPaths' | 'createFiles' | 'documentIds' | 'editFile' | 'features' | 'git' | 'listFiles' | 'liveTextOf' | 'peers' | 'personId' | 'readPlainPath' | 'refFor' | 'relPath' | 'requireWritable' | 'resolvePath' | 'serial' | 'setHeader' | 'typeFor'>;
/** What a workspace's key is read from: its history. */
type KeyedHost = Pick<HostPorts, 'git'>;

/** What came of an import: the copy's path here, the id a link names it by, and whether it was here already. */
export interface ImportedHere {
  path: string;
  id: string;
  already: boolean;
}

/** The key a host's workspace has by the commit it began with (`root-` and its start), found once. */
const rootKeys = new WeakMap<KeyedHost, Promise<string | null>>();
function rootKey(host: KeyedHost): Promise<string | null> {
  let k = rootKeys.get(host);
  if (!k) {
    k = host.git.roots().then((roots) => {
      const first = [...roots].sort()[0];
      return first ? `root-${first.slice(0, 16)}` : null;
    }, () => null);
    // None yet (no commit): asked again next time.
    void k.then((v) => v === null && rootKeys.delete(host));
    rootKeys.set(host, k);
  }
  return k;
}

/**
 * A workspace's keys, the same on all its devices: its own ID (0066) where it has one, then `root-` and the start of
 * its first commit. The first names it as an import is made; either finds it again (a workspace shared since).
 */
export async function workspaceKeys(host: KeyedHost): Promise<string[]> {
  const own = await workspaceIdAt(host.git);
  const root = await rootKey(host);
  return [...(own && /^[0-9a-f]{8,64}$/.test(own) ? [own] : []), ...(root ? [root] : [])];
}

/** A workspace's key as an import is named by it; null for a workspace with no commit yet. */
export async function workspaceKey(host: KeyedHost): Promise<string | null> {
  return (await workspaceKeys(host))[0] ?? null;
}

/** A commit's time, as an import's header says it. */
async function timeOf(host: ImportsHost, commit: string): Promise<string | null> {
  const when = (await host.git.commit(commit))?.committer;
  return when ? new Date(when.time * 1000).toISOString().replace('.000Z', 'Z') : null;
}

/** A document as it is committed now (its open room committed first): the commit, its text, and its own files (0109), by their names in its folder. */
async function committed(from: ImportsHost, rel: string): Promise<{ commit: string; text: string; own: { name: string; data: Uint8Array }[] } | null> {
  await from.commitOpenRoom(rel);
  const commit = await from.git.resolve(from.refFor(rel));
  const bytes = commit ? await from.git.fileAt(commit, rel) : null;
  if (!commit || !bytes) return null;
  const folder = filesFolderOf(rel);
  const own: { name: string; data: Uint8Array }[] = [];
  for (const e of await from.git.list(commit, { recursive: true, paths: [folder], mayFail: true })) {
    if (e.type === 'blob' && e.path.startsWith(`${folder}/`)) own.push({ name: e.path.slice(folder.length + 1), data: await from.git.read(e.oid) });
  }
  return { commit, text: bytes.toString('utf8'), own };
}

/** A path's extension, with its dot ('' for none). */
const extensionOf = (path: string) => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot) : '';
};

/**
 * Import the document at `path` of the workspace `from` into the workspace `to`, as it was last committed there (its open
 * room committed first). `names`: the two workspaces' names, `by`: who imports it, and their identity's ID (`me`).
 */
export async function importDocument(
  from: ImportsHost,
  path: string,
  to: ImportsHost,
  o: { names: { from: string; to: string }; by: PresenceUser | null; me: string | null },
): Promise<ImportedHere> {
  const rel = from.relPath(path.replace(/\/+$/, ''), { link: 'self' });
  if (!rel || isAppPath(rel)) throw new HttpError(400, 'That is not a document of the workspace’s to import');
  let stat;
  try {
    stat = await lstat(from.resolvePath(rel, { link: 'self' }));
    // eslint-disable-next-line kuraa/read-not-absent -- 404
  } catch {
    throw new HttpError(404, `No ${rel} in ${o.names.from}`);
  }
  if (stat.isSymbolicLink()) throw new HttpError(400, `${rel} is a link: a link cannot be imported`);
  if (stat.isDirectory()) throw new HttpError(400, `${rel} is a folder: import the documents in it one at a time`);
  const header = from.typeFor(rel)?.header;
  if (!header || from.belongsTo(rel) !== null) throw new HttpError(400, `${rel} can’t be imported. Only documents with a header can, for now.`);
  // Who may read it holds it (a space's files are only on the devices of those who read them, 0066): it is here.
  const key = await workspaceKey(from);
  if (!key) throw new HttpError(409, `${o.names.from} has nothing committed yet`);

  // What was typed in it a moment ago, committed: the import is its last commit.
  let now = await committed(from, rel);
  if (!now) throw new HttpError(409, `${rel} is not committed in ${o.names.from} yet: try again in a moment`);
  let id = documentIdIn(header.read(now.text));

  // A document with no id yet is given one there, as a link within its workspace gives one (0182), where this person
  // may change it.
  if (!id) {
    if (from.peers && !(await from.peers.access(rel)).canWrite) throw new HttpError(403, `${rel} has no id yet, and you can’t give it one in ${o.names.from}. Ask someone who can change it to link to it.`);
    // The id the core gives a new document (1000 M6); none in a workspace whose documents are named by their files.
    const fields = await from.documentIds.fieldsFor(rel, now.text);
    if (!documentIdIn(fields)) throw new HttpError(409, `${rel} can’t be imported: documents in ${o.names.from} are named by their files, and carry no id to link to.`);
    await from.serial(async (turn) => {
      await from.requireWritable();
      if (await from.setHeader(turn, rel, fields)) await from.commitPaths(turn, [rel], `Give ${rel.slice(rel.lastIndexOf('/') + 1)} an id, to import it into ${o.names.to}`);
    });
    now = await committed(from, rel);
    id = now ? documentIdIn(header.read(now.text)) : null;
    if (!now || !id) throw new HttpError(409, `${rel} could not be given an id in ${o.names.from}`);
  }
  const { commit, text } = now;

  const dest = `${IMPORTS_FOLDER}/${key}/${id}${extensionOf(rel)}`;
  const destAbs = to.resolvePath(to.relPath(dest), { link: 'self' });
  try {
    await lstat(destAbs);
    // Imported already: links go to the import there is (updated by hand, 0415 step 2).
    const there = (await to.liveTextOf(dest).catch(() => undefined)) ?? ((await to.readPlainPath(to.relPath(dest)))?.toString('utf8') ?? null);
    const theirs = there === null ? null : to.typeFor(dest)?.header?.read(there);
    return { path: dest, id: documentIdIn(theirs) ?? id, already: true };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }

  const imported: Imported = { from: key, workspace: o.names.from, path: rel, commit, at: await timeOf(from, commit), by: byOf(o) };
  const copy = copyText(header, rel, text, imported);
  const destOwn = filesFolderOf(dest);
  const files: { path: string; bytes: Uint8Array }[] = [{ path: dest, bytes: Buffer.from(copy, 'utf8') }, ...now.own.map((f) => ({ path: `${destOwn}/${f.name}`, bytes: f.data }))];
  // As it is, byte for byte: its id is the one a link names it by, never given another as a new document's would be.
  await to.createFiles(files, { message: `Import ${titleOf(from, rel, text)} from ${o.names.from}`, by: o.by, asIs: true });
  return { path: dest, id, already: false };
}

/** Who imports or updates it, as the header names them. */
const byOf = (o: { by: PresenceUser | null; me: string | null }): Imported['by'] => (o.by?.name?.trim() ? { name: o.by.name.trim(), id: o.me } : null);

/** A document's title, else its name. */
const titleOf = (host: ImportsHost, rel: string, text: string) => host.typeFor(rel)?.header?.title?.read(text) ?? rel.slice(rel.lastIndexOf('/') + 1);

type Header = NonNullable<NonNullable<ReturnType<ImportsHost['typeFor']>>['header']>;

/** The copy's text: the document's, its header saying where it is from. */
function copyText(header: Header, rel: string, text: string, imported: Imported): string {
  let copy: string;
  try {
    copy = header.write(text, importFields(imported));
  } catch (e) {
    throw new HttpError(409, `${rel}'s header cannot be read: ${(e as Error).message}`);
  }
  if (importOf(header.read(copy))?.commit !== imported.commit) throw new HttpError(409, `${rel}'s header could not say where it was imported from`);
  return copy;
}

// ---------------------------------------------------------------------------
// Updating an import by hand (0415, step 2)

/** An import here, as its file says: where it is from, and the id it carries. */
export async function readImport(to: ImportsHost, path: string): Promise<{ rel: string; imported: Imported; id: string } | null> {
  const rel = to.relPath(path, { link: 'self' });
  if (!isImportPath(rel)) return null;
  const header = to.typeFor(rel)?.header;
  if (!header) return null;
  const text = (await to.liveTextOf(rel).catch(() => undefined)) ?? ((await to.readPlainPath(rel))?.toString('utf8') ?? null);
  const fields = text === null ? null : header.read(text);
  const imported = importOf(fields);
  const id = documentIdIn(fields);
  return imported && id ? { rel, imported, id } : null;
}

/** Whether a host's workspace is the one an import is from. */
export async function isSourceOf(host: ImportsHost, imported: Imported): Promise<boolean> {
  return (await workspaceKeys(host)).includes(imported.from);
}

/**
 * Where the imported document is in its workspace now: where it was, if it still carries the id there; else the
 * document there that does (moved or renamed since); null where none does.
 */
async function sourcePathOf(from: ImportsHost, imported: Imported, id: string): Promise<string | null> {
  const carries = async (rel: string) => {
    const header = from.typeFor(rel)?.header;
    if (!header || from.belongsTo(rel) !== null) return false;
    const text = (await from.readPlainPath(rel))?.toString('utf8') ?? null;
    return text !== null && documentIdIn(header.read(text)) === id;
  };
  if (imported.path && !isAppPath(imported.path) && (await carries(imported.path))) return imported.path;
  // Moved: where it was last found, else every document read for it, at most once a minute where none carries it
  // (a page asks how its import stands every ten seconds).
  const key = `${imported.from}\0${id}`;
  const seen = foundAt.get(from)?.get(key);
  if (seen?.path && (await carries(seen.path))) return seen.path;
  if (seen && seen.path === null && Date.now() - seen.at < LOOK_AGAIN_MS) return null;
  let found: string | null = null;
  for (const rel of await from.listFiles()) {
    if (isAppPath(rel) || rel === imported.path) continue;
    if (await carries(rel)) {
      found = rel;
      break;
    }
  }
  if (!foundAt.has(from)) foundAt.set(from, new Map());
  foundAt.get(from)!.set(key, { path: found, at: Date.now() });
  return found;
}

/** Where a moved document was last found in its workspace, by the import's key and its id; null where none carried it. */
const foundAt = new WeakMap<ImportsHost, Map<string, { path: string | null; at: number }>>();
/** How long a document no longer found is not looked for again. */
const LOOK_AGAIN_MS = 60_000;

/** How an import stands against its source: where the document is there, its last commit, and whether it has changed since. */
export interface ImportStanding {
  /** Where the document is in its workspace now. */
  path: string;
  /** The commit an update would take, and when the document last changed there. */
  commit: string;
  changedAt: string | null;
  /** Whether the document (or its own files) differs there from the copy here. */
  newer: boolean;
  /** Whether this person may change the import here, to update it. */
  mayUpdate: boolean;
}

/** The blobs a commit holds for a document and its own files, by path from the document's place: to compare two of them. */
async function blobsAt(host: ImportsHost, commit: string, rel: string): Promise<Map<string, string> | null> {
  if (!(await host.git.has(commit))) return null;
  const doc = await host.git.objectAt(commit, rel);
  if (!doc) return null;
  const out = new Map<string, string>([['', doc]]);
  const folder = filesFolderOf(rel);
  for (const e of await host.git.list(commit, { recursive: true, paths: [folder], mayFail: true })) {
    if (e.type === 'blob' && e.path.startsWith(`${folder}/`)) out.set(e.path.slice(folder.length), e.oid);
  }
  return out;
}

const sameBlobs = (a: Map<string, string> | null, b: Map<string, string> | null) =>
  !!a && !!b && a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

/** How an import here (`path` of `to`) stands against `from`, the workspace it is from; null where the document is not there now. */
export async function importStanding(from: ImportsHost, to: ImportsHost, path: string): Promise<ImportStanding | null> {
  const here = await readImport(to, path);
  if (!here || !(await isSourceOf(from, here.imported))) return null;
  const rel = await sourcePathOf(from, here.imported, here.id);
  if (!rel) return null;
  const commit = await from.git.resolve(from.refFor(rel));
  if (!commit) return null;
  const then = here.imported.path ? await blobsAt(from, here.imported.commit, here.imported.path) : null;
  const now = await blobsAt(from, commit, rel);
  const last = (await from.git.fileLog(commit, rel, { max: 1 }).catch(() => []))[0];
  return {
    path: rel,
    commit,
    changedAt: await timeOf(from, last?.oid ?? commit),
    // Its commit not there (a history rewritten) is taken as changed: the person decides.
    newer: !sameBlobs(then, now),
    mayUpdate: !to.peers || (await to.peers.access(here.rel)).canWrite,
  };
}

/**
 * An import here (`path` of `to`) taken again from `from`, as the document is committed there now (its open room
 * committed first), in one commit here: its text, its own files (those gone there gone here), and its header's
 * commit, time, place and who updated it. Comments on it are found again in the new text, as after any edit (0082).
 */
export async function updateImport(from: ImportsHost, to: ImportsHost, path: string, o: { names: { from: string; to: string }; by: PresenceUser | null; me: string | null }): Promise<{ commit: string; changed: boolean }> {
  const here = await readImport(to, path);
  if (!here) throw new HttpError(404, `${path} is not a document imported from another workspace`);
  if (!(await isSourceOf(from, here.imported))) throw new HttpError(400, `${here.rel} was not imported from ${o.names.from}`);
  const rel = await sourcePathOf(from, here.imported, here.id);
  if (!rel) throw new HttpError(404, `The document is no longer in ${o.names.from}, or you can’t read it there`);
  const header = to.typeFor(here.rel)?.header;
  if (!header) throw new HttpError(400, `${here.rel} is not a document with a header`);
  const now = await committed(from, rel);
  if (!now) throw new HttpError(409, `${rel} is not committed in ${o.names.from} yet: try again in a moment`);
  const imported: Imported = { ...here.imported, workspace: o.names.from, path: rel, commit: now.commit, at: await timeOf(from, now.commit), by: byOf(o) };
  const copy = copyText(header, rel, now.text, imported);
  const changed = await to.editFile(here.rel, () => copy, { message: `Update ${titleOf(from, rel, now.text)} from ${o.names.from}`, by: o.by, files: now.own });
  return { commit: now.commit, changed };
}

// ---------------------------------------------------------------------------
// Comments sent back (0415, step 3)

/** A person's own files in a folder (`@<their id>…`), by name. */
async function ownNamesIn(host: ImportsHost, folder: string, me: string): Promise<string[]> {
  // None only where the folder is not there (0832): one that cannot be read now is thrown, never each file sent back
  // taken away in the workspace it is from.
  const names = await readdir(host.resolvePath(folder, { link: 'self' })).catch((e) => absent(e, [] as string[]));
  return names.filter((n) => ownerOf(n) === me).sort();
}

/**
 * This device's person's own files beside an import here (`path` of `to`: their comments on it), sent back to the
 * document it is from in `from` (0415, step 3), each into their own file of the same name beside it there, as its
 * feature makes it: what they put on the copy is said there too, what they took away taken away there. `sent`: what
 * was last sent of each of their files here, by its path (null: none), kept by the caller so that one unchanged is not
 * read there again. False where the document is open there now: asked again later.
 */
export async function sendComments(from: ImportsHost, to: ImportsHost, path: string, o: { names: { to: string }; sent: Map<string, string | null> }): Promise<boolean> {
  const me = await to.personId();
  const here = await readImport(to, path);
  const key = await workspaceKey(to);
  if (!me || !here || !key || !(await isSourceOf(from, here.imported))) return true;
  let rel: string | null | undefined;
  let done = true;
  for (const folder of to.features.foldersOf(here.rel)) {
    const suffix = folder.slice(here.rel.length);
    const mine = await ownNamesIn(to, folder, me);
    // Theirs there too: one gone here takes away what was sent of it.
    rel ??= await sourcePathOf(from, here.imported, here.id);
    if (!rel) return true;
    const names = new Set([...mine, ...(await ownNamesIn(from, `${rel}${suffix}`, me))]);
    for (const name of names) {
      const at = `${folder}/${name}`;
      const text = mine.includes(name) ? (await to.readPlainPath(at))?.toString('utf8') ?? null : null;
      if (o.sent.has(at) && o.sent.get(at) === text) continue;
      const r = await from.features.sendBack(rel, suffix, name, { mine: text, from: key, workspace: o.names.to });
      if (r === 'open') done = false;
      // Not sent (nothing there sends it back, its document gone): asked again after the next commit.
      else if (r !== 'none') o.sent.set(at, text);
    }
  }
  return done;
}

/** The imports in a workspace, as they are on the disk. */
export async function importsIn(to: ImportsHost): Promise<string[]> {
  const out: string[] = [];
  // eslint-disable-next-line kuraa/read-not-absent -- nothing sent back this time
  for (const key of await readdir(to.resolvePath(IMPORTS_FOLDER, { link: 'self' })).catch(() => [] as string[])) {
    const folder = `${IMPORTS_FOLDER}/${key}`;
    // eslint-disable-next-line kuraa/read-not-absent -- nothing sent back this time
    for (const name of (await readdir(to.resolvePath(folder, { link: 'self' })).catch(() => [] as string[])).sort()) {
      const rel = `${folder}/${name}`;
      if (to.typeFor(rel)?.header && to.belongsTo(rel) === null && to.features.documentOf(rel) === null) out.push(rel);
    }
  }
  return out;
}
