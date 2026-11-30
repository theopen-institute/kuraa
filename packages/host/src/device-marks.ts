// The marks made on a device on what was sent to it (decision 0178, step 2):
// read from the device, placed in the document, never written anywhere. A
// device's data stays with the device: what is shown is the person's own layer
// over the document, worked out here each time it is asked for, and kept only in
// this process's memory. A mark reaches the workspace only when the person keeps
// it (the annotations feature then writes it as their own annotation).
//
// Placing a highlight: the device has the text as it was rendered (curly quotes,
// ligatures, a word broken over a line, no Markdown), the document its source. So
// both are read as a reader sees them (`readable`: the source with its markup
// left out, each character with where it is in the source), the highlight is
// looked for in that, exactly or, failing that, approximately (approx-string-
// match, as Hypothesis finds passages), and what it matched is taken back to the
// source: a passage as the annotations format names one (0082: the quote, 32
// characters either side, and where it starts and ends).
import search from 'approx-string-match';
import { readWorkspaceFile, type Device, type DeviceConnection, type DeviceHighlight, type SentItem } from '@kuraa/run-kit';
import { originOf, personDevices, workspaceOrigin, type Origin } from './devices.js';
import type { Host } from './host.js';

/** A passage of the source, as an annotation names it (TextQuoteSelector and TextPositionSelector, in code points). */
export interface Passage { exact: string; prefix: string; suffix: string; start: number; end: number }

/** Characters a quote takes on either side (0082). */
const CONTEXT = 32;

/** One character as a reader sees it: curly quotes straight, dashes one dash, ligatures and the like taken apart. */
function plain(ch: string): string {
  if (/[‘’‚‛′]/.test(ch)) return "'";
  if (/[“”„‟″]/.test(ch)) return '"';
  if (/[‐‑‒–—―−]/.test(ch)) return '-';
  if (/\s/.test(ch)) return ' ';
  return ch.normalize('NFKC');
}

/**
 * Text as a reader sees it, with where each of its characters is in what it was read from: whitespace one space,
 * typography plain. For a Markdown source, its markup is left out: the header, emphasis and code marks, heading,
 * quote and list marks at the start of a line, footnote marks, a link's address, escapes.
 */
