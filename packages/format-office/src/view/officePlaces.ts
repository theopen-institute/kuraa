// The places in a text document shown by LibreOffice (0693; FilePlaces, 0202), for read aloud: its text as LibreOffice
// gives it (offsets in it are places), the passage the person selected, marks drawn over the pages where LibreOffice
// says a stretch of the text is, a click's place in the text, and a place brought into view. All of it asked of the
// viewer's view of reading's own in the host (../reading.ts): the page has no text of its own, only tiles.
//
// The document is edited as it is shown, so its places are live (`live`): its text is asked for again as it is read
// (`speech()`), and where a stretch is, again after each edit. A stretch LibreOffice selected with other text than the
// text says (a field, a table: a count of cursor steps that is not a count of characters) is not marked, rather than
// marked in the wrong place.
import type { FileMenuItem, FilePlaces, FileSelection, PassageMark } from '@kuraa-writer/format-kit';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Request = (method: 'GET' | 'POST', path: string, o?: { query?: Record<string, string | number>; body?: unknown }) => Promise<Response>;

export interface OfficePlacesContext {
  request: Request;
  /** The viewer the page is now (none while it opens again). */
  viewer(): string | null;
  /** CSS pixels per twip at the zoom shown. */
  k(): number;
  /** The element marks are drawn in: as large as the pages, at their place, twips × k from its corner. */
  layer(): HTMLElement | null;
  /** What scrolls the pages, and the pages' element in it. */
  scroller(): HTMLElement | null;
  sizer(): HTMLElement | null;
  /** What the view itself does in its right-click menu (0792): Cut, Copy and Paste. */
  menuItems(): FileMenuItem[];
}

/** How long a selection is let settle (dragged, extended with the keys) before its place is asked for. */
const SETTLE_MS = 250;

/** Text as it is compared: LibreOffice's line ends as the text's. */
const same = (a: string, b: string) => a.replace(/\r\n?/g, '\n') === b.replace(/\r\n?/g, '\n');

export class OfficePlaces {
  private text = '';
  /** Where stretches of the text are, by `from:to`: their rectangles; none where LibreOffice selected other text. */
  private readonly stretches = new Map<string, Rect[]>();
  private readonly layers = new Map<string, PassageMark[]>();
  /** Marks being drawn: a newer one drawn, an older one's answer is passed over. */
  private drawing = 0;
  private drawn: { layer: string; mark: PassageMark; rects: Rect[] }[] = [];
  private selected: FileSelection | null = null;
  private settling: ReturnType<typeof setTimeout> | null = null;
  /** The selection's rectangles waiting to settle, and its place being asked for: what a right-click waits for. */
  private waiting: Rect[] | null = null;
  private locating: Promise<void> | null = null;
  private asked = 0;
  private readonly selectionListeners = new Set<(s: FileSelection | null) => void>();
  private readonly clickListeners = new Set<(layer: string, id: string, rect: DOMRect) => void>();
  private readonly pointListeners = new Set<(offset: number) => void>();
  private readonly menuListeners = new Set<(at: { x: number; y: number }) => void>();

  constructor(private readonly o: OfficePlacesContext) {}

  private async ask<T>(method: 'GET' | 'POST', path: string, body?: Record<string, unknown>): Promise<T | null> {
    const viewer = this.o.viewer();
    if (!viewer) return null;
    const r = await this.o.request(method, path, method === 'GET' ? { query: { viewer } } : { body: { viewer, ...body } }).catch(() => null);
    if (!r?.ok) return null;
    return (await r.json().catch(() => null)) as T | null;
  }

  /** The text, asked for again: where stretches are is asked again too. */
  async load(): Promise<boolean> {
    const j = await this.ask<{ text: string }>('GET', 'read-text');
    if (!j) return false;
    this.text = j.text;
    this.stretches.clear();
    return true;
  }

  /** The document was edited (or painted again): where stretches are is asked again, and what is marked drawn there. */
  edited(): void {
    if (!this.stretches.size) return;
    this.stretches.clear();
    if (this.drawn.length) void this.draw();
  }

