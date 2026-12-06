// A reference library that is a CSL JSON file on this computer (0196, step 10): what any reference manager exports
// (Zotero's Better BibTeX kept up to date, EndNote, Mendeley, a list of one's own), cited from as a library is. The
// second reference source, after Zotero's: the proof that searching, citing and the workspace's bibliography are the
// Library's, written against a source, not against Zotero.
//
// - Its "credential" is the file's path on this computer (absolute), kept as any key is, the person's alone: a file
//   of theirs, never one in a workspace. Its one library is the file, read only: it has no notes and takes none.
// - Its items are the file's entries, each by an address the same in no other library (the file's URL, and the
//   entry's id after `#`), its citation key the entry's id. The file is read again as the library is brought up to
//   date (Settings' Update, or as it is searched once stale).
import { readFile } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineRunComponent, type CslItem, type ReferenceItem, type ReferenceLibrary, type ReferenceQuery, type ReferenceSource } from '@kuraa-writer/run-kit';

/** The most a file is read at. */
const MOST = 32 * 1024 * 1024;

/** The entries of a CSL JSON file; throws, in words, for one that is not. */
async function entriesOf(path: string): Promise<CslItem[]> {
  if (!isAbsolute(path)) throw new Error('Give the file’s whole path on this computer (from the top: /Users/… or C:\\…).');
  let text: string;
  try {
    const bytes = await readFile(path);
    if (bytes.length > MOST) throw new Error('too large');
    text = bytes.toString('utf8');
  } catch (e) {
    throw new Error(`${basename(path)} could not be read: ${(e as Error).message === 'too large' ? 'it is larger than 32 MB' : 'is it there, and yours to read?'}`, { cause: e });
  }
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    throw new Error(`${basename(path)} is not CSL JSON: it is not valid JSON.`, { cause: e });
  }
  if (!Array.isArray(v)) throw new Error(`${basename(path)} is not CSL JSON: it is not a list of entries.`);
  return (v as unknown[]).filter((e): e is CslItem => !!e && typeof e === 'object' && !Array.isArray(e) && typeof (e as CslItem).id === 'string' && !!(e as CslItem).id);
}

/** An entry's family names (or editors'), in order. */
function families(csl: CslItem): string[] {
  const names = (Array.isArray(csl.author) && csl.author.length ? csl.author : Array.isArray(csl.editor) ? csl.editor : []) as unknown[];
  return names.map((n) => String(((n ?? {}) as Record<string, unknown>).family ?? ((n ?? {}) as Record<string, unknown>).literal ?? '').trim()).filter(Boolean);
}

function year(csl: CslItem): string {
  const parts = ((csl.issued ?? {}) as Record<string, unknown>)['date-parts'];
  const first = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0][0] : undefined;
  return first !== undefined && first !== null && /^\d+$/.test(String(first)) ? String(first) : '';
}

/** What a search looks in: its key, authors, year and title, as one lowercase line. */
const haystack = (csl: CslItem) => [csl.id, ...families(csl), year(csl), String(csl.title ?? '')].join(' ').toLowerCase();

/** Every word of `text` in the entry (none: every entry). */
const matches = (csl: CslItem, text: string) => text.toLowerCase().split(/\s+/).filter(Boolean).every((w) => haystack(csl).includes(w));

/** The library the file is. */
function library(path: string): ReferenceLibrary {
  const base = pathToFileURL(path).href;
  let items: ReferenceItem[] = [];
  let updated: string | null = null;
  const itemOf = (csl: CslItem): ReferenceItem => ({ id: `${base}#${encodeURIComponent(String(csl.id))}`, citationKey: String(csl.id), csl });
  const update = async () => {
    items = (await entriesOf(path)).map(itemOf);
    updated = new Date().toISOString();
  };
  const ready = async () => {
    if (updated === null) await update();
  };
  const sorted = (list: ReferenceItem[], sort: ReferenceQuery['sort']) => {
    const by = sort === 'year' ? (i: ReferenceItem) => `${9999 - Number(year(i.csl) || 0)}`.padStart(4, '0') : sort === 'title' ? (i: ReferenceItem) => String(i.csl.title ?? '').toLowerCase() : (i: ReferenceItem) => (families(i.csl)[0] ?? '').toLowerCase();
    return [...list].sort((a, b) => by(a).localeCompare(by(b)));
  };
  return {
    update,
    updated: () => updated,
    size: () => items.length,
    async search(text, limit) {
      await ready();
      return items.filter((i) => matches(i.csl, text)).slice(0, limit);
    },
    async item(id) {
      await ready();
      return items.find((i) => i.id === id) ?? null;
    },
    async items(q) {
      await ready();
      const found = sorted(items.filter((i) => matches(i.csl, q.text ?? '')), q.sort);
      return { total: found.length, items: found.slice(q.start, q.start + q.limit) };
    },
    close() {},
  };
}

export const fileSource: ReferenceSource = {
  id: 'csl-file',
  label: 'CSL JSON file',
  description: 'A CSL JSON file on this computer: what a reference manager exports (Zotero with Better BibTeX, EndNote, Mendeley), cited from as a library is.',
  credential: {
    label: 'File',
    placeholder: '/Users/you/Documents/library.json',
    help: 'The whole path of a CSL JSON file on this computer. It is read again when you update it, and never changed.',
    async check({ secret }) {
      const path = secret.trim();
      const entries = await entriesOf(path);
      const name = basename(path);
      return { credential: path, account: { name, libraries: [{ id: 'file', name: `${name} (${entries.length} ${entries.length === 1 ? 'entry' : 'entries'})`, read: true, notes: false, write: false }] } };
    },
  },
  open: (credential) => library(credential.trim()),
};

export default defineRunComponent({ name: 'references-file', references: [fileSource] });
