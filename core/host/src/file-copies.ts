// Files and folders of the workspace copied within it (1111: ⌘C on a row of the file list, ⌘V where the copy goes), in
// one commit. A copy is a document of its own: an id of its own (0182, given as it is made), the files kept with it
// copied beside it (0109), and what it names among what is copied named at the copy. Its history, and what people wrote
// beside it (their comments and highlights, 0082), stay with the original. Nothing is written over: a name taken is
// numbered, a document's title with it, so that the two are told apart in the list.
import { absent, isThere } from './base/files.js';
import { lstat, readdir } from 'node:fs/promises';
import { fieldsFileOf, filesFolderOf, isAppPath, movedBy, rewriteReferences } from '@kuraa-writer/kernel';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { HttpError } from './base/errors.js';
import { copiedFields } from './file-fields.js';
import type { HostPorts } from './host-ports.js';
import { MAX_MOVE_BYTES } from './move-across.js';

type CopyHost = Pick<HostPorts, 'createFiles' | 'features' | 'listFiles' | 'liveTextOf' | 'peers' | 'readPathBytes' | 'readPathText' | 'relPath' | 'resolvePath' | 'spaceForNewFile' | 'spaceOf' | 'typeFor'>;

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** What the file of another's fields beside it ends with (`report.pdf.files/fields.yml`). */
const FIELDS_BESIDE = fieldsFileOf('');

/** One thing copied: where from and to, whether a folder, and the number its name was given (1: none). */
interface Copied {
  from: string;
  to: string;
  isFolder: boolean;
  n: number;
}

/** Copy files and folders into a folder ('' the top): each one's path there, and whether it is a folder. All, or none. */
export async function copyInto(host: CopyHost, paths: readonly string[], folder: string, by: PresenceUser | null): Promise<{ path: string; folder: boolean }[]> {
  const into = folder.replace(/^\/+|\/+$/g, '') ? host.relPath(folder.replace(/\/+$/, '')) : '';
  const rels = [...new Set(paths.map((p) => host.relPath(p.replace(/\/+$/, ''), { link: 'self' })))];
  // What is in a folder copied goes with it, and is not copied again.
  const outer = rels.filter((p) => !rels.some((r) => p.startsWith(`${r}/`)));
  if (!outer.length || outer.some((p) => !p || isAppPath(p))) throw new HttpError(400, 'That is not a file or folder of the workspace’s to copy');

  // The names there, on the disk: one that differs only in its capitals is taken too, as on most computers it is.
  const there = await readdir(host.resolvePath(into)).catch((e) => absent(e, [] as string[]));
  const taken = new Set(there.map((n) => n.toLowerCase()));
  const copied: Copied[] = [];
  for (const from of outer) {
    const st = await lstat(host.resolvePath(from, { link: 'self' })).catch((e) => absent(e, null));
    if (!st) throw new HttpError(404, `No such file or folder: ${from}`);
    if (st.isSymbolicLink()) throw new HttpError(400, `${from} is a link: it can’t be copied`);
    const isFolder = st.isDirectory();
    const name = nameOf(from);
    const ext = isFolder ? '' : (/(?<=.)\.[A-Za-z0-9]{1,10}$/.exec(name)?.[0] ?? '');
    const stem = name.slice(0, name.length - ext.length);
    const join = stem.includes(' ') ? ' ' : '-';
    let n = 1;
    let as = name;
    while (taken.has(as.toLowerCase())) as = `${stem}${join}${++n}${ext}`;
    taken.add(as.toLowerCase());
    copied.push({ from, to: into ? `${into}/${as}` : as, isFolder, n });
  }

  const moves = copied.flatMap((c): [string, string][] => [[c.from, c.to], ...(c.isFolder ? [] : [[filesFolderOf(c.from), filesFolderOf(c.to)] as [string, string]])]);
  const at = movedBy(moves);
  const files: { path: string; text?: string; bytes?: Uint8Array; copiedFrom: string; space: string | null }[] = [];
  let size = 0;
  const going = (await host.listFiles()).filter((p) => at(p) !== null && host.features.documentOf(p) === null);
  // Held here but not this person's to read (0687): not copied.
  const unlisted = await host.peers?.notListed(going);
  for (const p of going) {
    if (unlisted?.has(p)) continue;
    const path = at(p)!;
    const abs = host.resolvePath(p, { link: 'self' });
    // Git's list may still name one deleted a moment ago.
    if (!isThere(abs) || (await lstat(abs)).isSymbolicLink()) continue;
    const space = host.spaceOf(p);
    const goes = await host.spaceForNewFile(path);
    // Never read by others for being copied: into a folder with readers of its own, only what everyone reads, or they do.
    if (space !== null && goes !== null && goes !== space) throw new HttpError(409, `${p} can’t be copied into ${into}: other people read that folder`);
    const type = host.typeFor(p);
    let text = type ? ((await host.liveTextOf(p)) ?? (await host.readPathText(p).catch(() => null))) : null;
    if (text !== null && p.endsWith(FIELDS_BESIDE)) {
      text = copiedFields(text);
      if (!text) continue;
    }
    const bytes = text === null ? await host.readPathBytes(p) : null;
    size += bytes?.length ?? Buffer.byteLength(text!);
    if (size > MAX_MOVE_BYTES) throw new HttpError(413, `That is more than ${MAX_MOVE_BYTES / 1024 / 1024} MB. Copy it a part at a time.`);
    files.push({ path, copiedFrom: p, space, ...(bytes ? { bytes } : { text: type!.references ? (rewriteReferences(text!, type!.references(text!), p, path, at) ?? text!) : text! }) });
  }

  // Numbered: a document's title too (a folder's is its own text's, 0147).
  for (const c of copied) {
    if (c.n === 1) continue;
    const inside = files.filter((f) => folderOf(f.path) === c.to).map((f) => nameOf(f.path));
    const own = c.isFolder ? host.features.folderText(c.to, inside) : null;
    const titled = files.find((f) => f.path === (c.isFolder ? own && `${c.to}/${own}` : c.to));
    const header = titled && host.typeFor(titled.path)?.header?.title;
    const title = titled?.text !== undefined ? header?.read(titled.text) : null;
    if (title) titled!.text = header!.write(titled!.text!, `${title} ${c.n}`);
  }

  if (!files.length) throw new HttpError(400, 'There is nothing in it to copy');
  const what = copied.length === 1 ? `Copy ${copied[0]!.from} to ${copied[0]!.to}` : `Copy ${copied.length} files and folders to ${into || 'the top of the workspace'}`;
  await host.createFiles(files, { message: what, by, asIs: true });
  return copied.map((c) => ({ path: c.to, folder: c.isFolder }));
}
