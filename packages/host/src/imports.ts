// A document of another workspace imported into this one (decision 0415): a copy of it as it was at one commit there,
// kept in `.kuraa/imports/<workspace key>/<document id>.<extension>` with its own files beside it, its header saying
// where it is from. A link to it is a link to the copy (it keeps the document's id), which everyone here reads, as
// they would a document sent to them; nothing changes it after, but a person updating it by hand (0415, step 2).

import { lstatSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { DOCUMENT_ID, fieldIn, filesFolderOf, importFields, importOf, IMPORTS_FOLDER, kuraaField, type Imported } from '@kuraa/kernel';
import type { PresenceUser } from '@kuraa/session/server';
import { HttpError } from './errors.js';
import type { Host } from './host.js';

/** What came of an import: the copy's path here, the id a link names it by, and whether it was here already. */
export interface ImportedHere {
  path: string;
  id: string;
  already: boolean;
}

/**
 * A workspace's key, the same on all its devices: its own ID (0066) where it has one, else `root-` and the start of its
 * first commit (a workspace never shared). Null for a workspace with no commit yet.
 */
export async function workspaceKey(host: Host): Promise<string | null> {
  const own = await host.git.setting('kuraa.workspace').catch(() => null);
  if (own && /^[0-9a-f]{8,64}$/.test(own)) return own;
  const roots = (await host.git.roots().catch(() => [] as string[])).sort();
  return roots[0] ? `root-${roots[0].slice(0, 16)}` : null;
}

/** The id a document's header gives it (0182: `kuraa-document-id`, `document-id` before 0207), or null. */
function idIn(fields: Record<string, unknown> | null | undefined): string | null {
  const v = fieldIn(fields, kuraaField('document-id'));
  const id = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? String(v) : '';
  return DOCUMENT_ID.test(id) ? id : null;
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
  from: Host,
  path: string,
  to: Host,
  o: { names: { from: string; to: string }; by: PresenceUser | null; me: string | null },
): Promise<ImportedHere> {
  const rel = from.relPath(path.replace(/\/+$/, ''), { link: 'self' });
  if (!rel || rel === '.kuraa' || rel.startsWith('.kuraa/')) throw new HttpError(400, 'That is not a document of the workspace’s to import');
  let stat;
  try {
    stat = lstatSync(from.resolvePath(rel, { link: 'self' }));
  } catch {
    throw new HttpError(404, `No ${rel} in ${o.names.from}`);
  }
  if (stat.isSymbolicLink()) throw new HttpError(400, `${rel} is a link: a link cannot be imported`);
  if (stat.isDirectory()) throw new HttpError(400, `${rel} is a folder: import the documents in it one at a time`);
  const header = from.typeFor(rel)?.header;
  if (!header || from.belongsTo(rel) !== null) throw new HttpError(400, `${rel} is not a document that can be imported: only documents with a header can be, for now`);
  // Who may read it holds it (a space's files are only on the devices of those who read them, 0066): it is here.
  const key = await workspaceKey(from);
  if (!key) throw new HttpError(409, `${o.names.from} has nothing committed yet`);

  // What was typed in it a moment ago, committed: the import is its last commit.
  await from.commitOpenRoom(rel);
  const committedText = async () => {
    const commit = await from.git.resolve(from.refFor(rel));
    const bytes = commit ? await from.git.fileAt(commit, rel) : null;
    return { commit, text: bytes?.toString('utf8') ?? null };
  };
  let { commit, text } = await committedText();
  if (!commit || text === null) throw new HttpError(409, `${rel} is not committed in ${o.names.from} yet: try again in a moment`);
  let id = idIn(header.read(text));

  // A document with no id yet is given one there, as a link within its workspace gives one (0182), where this person
  // may change it.
  if (!id) {
    if (from.peers && !(await from.peers.access(rel)).canWrite) throw new HttpError(403, `${rel} has no id yet, and you may not give it one in ${o.names.from}: ask someone who may change it to link to it once there`);
    // The id the links component gives a new document: a core without it gives none.
    const fields = from.features.newDocumentFields(rel, text);
    if (!idIn(fields)) throw new HttpError(409, `${rel} has no id yet, and ${o.names.from} gives documents none: turn Links on there`);
    await from.serial(async () => {
      await from.requireWritable();
      if (await from.setHeader(rel, fields)) await from.commitPaths([rel], `Give ${rel.slice(rel.lastIndexOf('/') + 1)} an id, to import it into ${o.names.to}`);
    });
    await from.commitOpenRoom(rel);
    ({ commit, text } = await committedText());
    id = text === null ? null : idIn(header.read(text));
    if (!commit || text === null || !id) throw new HttpError(409, `${rel} could not be given an id in ${o.names.from}`);
  }

  const dest = `${IMPORTS_FOLDER}/${key}/${id}${extensionOf(rel)}`;
  const destAbs = to.resolvePath(to.relPath(dest), { link: 'self' });
  try {
    lstatSync(destAbs);
    // Imported already: links go to the import there is (updated by hand, 0415 step 2).
    const there = (await to.liveTextOf(dest).catch(() => undefined)) ?? (await readFile(destAbs, 'utf8').catch(() => null));
    const theirs = there === null ? null : to.typeFor(dest)?.header?.read(there);
    return { path: dest, id: idIn(theirs) ?? id, already: true };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }

  // Its own files (0109), as they were at that commit.
  const own = filesFolderOf(rel);
  const ownEntries = (await from.git.list(commit, { recursive: true, paths: [own], mayFail: true })).filter((e) => e.type === 'blob' && e.path.startsWith(`${own}/`));
  const destOwn = filesFolderOf(dest);
  const files: { path: string; bytes: Uint8Array }[] = [];
  const when = (await from.git.commit(commit))?.committer;
  const imported: Imported = {
    from: key,
    workspace: o.names.from,
    path: rel,
    commit,
    at: when ? new Date(when.time * 1000).toISOString().replace('.000Z', 'Z') : null,
    by: o.by?.name?.trim() ? { name: o.by.name.trim(), id: o.me } : null,
  };
  let copy: string;
  try {
    copy = header.write(text, importFields(imported));
  } catch (e) {
    throw new HttpError(409, `${rel}'s header cannot be read: ${(e as Error).message}`);
  }
  if (importOf(header.read(copy))?.commit !== commit) throw new HttpError(409, `${rel}'s header could not say where it was imported from`);
  files.push({ path: dest, bytes: Buffer.from(copy, 'utf8') });
  for (const e of ownEntries) files.push({ path: destOwn + e.path.slice(own.length), bytes: await from.git.read(e.oid) });

  const title = from.typeFor(rel)?.title?.read(text) ?? rel.slice(rel.lastIndexOf('/') + 1);
  // As it is, byte for byte: its id is the one a link names it by, never given another as a new document's would be.
  await to.createFiles(files, { message: `Import ${title} from ${o.names.from}`, by: o.by, asIs: true });
  return { path: dest, id, already: false };
}
