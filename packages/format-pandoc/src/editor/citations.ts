// Citations in the editor. Typing one makes it a citation, written back as the
// Pandoc citation it is: `[@a; @b, p. 3]` when the bracket closes, `@a` when a
// space or punctuation follows the key, `@a [p. 3]` when the locator's bracket
// closes after an in-text citation. Backspace straight afterwards turns it back
// into text, which is then written escaped (`\@a`), as Pandoc reads text.
//
// Typing @ (alone or in brackets) offers the keys of the document's
// bibliography, as "Author (Year) Title": arrows choose, Enter or Tab takes,
// Escape closes. Citations show as chips naming what they cite ("Smith 2020");
// a key the bibliography does not have is marked. Below the document's own
// entries, the picker offers the reference libraries of whoever types (0177:
// Zotero, with their own key), whose entries are copied into the bibliography when taken.
import { CITING_SERVICE, REFERENCE_DRAG_TYPE, type EditorReferences, type Quotation, type ReferenceMatch } from '@kuraa-writer/library/contract';
import { DELIBERATE_EDIT, type EditorContext } from '@kuraa-writer/prosemirror-kit';
import { placeBy, type Placed } from '@kuraa-writer/feature-ui';
import { writeQuotation } from './quotation.js';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView, NodeView, NodeViewConstructor } from 'prosemirror-view';
import { InputRule } from 'prosemirror-inputrules';
import { parse as parseYaml } from 'yaml';
import { CITATION_KEY, citeKey, readCitation } from '../citations.js';
import { bibliographyPaths, entryLabel, headerReferences, headerWithBibliography, readBibliography, type BibEntry } from '../bibliography.js';
import { relativeTarget, workspacePath } from './paths.js';
import { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/format-kit';
import { CROSSREF_KINDS, crossrefDescription, crossrefKind, crossrefsOf, crossrefText, type Crossref } from '../crossrefs.js';

const CITE = 'citation';

/**
 * Citing from reference libraries (0177), as the editor gives it: the Library's, the service its contract names
 * (0428 §1: citing's types are its provider's); null where nothing cites, and @ searches the bibliography alone.
 */
const references = (ctx: EditorContext): EditorReferences | null => ctx.service(CITING_SERVICE);

// ---------------------------------------------------------------------------
// The document's bibliography

/** The entries the document's bibliography holds, shared by its plugins and chips. */
export class Bibliography {
  entries = new Map<string, BibEntry>();
  /** Whether any bibliography was read: only then is a key it lacks marked. */
  loaded = false;
  /** The bibliographies the header names, from the workspace's top, read or not. */
  files: string[] = [];
  private listeners = new Set<() => void>();
  private source = '';
  /** What of the header bears on the bibliography (the files it names, the references in it), as last read. */
  private bears = '';
  private readAt = 0;
  private loading: Promise<void> | null = null;

  constructor(private readonly ctx: EditorContext) {}

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Read the header's bibliography again if what of it bears on the bibliography changed, or (with `stale`) if it was
   * read longer ago than that. Only that: the title is in the header too, and typing it read every file again at
   * each key (`.kuraa/references.json` asked of the host each time).
   */
  refresh(doc: PMNode, staleMs = Infinity): Promise<void> {
    const header = doc.firstChild?.type.name === 'front_matter' ? doc.firstChild.textContent : '';
    const fresh = Date.now() - this.readAt < staleMs;
    if (header === this.source && fresh) return this.loading ?? Promise.resolve();
    let meta: unknown = null;
    try {
      meta = header ? parseYaml(header) : null;
    } catch {
      // A header being typed: as it was until it reads again.
      if (fresh) return this.loading ?? Promise.resolve();
    }
    this.source = header;
    const bears = JSON.stringify([bibliographyPaths(meta), headerReferences(meta)]);
    if (bears === this.bears && fresh && this.readAt) return this.loading ?? Promise.resolve();
    this.bears = bears;
    this.readAt = Date.now();
    const load = this.load(meta, bears);
    this.loading = load.finally(() => {
      if (this.loading === load) this.loading = null;
    });
    return this.loading;
  }

  private async load(meta: unknown, bears: string): Promise<void> {
    const inline = headerReferences(meta);
    let loaded = inline.length > 0;
    const files = this.ctx.files;
    const named = this.ctx.path ? bibliographyPaths(meta).map((p) => workspacePath(this.ctx.path!, p)).filter((p): p is string => !!p) : [];
    // The workspace's own (0195) first, as Pandoc is given it: a key the header's files hold too is theirs.
    const read = async (path: string) => {
      const text = files ? await files.text(path).catch(() => null) : null;
      if (text === null) return [];
      loaded = true;
      return readBibliography(text, path);
    };
    const [own = [], ...theirs] = files && this.ctx.path ? await Promise.all([WORKSPACE_BIBLIOGRAPHY, ...named].map(read)) : [];
    const entries: BibEntry[] = [...own, ...inline, ...theirs.flat()];
    if (bears !== this.bears) return; // read again meanwhile
    this.entries = new Map(entries.map((e) => [e.key, e]));
    this.loaded = loaded;
    this.files = named;
    for (const fn of this.listeners) fn();
  }

  /** Whether the document reads a bibliography file: the workspace's own (0195), or one its header names. */
  reads(file: string): boolean {
    return file === WORKSPACE_BIBLIOGRAPHY || this.files.includes(file);
  }

  /** Entries matching what was typed after the @: by key, then by author, title or year. */
  search(query: string, limit = 8): BibEntry[] {
    const q = query.toLowerCase();
    const all = [...this.entries.values()];
    const score = (e: BibEntry) => {
      const key = e.key.toLowerCase();
      if (!q) return 1;
      if (key.startsWith(q)) return 0;
      if (e.authors.some((a) => a.toLowerCase().startsWith(q))) return 1;
      if (key.includes(q) || `${e.authors.join(' ')} ${e.year} ${e.title}`.toLowerCase().includes(q)) return 2;
      return -1;
    };
    return all
      .map((e) => ({ e, s: score(e) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s || (a.e.authors[0] ?? a.e.title).localeCompare(b.e.authors[0] ?? b.e.title) || a.e.year.localeCompare(b.e.year))
      .slice(0, limit)
      .map((x) => x.e);
  }
}

const bibliographies = new WeakMap<EditorContext, Bibliography>();
/** The bibliography of the document a context belongs to: the plugins and the chips share it. */
export function bibliographyOf(ctx: EditorContext): Bibliography {
  let b = bibliographies.get(ctx);
  if (!b) bibliographies.set(ctx, (b = new Bibliography(ctx)));
  return b;
}

/** "Hall et al. (2017) The City as a Refuge", for the picker and the chip's tooltip. */
export function describeEntry(e: BibEntry): string {
  const who = e.authors.length > 2 ? `${e.authors[0]} et al.` : e.authors.join(' & ');
  return [who, e.year ? `(${e.year})` : '', e.title].filter(Boolean).join(' ');
}

/**
 * What a citation chip says: "Smith 2020", "(see Smith 2020, p. 3; 2019)". Unknown keys as @key. A key that is a label
 * the document numbers (0501: `@fig-harbour`) says what it refers to, "Figure 2"; one it lacks, `?@fig-harbour`.
 */
export function citationLabel(text: string, bib: Bibliography, refs?: ReadonlyMap<string, Crossref>): { label: string; unknown: string[] } {
  const c = readCitation(text);
  if (!c) return { label: text, unknown: [] };
  const unknown: string[] = [];
  // References alone (`@fig-a`, `[@fig-a; @fig-b]`) are no citation in brackets: Quarto writes them as words.
  const onlyRefs = !!refs && c.items.every((it) => crossrefKind(it.key));
  const parts = c.items.map((it) => {
    if (refs && crossrefKind(it.key)) {
      const r = refs.get(it.key);
      if (!r) unknown.push(it.key);
      const said = r ? crossrefText(r, it.suppressAuthor) : `?@${it.key}`;
      const suffix = it.suffix ? (/^[,;.:]/.test(it.suffix) ? it.suffix : ` ${it.suffix}`) : '';
      return `${it.prefix ? `${it.prefix} ` : ''}${said}${suffix}`;
    }
    const e = bib.entries.get(it.key);
    if (!e && bib.loaded) unknown.push(it.key);
    const name = e ? (it.suppressAuthor ? e.year || entryLabel(e) : entryLabel(e)) : `${it.suppressAuthor ? '-' : ''}@${it.key}`;
    const suffix = it.suffix ? (/^[,;.:]/.test(it.suffix) ? it.suffix : `, ${it.suffix}`) : '';
    return `${it.prefix ? `${it.prefix} ` : ''}${name}${suffix}`;
  });
  return { label: c.bracketed && !onlyRefs ? `(${parts.join('; ')})` : parts.join(onlyRefs ? ', ' : '; '), unknown };
}

// ---------------------------------------------------------------------------
// The chip

class CitationView implements NodeView {
  dom: HTMLElement;
  private readonly off: () => void;

  constructor(private node: PMNode, private readonly view: EditorView, private readonly getPos: () => number | undefined, private readonly bib: Bibliography, private readonly ctx: EditorContext) {
    this.dom = document.createElement('span');
    this.dom.dataset.testid = 'citation';
    this.render();
    this.off = bib.subscribe(() => this.render());
    this.dom.addEventListener('dblclick', (e) => {
      e.preventDefault();
      if (!this.view.editable) return;
      void this.ctx.ui.askText('Edit the citation (Pandoc markdown)', String(this.node.attrs.text), 'Save').then((value) => {
        const pos = this.getPos();
        if (value === null || pos === undefined || this.view.isDestroyed) return;
        const text = value.trim();
        const tr = this.view.state.tr;
        if (!text) tr.delete(pos, pos + this.node.nodeSize);
        else tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, text });
        this.view.dispatch(tr);
      });
    });
  }

  private render() {
    const text = String(this.node.attrs.text);
    const refs = crossrefsOf(this.view.state.doc);
    const { label, unknown } = citationLabel(text, this.bib, refs);
    const c = readCitation(text);
    const isRef = !!c?.items.length && c.items.every((it) => crossrefKind(it.key));
    this.dom.className = `format-pandoc-atom format-pandoc-citation${isRef ? ' format-pandoc-crossref-ref' : ''}${unknown.length ? ' format-pandoc-citation-unknown' : ''}`;
    this.dom.textContent = label;
    const lines = (c?.items ?? []).map((it) => {
      if (crossrefKind(it.key)) {
        const r = refs.get(it.key);
        return r ? crossrefDescription(r) : `No ${CROSSREF_KINDS[crossrefKind(it.key)!]!.toLowerCase()} in this document is labelled ${it.key}`;
      }
      const e = this.bib.entries.get(it.key);
      return e ? describeEntry(e) : this.bib.loaded ? `Not in the bibliography: ${it.key}` : `@${it.key}`;
    });
    this.dom.title = [...lines, `${text} · double-click to edit`].join('\n');
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.render();
    return true;
  }

  ignoreMutation() { return true; }
  destroy() { this.off(); }
}

export function citationViews(ctx: EditorContext): Record<string, NodeViewConstructor> {
  const bib = bibliographyOf(ctx);
  return { [CITE]: (node, view, getPos) => new CitationView(node, view, getPos, bib, ctx) };
}

// ---------------------------------------------------------------------------
// Typing citations

/** Whether `text` (a textblock's text up to a point) leaves a bracket open. */
function insideBrackets(text: string): boolean {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '[') depth++;
    else if (c === ']') depth = Math.max(0, depth - 1);
  }
  return depth > 0;
}

