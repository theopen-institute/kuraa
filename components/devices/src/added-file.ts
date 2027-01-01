// A file of the computer dropped on a device's folder in the Devices view (0720): what it is, told by its bytes and never
// by its name alone, and what it is called there. A tablet takes PDFs and EPUBs; anything else is refused before it
// is sent, in words.

import { routeError } from '@kuraa-writer/feature-kit';

/** The longest name a document is given on a device. */
export const MOST_NAME = 200;

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // PK\3\4
const EPUB_MIME = 'mimetypeapplication/epub+zip';

const startsAt = (bytes: Uint8Array, at: number, want: readonly number[]) => want.every((b, i) => bytes[at + i] === b);

/**
 * A PDF (its `%PDF-` within its first kilobyte, as readers take it) or an EPUB (a zip whose first file says it is one,
 * as the format asks, or a zip named `.epub`); null for anything else.
 */
export function fileFormat(bytes: Uint8Array, name: string): 'pdf' | 'epub' | null {
  const head = Math.min(bytes.length - PDF.length, 1024);
  for (let i = 0; i <= head; i++) if (bytes[i] === 0x25 && startsAt(bytes, i, PDF)) return 'pdf';
  if (startsAt(bytes, 0, ZIP)) {
    const said = new TextDecoder('latin1').decode(bytes.subarray(30, 30 + EPUB_MIME.length));
    if (said === EPUB_MIME || /\.epub$/i.test(name.trim())) return 'epub';
  }
  return null;
}

/** Its name on the device: the file's, without its folders or its extension (as the tablet shows a document), at most so long. */
export function addedName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop()!.trim();
  const named = base.replace(/\.(pdf|epub)$/i, '').trim() || base;
  return [...named].slice(0, MOST_NAME).join('').trim() || 'Untitled';
}

/** How long a file half sent is kept for its next part. */
const IDLE_MS = 5 * 60_000;

/**
 * A large file put together from its parts (1157), held here until the last has come. One at a time, as the Devices view
 * sends them: another begun lets go of the one before, and one whose parts stop coming is let go of.
 */
export class FileParts {
  private now: { upload: string; bytes: Uint8Array; got: number; idle: ReturnType<typeof setTimeout> } | null = null;

  /** A part taken: the whole file with its last, null before. Refused where it is not the part that comes next. */
  take(upload: string, start: number, size: number, part: Uint8Array): Uint8Array | null {
    if (start === 0) {
      this.letGo();
      this.now = { upload, bytes: new Uint8Array(size), got: 0, idle: setTimeout(() => this.letGo(), IDLE_MS) };
    }
    const f = this.now;
    if (!f || f.upload !== upload || f.got !== start || f.bytes.length !== size || start + part.length > size || !part.length) throw routeError('conflict', 'The file did not arrive whole. Add it again.');
    f.bytes.set(part, start);
    f.got += part.length;
    clearTimeout(f.idle);
    if (f.got === size) {
      this.now = null;
      return f.bytes;
    }
    f.idle = setTimeout(() => this.letGo(), IDLE_MS);
    return null;
  }

  letGo(): void {
    if (this.now) clearTimeout(this.now.idle);
    this.now = null;
  }
}
