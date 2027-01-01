// A Notion export, recognised among what is dropped or chosen in Import's
// dialog (0194): its .zip (a large one a .zip of .zips, each unpacked here), its
// folder unpacked, or one page's .html or .md. What is sent is everything in it
// but the workspace's list of pages and a Mac's leavings, without the folders
// it may all be in (`Export-<uuid>/`, a newer export's `Private & Shared/`).
// Its HTML and its Markdown & CSV (0200) alike.
import { unzipSync } from 'fflate';
import { tooMuchIn, type ImportSource, type Offered, type Recognized, type SourceEntry } from '@kuraa-writer/import/contract';
import { dirName, exportKind, extName, isExportName, isLeftover, isPage, notionId, stripId, withoutExportRoot } from './export.js';
import { S } from './strings.js';

/** A page of either export: an .html or .md named with its id. */
const isAnyPage = (p: string) => isPage(p) || (extName(p) === '.md' && notionId(p) !== null);

/** The .zips an export of a large workspace comes as, at its top (`Export-<uuid>-Part-1.zip`), unpacked into their files. */
async function unpackParts(entries: SourceEntry[]): Promise<SourceEntry[] | { problem: string }> {
  const parts = entries.filter((e) => extName(e.path) === '.zip' && !dirName(e.path));
  if (!parts.length) return entries;
  const out = entries.filter((e) => !parts.includes(e));
  const zips = await Promise.all(parts.map((p) => p.bytes()));
  const problem = tooMuchIn((filter) => zips.forEach((zip) => unzipSync(zip, { filter })));
  if (problem) return { problem };
  for (const zip of zips) {
    const all = unzipSync(zip, { filter: (f) => !f.name.endsWith('/') });
    for (const [path, bytes] of Object.entries(all)) out.push({ path, size: bytes.length, bytes: async () => bytes });
  }
  return out;
}

export async function recognizeNotion(offered: Offered): Promise<Recognized | null> {
  // A single file: one page's .html or .md.
  if (offered.from === 'file' && !isAnyPage(offered.entries[0]?.path ?? '')) return null;
  const entries = await unpackParts(offered.entries);
  if ('problem' in entries) return entries;
  const unrooted = withoutExportRoot(entries.map((e) => e.path));
  const files = entries
    .map((e) => ({ ...e, path: unrooted(e.path) }))
    .filter((e) => !isLeftover(e.path));
  if (!exportKind(files.map((f) => f.path))) return null;
  // Named by its one page at the top, where there is one; else as chosen, unless that is the export's own name.
  const top = files.filter((f) => !f.path.includes('/') && isAnyPage(f.path));
  const name = top.length === 1 ? stripId(top[0]!.path) : isExportName(offered.name) ? S.workspace : offered.name;
  return { name, files };
}

export const notionSource: ImportSource = {
  label: S.label,
  name: S.name,
  hint: S.hint,
  accept: ['.zip', '.html', '.md'],
  recognize: recognizeNotion,
};
