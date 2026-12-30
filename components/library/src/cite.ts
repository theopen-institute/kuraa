// Citing from a reference library into a CSL JSON bibliography (0177; moved from the host's core into the Library,
// 0196 step 10): an item's entry and the key it is cited by, written so that two people citing different works merge.
import { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/host-kit';
import anyAscii from 'any-ascii';
import { isFormerLibraryChoice, slugify } from '@kuraa-writer/feature-kit/workspace';
import type { CslItem, ReferenceItem } from '@kuraa-writer/references/contract';

/** What a style can use is written; these are not (they are read by everyone in the workspace, and cite nothing). */
const LEFT_OUT = new Set(['id', 'custom', 'citation-key', 'abstract', 'note', 'annotation', 'keyword']);

/** A key Pandoc reads as one: a letter, digit or _ first, then those and internal punctuation. */
const KEY = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_:.#$%&+?<>~/-]*[\p{L}\p{N}_])?$/u;

/** An item's family names (or editors'), in order. */
function families(csl: CslItem): string[] {
  const names = (Array.isArray(csl.author) && csl.author.length ? csl.author : Array.isArray(csl.editor) ? csl.editor : []) as unknown[];
  return names.map((n) => String(((n ?? {}) as Record<string, unknown>).family ?? ((n ?? {}) as Record<string, unknown>).literal ?? '').trim()).filter(Boolean);
}

function year(csl: CslItem): string {
  const issued = (csl.issued ?? {}) as Record<string, unknown>;
  const parts = issued['date-parts'];
  const first = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0][0] : undefined;
  if (first !== undefined && first !== null && /^\d+$/.test(String(first))) return String(first);
  return /\d{4}/.exec(String(issued.raw ?? issued.literal ?? ''))?.[0] ?? '';
}

/**
 * A name as a key has it: its letters and digits, lowercase, in its own script (0946), as a file name has them. Pandoc
 * reads no mark as part of a key, so a name written with some (प्रेमचंद's vowel signs) is in Latin letters.
 */
function keyName(s: string): string {
  // slugify makes 'untitled' of nothing.
  if (!s.trim()) return '';
  const own = slugify(s);
  return /\p{M}/u.test(own) ? anyAscii(own).toLowerCase().replace(/[^a-z0-9]/g, '') : own.replace(/[^\p{L}\p{N}]/gu, '');
}

/** A key for an item, as Pandoc's writers make them: family name and year (`hall2017`), `a`, `b`… after it if taken. */
export function makeKey(csl: CslItem, taken: Set<string>): string {
  const name = keyName(families(csl)[0] ?? '') || keyName(String(csl.title ?? '').trim().split(/\s+/)[0] ?? '') || 'ref';
  const base = `${/^[0-9]/.test(name) ? `x${name}` : name}${year(csl)}`;
  if (!taken.has(base)) return base;
  for (let i = 0; ; i++) {
    let suffix = '';
    for (let n = i; ; n = Math.floor(n / 26) - 1) {
      suffix = String.fromCharCode(97 + (n % 26)) + suffix;
      if (n < 26) break;
    }
    if (!taken.has(base + suffix)) return base + suffix;
  }
}

/** The entry written for an item: its CSL, less what is left out, with its key and where it came from. */
export function citedEntry(item: ReferenceItem, source: string, key: string): CslItem {
  const out: CslItem = { id: key };
  for (const [k, v] of Object.entries(item.csl)) if (!LEFT_OUT.has(k) && v !== undefined && v !== null && v !== '') out[k] = v;
  out.custom = { [source]: item.id };
  return out;
}

/** The entries of a CSL JSON bibliography's text (none for no file); throws, in words, for one that is not. */
export function readEntries(text: string | null, file: string): CslItem[] {
  if (text === null || !text.trim()) return [];
  // What the workspace's bibliography's path held before it was one: none yet, replaced as it is written.
  if (file === WORKSPACE_BIBLIOGRAPHY && isFormerLibraryChoice(text)) return [];
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error(`${file} is not valid JSON, so nothing can be added to it.`);
  }
  if (!Array.isArray(v) || v.some((e) => !e || typeof e !== 'object' || Array.isArray(e))) throw new Error(`${file} is not a CSL JSON bibliography (a list of entries).`);
  return v as CslItem[];
}

/** Entries written sorted by key, one field to a line, so two people citing different works merge. */
export const entriesText = (entries: CslItem[]) => `${JSON.stringify([...entries].sort((a, b) => String(a.id).localeCompare(String(b.id))), null, 2)}\n`;

/** The ids of what a bibliography holds from a source (each entry's `custom.<source>`). */
export function citedFrom(entries: CslItem[], source: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of entries) {
    const from = (e.custom as Record<string, unknown> | undefined)?.[source];
    if (typeof from === 'string' && typeof e.id === 'string') out.set(from, e.id);
  }
  return out;
}

/**
 * The bibliography with an item in it: the key it has there if it is already cited (the entry left as it is: a key
 * once written never changes), else a new entry under the item's own citation key where that is free and one Pandoc
 * reads, else a key made from it.
 */
export function withItem(entries: CslItem[], item: ReferenceItem, source: string): { entries: CslItem[]; key: string; added: boolean } {
  const already = citedFrom(entries, source).get(item.id);
  if (already) return { entries, key: already, added: false };
  const taken = new Set(entries.map((e) => String(e.id)));
  const own = item.citationKey && KEY.test(item.citationKey) && !taken.has(item.citationKey) ? item.citationKey : null;
  const key = own ?? makeKey(item.csl, taken);
  return { entries: [...entries, citedEntry(item, source, key)], key, added: true };
}

/** What a picker shows of an item: its own key, authors, year and title. */
export function summary(item: ReferenceItem): { id: string; key: string | null; authors: string[]; year: string; title: string } {
  return { id: item.id, key: item.citationKey, authors: families(item.csl), year: year(item.csl), title: String(item.csl.title ?? '') };
}
