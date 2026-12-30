// The places in a book as its view offers them (0693; FilePlaces, 0202): offsets in the book's text (../places.ts), the
// passage selected in the chapter drawn, marks drawn over it by foliate-js's own overlay (highlights, comments' passages,
// coded passages, the words read aloud), a mark clicked, a click on the text, and a place brought into view, the chapter
// it is in drawn first where it is another.
//
// foliate-js draws one chapter at a time (its paginator's view), in a frame of the page's own origin: each time it draws
// one, the chapter is walked again as drawn, so that a place in the book's text and a point of the chapter's text meet.
// Its text should be what the book's text has there (the same chapter, parsed); where it is not, nothing is marked in it
// and its selection is not said, rather than said in the wrong place.
import type { FilePlaces, FileSelection, PassageMark } from '@kuraa-writer/format-kit';
import type { View } from 'foliate-js/view.js';
import { Overlayer } from 'foliate-js/overlayer.js';
import { type BookText, chapterAt, chapterText, offsetAt, type Piece, pointAt, speechOf } from '../places.js';

/** What a W3C FragmentSelector naming a place in an EPUB conforms to: EPUB CFI. */
export const EPUB_FRAGMENTS = 'http://www.idpf.org/epub/linking/cfi/epub-cfi.html';

/** A mark's key in foliate-js's overlay: ours, its layer and its id, apart by a character neither has. */
const KEY = 'kuraa\u001f';
const keyOf = (layer: string, id: string) => `${KEY}${layer}\u001f${id}`;
function parseKey(key: string): { layer: string; id: string } | null {
  if (!key.startsWith(KEY)) return null;
  const rest = key.slice(KEY.length);
  const at = rest.indexOf('\u001f');
  return at < 0 ? null : { layer: rest.slice(0, at), id: rest.slice(at + 1) };
}

/** A chapter as drawn: its document, and where its text is in it. */
interface Drawn {
  doc: Document;
  pieces: Piece[];
  stop: () => void;
}

/** A mark as drawn here: a feature's, or a place found, drawn as strong as it says. */
type Mark = PassageMark & { opacity?: number };
/** What is found in the book (find.ts), a layer of its own. */
const FOUND = 'find';
/**
 * How many of what is found are marked, about the one gone to: a letter is found thousands of times in a long chapter,
 * each mark laid out on its own (15,000 took 3 seconds in Chromium, 9 in WebKit; 1,000 a tenth of one).
 */
const MOST_FOUND = 1000;

/** How a mark is drawn, by its kind (as the PDF view's: a comment's passage underlined too, a coded one lighter). */
function draw(mark: Mark) {
  return (rects: DOMRectList) => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const fill = Overlayer.highlight(rects, { color: mark.color });
    if (mark.kind === 'coding') fill.style.opacity = '0.16';
    if (mark.opacity) fill.style.opacity = String(mark.opacity);
    g.append(fill);
    if (mark.kind === 'comment' || mark.kind === 'coding') g.append(Overlayer.underline(rects, { color: mark.color, width: 2 }));
    return g;
  };
}