export function readable(source: string, markdown = true): { text: string; at: number[] } {
  let text = '';
  const at: number[] = [];
  const push = (s: string, i: number) => {
    for (const c of s) {
      if (c === ' ' && (text === '' || text.endsWith(' '))) continue;
      text += c;
      // One for each UTF-16 unit, as the text is searched by them.
      for (let k = 0; k < c.length; k++) at.push(i);
    }
  };
  let i = 0;
  // A header (YAML, at the very top): not part of what is read.
  if (markdown) {
    const header = /^---\r?\n[\s\S]*?\r?\n(---|\.\.\.)\r?\n/.exec(source);
    if (header) i = header[0].length;
  }
  let lineStart = true;
  while (i < source.length) {
    const rest = source.slice(i);
    if (markdown) {
      if (lineStart) {
        const lead = /^[ \t]*(#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d+[.)][ \t]+|\[\^[^\]\s]+\]:[ \t]*)/.exec(rest);
        if (lead) {
          i += lead[0].length;
          lineStart = false;
          continue;
        }
      }
      const note = /^\[\^[^\]\s]+\]/.exec(rest);
      if (note) {
        i += note[0].length;
        continue;
      }
      const link = /^\]\([^)\s]*(?:\s+"[^"]*")?\)/.exec(rest);
      if (link) {
        i += link[0].length;
        continue;
      }
      const ch = source[i]!;
      if (ch === '\\' && i + 1 < source.length && /[\\`*_{}[\]()#+\-.!>~"'|]/.test(source[i + 1]!)) {
        push(plain(source[i + 1]!), i + 1);
        i += 2;
        continue;
      }
      if (ch === '*' || ch === '_' || ch === '`' || ch === '[' || (ch === '!' && source[i + 1] === '[')) {
        i++;
        continue;
      }
      if (rest.startsWith('---') || rest.startsWith('--')) {
        const n = rest.startsWith('---') ? 3 : 2;
        push('-', i);
        i += n;
        continue;
      }
    }
    const ch = String.fromCodePoint(source.codePointAt(i)!);
    push(plain(ch), i);
    lineStart = ch === '\n';
    i += ch.length;
  }
  return { text, at };
}

/** A highlight's text as a reader sees it: as `readable`, with a word broken over a line by a hyphen joined again. */
export function readableQuote(text: string): string {
  return readable(text, false).text.replace(/(\p{L})- (\p{Ll})/gu, '$1$2').trim();
}

const codePoints = (s: string) => [...s].length;

/** Emphasis and code marks, balanced at a passage's ends. */
const MARKS = '*_`';

/**
 * A source passage widened over the emphasis or code marks just outside it that close or open what it holds an odd
 * number of runs of (`only *overwhelmed` → `only *overwhelmed*`), so it is not half of a mark.
 */
function balanced(source: string, from: number, to: number): [number, number] {
  for (const c of MARKS) {
    const runs = (s: string) => (s.match(new RegExp(`\\${c}+`, 'g')) ?? []).length;
    if (runs(source.slice(from, to)) % 2 === 0) continue;
    let after = to;
    while (source[after] === c) after++;
    if (after > to) {
      to = after;
      continue;
    }
    let before = from;
    while (before > 0 && source[before - 1] === c) before--;
    from = before;
  }
  return [from, to];
}

/**
 * Where a highlight is in a source: exactly, else approximately (at most one character in eight wrong, for a quote
 * of 12 characters or more), the best match nearest the start of the source; null where it is not there.
 */
export function placeHighlight(source: string, highlight: string): Passage | null {
  const quote = readableQuote(highlight);
  if (!quote) return null;
  const { text, at } = readable(source);
  let s = text.indexOf(quote);
  let e = s + quote.length;
  if (s < 0) {
    if (quote.length < 12) return null;
    const found = search(text, quote, Math.floor(quote.length / 8));
    if (!found.length) return null;
    const best = found.reduce((a, b) => (b.errors < a.errors || (b.errors === a.errors && b.start < a.start) ? b : a));
    s = best.start;
    e = best.end;
  }
  // A passage never starts or ends on a space.
  while (s < e && text[s] === ' ') s++;
  while (e > s && text[e - 1] === ' ') e--;
  if (s >= e) return null;
  const last = at[e - 1]!;
  const [from, to] = balanced(source, at[s]!, last + String.fromCodePoint(source.codePointAt(last)!).length);
  return {
    exact: source.slice(from, to),
    prefix: source.slice(Math.max(0, from - CONTEXT), from),
    suffix: source.slice(to, to + CONTEXT),
    start: codePoints(source.slice(0, from)),
    end: codePoints(source.slice(0, to)),
  };
}

// ---------------------------------------------------------------------------
// The marks on a document, from every device paired that gives them

export interface DeviceMarkView {
  /** The mark's id, the same on every computer: `urn:kuraa:<device>:<item>:<mark>`. */
  id: string;
  device: { id: string; label: string };
  /** What it was made on: the item's name on the device, and the PDF's page (from 1; null for a page added there). */
  sent: string;
  page: number | null;
  kind: 'highlight';
  text: string;
  colour: string;
  /** Where it is in the document now; null where it is not found (the text changed since, or never in it). */
  passage: Passage | null;
}

/** Each item's origin, read once (what an item sent says of where it came from never changes): by device and id. */
const origins = new Map<string, Promise<Origin | null>>();
/** What each device has sent, listed at most this often (it lists the whole library), unless asked afresh. */
const SENT_MS = 60_000;
const listed = new Map<string, { at: number; items: Promise<SentItem[]> }>();

async function sentOf(device: Device, connection: DeviceConnection, fresh: boolean): Promise<SentItem[]> {
  const have = listed.get(device.id);
  if (have && !fresh && Date.now() - have.at < SENT_MS) return have.items;
  const items = connection.send!.sent();
  listed.set(device.id, { at: Date.now(), items });
  items.catch(() => listed.delete(device.id));
  return items;
}

/** Whether what was sent was made from this document: it, or a folder compiled that holds it. */
const madeFrom = (origin: Origin, path: string) => origin.path === path || origin.path === '/' || (origin.path.endsWith('/') && path.startsWith(origin.path));

/**
 * The marks made on what was sent of a document from this workspace, on every device paired that gives them, each
 * placed in the document's text as it is now. Those of a folder compiled are only those found in this document.
 * `problems`: a device that could not be read, in words.
 */
export async function marksFor(host: Host, path: string, o: { fresh?: boolean } = {}): Promise<{ marks: DeviceMarkView[]; problems: string[] }> {
  const marks: DeviceMarkView[] = [];
  const problems: string[] = [];
  const workspace = await workspaceOrigin(host);
  if (!workspace) return { marks, problems };
  let source: string;
  try {
    source = (await readWorkspaceFile(host.dir, path)).toString('utf8');
  } catch {
    return { marks, problems };
  }
  const people = personDevices((m) => host.log(m));
  for (const device of host.devices.values()) {
    if (!(await people.paired(device.id))) continue;
    const connection = await people.connection(device);
    if (!connection?.send || !connection.marks) continue;
    try {
      for (const item of await sentOf(device, connection, !!o.fresh)) {
        const key = `${device.id}\0${item.id}`;
        let origin = origins.get(key);
        if (!origin) {
          origin = connection.send.file(item).then(originOf, () => null);
          origins.set(key, origin);
        }
        const from = await origin;
        if (!from || from.workspace !== workspace || !madeFrom(from, path)) continue;
        for (const page of await connection.marks.marks(item)) {
          for (const m of page.marks as DeviceHighlight[]) {
            const passage = placeHighlight(source, m.text);
            if (!passage && from.path !== path) continue;
            marks.push({ id: `urn:kuraa:${device.id}:${item.id}:${m.id}`, device: { id: device.id, label: device.label }, sent: item.name, page: page.page === null ? null : page.page + 1, kind: 'highlight', text: m.text, colour: m.colour, passage });
          }
        }
      }
    } catch (e) {
      problems.push(`${device.label}: ${(e as Error).message}`);
    }
  }
  return { marks, problems };
}
