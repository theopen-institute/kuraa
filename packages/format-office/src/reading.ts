// A view of reading's own (0693): the text of a text document as LibreOffice gives it, where a stretch of it is on the
// page, and where a point of the page is in it, for a viewer's places (read aloud, the words it says marked). A view of
// LibreOfficeKit's of its own, never painted and never seen: each view has its own cursor and selection, so what it
// selects moves nothing of the person's.
//
// What LibreOffice was found to do (the step's probe, 26.8.3.1):
// - Select All, then the selection as plain text: the document's body, a paragraph a line (`\n`), headers, footers and
//   frames not in it.
// - The cursor moved by `.uno:GoRight` with a count of characters, a paragraph's end one of them: from the start, so a
//   stretch of the text is selected by its offsets (`Select`), and its rectangles come in the view's TEXT_SELECTION, in
//   twips. Where a count and the text part ways (a field, a table: one step, several characters), the text selected
//   says so: what is said with the rectangles is checked against the text by the page.
// - A click (the mouse down and up, in twips) puts the view's cursor there, once the view is readied for rendering as
//   the first one is; the text from the document's start to it (`.uno:StartOfDocumentSel`) is its offset.
// LibreOffice does each of these after the call that asks for it returns: what it did is known by its callback, waited
// for, one request at a time.
import { LOK, type OfficeEngine, rectangles } from './engine/protocol.js';

/** How long a callback is waited for: past it, LibreOffice is taken to have said nothing (an empty selection says none). */
const WAIT_MS = 1500;
/** At the document's start a click selects nothing back to it: waited for less. */
const EMPTY_MS = 400;

const long = (value: number) => ({ type: 'long', value });
const bool = (value: boolean) => ({ type: 'boolean', value });

/** A stretch's rectangles (twips: x, y, w, h) and the text LibreOffice selected for it. */
export interface Stretch {
  from: number;
  to: number;
  rects: { x: number; y: number; w: number; h: number }[];
  said: string;
}

export class Reading {
  private view: number | null = null;
  private readying: Promise<number> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly waiters = new Set<{ test: (type: number, payload: string) => boolean; done: (payload: string | null) => void }>();

  constructor(
    private readonly engine: OfficeEngine,
    private readonly doc: number,
    /** The document's size now (twips): the view's area, so that a click anywhere in it reaches it. */
    private readonly size: () => Promise<{ width: number; height: number }>,
  ) {}

  /** Whether a view is this reading's. */
  owns(view: number): boolean {
    return this.view === view;
  }

  /** What LibreOffice said to this reading's view (the session passes it on). */
  told(type: number, payload: string): void {
    for (const w of [...this.waiters]) {
      if (!w.test(type, payload)) continue;
      this.waiters.delete(w);
      w.done(payload);
    }
  }

  private until(test: (type: number, payload: string) => boolean, ms = WAIT_MS): Promise<string | null> {
    return new Promise((resolve) => {
      const w = { test, done: resolve };
      this.waiters.add(w);
      setTimeout(() => {
        if (this.waiters.delete(w)) resolve(null);
      }, ms).unref?.();
    });
  }

  /** A selection that has something in it said. */
  private selected(ms = WAIT_MS) {
    return this.until((type, p) => type === LOK.TEXT_SELECTION && p.trim() !== '', ms);
  }

  private ready(): Promise<number> {
    this.readying ??= (async () => {
      const view = await this.engine.createView(this.doc);
      this.view = view;
      const { width, height } = await this.size();
      await this.engine.input(this.doc, view, [{ kind: 'area', x: 0, y: 0, w: Math.max(1, width), h: Math.max(1, height) }]);
      // Its zoom set as a tile sets it (a click is read at it); the tile itself not wanted.
      await this.engine.tile(this.doc, view, { part: 0, col: 0, row: 0, tileTwips: 3840 });
      return view;
    })();
    return this.readying;
  }

  /** One request at a time: each moves the view's cursor. */
  private one<T>(fn: (view: number) => Promise<T>): Promise<T> {
    const next = this.queue.then(() => this.ready()).then(fn);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private command(view: number, command: string, args?: Record<string, { type: string; value: unknown }>): Promise<void> {
    return this.engine.input(this.doc, view, [{ kind: 'command', command, ...(args ? { args } : {}) }]);
  }

  /** The document's text: its body, a paragraph a line. */
  text(): Promise<string> {
    return this.one(async (view) => {
      const all = this.selected();
      await this.command(view, '.uno:SelectAll');
      const some = await all;
      const text = some ? await this.engine.selection(this.doc, view) : '';
      await this.command(view, '.uno:GoToStartOfDoc');
      return text.replace(/\r\n?/g, '\n');
    });
  }

  /** Where stretches of the text are on the page: each one's rectangles, and the text LibreOffice selected for it. */
  stretches(ranges: [number, number][]): Promise<Stretch[]> {
    return this.one(async (view) => {
      const out: Stretch[] = [];
      for (const [from, to] of ranges) {
        if (!(to > from) || from < 0) {
          out.push({ from, to, rects: [], said: '' });
          continue;
        }
        const rects = this.selected();
        await this.command(view, '.uno:GoToStartOfDoc');
        if (from) await this.command(view, '.uno:GoRight', { Count: long(from), Select: bool(false) });
        await this.command(view, '.uno:GoRight', { Count: long(to - from), Select: bool(true) });
        const payload = await rects;
        const said = payload ? await this.engine.selection(this.doc, view) : '';
        out.push({ from, to, rects: payload ? rectangles(payload).filter((r) => r.w > 0) : [], said: said.replace(/\r\n?/g, '\n') });
      }
      return out;
    });
  }

  /** Where in the text a point of the page is (twips): the cursor put there by a click, and the text before it counted. */
  offsetAt(x: number, y: number): Promise<number> {
    return this.one(async (view) => {
      await this.engine.input(this.doc, view, [
        { kind: 'mouse', type: 'down', x, y, count: 1, buttons: 1, modifier: 0 },
        { kind: 'mouse', type: 'up', x, y, count: 1, buttons: 1, modifier: 0 },
      ]);
      const back = this.selected(EMPTY_MS);
      await this.command(view, '.uno:StartOfDocumentSel');
      const some = await back;
      const before = some ? await this.engine.selection(this.doc, view) : '';
      await this.command(view, '.uno:GoToStartOfDoc');
      return before.replace(/\r\n?/g, '\n').length;
    });
  }

  /** Let the view go. */
  async close(): Promise<void> {
    for (const w of this.waiters) w.done(null);
    this.waiters.clear();
    const view = this.view ?? (this.readying ? await this.readying.catch(() => null) : null);
    this.view = null;
    this.readying = null;
    if (view !== null) await this.engine.destroyView(this.doc, view).catch(() => undefined);
  }
}