  /** Where stretches are, from the cache or asked for (those not yet known, at once). */
  private async rectsOf(ranges: [number, number][]): Promise<Map<string, Rect[]>> {
    const want = ranges.filter(([a, b]) => !this.stretches.has(`${a}:${b}`));
    if (want.length) {
      const j = await this.ask<{ stretches: { from: number; to: number; rects: Rect[]; said: string }[] }>('POST', 'read-stretches', { ranges: want });
      for (const s of j?.stretches ?? []) this.stretches.set(`${s.from}:${s.to}`, same(s.said, this.text.slice(s.from, s.to)) ? s.rects : []);
    }
    return new Map(ranges.map(([a, b]) => [`${a}:${b}`, this.stretches.get(`${a}:${b}`) ?? []]));
  }

  private async draw(): Promise<void> {
    const mine = ++this.drawing;
    const all = [...this.layers].flatMap(([layer, marks]) => marks.map((mark) => ({ layer, mark })));
    const rects = await this.rectsOf(all.map(({ mark }) => [mark.from, mark.to]));
    if (mine !== this.drawing) return;
    this.drawn = all.map(({ layer, mark }) => ({ layer, mark, rects: rects.get(`${mark.from}:${mark.to}`) ?? [] }));
    this.paint();
  }

  /** The marks drawn again where they are, at the zoom shown (the view calls it as it lays its pages out). */
  paint(): void {
    const el = this.o.layer();
    if (!el) return;
    const k = this.o.k();
    el.replaceChildren(
      ...this.drawn.flatMap(({ layer, mark, rects }) =>
        rects.map((r) => {
          const d = document.createElement('div');
          d.className = `format-office-mark${mark.kind === 'comment' ? ' format-office-mark-comment' : mark.kind === 'coding' ? ' format-office-mark-coding' : ''}`;
          d.style.setProperty('--mark', mark.color);
          d.style.left = `${r.x * k}px`;
          d.style.top = `${r.y * k}px`;
          d.style.width = `${Math.max(1, r.w * k)}px`;
          d.style.height = `${Math.max(1, r.h * k)}px`;
          d.dataset.testid = `office-mark:${layer}:${mark.id}`;
          if (mark.title) d.title = mark.title;
          return d;
        }),
      ),
    );
  }

  /** A rectangle in twips as it is on the screen now. */
  private onScreen(r: Rect): DOMRect {
    const box = this.o.sizer()?.getBoundingClientRect();
    const k = this.o.k();
    return new DOMRect((box?.left ?? 0) + r.x * k, (box?.top ?? 0) + r.y * k, r.w * k, r.h * k);
  }

  private union(rects: Rect[]): Rect {
    const x = Math.min(...rects.map((r) => r.x));
    const y = Math.min(...rects.map((r) => r.y));
    return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
  }

  /** The person's selection, as LibreOffice drew it (its rectangles, in twips): its place in the text asked for once it settles. */
  selectionMoved(rects: Rect[]): void {
    if (this.settling) clearTimeout(this.settling);
    this.settling = null;
    const mine = ++this.asked;
    this.waiting = null;
    if (!rects.length) return this.say(null);
    this.waiting = rects;
    this.settling = setTimeout(() => this.settle(mine), SETTLE_MS);
  }

  /** The selection waiting to settle, its place asked for now. */
  private settle(mine: number): void {
    this.settling = null;
    const rects = this.waiting;
    this.waiting = null;
    if (!rects) return;
    const p: Promise<void> = this.locate(rects, mine).finally(() => {
      if (this.locating === p) this.locating = null;
    });
    this.locating = p;
  }

  /**
   * A right-click on the pages (0792), at a point of the page, where one listens: once the selection has settled (one
   * just made, its place asked for at once), for the file's menu, which is for it.
   */
  async menu(at: { x: number; y: number }): Promise<void> {
    if (!this.menuListeners.size) return;
    if (this.settling) {
      clearTimeout(this.settling);
      this.settle(this.asked);
    }
    await this.locating;
    for (const fn of this.menuListeners) fn(at);
  }

