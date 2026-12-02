// The marks made on a device on what was sent to it (decision 0181, step 2; the Devices feature's since 0196 step 10,
// the core's before): read from the device, placed in the document, never written anywhere. A device's data stays
// with the device: what is shown is the person's own layer over the document, worked out here each time it is asked
// for, and kept only in this process's memory. A mark reaches the workspace only when the person keeps it (the
// annotations feature then writes it as their own annotation).
//
// Placing a highlight: the device has the text as it was rendered (curly quotes, ligatures, a word broken over a line,
// no Markdown), the document its source. So both are read as a reader sees them (the kernel's `readable`: the source
// with its markup left out, each character with where it is in the source), the highlight is looked for in that,
// exactly or, failing that, approximately (approx-string-match, as Hypothesis finds passages), and what it matched is
// taken back to the source: a passage as the annotations format names one (0082: the quote, 32 characters either
// side, and where it starts and ends).
//
// Placing ink (step 3): by the PDF's own text where it lies (the core's `devices` service reads it): the words it is
// over (a circle, an underline), else the line beside it (a note in the margin, an arrow), each then placed as a
// highlight's text is; else it is about the page, and says what it was near. Ink the device keeps relative to typed
// text (a page added on the tablet) is about the page it is on.
import search from 'approx-string-match';
import { readable, readableQuote } from '@kuraa/kernel';
import type { DeviceConnection, DeviceHighlight, DeviceInk, DevicesService, MarkedPage, PdfOrigin, PdfPage, SentItem } from '@kuraa/run-kit';

/** A passage of the source, as an annotation names it (TextQuoteSelector and TextPositionSelector, in code points). */
export interface Passage { exact: string; prefix: string; suffix: string; start: number; end: number }

/** Characters a quote takes on either side (0082). */
const CONTEXT = 32;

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

/** The most items' files kept in memory at once (the oldest let go first). */
const SENT_FILES = 64;
/** The most items' marks kept in memory at once (the oldest let go first). */
const MARKED_PAGES = 256;
/** What each device has sent, listed at most this often (it lists the whole library), unless asked afresh. */
const SENT_MS = 60_000;

/** Whether what was sent was made from this document: it, or a folder compiled that holds it. */
export const madeFrom = (origin: PdfOrigin, path: string) => origin.path === path || origin.path === '/' || (origin.path.endsWith('/') && path.startsWith(origin.path));

/**
 * What the devices have sent and the marks made on it, read from them and kept in this process's memory: each item's
 * PDF once (what was sent never changes), with where it came from and, when asked, its text; its marks once for each
 * of its versions (marking it makes another), and again once the device says it changed, or when asked afresh.
 */
export class SentMarks {
  private readonly files = new Map<string, { origin: Promise<PdfOrigin | null>; text: () => Promise<PdfPage[] | null> }>();
  private readonly pages = new Map<string, Promise<MarkedPage[]>>();
  private readonly listed = new Map<string, { at: number; items: Promise<SentItem[]> }>();

  constructor(private readonly devices: () => DevicesService | null) {}

  /** What was kept of a device let go: it said it changed. */
  changed(device: string): void {
    this.listed.delete(device);
    for (const key of [...this.pages.keys()]) if (key.startsWith(`${device}\0`)) this.pages.delete(key);
  }

  file(device: string, connection: DeviceConnection, item: SentItem) {
    const key = `${device}\0${item.id}`;
    let f = this.files.get(key);
    if (!f) {
      const svc = this.devices();
      const bytes = connection.send!.file(item).catch(() => null);
      let text: Promise<PdfPage[] | null> | null = null;
      f = {
        origin: bytes.then((b) => (b && svc ? svc.origin(b) : null)),
        text: () => (text ??= bytes.then((b) => (b && svc ? svc.pdfText(b).catch(() => null) : null))),
      };
      this.files.set(key, f);
      if (this.files.size > SENT_FILES) this.files.delete(this.files.keys().next().value!);
    }
    return f;
  }

  /** The marks made on an item sent, read from the device once for each of its versions. */
  marksOf(device: string, connection: DeviceConnection, item: SentItem, fresh = false): Promise<MarkedPage[]> {
    const key = `${device}\0${item.id}\0${item.version}`;
    let m = fresh ? undefined : this.pages.get(key);
    if (!m) {
      m = connection.marks!.marks(item);
      this.pages.set(key, m);
      m.catch(() => this.pages.delete(key));
      if (this.pages.size > MARKED_PAGES) this.pages.delete(this.pages.keys().next().value!);
    }
    return m;
  }

  sent(device: string, connection: DeviceConnection, fresh: boolean): Promise<SentItem[]> {
    const have = this.listed.get(device);
    if (have && !fresh && Date.now() - have.at < SENT_MS) return have.items;
    const items = connection.send!.sent();
    this.listed.set(device, { at: Date.now(), items });
    items.catch(() => this.listed.delete(device));
    return items;
  }

  /**
   * The marks made on what was sent of a document (its `source` as it is now) from this workspace, on every device
   * paired that gives them, each placed in the source. Those of a folder compiled are only those found in this
   * document. `problems`: a device that could not be read, in words.
   */
  async marksFor(path: string, source: string, o: { fresh?: boolean } = {}): Promise<{ marks: DeviceMarkView[]; problems: string[] }> {
    const marks: DeviceMarkView[] = [];
    const problems: string[] = [];
    const svc = this.devices();
    const workspace = svc ? await svc.workspace() : null;
    if (!svc || !workspace) return { marks, problems };
    for (const device of svc.devices()) {
      if (!(await svc.paired(device.id))) continue;
      const connection = await svc.connection(device.id);
      if (!connection?.send || !connection.marks) continue;
      try {
        for (const item of await this.sent(device.id, connection, !!o.fresh)) {
          const file = this.file(device.id, connection, item);
          const from = await file.origin;
          if (!from || from.workspace !== workspace || !madeFrom(from, path)) continue;
          for (const page of await this.marksOf(device.id, connection, item, !!o.fresh)) {
            const common = { device, sent: item.name, page: page.page === null ? null : page.page + 1 };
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
                const at = svc.placeInk(pdf, { x0: pdf.width / 2 + m.box.x, y0: m.box.y, x1: pdf.width / 2 + m.box.x + m.box.w, y1: m.box.y + m.box.h });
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
}
