// What each document's header was read as, kept between starts (1157): reading its YAML was most of what the file list,
// the links, the details and the workspace's index cost as a host starts (0983), on a phone above all. Kept in the
// workspace's state (`cache/headers.json`), for this version of Kuraa alone: another may read a header otherwise, and
// then each is read anew. As the host starts, each is given back to its format (`DocumentHeader.recall`), which answers
// with it when asked for that very text; a header changed meanwhile is another text, read as ever.
import { readFile } from 'node:fs/promises';
import type { DocumentType } from '@kuraa-writer/kernel';
import { writeAtomic } from './base/files.js';

interface Kept {
  version: string | null;
  /** By path: the header as written, and its fields. */
  headers: Record<string, { text: string; fields: Record<string, unknown> }>;
}

/** What JSON has no way to say (YAML's `.nan`, `.inf`): such a header is read anew. */
const NOT_JSON = /\.(?:nan|inf)\b/i;

export class HeaderReadings {
  private headers = new Map<string, { text: string; fields: Record<string, unknown> }>();
  private changed = false;
  private file: string | null = null;

  constructor(private readonly o: { version: () => string | null; typeFor: (path: string) => DocumentType | undefined; log: (m: string) => void }) {}

  /** What was kept given back to the formats: before anything reads a document. */
  async load(file: string): Promise<void> {
    this.file = file;
    let kept: Kept;
    try {
      kept = JSON.parse(await readFile(file, 'utf8')) as Kept;
      // eslint-disable-next-line kuraa/read-not-absent -- made again from the documents
    } catch {
      return;
    }
    if (!kept || kept.version !== this.o.version() || typeof kept.headers !== 'object') return;
    for (const [path, h] of Object.entries(kept.headers)) {
      this.o.typeFor(path)?.header?.recall?.(h.text, h.fields);
      this.headers.set(path, h);
    }
  }

  /** A document's text, as the file list read it: its header's reading kept. */
  note(path: string, text: string, type: DocumentType): void {
    const header = type.header;
    if (!this.file || !header?.recall) return;
    const body = header.body(text);
    const head = text.slice(0, text.length - body.length);
    if (this.headers.get(path)?.text === head) return;
    const fields = head && !NOT_JSON.test(head) ? header.read(head) : null;
    if (fields) this.headers.set(path, { text: head, fields });
    else if (!this.headers.delete(path)) return;
    this.changed = true;
  }

  /** Written where any changed, those of files no longer there let go of: once the files are listed, and as the workspace closes. */
  async write(listed?: ReadonlySet<string>): Promise<void> {
    if (listed) for (const path of this.headers.keys()) if (!listed.has(path)) this.changed = this.headers.delete(path) || this.changed;
    if (!this.changed || !this.file) return;
    this.changed = false;
    const kept: Kept = { version: this.o.version(), headers: Object.fromEntries(this.headers) };
    await writeAtomic(this.file, JSON.stringify(kept)).catch((e: Error) => this.o.log(`what the documents’ headers were read as was not kept: ${e.message}`));
  }
}