export class BookPlaces {
  private readonly drawn = new Map<number, Drawn>();
  /** What features mark, layer by layer, in the order first marked: over what is found, so that a click is still theirs. */
  private readonly layers = new Map<string, Mark[]>([[FOUND, []]]);
  /** What is drawn over each chapter now, by its key: the range, to say where it is. */
  private readonly ranges = new Map<string, { index: number; range: Range }>();
  private selected: FileSelection | null = null;
  private readonly selectionListeners = new Set<(s: FileSelection | null) => void>();
  private readonly clickListeners = new Set<(layer: string, id: string, rect: DOMRect) => void>();
  private readonly pointListeners = new Set<(offset: number) => void>();
  private readonly menuListeners = new Set<(at: { x: number; y: number }) => void>();
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly view: View,
    private readonly book: BookText,
    private readonly cfis: (string | undefined)[],
    /** Told the marks drawn now, by their layer and id (`layer:id`): what the view says of itself, for tests. */
    private readonly onDrawn: (keys: string[]) => void = () => undefined,
  ) {
    const shown = (e: Event) => this.shown(e as CustomEvent<{ value: string; range: Range }>);
    view.addEventListener('show-annotation', shown);
    this.off.push(() => view.removeEventListener('show-annotation', shown));
  }

  /** A chapter drawn (foliate-js's `load`): walked as drawn, and heard. */
  loaded(doc: Document, index: number): void {
    this.drawn.get(index)?.stop();
    const chapter = this.book.chapters[index];
    if (!chapter) return;
    const walked = chapterText(doc, chapter.start);
    const same = walked.text === this.book.text.slice(chapter.start, chapter.end);
    if (!same) console.warn('[kuraa] epub: a chapter is drawn with other text than it was read with; nothing is marked in it', index);
    const pieces = same ? walked.pieces : [];
    // A selection said once made (the pointer let go, a key), as the PDF view says it; gone, at once.
    const made = () => setTimeout(() => this.selectionIn(index));
    const changed = () => {
      if (doc.getSelection()?.isCollapsed) this.selectionIn(index);
    };
    const click = (e: MouseEvent) => setTimeout(() => this.clicked(index, e));
    const menu = (e: MouseEvent) => this.menu(index, e);
    doc.addEventListener('pointerup', made);
    doc.addEventListener('keyup', made);
    doc.addEventListener('selectionchange', changed);
    doc.addEventListener('click', click);
    doc.addEventListener('contextmenu', menu);
    this.drawn.set(index, {
      doc,
      pieces,
      stop: () => {
        doc.removeEventListener('pointerup', made);
        doc.removeEventListener('keyup', made);
        doc.removeEventListener('selectionchange', changed);
        doc.removeEventListener('click', click);
        doc.removeEventListener('contextmenu', menu);
      },
    });
    // Chapters no longer drawn are let go of.
    const now = new Set(this.contents().map((c) => c.index));
    now.add(index);
    for (const [i, d] of this.drawn) if (!now.has(i)) {
      d.stop();
      this.drawn.delete(i);
    }
    for (const [key, r] of [...this.ranges]) if (!now.has(r.index)) this.ranges.delete(key);
  }

  /** A chapter's overlay made (foliate-js's `create-overlay`): what is marked in it drawn. */
  overlay(index: number): void {
    // foliate-js makes the chapter's view its own only once the overlay is made: drawn after that.
    queueMicrotask(() => this.redraw(index));
  }

  /** The chapters drawn now, with their overlays. */
  private contents(): { index: number; doc: Document; overlayer?: Overlayer }[] {
    const r = this.view.renderer as unknown as { getContents?(): { index: number; doc: Document; overlayer?: Overlayer }[] };
    return r.getContents?.() ?? [];
  }

  /** A range of the book's text as it is in a chapter drawn; null where none of it is there. */
  private rangeIn(index: number, from: number, to: number): Range | null {
    const d = this.drawn.get(index);
    const chapter = this.book.chapters[index];
    if (!d || !chapter) return null;
    const a = Math.max(from, chapter.start);
    const b = Math.min(to, chapter.end);
    if (b <= a) return null;
    const start = pointAt(d.pieces, a, 'start');
    const end = pointAt(d.pieces, b, 'end');
    if (!start || !end) return null;
    const range = d.doc.createRange();
    range.setStart(start.node, start.o);
    range.setEnd(end.node, end.o);
    return range.collapsed ? null : range;
  }

  /** Every layer's marks drawn again over one chapter (each chapter drawn, where none is said). */
  private redraw(only?: number): void {
    for (const { index, overlayer } of this.contents()) {
      if (only !== undefined && index !== only) continue;
      if (!overlayer) continue;
      for (const [key, r] of [...this.ranges]) {
        if (r.index !== index) continue;
        overlayer.remove(key);
        this.ranges.delete(key);
      }
      for (const [layer, marks] of this.layers) {
        for (const m of marks) {
          const range = this.rangeIn(index, m.from, m.to);
          if (!range) continue;
          const key = keyOf(layer, m.id);
          overlayer.add(key, range, draw(m));
          this.ranges.set(key, { index, range });
        }
      }
    }
    this.onDrawn([...this.ranges.keys()].map((k) => parseKey(k)).filter((k) => !!k).map((k) => `${k.layer}:${k.id}`));
  }

  /** Where a range of a chapter is on the screen: its frame's place added. */
  private rectOf(doc: Document, range: Range): DOMRect {
    const r = range.getBoundingClientRect();
    const frame = doc.defaultView?.frameElement?.getBoundingClientRect();
    return new DOMRect(r.left + (frame?.left ?? 0), r.top + (frame?.top ?? 0), r.width, r.height);
  }

  private selectionIn(index: number): void {
    const d = this.drawn.get(index);
    const sel = d?.doc.getSelection();
    let next: FileSelection | null = null;
    if (d && sel && sel.rangeCount && !sel.isCollapsed) {
      const r = sel.getRangeAt(0);
      const from = offsetAt(d.pieces, r.startContainer, r.startOffset);
      const to = offsetAt(d.pieces, r.endContainer, r.endOffset);
      // Its page: the book's, as it is read (a column of it), for what goes beside the passage (0794).
      const page = (this.view as unknown as HTMLElement).getBoundingClientRect?.();
      if (from !== null && to !== null && to > from) next = { from, to, rect: this.rectOf(d.doc, r), ...(page ? { page } : {}) };
    }
    if (next?.from === this.selected?.from && next?.to === this.selected?.to) return;
    this.selected = next;
    for (const fn of this.selectionListeners) fn(next);
  }

  /**
   * A right-click in a chapter (0794), not a finger's (a touch screen's long press is the system's) nor with ⇧ (the
   * browser's own menu), where one listens: the passage selected said at once, as the right-click left it (a word
   * selected on a Mac), then the right-click, at its place in the page (its frame's added), for the file's menu.
   */
  private menu(index: number, e: MouseEvent): void {
    const d = this.drawn.get(index);
    if (!d || !this.menuListeners.size || e.shiftKey) return;
    if ('pointerType' in e && (e as PointerEvent).pointerType === 'touch') return;
    e.preventDefault();
    this.selectionIn(index);
    const frame = d.doc.defaultView?.frameElement?.getBoundingClientRect();
    const at = { x: e.clientX + (frame?.left ?? 0), y: e.clientY + (frame?.top ?? 0) };
    for (const fn of this.menuListeners) fn(at);
  }

  /** The passage selected copied (the page's menu's Copy: the system's does it itself), from the chapter it is in. */
  private copy(): void {
    for (const d of this.drawn.values()) {
      const sel = d.doc.getSelection();
      if (sel && !sel.isCollapsed) return void d.doc.execCommand('copy');
    }
  }

  /** A mark clicked (foliate-js's `show-annotation`, from its overlay's hit test). */
  private shown(e: CustomEvent<{ value: string; range: Range }>): void {
    const k = parseKey(e.detail.value);
    const drawn = this.ranges.get(e.detail.value);
    if (!k || !drawn) return;
    const d = this.drawn.get(drawn.index);
    if (!d) return;
    const rect = this.rectOf(d.doc, drawn.range);
    for (const fn of this.clickListeners) fn(k.layer, k.id, rect);
  }

  /** A click on the text that selected nothing: where in the text it was. */
  private clicked(index: number, e: MouseEvent): void {
    const d = this.drawn.get(index);
    if (!d || !this.pointListeners.size) return;
    if (!d.doc.getSelection()?.isCollapsed) return;
    const doc = d.doc as Document & { caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null };
    let node: Node | null = null;
    let o = 0;
    if (doc.caretPositionFromPoint) {
      const p = doc.caretPositionFromPoint(e.clientX, e.clientY);
      if (p) ({ offsetNode: node, offset: o } = p);
    } else {
      const r = doc.caretRangeFromPoint?.(e.clientX, e.clientY);
      if (r) ({ startContainer: node, startOffset: o } = r);
    }
    if (!node) return;
    const at = offsetAt(d.pieces, node, o);
    if (at !== null) for (const fn of this.pointListeners) fn(at);
  }

  /** A place brought into view: its chapter drawn, and the page turned (or the column scrolled) to it. */
  async reveal(offset: number): Promise<void> {
    const index = chapterAt(this.book.chapters, offset);
    const renderer = this.view.renderer as unknown as { goTo(target: { index: number; anchor?: (doc: Document) => Range | number }): Promise<void> };
    await renderer.goTo({
      index,
      anchor: (doc) => {
        // The chapter as just drawn: walked first, where its `load` has not come yet.
        if (this.drawn.get(index)?.doc !== doc) this.loaded(doc, index);
        const r = this.rangeIn(index, offset, offset + 1) ?? this.rangeIn(index, offset, this.book.chapters[index]!.end);
        if (!r) return 0;
        r.collapse(true);
        return r;
      },
    });
  }

  /** What is found, marked in find's colours in a document (0160), the one gone to darker. */
  found(places: readonly { from: number; to: number }[], current: number): void {
    const first = Math.max(0, current - MOST_FOUND / 2);
    this.layers.set(FOUND, places.slice(first, first + MOST_FOUND).map((p, i) => first + i === current
      ? { ...p, id: 'current', color: '#faa015', opacity: 0.75 }
      : { ...p, id: String(first + i), color: '#facc15', opacity: 0.45 }));
    this.redraw();
  }

  /** The passage selected now, by its place in the text; null for none. */
  get selection(): FileSelection | null {
    return this.selected;
  }

  /** Where the start of what is shown (foliate-js's `relocate`) is in the book's text; null where it has none there. */
  offsetOf(shown: Range): number | null {
    const d = [...this.drawn.values()].find((c) => c.doc === shown.startContainer.ownerDocument);
    return d ? offsetAt(d.pieces, shown.startContainer, shown.startOffset) : null;
  }

  /** The places, offered. */
  places(): FilePlaces {
    return {
      text: this.book.text,
      // The chapter a place is in, by its CFI: what a W3C selector can name of an EPUB without the chapter at hand.
      fragment: (offset) => {
        const cfi = this.cfis[chapterAt(this.book.chapters, offset)];
        return cfi ? { conformsTo: EPUB_FRAGMENTS, value: cfi.startsWith('epubcfi(') ? cfi : `epubcfi(${cfi})` } : null;
      },
      selection: () => this.selected,
      onSelection: (fn) => {
        this.selectionListeners.add(fn);
        return () => this.selectionListeners.delete(fn);
      },
      clearSelection: () => {
        for (const d of this.drawn.values()) d.doc.getSelection()?.removeAllRanges();
      },
      mark: (layer, marks) => {
        this.layers.set(layer, marks);
        this.redraw();
      },
      onMarkClick: (fn) => {
        this.clickListeners.add(fn);
        return () => this.clickListeners.delete(fn);
      },
      reveal: (offset) => this.reveal(offset),
      markRect: (layer, id) => {
        const drawn = this.ranges.get(keyOf(layer, id));
        const d = drawn && this.drawn.get(drawn.index);
        return drawn && d ? this.rectOf(d.doc, drawn.range) : null;
      },
      speech: () => Promise.resolve(speechOf(this.book)),
      onPoint: (fn) => {
        this.pointListeners.add(fn);
        return () => this.pointListeners.delete(fn);
      },
      // Its right-click menu (0794): Copy, the system's own where it draws the menu.
      onMenu: (fn) => {
        this.menuListeners.add(fn);
        return () => this.menuListeners.delete(fn);
      },
      menuItems: () => [{ label: 'Copy', edit: 'copy', keys: 'Mod-c', disabled: !this.selected, testid: 'epub-menu-copy', run: () => this.copy() }],
    };
  }

  close(): void {
    for (const d of this.drawn.values()) d.stop();
    this.drawn.clear();
    for (const fn of this.off) fn();
    this.selectionListeners.clear();
    this.clickListeners.clear();
    this.pointListeners.clear();
    this.menuListeners.clear();
  }
}
