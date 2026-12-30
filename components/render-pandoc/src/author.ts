// The person exporting, named as the author in a file's own details (0458; the host's until 1000 M5): what a PDF
// reader's inspector, Word's Properties, a browser's page info or a book reader shows as the author, printed nowhere on
// it. Only where the document names none: pandoc puts a header's `author:` in the file, and prints it under the title,
// which is why the name is not given to it as that. An HTML page's is pandoc's own variable (`author-meta`: render.ts);
// pandoc leaves Word's `dc:creator` empty and an EPUB's out, so theirs are put into what it made; a PDF's is Typst's.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Whether a document's header (pandoc's `meta`) names an author: words in its `author`, or in `author-meta`. */
export function namesAuthor(meta: Record<string, unknown>): boolean {
  const words = (v: unknown): boolean => {
    if (Array.isArray(v)) return v.some(words);
    if (!v || typeof v !== 'object') return false;
    const n = v as { t?: string; c?: unknown };
    if ((n.t === 'Str' || n.t === 'MetaString') && typeof n.c === 'string') return !!n.c.trim();
    return Object.values(v).some(words);
  };
  return words(meta.author) || words(meta['author-meta']);
}

/** A Word file's core properties with `name` as their dc:creator (pandoc writes it empty); null where they name one, or have no place for it. */
export function wordAuthor(core: string, name: string): string | null {
  if (!/xmlns:dc\s*=/.test(core) || /<dc:creator\s*>\s*[^<\s]/.test(core)) return null;
  const creator = `<dc:creator>${xml(name)}</dc:creator>`;
  const empty = /<dc:creator\s*\/>|<dc:creator\s*>\s*<\/dc:creator>/;
  if (empty.test(core)) return core.replace(empty, () => creator);
  return core.includes('</cp:coreProperties>') ? core.replace('</cp:coreProperties>', () => `${creator}</cp:coreProperties>`) : null;
}

/** An EPUB's files as one: the mimetype first, stored as it is, what a reader looks for to know the file for a book (EPUB's OCF). */
export function zipEpub(files: Record<string, Uint8Array>): Uint8Array {
  const zipped: Zippable = files.mimetype ? { mimetype: [files.mimetype, { level: 0 }] } : {};
  for (const [k, v] of Object.entries(files)) if (k !== 'mimetype') zipped[k] = v;
  return zipSync(zipped, { level: 6 });
}

/** An EPUB with `name` as a dc:creator of its package document; null where it names one, or it could not be read. */
export function epubAuthor(bytes: Uint8Array, name: string): Uint8Array | null {
  try {
    const files = unzipSync(bytes);
    const container = files['META-INF/container.xml'];
    const path = container && /full-path\s*=\s*["']([^"']+)["']/.exec(strFromU8(container))?.[1];
    const opf = path ? files[path] : undefined;
    if (!path || !opf || !files.mimetype) return null;
    const text = strFromU8(opf);
    if (/<dc:creator[\s>]/.test(text) || !text.includes('</metadata>')) return null;
    files[path] = strToU8(text.replace('</metadata>', () => `  <dc:creator id="kuraa-author">${xml(name)}</dc:creator>\n  </metadata>`));
    return zipEpub(files);
  } catch {
    return null;
  }
}

/** Typst that names `name` as the document's author, for its PDF's document information. */
export const typstAuthor = (name: string): string => `#set document(author: "${name.replace(/[\\"]/g, '\\$&')}")\n`;
