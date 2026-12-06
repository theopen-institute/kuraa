// Documents in documents' contract (docs/decisions/0147-documents-in-documents.md,
// 0146): what other components may use of @kuraa-writer/subdocuments. Plain data and
// pure functions, no framework and no state.
//
// A document with documents in it is a folder with text of its own: the text in
// the folder, as `index.md` (or `index.Rmd`, `index.qmd`), the documents in it
// beside it. Plain files, as Quarto and Hugo read them; the core gives every
// view the folder's text (`folderText`), so it is one thing everywhere.

/** The names a folder's own text may have, the first found first: `index.md`, then the others. */
export const TEXT_NAMES = ['index.md', 'index.Rmd', 'index.qmd', 'index.markdown', 'index.rmd'];

/** The name of a folder's own text among the names in it; null for none. */
export function folderTextName(names: readonly string[]): string | null {
  return TEXT_NAMES.find((n) => names.includes(n)) ?? null;
}

/** Whether a file is a folder's own text, by its name. */
export const isFolderText = (path: string): boolean => TEXT_NAMES.includes(path.slice(path.lastIndexOf('/') + 1));

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/**
 * Where a document goes when documents are put in it: a folder beside it named
 * as it is, without its extension, its text that folder's `index` with the
 * document's extension (`notes/scene.md` → `notes/scene/index.md`). A folder's
 * text already is one: its folder.
 */
export function nestedPlace(path: string): { folder: string; text: string } {
  if (isFolderText(path)) return { folder: folderOf(path), text: path };
  const name = nameOf(path);
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '.md';
  const dir = folderOf(path);
  const folder = dir ? `${dir}/${stem}` : stem;
  return { folder, text: `${folder}/index${ext}` };
}

/** A folder's order with a document's name given to the folder it became (its place kept), each name once. */
export function orderAfterNesting(names: readonly string[], document: string, folder: string): string[] {
  const out = names.map((n) => (n === document ? folder : n));
  return out.filter((n, i) => out.indexOf(n) === i);
}

/** A folder's names with one put right after another (at the end where that is not there), each once. */
export function placeAfter(names: readonly string[], name: string, after: string): string[] {
  const rest = names.filter((n) => n !== name);
  const at = rest.indexOf(after);
  return at < 0 ? [...rest, name] : [...rest.slice(0, at + 1), name, ...rest.slice(at + 1)];
}
