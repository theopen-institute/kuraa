// The marks made on a device on what was sent to it (decision 0181, step 2):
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
//
// Placing ink (step 3): by the PDF's own text where it lies (pdf-text.ts): the
// words it is over (a circle, an underline), else the line beside it (a note in
// the margin, an arrow), each then placed as a highlight's text is; else it is
// about the page, and says what it was near. Ink the device keeps relative to
// typed text (a page added on the tablet) is about the page it is on.
import search from 'approx-string-match';
import { readWorkspaceFile, type Device, type DeviceConnection, type DeviceHighlight, type DeviceInk, type MarkedPage, type SentItem } from '@kuraa/run-kit';
import { originOf, personDevices, workspaceOrigin, type Origin } from './devices.js';
import { pdfText, placeInk, type PdfPage } from './pdf-text.js';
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
  kind: 'highlight' | 'ink';
  /** A highlight's text; ink's: the words it is over or the line beside it, or the words it was near (else null). */
  text: string | null;
  /** A highlight's colour ('' for ink, whose drawing has its own). */
  colour: string;
  /** Ink: its drawing (an SVG of the component's own making), and how it is placed. */
  svg?: string;
  placed?: 'over' | 'beside' | 'near' | 'anchored';
  /** Where it is in the document now; null where it is not found (the text changed since, or never in it), or ink is about the page. */
  passage: Passage | null;
}

/** Each item's PDF, read once (what was sent never changes), with where it came from and, when asked, its text: by device and id. */
const sentFiles = new Map<string, { origin: Promise<Origin | null>; text: () => Promise<PdfPage[] | null> }>();
/** The most items' files kept in memory at once (the oldest let go first). */
const SENT_FILES = 64;

export function sentFile(device: Device, connection: DeviceConnection, item: SentItem) {
  const key = `${device.id}\0${item.id}`;
  let f = sentFiles.get(key);
  if (!f) {
    const bytes = connection.send!.file(item).catch(() => null);
    let text: Promise<PdfPage[] | null> | null = null;
    f = { origin: bytes.then((b) => (b ? originOf(b) : null)), text: () => (text ??= bytes.then((b) => (b ? pdfText(b).catch(() => null) : null))) };
    sentFiles.set(key, f);
    if (sentFiles.size > SENT_FILES) sentFiles.delete(sentFiles.keys().next().value!);
  }
  return f;
}
/**
 * The marks on an item, by device, id and version: read once for each version (marking it makes another), and again
 * once the device says it changed, or when asked afresh.
 */
const markedPages = new Map<string, Promise<MarkedPage[]>>();
/** The most items' marks kept in memory at once (the oldest let go first). */
const MARKED_PAGES = 256;

/** The marks made on an item sent, read from the device once for each of its versions. */
export function marksOfItem(device: Device, connection: DeviceConnection, item: SentItem, fresh = false): Promise<MarkedPage[]> {
  const key = `${device.id}\0${item.id}\0${item.version}`;
  let m = fresh ? undefined : markedPages.get(key);
  if (!m) {
    m = connection.marks!.marks(item);
    markedPages.set(key, m);
    m.catch(() => markedPages.delete(key));
    if (markedPages.size > MARKED_PAGES) markedPages.delete(markedPages.keys().next().value!);
  }
  return m;
}

/** What each device has sent, listed at most this often (it lists the whole library), unless asked afresh. */
const SENT_MS = 60_000;
const listed = new Map<string, { at: number; items: Promise<SentItem[]> }>();

/**
 * While a host runs (managing its person), told when a paired device says it changed: what it has sent is listed
 * afresh when next asked, and everyone with a document open is told its marks may be others (`device-marks`), so it
 * asks again. Returns how to stop.
 */
export function watchDevices(host: Host): () => void {
  const people = personDevices((m) => host.log(m));
  const stops = [...host.devices.values()].map((device) => people.onChange(device, () => {
    listed.delete(device.id);
    for (const key of [...markedPages.keys()]) if (key.startsWith(`${device.id}\0`)) markedPages.delete(key);
    host.tellOpen({ type: 'device-marks', at: new Date().toISOString() });
  }));
  return () => {
    for (const stop of stops) stop();
  };
}

export async function sentOf(device: Device, connection: DeviceConnection, fresh: boolean): Promise<SentItem[]> {
  const have = listed.get(device.id);
  if (have && !fresh && Date.now() - have.at < SENT_MS) return have.items;
  const items = connection.send!.sent();
  listed.set(device.id, { at: Date.now(), items });
  items.catch(() => listed.delete(device.id));
  return items;
}

/** Whether what was sent was made from this document: it, or a folder compiled that holds it. */
export const madeFrom = (origin: Origin, path: string) => origin.path === path || origin.path === '/' || (origin.path.endsWith('/') && path.startsWith(origin.path));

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
        const file = sentFile(device, connection, item);
        const from = await file.origin;
        if (!from || from.workspace !== workspace || !madeFrom(from, path)) continue;
        for (const page of await marksOfItem(device, connection, item, !!o.fresh)) {
          const common = { device: { id: device.id, label: device.label }, sent: item.name, page: page.page === null ? null : page.page + 1 };
          for (const m of page.marks as (DeviceHighlight | DeviceInk)[]) {
            const id = `urn:kuraa:${device.id}:${item.id}:${m.id}`;
            if (m.kind === 'highlight') {
              const passage = placeHighlight(source, m.text);
              if (!passage && from.path !== path) continue;
              marks.push({ id, ...common, kind: 'highlight', text: m.text, colour: m.colour, passage });
              continue;
            }
            // Ink: by the PDF's text where it lies, on a page of the PDF; about the page otherwise.
            let placed: DeviceMarkView['placed'] = 'anchored';
            let text: string | null = null;
            let passage: Passage | null = null;
            const pdf = m.box && page.page !== null ? (await file.text())?.[page.page] : undefined;
            if (m.box && pdf) {
              const at = placeInk(pdf, { x0: pdf.width / 2 + m.box.x, y0: m.box.y, x1: pdf.width / 2 + m.box.x + m.box.w, y1: m.box.y + m.box.h });
              placed = at.how;
              text = at.text;
              passage = at.how !== 'near' && at.text ? placeHighlight(source, at.text) : null;
            }
            if (!passage && from.path !== path) continue;
            marks.push({ id, ...common, kind: 'ink', text, colour: '', svg: m.svg, placed, passage });
          }
        }
      }
    } catch (e) {
      problems.push(`${device.label}: ${(e as Error).message}`);
    }
  }
  return { marks, problems };
}
