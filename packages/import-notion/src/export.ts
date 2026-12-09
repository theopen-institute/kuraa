// A Notion export's shape (0194), what both halves read of it: plain functions
// over paths, no DOM and no Node.
//
// Notion names each page's file by its title and its id, 32 hex digits
// (`Plans 1a2b…7f.html`); what is in a page (its subpages, its databases, the
// files it shows) is in a folder beside it named as it is, without the
// extension (`Plans 1a2b…7f/`). A database is a page whose rows are the pages
// in its folder; one inline in a page has no file of its own, only its folder.
// A whole workspace's export may sit in a folder `Export-<uuid>/`, and a large
// one comes as a .zip of .zips (`Export-<uuid>-Part-1.zip`).

/** A Notion id at the end of a file's or folder's name (before its extension): `Plans 1a2b…7f.html`. */
const ID_AT_END = /(?:^|[\s-])([0-9a-f]{32})(?:\.[A-Za-z0-9]+)?$/;
/** The folder a whole export may be in. */
const EXPORT_ROOT = /^Export-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1);
export const dirName = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const extName = (p: string) => {
  const b = baseName(p);
  const dot = b.lastIndexOf('.');
  return dot > 0 ? b.slice(dot).toLowerCase() : '';
};

/** The Notion id a name ends with (a page's file, or its folder), or null. */
export function notionId(name: string): string | null {
  return ID_AT_END.exec(baseName(name))?.[1] ?? null;
}

/** The id in a Notion address (`https://www.notion.so/Plans-1a2b…7f?pvs=4`, or a UUID with dashes), or null. */
export function idInUrl(url: string): string | null {
  const path = url.replace(/[?#].*$/, '').replace(/\/+$/, '');
  const last = path.slice(path.lastIndexOf('/') + 1).replace(/-/g, '');
  return /([0-9a-f]{32})$/.exec(last)?.[1] ?? null;
}

/** A name without its Notion id and extension: `Plans 1a2b…7f.html` → `Plans`. */
export function stripId(name: string): string {
  const b = baseName(name);
  const ext = extName(b);
  const stem = ext ? b.slice(0, -ext.length) : b;
  return stem.replace(/[\s-]*[0-9a-f]{32}$/, '').trim() || stem;
}

/**
 * Paths without the folders an export may be in, where everything is in them: `Export-<uuid>/`, and the
 * section of Notion's sidebar a newer export puts its pages in (`Private & Shared/`, a teamspace's name),
 * a folder named without an id, so no page's. A Mac's leavings beside them are no matter.
 */
export function withoutExportRoot(paths: string[]): (p: string) => string {
  let prefix = '';
  for (;;) {
    const inside = paths.filter((p) => p.startsWith(prefix) && !isLeftover(p.slice(prefix.length))).map((p) => p.slice(prefix.length));
    const top = inside[0]?.split('/')[0] ?? '';
    if (!top || !inside.every((p) => p.startsWith(`${top}/`))) break;
    if (!EXPORT_ROOT.test(top) && notionId(top) !== null) break;
    prefix += `${top}/`;
  }
  return (p) => (prefix && p.startsWith(prefix) ? p.slice(prefix.length) : p);
}

/** Whether a path is something an export holds that is no one's: the workspace's list of pages, a Mac's leavings. */
export const isLeftover = (p: string) => p === 'index.html' || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(p) || p.startsWith('__MACOSX/');

/** A page of an HTML export: an .html file named with an id. */
export const isPage = (p: string) => extName(p) === '.html' && notionId(p) !== null && !isLeftover(p);

/** Which export it is, by its files: Notion's HTML, its Markdown & CSV, or none. */
export function exportKind(paths: string[]): 'html' | 'markdown' | null {
  if (paths.some(isPage)) return 'html';
  if (paths.some((p) => (extName(p) === '.md' || extName(p) === '.csv') && notionId(p) !== null)) return 'markdown';
  return null;
}

/** Whether a name looks like the export's own (`Export-<uuid>`, or the .zip Notion names `<uuid>_Export-<uuid>`), not the workspace's. */
export const isExportName = (name: string) => /Export-[0-9a-f]{8}-/i.test(name) || /^[0-9a-f-]{32,}$/i.test(name);