const inCode = (state: EditorState, from: number, to: number) => {
  const code = state.schema.marks.code;
  return !!code && (state.doc.rangeHasMark(from, to, code) || !!code.isInSet(state.storedMarks ?? state.doc.resolve(from).marks()));
};

const textBefore = (state: EditorState, pos: number) => {
  const $pos = state.doc.resolve(pos);
  return $pos.parent.textBetween(0, $pos.parentOffset, undefined, '￼');
};

/** Holds a citation: a key after the start, a space or a semicolon. */
const CITES = new RegExp(String.raw`(^|[\s;])-?@${CITATION_KEY}`, 'u');
const BARE = new RegExp(String.raw`(?<![\p{L}\p{N}_@\\\[;-])@(${CITATION_KEY})([.:!?]*[\s,;)])$`, 'u');
const BARE_AT_END = new RegExp(String.raw`(?<![\p{L}\p{N}_@\\\[;-])@(${CITATION_KEY})([.:!?]*)$`, 'u');

/** Turn `@key` ending at `end` (perhaps with punctuation after it) into a citation; null if there is none. */
function bareCitation(state: EditorState, end: number, typed = ''): Transaction | null {
  const type = state.schema.nodes[CITE];
  if (!type) return null;
  const before = textBefore(state, end);
  const m = (typed ? BARE : BARE_AT_END).exec(before + typed);
  if (!m) return null;
  const tail = m[2]!.length - typed.length; // punctuation already in the document after the key
  const keyEnd = end - tail;
  const from = keyEnd - (m[0].length - m[2]!.length);
  if (insideBrackets(before.slice(0, before.length - (end - from))) || inCode(state, from, keyEnd)) return null;
  const marks = state.doc.resolve(from).marks();
  const tr = state.tr.replaceWith(from, keyEnd, type.create({ text: `@${m[1]}` }, null, marks));
  return tr;
}

