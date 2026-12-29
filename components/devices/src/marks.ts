// The marks made on a device on what was sent to it (decision 0181, step 2; the Devices feature's since 0196 step 10,
// the core's before): read from the device, placed in the document, never written anywhere. A device's data stays
// with the device: what is shown is the person's own layer over the document, worked out here each time it is asked
// for, and kept only in this process's memory. A mark reaches the workspace only when the person keeps it (the
// annotations feature then writes it as their own annotation).
//
// Placing a highlight: the device has the text as it was rendered (curly quotes, ligatures, a word broken over a line,
// no Markdown), the document its source. So both are read as a reader sees them (the kernel's `readableOf`: the source
// read by its type, with its markup left out, each character with where it is in the source), the highlight is looked for in that,
// exactly or, failing that, approximately (the kernel's `findQuote`), and what it matched is
// taken back to the source: a passage as the annotations format names one (0082: the quote, 32 characters either
// side, and where it starts and ends).
//
// Placing ink (step 3): the device's component says what text it is about, by the PDF's own text where it lies
// (0242: `DeviceInk.about`): the words it is over (a circle, an underline), else the line beside it (a note in the
// margin, an arrow), each then placed here as a highlight's text is; else it is about the page, and says what it was
// near. Ink the device keeps relative to typed text (a page added on the tablet) is about the page it is on.
import type { DocumentType } from '@kuraa-writer/feature-kit';
import { findQuote, readable, readableOf, readableQuote } from '@kuraa-writer/feature-kit/workspace';
import type { DeviceConnection, DeviceConnections, DeviceHighlight, DeviceInk, MarkedPage, PdfOrigin, SentItem } from './contract.js';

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
export function placeHighlight(source: string, highlight: string, read: { text: string; at: number[] } = readable(source)): Passage | null {
  const quote = readableQuote(highlight);
  if (!quote) return null;
  const { text, at } = read;
  const found = findQuote(text, quote);
  if (!found) return null;
  let { start: s, end: e } = found;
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

/** The most items' marks kept in memory at once (the oldest let go first). */
const MARKED_PAGES = 256;
/** What each device has sent, listed at most this often (it lists the whole library), unless asked afresh. */
const SENT_MS = 60_000;

/** How long a document's marks wait for the devices, all of them together (1082): what they read goes on past it, and the page is told once it is here. */
const WAIT_MS = 5_000;

/** An item sent of a document, and the marks on it. */
interface Marked {
  item: SentItem;
  pages: MarkedPage[];
}

/** Whether what was sent was made from this document: it, or a folder compiled that holds it. */
export const madeFrom = (origin: PdfOrigin, path: string) => origin.path === path || origin.path === '/' || (origin.path.endsWith('/') && path.startsWith(origin.path));

/**
 * What the devices have sent and the marks made on it, read from them and kept in this process's memory: what each
 * has sent, with where each came from (as the device reads it from the file: `SentItem.origin`); each item's marks
 * once for each of its versions (marking it makes another), and again once the device says it changed, or when asked
 * afresh. A device that does not answer in time, or fails, is said, with what was last read of it given meanwhile
 * (1082); `late` is told of one whose marks came after all.
 */
export class SentMarks {
  private readonly pages = new Map<string, Promise<MarkedPage[]>>();
  /** What each has sent, and until when that stands (while it is being listed, until it is). */
  private readonly listed = new Map<string, { until: number; items: Promise<SentItem[]> }>();
  /** What was last read for a document on a device, by both. */
  private readonly last = new Map<string, Marked[]>();

  constructor(
    private readonly devices: () => DeviceConnections | null,
    private readonly workspace: () => Promise<string | null>,
    private readonly typeOf: (path: string) => DocumentType | undefined = () => undefined,
    private readonly late: (device: string) => void = () => undefined,
  ) {}

  /** What was kept of a device let go: it said it changed. */
  changed(device: string): void {
    this.listed.delete(device);
    for (const key of [...this.pages.keys()]) if (key.startsWith(`${device}\0`)) this.pages.delete(key);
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
    if (have && !fresh && Date.now() < have.until) return have.items;
    // It stands from when it is here, not from when it was asked for: a listing slower than that would be made again
    // each time its page asked for what it had been told of.
    const made = { until: Infinity, items: connection.send!.sent() };
    this.listed.set(device, made);
    made.items.then(() => {
      made.until = Date.now() + SENT_MS;
    }, () => {
      if (this.listed.get(device) === made) this.listed.delete(device);
    });
    return made.items;
  }

  /** What a device was sent of a document from this workspace, with the marks on it, read from it; null where it gives none. */
  private async read(svc: DeviceConnections, device: string, workspace: string, path: string, fresh: boolean): Promise<Marked[] | null> {
    if (!(await svc.paired(device))) {
      // Nothing of a pairing let go is given for the next one's.
      for (const key of [...this.last.keys()]) if (key.startsWith(`${device}\0`)) this.last.delete(key);
      return null;
    }
    const connection = await svc.connection(device);
    if (!connection?.send || !connection.marks) return null;
    const out: Marked[] = [];
    for (const item of await this.sent(device, connection, fresh)) {
      const from = item.origin;
      if (!from || from.workspace !== workspace || !madeFrom(from, path)) continue;
      out.push({ item, pages: await this.marksOf(device, connection, item, fresh) });
    }
    const key = `${device}\0${path}`;
    this.last.delete(key);
    this.last.set(key, out);
    if (this.last.size > MARKED_PAGES) this.last.delete(this.last.keys().next().value!);
    return out;
  }

  /** `reading`, waited for until `until`: what it gave, or what was last read with the problem in words. */
  private async inTime(reading: Promise<Marked[] | null>, until: number, device: string, path: string): Promise<{ read: Marked[]; problem: string | null }> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = Symbol('late');
    const waited = new Promise<typeof late>((r) => (timer = setTimeout(() => r(late), Math.max(0, until - Date.now()))));
    const last = () => this.last.get(`${device}\0${path}`) ?? [];
    try {
      const got = await Promise.race([reading, waited]);
      if (got !== late) return { read: got ?? [], problem: null };
      // One that fails after all is not told of: the page would ask again, and wait again, for as long as it is away.
      reading.then(() => this.late(device), () => undefined);
      return { read: last(), problem: 'no answer yet.' };
    } catch (e) {
      return { read: last(), problem: (e as Error).message };
    } finally {
      clearTimeout(timer);
    }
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
    const workspace = svc ? await this.workspace() : null;
    if (!svc || !workspace) return { marks, problems };
    // The source as a reader sees it, by its type (0298): read once, for every mark.
    const type = this.typeOf(path);
    let reading: { text: string; at: number[] } | null = null;
    const read = () => (reading ??= type ? readableOf(type, source) : readable(source, false));
    // Every device asked at once, and waited for together.
    const until = Date.now() + WAIT_MS;
    const asked = await Promise.all(svc.devices().map(async (device) => ({ device, ...(await this.inTime(this.read(svc, device.id, workspace, path, !!o.fresh), until, device.id, path)) })));
    for (const { device, read: given, problem } of asked) {
      if (problem) problems.push(`${device.label}: ${problem}`);
      try {
        for (const { item, pages } of given) {
          const from = item.origin!;
          for (const page of pages) {
            const common = { device, sent: item.name, page: page.page === null ? null : page.page + 1 };
            for (const m of page.marks as (DeviceHighlight | DeviceInk)[]) {
              const id = `urn:kuraa:${device.id}:${item.id}:${m.id}`;
              if (m.kind === 'highlight') {
                const passage = placeHighlight(source, m.text, read());
                if (!passage && from.path !== path) continue;
                marks.push({ id, ...common, kind: 'highlight', text: m.text, colour: m.colour, passage });
                continue;
              }
              // Ink: by what the device says it is about, on a page of the PDF; about the page otherwise.
              let placed: DeviceMarkView['placed'] = 'anchored';
              let text: string | null = null;
              let passage: Passage | null = null;
              const at = page.page !== null ? m.about : undefined;
              if (at) {
                placed = at.how;
                text = at.text;
                passage = at.how !== 'near' && at.text ? placeHighlight(source, at.text, read()) : null;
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
