// The person exporting, named as the author in the details of what R made (0458; the host's until 1000 M5): a PDF's
// document information, Word's properties, a page's `<meta name="author">`, an EPUB's creator, printed nowhere on it.
// Only where the file names none already (the document's header gave one: `author:`), and a file that cannot be read as
// its format says is left as it is, never failing the render. Put in after the render's process has ended, as rmarkdown's
// output formats differ in what pandoc arguments they take and pandoc leaves Word's empty and an EPUB's out;
// render-pandoc does its own in its tree. A Word file's comments' threads are put in here too, as pandoc writes none
// (run-kit's writeWordThreads).
//
// The render ran the document's code, which may have left anything at the output's path: only a plain file is read,
// through no link, and what is made of it is written beside it in scratch as a new file, never over it.
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { writeWordThreads, type RenderFormat, type WordThread } from '@kuraa-writer/run-kit';

/** The largest file read, and the most a Word file's parts may unpack to: as large as a render the host keeps. */
const MOST = 256 * 1024 * 1024;

/** What is put into a file R made: the name it gives as its author, where it names none; its comments' threads, in Word. */
export interface Finish {
  author?: string;
  threads?: readonly WordThread[];
}

/**
 * The output (relative to `scratch`) with what is put into it: the new file's path, relative to scratch; or the
 * output's own, where there is nothing to put in or it is not to be read.
 */
export async function finishedOutput(scratch: string, output: string, format: RenderFormat, o: Finish): Promise<string> {
  if (!o.author && !o.threads?.length) return output;
  try {
    const file = join(scratch, output);
    if (!(await lstat(dirname(file))).isDirectory() || !(await lstat(file)).isFile()) return output;
    const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    let bytes: Uint8Array;
    try {
      const st = await handle.stat();
      if (!st.isFile() || st.size > MOST) return output;
      bytes = new Uint8Array(await handle.readFile());
    } finally {
      await handle.close();
    }
    const finished = format === 'docx' ? docx(bytes, o) : o.author ? await withAuthor(bytes, format, o.author) : null;
    if (!finished) return output;
    const to = `finished-${randomUUID()}.${format}`;
    await writeFile(join(scratch, to), finished, { flag: 'wx' });
    return to;
  } catch {
    return output;
  }
}

/** The file with `name` as its author; null where it names one already, or has no place for one. */
async function withAuthor(bytes: Uint8Array, format: RenderFormat, name: string): Promise<Uint8Array | null> {
  return format === 'html' ? html(bytes, name)
    : format === 'epub' ? epub(bytes, name)
      : format === 'pdf' ? pdf(bytes, name)
        : null;
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML: a `<meta name="author">` at the top of its head. */
function html(bytes: Uint8Array, name: string): Uint8Array | null {
  const text = strFromU8(bytes);
  if (/<meta\s[^>]*name\s*=\s*["']?author\b/i.test(text)) return null;
  const head = /<head(\s[^>]*)?>/i.exec(text);
  if (!head) return null;
  const at = head.index + head[0].length;
  return strToU8(`${text.slice(0, at)}\n<meta name="author" content="${xml(name)}" />${text.slice(at)}`);
}

/** Word: its author named, and its comments' threads; null where neither is to be put in. */
function docx(bytes: Uint8Array, o: Finish): Uint8Array | null {
  let unpacked = 0;
  const files = unzipSync(bytes, { filter: (f) => {
    unpacked += f.originalSize;
    if (unpacked > MOST) throw new Error('Its parts unpack to too much.');
    return true;
  } });
  const core = o.author ? withCreator(files['docProps/core.xml'], o.author) : null;
  if (core) files['docProps/core.xml'] = core;
  const threaded = writeWordThreads(files, o.threads ?? []);
  return core || threaded ? zipSync(files, { level: 6 }) : null;
}

/** A Word package's core properties with `name` as their dc:creator (pandoc writes it empty); null where they name one. */
function withCreator(core: Uint8Array | undefined, name: string): Uint8Array<ArrayBuffer> | null {
  if (!core) return null;
  const text = strFromU8(core);
  if (!/xmlns:dc\s*=/.test(text)) return null;
  if (/<dc:creator\s*>\s*[^<\s]/.test(text)) return null;
  const creator = `<dc:creator>${xml(name)}</dc:creator>`;
  const next = /<dc:creator\s*\/>|<dc:creator\s*>\s*<\/dc:creator>/.test(text)
    ? text.replace(/<dc:creator\s*\/>|<dc:creator\s*>\s*<\/dc:creator>/, () => creator)
    : text.includes('</cp:coreProperties>') ? text.replace('</cp:coreProperties>', () => `${creator}</cp:coreProperties>`) : null;
  return next ? strToU8(next) : null;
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
  if (!text.includes('</metadata>')) return null;
  files[path] = strToU8(text.replace('</metadata>', () => `  ${creator}\n  </metadata>`));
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
