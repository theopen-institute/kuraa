// A style as one file (0471, step 4), `.kuraa-style`, to send to someone or keep: its style.yml alone, as YAML, where
// that is all its folder holds; else a zip of its folder (its fonts, stylesheets, Typst and Word templates beside its
// style.yml). Read back either way, and checked before anything of it is written: a style.yml at its top (or in the
// one folder a zip holds), files of the kinds a style brings, none outside it, not too many nor too large. What the
// style says is checked as it renders (render-pandoc), as any style's is.
import { unzipSync, zipSync } from 'fflate';
import { isMap, parseDocument } from 'yaml';
import { STYLE_FILE } from './styles.js';

/** A style file's extension. */
export const STYLE_FILE_EXTENSION = '.kuraa-style';
/** The most a style file may hold, unpacked, and how many files. */
export const MOST_BYTES = 32 * 1024 * 1024;
export const MOST_FILES = 64;
/** What a style may bring: its YAML, stylesheets, Typst, Word templates, fonts, pictures, citation styles, notes. */
const KINDS = /\.(?:ya?ml|css|typ|docx|dotx|ttf|otf|ttc|woff2?|png|jpe?g|gif|svg|webp|csl|bib|md|txt)$/i;
const TEXT = /\.(?:ya?ml|css|typ|svg|csl|bib|md|txt)$/i;

export interface StyleFileEntry {
  /** Its place in the style's folder (`fonts/Literata.ttf`). */
  name: string;
  bytes: Uint8Array;
}

/** Whether a file of the style is text (written as text), else bytes. */
export const isTextFile = (name: string): boolean => TEXT.test(name);

const isZip = (b: Uint8Array) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/** A style's folder as one file: its YAML where it holds nothing else, else a zip of it. */
export function packStyle(files: readonly StyleFileEntry[]): Uint8Array {
  if (files.length === 1 && files[0]!.name === STYLE_FILE) return files[0]!.bytes;
  const zip: { [name: string]: Uint8Array } = {};
  for (const f of [...files].sort((a, b) => (a.name === STYLE_FILE ? -1 : b.name === STYLE_FILE ? 1 : a.name.localeCompare(b.name)))) zip[f.name] = f.bytes;
  return zipSync(zip, { level: 6 });
}

/** Why a name in a style file is not one of a style's files; null where it is. */
function badName(name: string): string | null {
  const parts = name.split('/');
  if (name.includes('\\') || name.startsWith('/') || parts.some((p) => !p || p === '.' || p === '..')) return `${name} is not a place in the style’s folder`;
  if (!KINDS.test(name)) return `${name} is not a file a style brings (its YAML, stylesheets, Typst, Word templates, fonts, pictures)`;
  return null;
}

/** A style file read back: its folder's files, style.yml first; or why it is not a style. */
export function unpackStyle(bytes: Uint8Array): { files: StyleFileEntry[] } | { problem: string } {
  if (bytes.length > MOST_BYTES) return { problem: 'It is larger than a style may be (32 MB).' };
  let files: StyleFileEntry[];
  if (isZip(bytes)) {
    let total = 0;
    let count = 0;
    let over = false;
    // Hidden files and the Mac's own (__MACOSX/, .DS_Store) left out; their sizes checked before any is unpacked.
    // A place outside the folder (`..`) is not hidden: it is refused below.
    const keep = (name: string) => !name.endsWith('/') && !name.split('/').some((p) => (p.startsWith('.') && p !== '.' && p !== '..') || p === '__MACOSX');
    let all: { [name: string]: Uint8Array };
    try {
      all = unzipSync(bytes, {
        filter: (f) => {
          if (!keep(f.name)) return false;
          total += f.originalSize;
          count++;
          if (total > MOST_BYTES || count > MOST_FILES) over = true;
          return !over;
        },
      });
    } catch {
      return { problem: 'It is not a style file: its zip could not be read.' };
    }
    if (over) return { problem: `It holds more than a style may (${MOST_FILES} files, 32 MB).` };
    files = Object.entries(all).map(([name, b]) => ({ name: name.replace(/^\.\//, ''), bytes: b }));
    // Each inflated into the size its entry claims (fflate does not grow it); counted again as they are.
    if (files.reduce((n, f) => n + f.bytes.length, 0) > MOST_BYTES) return { problem: `It holds more than a style may (${MOST_FILES} files, 32 MB).` };
    // Zipped as a folder: its files taken from inside it.
    if (!files.some((f) => f.name === STYLE_FILE)) {
      const tops = new Set(files.map((f) => f.name.split('/')[0]!));
      const top = tops.size === 1 ? [...tops][0]! : null;
      if (top && files.some((f) => f.name === `${top}/${STYLE_FILE}`)) files = files.map((f) => ({ ...f, name: f.name.slice(top.length + 1) }));
    }
  } else files = [{ name: STYLE_FILE, bytes }];
  const checked = checkStyleFiles(files);
  return 'problem' in checked ? { problem: `It is not a style file: ${checked.problem}.` } : checked;
}

/**
 * A style's folder checked, however it came (a style file, a component's folder): a style.yml that is YAML naming
 * settings, only the kinds of file a style brings, none outside it, text where text is, not too many nor too large.
 * Its files, style.yml first; or why not.
 */
export function checkStyleFiles(files: readonly StyleFileEntry[]): { files: StyleFileEntry[] } | { problem: string } {
  if (files.length > MOST_FILES || files.reduce((n, f) => n + f.bytes.length, 0) > MOST_BYTES) return { problem: `it holds more than a style may (${MOST_FILES} files, 32 MB)` };
  const yml = files.find((f) => f.name === STYLE_FILE);
  if (!yml) return { problem: `it has no ${STYLE_FILE}` };
  for (const f of files) {
    const why = badName(f.name);
    if (why) return { problem: why };
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(yml.bytes);
  } catch {
    return { problem: `its ${STYLE_FILE} is not text` };
  }
  const doc = parseDocument(text);
  if (doc.errors.length || !isMap(doc.contents)) return { problem: `its ${STYLE_FILE} is not YAML naming the style’s settings` };
  for (const f of files) {
    if (!isTextFile(f.name)) continue;
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(f.bytes);
    } catch {
      return { problem: `${f.name} is not text` };
    }
  }
  return { files: [yml, ...files.filter((f) => f !== yml).sort((a, b) => a.name.localeCompare(b.name))] };
}

/** The name a style file was saved by, without its extension: a style's name where its YAML gives none. */
export const nameFromFile = (file: string): string => file.replace(/^.*[\\/]/, '').replace(/\.(?:kuraa-style|ya?ml|zip)$/i, '').trim();
