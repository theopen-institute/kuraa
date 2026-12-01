// A Notion export, recognised among what is dropped or chosen in Import's
// dialog (0194): its .zip (a large one a .zip of .zips, each unpacked here), its
// folder unpacked, or one page's .html. What is sent is everything in it but
// the workspace's list of pages and a Mac's leavings, without the folder
// `Export-<uuid>/` it may all be in. A Markdown & CSV export is refused, saying
// to export as HTML: only HTML says what kind each database property is.
import { unzipSync } from 'fflate';
import type { ImportSource, Offered, Recognized, SourceEntry } from '@kuraa/import/contract';
import { dirName, exportKind, extName, isExportName, isLeftover, isPage, stripId, withoutExportRoot } from './export.js';
import { S } from './strings.js';

/** The .zips an export of a large workspace comes as, at its top (`Export-<uuid>-Part-1.zip`), unpacked into their files. */
async function unpackParts(entries: SourceEntry[]): Promise<SourceEntry[]> {
  const parts = entries.filter((e) => extName(e.path) === '.zip' && !dirName(e.path));
  if (!parts.length) return entries;
  const out = entries.filter((e) => !parts.includes(e));
  for (const part of parts) {
    const all = unzipSync(await part.bytes(), { filter: (f) => !f.name.endsWith('/') });
    for (const [path, bytes] of Object.entries(all)) out.push({ path, size: bytes.length, bytes: async () => bytes });
  }
  return out;
}

export async function recognizeNotion(offered: Offered): Promise<Recognized | null> {
  // A single file: one page's .html.
  if (offered.from === 'file' && !isPage(offered.entries[0]?.path ?? '')) return null;
  const entries = await unpackParts(offered.entries);
  const unrooted = withoutExportRoot(entries.map((e) => e.path));
  const files = entries
    .map((e) => ({ ...e, path: unrooted(e.path) }))
    .filter((e) => !isLeftover(e.path));
  const kind = exportKind(files.map((f) => f.path));
  if (kind === 'markdown') return { problem: S.markdownExport };
  if (kind !== 'html') return null;
  // Named by its one page at the top, where there is one; else as chosen, unless that is the export's own name.
  const top = files.filter((f) => !f.path.includes('/') && isPage(f.path));
  const name = top.length === 1 ? stripId(top[0]!.path) : isExportName(offered.name) ? S.workspace : offered.name;
  return { name, files };
}

export const notionSource: ImportSource = {
  label: S.label,
  about: S.about,
  hint: S.hint,
  accept: ['.zip', '.html'],
  recognize: recognizeNotion,
};
