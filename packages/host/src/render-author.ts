// The person exporting, named as the author in the file's own details (0457): what a PDF reader's inspector, Word's
// Properties, a browser's page info or a book reader shows as the author, not printed on the page. Only where the file
// names no author already (the document's header gave one: `author:`), and only in Kuraa's own formats; a file that
// cannot be read as its format says is left as it is, never failing the render.
//
// Done by the host on what any renderer made (pandoc here, R Markdown where code runs, another device: 0368), so each
// need not: pandoc leaves Word's dc:creator empty and EPUB's out without a header's `author:`, which would print it.
import { PDFDocument } from 'pdf-lib';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { RenderFormat } from '@kuraa-writer/run-kit';

/** The longest name put in: as long as a name of yours may be (you.ts). */
const MAX_AUTHOR = 200;

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The name as it is put in: on one line, trimmed, not too long; empty where there is none. */
export function authorName(name: string | null | undefined): string {
  // Control characters are no part of a name, and XML 1.0 cannot hold most of them.
  return (name ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_AUTHOR);
}

/**
 * The file with `author` named as its author, where it names none; else as it was (`named` false): one naming an
 * author already, a format with no place for one, or a file that could not be read as its format.
 */
export async function withAuthor(bytes: Uint8Array, format: RenderFormat, author: string): Promise<{ bytes: Uint8Array; named: boolean }> {
  const name = authorName(author);
  const as = { bytes, named: false };
  if (!name) return as;
  try {
    const next = format === 'html' ? html(bytes, name)
      : format === 'docx' ? docx(bytes, name)
        : format === 'epub' ? epub(bytes, name)
          : format === 'pdf' ? await pdf(bytes, name)
            : null;
    return next ? { bytes: next, named: true } : as;
  } catch {
    return as;
  }
}

/** HTML: a `<meta name="author">` at the top of its head. */
function html(bytes: Uint8Array, name: string): Uint8Array | null {
  const text = strFromU8(bytes);
  if (/<meta\s[^>]*name\s*=\s*["']?author\b/i.test(text)) return null;
  const head = /<head(\s[^>]*)?>/i.exec(text);
  if (!head) return null;
  const at = head.index + head[0].length;
  return strToU8(`${text.slice(0, at)}\n<meta name="author" content="${xml(name)}" />${text.slice(at)}`);
}

/** Word: the package's core properties' dc:creator (pandoc writes it empty). */
function docx(bytes: Uint8Array, name: string): Uint8Array | null {
  const files = unzipSync(bytes);
  const core = files['docProps/core.xml'];
  if (!core) return null;
  const text = strFromU8(core);
  if (!/xmlns:dc\s*=/.test(text)) return null;
  const filled = /<dc:creator\s*>\s*\S[\s\S]*?<\/dc:creator>/.test(text);
  if (filled) return null;
  const creator = `<dc:creator>${xml(name)}</dc:creator>`;
  const next = /<dc:creator\s*\/>|<dc:creator\s*>\s*<\/dc:creator>/.test(text)
    ? text.replace(/<dc:creator\s*\/>|<dc:creator\s*>\s*<\/dc:creator>/, creator)
    : text.includes('</cp:coreProperties>') ? text.replace('</cp:coreProperties>', `${creator}</cp:coreProperties>`) : null;
  if (!next) return null;
  files['docProps/core.xml'] = strToU8(next);
  return zipSync(files, { level: 6 });
}

/** EPUB: a dc:creator in its package document's metadata, the `mimetype` kept first and not compressed. */
function epub(bytes: Uint8Array, name: string): Uint8Array | null {
  const files = unzipSync(bytes);
  const container = files['META-INF/container.xml'];
  const path = container && /full-path\s*=\s*["']([^"']+)["']/.exec(strFromU8(container))?.[1];
  const opf = path ? files[path] : undefined;
  if (!path || !opf || !files.mimetype) return null;
  const text = strFromU8(opf);
  if (/<dc:creator[\s>]/.test(text)) return null;
  const creator = `<dc:creator id="kuraa-author">${xml(name)}</dc:creator>`;
  const next = /<\/dc:title>/.test(text) ? text.replace(/<\/dc:title>/, `</dc:title>\n    ${creator}`)
    : /<\/metadata>/.test(text) ? text.replace(/<\/metadata>/, `  ${creator}\n  </metadata>`) : null;
  if (!next) return null;
  files[path] = strToU8(next);
  // The mimetype first, stored as it is: what a reader looks for to know the file for a book (EPUB's OCF).
  const zipped: Zippable = { mimetype: [files.mimetype, { level: 0 }] };
  for (const [k, v] of Object.entries(files)) if (k !== 'mimetype') zipped[k] = v;
  return zipSync(zipped, { level: 6 });
}

/** PDF: its document information's Author. Nothing else of the file is changed (no producer, no dates). */
async function pdf(bytes: Uint8Array, name: string): Promise<Uint8Array | null> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (doc.getAuthor()?.trim()) return null;
  doc.setAuthor(name);
  return doc.save();
}