export function citationRules(schema: Schema): InputRule[] {
  const type = schema.nodes[CITE];
  if (!type) return [];
  return [
    // A bracket closing a citation: [@a], [see @a, p. 3; -@b].
    new InputRule(/(?<![\\!^\]])\[([^\[\]￼]*)\]$/, (state, m, start, end) => {
      const inner = m[1]!;
      if (inCode(state, start, end)) return null;
      if (CITES.test(inner)) return state.tr.replaceWith(start, end, type.create({ text: `[${inner}]` }, null, state.doc.resolve(start).marks()));
      // A locator after an in-text citation: @a [p. 3].
      const $start = state.doc.resolve(start);
      if (start - 1 <= $start.start() || state.doc.textBetween(start - 1, start) !== ' ' || inner.includes('@')) return null;
      const cite = state.doc.resolve(start - 1).nodeBefore;
      const text = String(cite?.attrs.text ?? '');
      if (cite?.type !== type || !/^@/.test(text) || text.includes('[')) return null;
      const from = start - 1 - cite.nodeSize;
      return state.tr.replaceWith(from, end, type.create({ text: `${text} [${inner}]` }, null, cite.marks));
    }),
    // A key and then a space or punctuation: @smith2020, (the punctuation stays text).
    new InputRule(new RegExp(String.raw`@${CITATION_KEY}[.:!?]*[\s,;)]$`, 'u'), (state, m, start, end) => {
      const tr = bareCitation(state, end, m[0].slice(-1));
      if (!tr) return null;
      return tr.insertText(m[0].slice(-1), tr.mapping.map(end));
    }),
  ];
}