  private async locate(rects: Rect[], mine: number): Promise<void> {
    // The text not had when the places were offered (LibreOffice, busy with the person's own view, said nothing in time):
    // asked again, as a selection is only known by its place in it.
    if (!this.text) await this.load();
    // Its start: the top line's leftmost rectangle's left edge (LibreOffice gives them in no order).
    const top = Math.min(...rects.map((r) => r.y));
    const first = rects.filter((r) => r.y < top + 1).sort((a, b) => a.x - b.x)[0]!;
    const at = await this.ask<{ offset: number }>('POST', 'read-offset', { x: first.x + 2, y: first.y + first.h / 2 });
    const text = await this.ask<{ text: string }>('GET', 'selection');
    if (mine !== this.asked || !at || !text?.text) return;
    const n = text.text.replace(/\r\n?/g, '\n').length;
    this.say({ from: at.offset, to: Math.min(this.text.length, at.offset + n), rect: this.onScreen(this.union(rects)) });
  }

  private say(s: FileSelection | null): void {
    if (!s && !this.selected) return;
    this.selected = s;
    for (const fn of this.selectionListeners) fn(s);
  }

  /** Whether something is marked over the pages now (the document read aloud). */
  marking(): boolean {
    return this.drawn.some((d) => d.rects.length);
  }

  /** A click on the pages that selected nothing (twips): a mark under it said. The cursor's, otherwise (0692). */
  clicked(x: number, y: number): void {
    for (const { layer, mark, rects } of this.drawn) {
      const hit = rects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
      if (hit) for (const fn of this.clickListeners) fn(layer, mark.id, this.onScreen(hit));
    }
  }

  /**
   * A place pointed at to move the reading there (twips): an ⌥-click while something is marked, which the view keeps
   * from LibreOffice so that the cursor stays where the person writes (0692: in a document written in, a click is the
   * cursor's, ⌥-click the reading's). Its place in the text asked for, and said.
   */
  async pointed(x: number, y: number): Promise<void> {
    if (!this.pointListeners.size || !this.marking()) return;
    const at = await this.ask<{ offset: number }>('POST', 'read-offset', { x, y });
    if (at) for (const fn of this.pointListeners) fn(at.offset);
  }

  /** A place brought into view: the pages scrolled to its line, unless it is in sight. */
  async reveal(offset: number): Promise<void> {
    let end = offset + 1;
    while (end < this.text.length && /\s/.test(this.text[end - 1]!)) end++;
    const rects = (await this.rectsOf([[offset, Math.min(end, this.text.length)]])).values().next().value ?? [];
    const box = this.o.scroller();
    const sizer = this.o.sizer();
    const r = rects[0];
    if (!box || !sizer || !r) return;
    const k = this.o.k();
    const top = sizer.offsetTop + r.y * k;
    const bottom = top + r.h * k;
    if (top < box.scrollTop + 24 || bottom > box.scrollTop + box.clientHeight - 64) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  }

  places(): FilePlaces {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the places' `text` is a getter, read as it is now
    const self = this;
    return {
      get text() {
        return self.text;
      },
      live: true,
      fragment: () => null,
      selection: () => this.selected,
      onSelection: (fn) => {
        this.selectionListeners.add(fn);
        return () => this.selectionListeners.delete(fn);
      },
      clearSelection: () => this.say(null),
      mark: (layer, marks) => {
        this.layers.set(layer, marks);
        void this.draw();
      },
      onMarkClick: (fn) => {
        this.clickListeners.add(fn);
        return () => this.clickListeners.delete(fn);
      },
      reveal: (offset) => this.reveal(offset),
      markRect: (layer, id) => {
        const d = this.drawn.find((m) => m.layer === layer && m.mark.id === id && m.rects.length);
        return d ? this.onScreen(this.union(d.rects)) : null;
      },
      // Read as it is now: the text asked for again, said whole (LibreOffice's text has no running heads, notes or
      // page numbers in it: they are not the body's).
      speech: async () => {
        await this.load();
        return { text: this.text, runs: this.text ? [{ s: 0, n: this.text.length, from: 0, to: this.text.length }] : [] };
      },
      onPoint: (fn) => {
        this.pointListeners.add(fn);
        return () => this.pointListeners.delete(fn);
      },
      // Its right-click menu (0792): the view's Cut, Copy and Paste.
      onMenu: (fn) => {
        this.menuListeners.add(fn);
        return () => this.menuListeners.delete(fn);
      },
      menuItems: () => this.o.menuItems(),
    };
  }

  close(): void {
    if (this.settling) clearTimeout(this.settling);
    this.selectionListeners.clear();
    this.clickListeners.clear();
    this.pointListeners.clear();
    this.menuListeners.clear();
  }
}