// ---------------------------------------------------------------------------
// The picker
//
// The document's own bibliography first; then, below a line, the matches of the
// reference libraries of whoever types (0177: Zotero, through the host, with
// their key, searched in this computer's copies). Taking one puts its entry in the
// workspace's own bibliography (0195: .kuraa/references.json, read with every
// document and named in no header), then the citation in the text.

interface PickerState {
  /** Where the typed `@` (or `-@`) starts, and the cursor. */
  from: number;
  to: number;
  query: string;
  /** Inside brackets: a pick completes the key as text; elsewhere it makes the citation. */
  bracketed: boolean;
}

/** A pick from a library waiting for its entry to be written: where the typed key was, followed through edits. */
interface Pending {
  id: number;
  from: number;
  to: number;
  /** What was typed there (`@hal`), so a citation never replaces text typed over it meanwhile. */
  typed: string;
  bracketed: boolean;
}

interface PickerPluginState {
  open: PickerState | null;
  /** The `@` the picker was closed at (Escape, or a pick from a library), so it stays closed there. */
  dismissed: number | null;
  pending: Pending[];
}

interface PickerMeta {
  dismiss?: number;
  pending?: Pending;
  settled?: number;
}

const pickerKey = new PluginKey<PickerPluginState>('citation-picker');
const AT_CURSOR = /(?<![\p{L}\p{N}_@\\])(-?)@([\p{L}\p{N}_:.#$%&+?<>~/-]*)$/u;
/** How long typing rests before the library is asked, and how much must be typed first. */
const LIBRARY_WAIT_MS = 150;
const LIBRARY_MIN = 2;

function pickerFor(state: EditorState, dismissed: number | null): PickerState | null {
  const { empty, from } = state.selection;
  if (!empty || !state.selection.$from.parent.inlineContent || state.selection.$from.parent.type.spec.code) return null;
  const before = textBefore(state, from).slice(-200);
  const m = AT_CURSOR.exec(before);
  if (!m) return null;
  const at = from - m[0].length;
  if (inCode(state, at, from)) return null;
  const head = before.slice(0, before.length - m[0].length);
  if (dismissed === at) return null;
  return { from: at, to: from, query: m[2]!, bracketed: insideBrackets(head) };
}

/** "Hall & Okafor (2020) Borders", for a library's item. */
function describeMatch(m: ReferenceMatch): string {
  const who = m.authors.length > 2 ? `${m.authors[0]} et al.` : m.authors.join(' & ');
  return [who, m.year ? `(${m.year})` : '', m.title].filter(Boolean).join(' ');
}

/** Each picker's own ids, for its list and its options (a screen reader is told which option is active by its id). */
let pickers = 0;

/**
 * What tells a screen reader that the editor is choosing from the picker, while its list shows: the combobox pattern
 * (WAI-ARIA 1.2), the editor its combobox, as a text field's suggestions are (GitHub's, say): the list it controls, that
 * it is expanded, and the option active (`aria-activedescendant`, as the arrows move). Taken off as the list goes, so
 * the editor is its text again.
 */
const COMBOBOX = ['role', 'aria-expanded', 'aria-controls', 'aria-autocomplete', 'aria-activedescendant'] as const;

type Option =
  | { entry: BibEntry; match?: undefined; ref?: undefined; el: HTMLElement }
  | { entry?: undefined; match: ReferenceMatch; ref?: undefined; el: HTMLElement }
  /** What the document numbers (0501): a figure, table, equation, section or theorem, referred to by its label. */
  | { entry?: undefined; match?: undefined; ref: Crossref; el: HTMLElement };

/** The text of a header with `path` among its bibliographies, as a transaction's step; false where the header cannot be read. */
function addToHeader(tr: Transaction, path: string): boolean {
  const schema = tr.doc.type.schema;
  const fm = schema.nodes.front_matter;
  if (!fm) return false;
  const first = tr.doc.firstChild;
  if (first?.type === fm) {
    const yaml = first.textContent;
    const next = headerWithBibliography(yaml, path);
    if (next === null) return false;
    if (next !== yaml) tr.replaceWith(1, 1 + first.content.size, schema.text(next));
    return true;
  }
  const yaml = headerWithBibliography('', path);
  if (!yaml) return false;
  tr.insert(0, fm.create(null, schema.text(yaml)));
  return true;
}

class PickerView {
  private readonly dom: HTMLElement;
  private items: Option[] = [];
  private active = 0;
  private shown: PickerState | null = null;
  /** Its place by the text, while it is shown. */
  private placed: Placed | null = null;
  /** The editor's own role while it is told as the list's combobox (null: none); undefined while it is not. */
  private roleWas: string | null | undefined = undefined;
  private readonly off: () => void;
  /** The library's matches for the query shown, once they come, and which asking is the latest. */
  private library: { query: string; label: string; items: ReferenceMatch[] } | null = null;
  private asking = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private nextPending = 0;

  /** When the editor last had focus (ms), so a panel's Cite goes to the one last written in. */
  private lastFocus: number;
  private readonly offInsert: () => void;
  private readonly onFocus = () => {
    this.lastFocus = Date.now();
  };

  constructor(private readonly view: EditorView, private readonly bib: Bibliography, private readonly ctx: EditorContext) {
    this.dom = document.createElement('div');
    this.dom.className = 'format-pandoc-citation-picker';
    this.dom.dataset.testid = 'citation-picker';
    this.dom.setAttribute('role', 'listbox');
    this.dom.id = `format-pandoc-citation-picker-${++pickers}`;
    this.dom.style.display = 'none';
    document.body.append(this.dom);
    this.off = bib.subscribe(() => this.update(view));
    void bib.refresh(view.state.doc);
    this.lastFocus = view.hasFocus() ? Date.now() : 0;
    view.dom.addEventListener('focus', this.onFocus);
    this.offInsert = references(ctx)?.onInsert?.((id, at) => this.insertFromLibrary(id, at), () => this.lastFocus, { path: ctx.path, position: () => view.state.selection.from }, (q, at) => this.quoteFromSource(q, at)) ?? (() => undefined);
  }

  update(view: EditorView, prev?: EditorState): void {
    if (prev && prev.doc.firstChild !== view.state.doc.firstChild) void this.bib.refresh(view.state.doc);
    const p = pickerKey.getState(view.state)?.open ?? null;
    if (p && !this.shown) void this.bib.refresh(view.state.doc, 15_000);
    const changed = !p || !this.shown || p.query !== this.shown.query || p.from !== this.shown.from;
    this.shown = p;
    if (!p) return this.hide();
    if (changed) {
      this.ask(p);
      this.fill(p);
    }
    this.place();
  }

  private place() {
    if (!this.items.length) {
      this.dom.style.display = 'none';
      this.unplace();
      return;
    }
    this.dom.style.display = '';
    this.combobox(true);
    // Under where the citation is typed, above it where there is no room below; following it as the page scrolls and
    // as the list grows (0497).
    if (this.placed) this.placed.move();
    else this.placed = placeBy(this.dom, () => this.anchor(), { margin: 4 });
  }

  /** Where the citation being typed starts on screen, while one is. */
  private anchor() {
    if (!this.shown || this.view.isDestroyed) return null;
    try {
      return this.view.coordsAtPos(this.shown.from);
    } catch {
      return null;
    }
  }

  private unplace() {
    this.placed?.stop();
    this.placed = null;
    this.combobox(false);
  }

  /** The editor told as a combobox with this list (COMBOBOX), while it shows; its own role given back after. */
  private combobox(on: boolean) {
    const dom = this.view.dom;
    if (!on) {
      if (this.roleWas === undefined) return;
      for (const name of COMBOBOX) dom.removeAttribute(name);
      if (this.roleWas !== null) dom.setAttribute('role', this.roleWas);
      this.roleWas = undefined;
      return;
    }
    if (this.roleWas === undefined) this.roleWas = dom.getAttribute('role');
    dom.setAttribute('role', 'combobox');
    dom.setAttribute('aria-expanded', 'true');
    dom.setAttribute('aria-controls', this.dom.id);
    dom.setAttribute('aria-autocomplete', 'list');
    const active = this.items[this.active]?.el.id;
    if (active) dom.setAttribute('aria-activedescendant', active);
    else dom.removeAttribute('aria-activedescendant');
  }

  /** Ask the library for the query, once typing rests; what comes back is shown if it is still the query. */
  private ask(p: PickerState) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const refs = references(this.ctx);
    if (this.library?.query !== p.query) this.library = null;
    if (!refs || p.query.length < LIBRARY_MIN || this.library) return;
    const asking = ++this.asking;
    this.timer = setTimeout(() => {
      this.timer = null;
      void refs.search(p.query, WORKSPACE_BIBLIOGRAPHY).then((r) => {
        if (asking !== this.asking || this.view.isDestroyed) return;
        this.library = { query: p.query, label: r.label, items: r.items.filter((m) => !(m.key && this.bib.entries.has(m.key))) };
        const now = this.shown;
        if (now && now.query === p.query) {
          this.fill(now);
          this.place();
        }
      }, () => undefined);
    }, LIBRARY_WAIT_MS);
  }

  private option(label: string, key: string, testid: string, i: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'format-pandoc-citation-option';
    el.setAttribute('role', 'option');
    el.id = `${this.dom.id}-${i}`;
    el.dataset.testid = testid;
    const who = document.createElement('span');
    who.className = 'format-pandoc-citation-option-label';
    who.textContent = label;
    const k = document.createElement('span');
    k.className = 'format-pandoc-citation-option-key';
    k.textContent = key;
    el.append(who, k);
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.active = i;
      this.pick();
    });
    return el;
  }

  private fill(p: PickerState) {
    const was = this.items[this.active];
    this.dom.replaceChildren();
    // What the document numbers first, where the query names it (its label, kind or caption): `@fig` lists the figures.
    const q = p.query.toLowerCase();
    const numbered = [...crossrefsOf(this.view.state.doc).values()].filter((r) => !q || r.id.toLowerCase().includes(q) || CROSSREF_KINDS[r.kind]!.toLowerCase().startsWith(q) || (q.length > 1 && r.caption.toLowerCase().includes(q)));
    const refs: Option[] = numbered.map((ref, i) => ({ ref, el: this.option(crossrefDescription(ref), `@${ref.id}`, `crossref-option:${ref.id}`, i) }));
    const own: Option[] = [...refs, ...this.bib.search(p.query).map((entry, i) => ({ entry, el: this.option(describeEntry(entry) || entry.key, `@${entry.key}`, `citation-option:${entry.key}`, refs.length + i) }))];
    const lib = this.library?.query === p.query ? this.library : null;
    // Its own key, if it has one, and its library, where matches come from more than one.
    const side = (m: ReferenceMatch) => [m.key ? `@${m.key}` : '', m.library ?? ''].filter(Boolean).join(' · ');
    const theirs: Option[] = (lib?.items ?? []).map((match, j) => ({ match, el: this.option(describeMatch(match) || match.id, side(match), `citation-library:${match.id}`, own.length + j) }));
    this.items = [...own, ...theirs];
    for (const it of own) this.dom.append(it.el);
    if (theirs.length) {
      const head = document.createElement('div');
      head.className = 'format-pandoc-citation-picker-heading';
      head.dataset.testid = 'citation-library-heading';
      head.textContent = lib!.label ? `From ${lib!.label}` : 'From your library';
      this.dom.append(head);
      for (const it of theirs) this.dom.append(it.el);
    }
    // The one chosen stays chosen when the library's matches come in below.
    const keep = was ? this.items.findIndex((it) => (was.entry ? it.entry === was.entry : was.ref ? it.ref?.id === was.ref.id : it.match?.id === was.match?.id)) : -1;
    this.active = keep >= 0 ? keep : 0;
    this.highlight();
  }

  private highlight() {
    this.items.forEach((it, i) => {
      it.el.classList.toggle('format-pandoc-citation-active', i === this.active);
      it.el.setAttribute('aria-selected', String(i === this.active));
    });
    if (this.roleWas !== undefined) this.combobox(true);
    this.items[this.active]?.el.scrollIntoView?.({ block: 'nearest' });
  }

  private hide() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.dom.style.display = 'none';
    this.unplace();
    this.items = [];
  }

  get open(): boolean {
    return this.dom.style.display !== 'none' && this.items.length > 0;
  }

  key(e: KeyboardEvent): boolean {
    if (!this.open) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      this.active = (this.active + (e.key === 'ArrowDown' ? 1 : -1) + this.items.length) % this.items.length;
      this.highlight();
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      this.pick();
      return true;
    }
    if (e.key === 'Escape') {
      const p = this.shown;
      if (p) this.view.dispatch(this.view.state.tr.setMeta(pickerKey, { dismiss: p.from } satisfies PickerMeta));
      return true;
    }
    return false;
  }

  private pick() {
    const p = this.shown;
    const it = this.items[this.active];
    if (!p || !it) return;
    if (it.match) return this.pickFromLibrary(p, it.match);
    this.view.dispatch(this.cite(this.view.state.tr, p, it.ref ? it.ref.id : it.entry.key).scrollIntoView());
    this.hide();
  }

  /** The citation of `key` in place of what was typed from `from` to `to` (positions in `tr.doc` as it is now). */
  private cite(tr: Transaction, p: { from: number; to: number; bracketed: boolean }, key: string): Transaction {
    const type = tr.doc.type.schema.nodes[CITE]!;
    const dash = tr.doc.textBetween(p.from, p.from + 1) === '-' ? '-' : '';
    // Only this replacement maps `to`: steps already in the transaction (the header, 0177) were before it was found.
    const start = tr.steps.length;
    if (p.bracketed) {
      tr.insertText(`${dash}${citeKey(key)}`, p.from, p.to);
    } else {
      const from = p.from + dash.length;
      tr.replaceWith(from, p.to, type.create({ text: citeKey(key) }, null, tr.doc.resolve(from).marks()));
      tr.setSelection(TextSelection.create(tr.doc, tr.mapping.slice(start).map(p.to)));
    }
    return tr;
  }

  /** An item of the library: its entry put in the bibliography first, then cited where its key was typed, if that is still there. */
  private pickFromLibrary(p: PickerState, match: ReferenceMatch) {
    const refs = references(this.ctx);
    if (!refs) return;
    const pending: Pending = { id: ++this.nextPending, from: p.from, to: p.to, typed: this.view.state.doc.textBetween(p.from, p.to), bracketed: p.bracketed };
    this.view.dispatch(this.view.state.tr.setMeta(pickerKey, { pending, dismiss: p.from } satisfies PickerMeta));
    this.hide();
    const settle = (tr: Transaction) => tr.setMeta(pickerKey, { settled: pending.id } satisfies PickerMeta);
    void refs.cite(match.id, null).then(({ key, file }) => {
      if (this.view.isDestroyed) return;
      const now = pickerKey.getState(this.view.state)?.pending.find((x) => x.id === pending.id);
      const { state } = this.view;
      if (!now || now.from > now.to || state.doc.textBetween(now.from, now.to) !== now.typed) {
        this.view.dispatch(settle(state.tr));
        return;
      }
      const tr = state.tr;
      // The header first, if it does not name the file the entry went into: positions after it are mapped.
      if (!this.bib.reads(file) && this.ctx.path && !addToHeader(tr, relativeTarget(this.ctx.path, file))) {
        this.ctx.ui.notify?.(`${match.title || key} is in ${file}: add it to the header’s bibliography to cite it.`, 'warn');
      }
      this.cite(tr, { from: tr.mapping.map(now.from, 1), to: tr.mapping.map(now.to, -1), bracketed: now.bracketed }, key);
      // The header is kept from what is typed in the page; naming the bibliography there is done on purpose.
      this.view.dispatch(settle(tr).setMeta(DELIBERATE_EDIT, true).scrollIntoView());
      void this.bib.refresh(this.view.state.doc, 0);
    }).catch((e: unknown) => {
      if (this.view.isDestroyed) return;
      this.view.dispatch(settle(this.view.state.tr));
      this.ctx.ui.notify?.(e instanceof Error ? e.message : String(e), 'warn');
    });
  }

  /**
   * An item of a library cited at the cursor, as a panel asks (0177, step 2): its entry put in the bibliography first,
   * then `[@key]` where the cursor was (in place of what was selected), or the key alone, after a `;` where another
   * is before it, inside brackets already open. Whether it was; rejects, saying why, where it cannot be.
   */
  async insertFromLibrary(id: string, at?: number): Promise<boolean> {
    const refs = references(this.ctx);
    const view = this.view;
    if (!refs || view.isDestroyed || !view.editable) return false;
    // Where the cursor was as the document last closed (0179: cited from an item's page): there, once the document is.
    if (at !== undefined) {
      if (at > view.state.doc.content.size) return false;
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at))));
    }
    const { state } = view;
    const { from, to, $from } = state.selection;
    if (!$from.parent.inlineContent || $from.parent.type.spec.code || inCode(state, from, to) || !$from.sameParent(state.selection.$to)) {
      throw new Error('Put the cursor in the text (not in code) to cite there.');
    }
    const pending: Pending = { id: ++this.nextPending, from, to, typed: state.doc.textBetween(from, to), bracketed: insideBrackets(textBefore(state, from)) };
    view.dispatch(state.tr.setMeta(pickerKey, { pending } satisfies PickerMeta));
    const settle = (tr: Transaction) => tr.setMeta(pickerKey, { settled: pending.id } satisfies PickerMeta);
    let got: { key: string; file: string };
    try {
      got = await refs.cite(id, null);
    } catch (e) {
      if (!view.isDestroyed) view.dispatch(settle(view.state.tr));
      throw e;
    }
    if (view.isDestroyed) return false;
    const { key, file } = got;
    const now = pickerKey.getState(view.state)?.pending.find((x) => x.id === pending.id);
    if (!now || now.from > now.to || view.state.doc.textBetween(now.from, now.to) !== now.typed) {
      view.dispatch(settle(view.state.tr));
      throw new Error(`@${key} is in ${file}, but the text where it was to go changed meanwhile.`);
    }
    const tr = view.state.tr;
    if (!this.bib.reads(file) && this.ctx.path && !addToHeader(tr, relativeTarget(this.ctx.path, file))) {
      this.ctx.ui.notify?.(`${key} is in ${file}: add it to the header’s bibliography to cite it.`, 'warn');
    }
    const a = tr.mapping.map(now.from, -1);
    const b = Math.max(a, tr.mapping.map(now.to, -1));
    if (now.bracketed) {
      const $a = tr.doc.resolve(a);
      const before = tr.doc.textBetween($a.start(), a).trimEnd();
      const sep = !before || /[[;]$/.test(before) ? '' : '; ';
      tr.insertText(`${sep}${citeKey(key)}`, a, b);
    } else {
      const type = tr.doc.type.schema.nodes[CITE]!;
      tr.replaceWith(a, b, type.create({ text: `[${citeKey(key)}]` }, null, tr.doc.resolve(a).marks()));
      tr.setSelection(TextSelection.create(tr.doc, a + 1));
    }
    view.dispatch(settle(tr).setMeta(DELIBERATE_EDIT, true).scrollIntoView());
    view.focus();
    void this.bib.refresh(view.state.doc, 0);
    return true;
  }

  /**
   * A quotation from a source written at the cursor (0215: a passage of a PDF, Quote), with its citation: by an item
   * of a library (its entry put in the bibliography first, as citing it from the Library does) or a key the
   * workspace's bibliography has. Where the cursor was as the document last closed, once it is open again (`at`).
   */
  async quoteFromSource(q: Quotation, at?: number): Promise<boolean> {
    const refs = references(this.ctx);
    const view = this.view;
    if (view.isDestroyed || !view.editable) return false;
    if (at !== undefined) {
      if (at > view.state.doc.content.size) return false;
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at))));
    }
    const { from, to, $from } = view.state.selection;
    if (!$from.parent.inlineContent || $from.parent.type.spec.code || inCode(view.state, from, to) || !$from.sameParent(view.state.selection.$to)) {
      throw new Error('Put the cursor in the text (not in code) to quote there.');
    }
    let key = q.key ?? null;
    let file: string | null = null;
    if (!key && q.id) {
      if (!refs) return false;
      ({ key, file } = await refs.cite(q.id, null));
    }
    if (!key) throw new Error('Nothing to cite the quotation by.');
    if (view.isDestroyed) return false;
    const marks = view.state.selection.$from.marks();
    const tr = writeQuotation(view.state, q.text, key, q.locator, (text) => view.state.schema.nodes[CITE]!.create({ text }, null, marks));
    if (!tr) return false;
    if (file && !this.bib.reads(file) && this.ctx.path && !addToHeader(tr, relativeTarget(this.ctx.path, file))) {
      this.ctx.ui.notify?.(`${key} is in ${file}: add it to the header’s bibliography to cite it.`, 'warn');
    }
    tr.setSelection(TextSelection.near(tr.doc.resolve(tr.mapping.map(to, 1))));
    view.dispatch(tr.setMeta(DELIBERATE_EDIT, true).scrollIntoView());
    view.focus();
    void this.bib.refresh(view.state.doc, 0);
    return true;
  }

  destroy() {
    if (this.timer) clearTimeout(this.timer);
    this.asking++;
    this.off();
    this.offInsert();
    this.view.dom.removeEventListener('focus', this.onFocus);
    this.unplace();
    this.dom.remove();
  }
}

/** The picker, and an in-text citation finished by Enter (no space typed after it). */
export function citationPlugins(ctx: EditorContext): Plugin[] {
  const bib = bibliographyOf(ctx);
  let picker: PickerView | null = null;
  return [
    new Plugin<PickerPluginState>({
      key: pickerKey,
      state: {
        init: () => ({ open: null, dismissed: null, pending: [] }),
        apply(tr, prev, _old, state) {
          const meta = tr.getMeta(pickerKey) as PickerMeta | undefined;
          let dismissed = prev.dismissed;
          if (meta?.dismiss !== undefined) dismissed = meta.dismiss;
          else if (dismissed !== null && tr.docChanged) dismissed = tr.mapping.map(dismissed);
          // Picks waiting for the library, followed through every edit (what is typed just before or after them stays out).
          // A point (a citation asked for from a panel, at the cursor) stays before what is typed at it.
          let pending = tr.docChanged ? prev.pending.map((x) => ({ ...x, from: tr.mapping.map(x.from, x.from === x.to ? -1 : 1), to: tr.mapping.map(x.to, -1) })) : prev.pending;
          if (meta?.pending) pending = [...pending, meta.pending];
          if (meta?.settled !== undefined) pending = pending.filter((x) => x.id !== meta.settled);
          // Opened by one's own typing, and kept open while the typed key goes on.
          if (!prev.open && (!tr.docChanged || ctx.isRemote(tr))) return { open: null, dismissed, pending };
          if (prev.open && !tr.docChanged && !tr.selectionSet && !meta) return prev;
          return { open: pickerFor(state, dismissed), dismissed, pending };
        },
      },
      view: (view) => (picker = new PickerView(view, bib, ctx)),
      props: {
        // An item dragged from a library's panel (0177, step 2): cited where it lands, as Cite does at the cursor.
        handleDrop(view, event) {
          const id = event.dataTransfer?.getData(REFERENCE_DRAG_TYPE);
          if (!id || !picker || !view.editable) return false;
          event.preventDefault();
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (!at) return true;
          view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at.pos))));
          view.focus();
          picker.insertFromLibrary(id).catch((e: unknown) => ctx.ui.notify?.(e instanceof Error ? e.message : String(e), 'warn'));
          return true;
        },
        handleKeyDown(view, e) {
          if (picker?.key(e)) {
            e.preventDefault();
            return true;
          }
          if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && view.state.selection.empty) {
            // Convert, then let Enter go on to the keymap with the new state.
            const tr = bareCitation(view.state, view.state.selection.from);
            if (tr) view.dispatch(tr);
          }
          return false;
        },
      },
    }),
  ];
}
