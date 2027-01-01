// `[[` (0182): typed in the rich view, a list of the workspace's documents by
// title, narrowed by what is typed after it; one chosen puts a link to it there,
// `<doc:id>`. A document with no id yet is given one first (in its header, by
// the core, as a change of its own), where the person may change it; where they
// may not, the link is a relative path to it, as before. The list is a popover of the window's (0417), placed by the
// shell at the `[[` and kept there as the page scrolls; focus stays in the text, whose keys move in it.
import type { Elsewhere, FeatureWindow, NavigationFile, PageFiles, WindowTransient } from '@kuraa-writer/page-kit';
import { documentIdFields, isImportPath, newDocumentId, relativeTarget } from '@kuraa-writer/feature-kit/workspace';
import type { Mark, Node as PMNode } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';
import { Plugin, PluginKey } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { h, render } from 'vue';
import type { FileIcon } from '@kuraa-writer/feature-kit';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';
import { S } from './strings.js';

/** `[[` and what is typed after it, up to the cursor: no bracket, no line break. */
const AT_CURSOR = /\[\[([^[\]\n]{0,80})$/;
/** How many documents the list shows. */
const SHOWN = 8;

interface Open {
  /** Where `[[` begins, and the cursor. */
  from: number;
  to: number;
  query: string;
}

interface PickerState {
  open: Open | null;
  /** Where a list closed with Escape began: not opened there again until the `[[` is gone. */
  dismissed: number | null;
  /** Where links chosen go, while what they link to is given an id. */
  pending: { token: number; at: number }[];
}

interface PickerMeta {
  dismiss?: number | null;
  pending?: { token: number; at: number } | { token: number; at: number }[];
  settled?: number | number[];
}

export interface PickerDeps {
  /** The id a document carries now, as the host reads it (not the lookup, which may be a moment behind); null for none. */
  idOf(path: string): Promise<string | null>;
  /** The id of a document, as the lookup last said, if it has one. */
  knownId(path: string): string | null;
  /** The lookup asked again (after a document was given an id). */
  reload(): Promise<void>;
  /** A document's headings as it is now (the host reads it), to link to one. */
  headings(path: string): Promise<{ anchor: string; text: string; level: number }[]>;
}

/** What a list offers: a document, or a heading in one (typed after `#`: `Storm#harb`). */
export interface Option {
  file: NavigationFile;
  heading?: { anchor: string; text: string; level: number };
}

/**
 * What the list offers for what is typed: the documents that match it; or, with a `#` in it, the headings of the
 * document that best matches what is before it, those whose words or identifier hold what is after it (asked of the
 * host, so a moment later).
 */
export function optionsFor(files: readonly NavigationFile[], query: string, here: string, deps: Pick<PickerDeps, 'headings'>): Option[] | Promise<Option[]> {
  const hash = query.indexOf('#');
  if (hash < 0) return matching(files, query, here).slice(0, SHOWN).map((file) => ({ file }));
  const file = matching(files, query.slice(0, hash), here)[0];
  if (!file) return [];
  const q = query.slice(hash + 1).trim().toLocaleLowerCase();
  return deps.headings(file.path).then(
    (hs) => hs.filter((h) => !q || h.text.toLocaleLowerCase().includes(q) || h.anchor.includes(q)).slice(0, SHOWN).map((heading) => ({ file, heading })),
    () => [],
  );
}

/** An option drawn in a list: its document's icon (0413, 1118; a heading has none), its title (a heading's after its document's), and where it is. */
export function optionElement(o: Option, typeIcon?: LinkEditor['typeIcon']): HTMLElement {
  const el = document.createElement('div');
  el.className = 'links-option';
  el.setAttribute('role', 'option');
  el.dataset.testid = `link-option:${o.file.path}${o.heading ? `#${o.heading.anchor}` : ''}`;
  const title = document.createElement('span');
  title.className = 'links-option-title';
  title.textContent = o.heading ? `${'  '.repeat(Math.max(0, o.heading.level - 1))}${o.heading.text}` : titleOf(o.file);
  const where = document.createElement('span');
  where.className = 'links-option-path';
  // An import (0415) by where it is from, not by its place in .kuraa/imports.
  where.textContent = o.heading ? `${titleOf(o.file)} #${o.heading.anchor}` : isImportPath(o.file.path) ? S.imported : o.file.path;
  if (!o.heading) {
    const icon = document.createElement('span');
    icon.className = 'links-option-icon';
    render(h(DocIcon, { icon: o.file.icon, fallback: typeIcon?.(o.file.path) }), icon);
    el.append(icon);
  }
  el.append(title, where);
  return el;
}

const key = new PluginKey<PickerState>('kuraa-links-picker');

let tokens = 0;

/** What a kept place was among, to find it again: the words it held, and those just before and after it in its paragraph. */
interface Words {
  from: number;
  to: number;
  quote: string;
  before: string;
  after: string;
}
const words = new Map<number, Words>();
/** How much of the text around a place is kept to find it by. */
const AROUND = 40;

/** A textblock's text, each inline leaf one character, so an index in it is an offset from the block's start. */
const textOf = (node: PMNode) => node.textBetween(0, node.content.size, undefined, '\ufffc');

/** Where words are now, in a document: in the paragraph they were in, with as much of what was around them as is still there. */
function findWords(doc: PMNode, w: Words): { from: number; to: number } | null {
  const tries = [[w.before, w.after], [w.before.slice(-12), w.after.slice(0, 12)], [w.before.slice(-12), ''], ['', w.after.slice(0, 12)], ['', '']];
  for (const [before, after] of tries) {
    let found: { from: number; to: number } | null = null;
    let best = Infinity;
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true;
      const text = textOf(node);
      const needle = `${before}${w.quote}${after}`;
      for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + 1)) {
        const from = pos + 1 + i + before!.length;
        // Of several, the nearest to where it was.
        if (Math.abs(from - w.from) < best) {
          best = Math.abs(from - w.from);
          found = { from, to: from + w.quote.length };
        }
        if (!needle) break;
      }
      return false;
    });
    if (found && (w.quote || before || after)) return found;
  }
  return null;
}

/**
 * Places in the document kept while something is chosen (an id given, a document found): their tokens. Mapped through
 * what is typed here; and, as a room's edits arrive as the whole document put in again (which a mapped place does not
 * survive), by the words they held and were among, found again.
 */
export function keep(view: EditorView, ...range: [number, number?][]): number[] {
  const doc = view.state.doc;
  const kept = range.map(([from, to = from]) => {
    const $from = doc.resolve(from);
    const block = $from.parent.isTextblock ? $from.parent : null;
    const start = from - $from.parentOffset;
    const text = block ? textOf(block) : '';
    const sameBlock = block !== null && to <= start + block.content.size;
    const w: Words = {
      from, to,
      quote: sameBlock ? text.slice(from - start, to - start) : '',
      before: block ? text.slice(Math.max(0, from - start - AROUND), from - start) : '',
      after: sameBlock ? text.slice(to - start, to - start + AROUND) : '',
    };
    const token = ++tokens;
    words.set(token, w);
    return { token, at: from, to };
  });
  view.dispatch(view.state.tr.setMeta(key, { pending: kept.flatMap((k) => [{ token: k.token, at: k.at }, { token: -k.token, at: k.to }]) }).setMeta('addToHistory', false));
  return kept.map((k) => k.token);
}

/** Where kept places are now (null for one not found), and they are no longer kept. */
export function kept(view: EditorView, keptTokens: number[]): ({ from: number; to: number } | null)[] {
  const doc = view.state.doc;
  const pending = key.getState(view.state)?.pending ?? [];
  const at = keptTokens.map((t) => {
    const w = words.get(t);
    words.delete(t);
    const from = pending.find((p) => p.token === t)?.at;
    const to = pending.find((p) => p.token === -t)?.at;
    if (!w) return from === undefined ? null : { from, to: to ?? from };
    // Mapped, and still among the same words: there.
    if (from !== undefined && to !== undefined && to <= doc.content.size) {
      const $from = doc.resolve(from);
      const start = from - $from.parentOffset;
      const text = $from.parent.isTextblock ? textOf($from.parent) : '';
      if (text.slice(from - start, to - start) === w.quote && text.slice(0, from - start).endsWith(w.before.slice(-12))) return { from, to };
    }
    return findWords(doc, w);
  });
  if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, { settled: keptTokens.flatMap((t) => [t, -t]) }).setMeta('addToHistory', false));
  return at;
}

/**
 * What links' parts in an open document are given (0417 §3): made from its page context and the document
 * `editor.plugins` gives each contribution (client.ts).
 */
export interface LinkEditor {
  /** The open document's path. */
  path: string;
  /** The document is shown, not changed (a past version, or not this person's to change). */
  readOnly: boolean;
  /** The workspace's files, as navigation has them. */
  files(): NavigationFile[];
  /** The icon a file's type gives it (its `DocumentType.icon`), for one with none of its own. */
  typeIcon(path: string): FileIcon | undefined;
  /** The other workspaces this device holds (0415), where it holds any. */
  elsewhere(): Elsewhere | null;
  /** Files were made here: navigation looks again. */
  filesChanged(): void;
  /** A document's header fields set, by the core, as a change of its own. */
  setHeader(path: string, fields: { [key: string]: unknown }): Promise<void>;
  notify(text: string, kind?: 'info' | 'warn'): void;
  window: Pick<FeatureWindow, 'popover'>;
  /** An element made a target for workspace files dragged within the page (`ctx.files.dropTarget`, 0424). */
  dropTarget: PageFiles['dropTarget'];
  /** A link to a document by its id (and a heading in it), made in the open document's schema; null where its type has none (0428 §3). */
  docLink(id: string, anchor: string): PMNode | null;
  /** Words linked by a path, made as the open document's type makes a link (`semantics.make.link`, 0426 step 6); null where it has none. */
  pathLink(href: string, text: string): PMNode | null;
  /** The open document's type's link to an address, to put over words there (`semantics.make.linkMark`); null where it has none. */
  linkMark(href: string): Mark | null;
}

/** What a document is shown as in a list: its title, else its filename. */
export const titleOf = (file: NavigationFile): string => file.title || file.called || file.path.slice(file.path.lastIndexOf('/') + 1);

/**
 * The id to link to a document by: the one it carries, else one given it now (in its header, by the core, a change of
 * its own); null where it may not be given one (not this person's to change, or a header not to be read as fields),
 * and then the link is by its path, which works until it is moved, and the person is told so.
 */
export async function idFor(ctx: Pick<LinkEditor, 'setHeader' | 'notify'>, deps: Pick<PickerDeps, 'knownId' | 'idOf' | 'reload'>, file: NavigationFile): Promise<string | null> {
  const known = deps.knownId(file.path);
  if (known) return known;
  try {
    // The document as it is now: the lookup may be a moment behind, and an id it has must never be written over.
    const has = await deps.idOf(file.path);
    if (has) return has;
    const id = newDocumentId();
    await ctx.setHeader(file.path, documentIdFields(id));
    void deps.reload();
    return id;
  } catch {
    ctx.notify(S.byPath(titleOf(file)), 'info');
    return null;
  }
}
const pickers = new WeakMap<EditorView, PickerView>();

function openAt(state: EditorState, dismissed: number | null): Open | null {
  const { empty, $from, from } = state.selection;
  if (!empty || !$from.parent.inlineContent || $from.parent.type.spec.code) return null;
  if ($from.marks().some((m) => m.type.spec.code)) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
  const m = AT_CURSOR.exec(before);
  if (!m) return null;
  const at = from - m[0].length;
  if (at === dismissed) return null;
  return { from: at, to: from, query: m[1]! };
}

/**
 * The documents that match what is typed: the title's words begin with it first, then any that hold it; then the other
 * files shown here (a PDF, 1156), once something is typed.
 */
export function matching(files: readonly NavigationFile[], query: string, here: string): NavigationFile[] {
  const q = query.trim().toLocaleLowerCase();
  const docs = files.filter((f) => (q || f.title !== undefined) && f.path !== here && !f.cannotOpen);
  const shown = (f: NavigationFile) => titleOf(f).toLocaleLowerCase();
  const rank = (f: NavigationFile): number => {
    const r = byWords(f);
    return r >= 0 && f.title === undefined ? r + 10 : r;
  };
  const byWords = (f: NavigationFile): number => {
    if (!q) return 0;
    const t = shown(f);
    if (t.startsWith(q)) return 0;
    if (t.split(/[\s\-–—:,.;'‘’"“”()]+/).some((w) => w.startsWith(q))) return 1;
    if (t.includes(q)) return 2;
    if (f.path.toLocaleLowerCase().includes(q)) return 3;
    return -1;
  };
  return docs
    .map((f) => ({ f, r: rank(f) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || shown(a.f).localeCompare(shown(b.f)) || a.f.path.localeCompare(b.f.path))
    .map((x) => x.f);
}

class PickerView {
  /** The list, drawn in the popover while it is open. */
  private readonly dom: HTMLElement;
  /** The popover, while the list is shown. */
  private pop: WindowTransient | null = null;
  private items: Option[] = [];
  private active = 0;
  private shown: Open | null = null;
  /** Which asking of the host's for headings is the latest. */
  private asking = 0;

  constructor(private readonly view: EditorView, private readonly ctx: LinkEditor, private readonly deps: PickerDeps) {
    this.dom = document.createElement('div');
    this.dom.setAttribute('role', 'listbox');
    this.dom.setAttribute('aria-label', S.pickerLabel);
    // A click on the list leaves the cursor where it is.
    this.dom.addEventListener('mousedown', (e) => e.preventDefault());
    pickers.set(view, this);
  }

  update(): void {
    const open = key.getState(this.view.state)?.open ?? null;
    const opening = !!open && !this.pop?.open();
    const changed = opening || !open || !this.shown || open.query !== this.shown.query || open.from !== this.shown.from;
    this.shown = open;
    if (!open) return this.hide();
    if (opening) this.open();
    if (changed) this.fill(open);
    this.place();
  }

  /**
   * The popover opened, at the `[[`; focus left in the text. Closed by the shell (a press outside the text, another
   * opened), this `[[` is let be.
   */
  private open(): void {
    const pop = this.ctx.window.popover(() => this.at(), (el) => {
      el.append(this.dom);
    }, {
      label: S.pickerLabel, testid: 'link-picker', className: 'links-picker', role: 'presentation', focus: false,
      // A press in the text is the text's: the cursor moved there shows the list or not, as the `[[` says.
      owner: () => this.view.dom,
    });
    this.pop = pop;
    void pop.closed.then(() => {
      if (this.pop !== pop) return;
      this.pop = null;
      this.items = [];
      const shown = this.shown;
      if (shown && !this.view.isDestroyed) this.view.dispatch(this.view.state.tr.setMeta(key, { dismiss: shown.from }));
    });
  }

  /** Where the `[[` is on screen now. */
  private at(): { left: number; top: number; bottom: number } | null {
    const shown = this.shown;
    if (!shown || this.view.isDestroyed) return null;
    try {
      const at = this.view.coordsAtPos(shown.from);
      return { left: at.left, top: at.top, bottom: at.bottom };
    } catch {
      return null;
    }
  }

  private fill(open: Open): void {
    const options = optionsFor(this.ctx.files(), open.query, this.ctx.path, this.deps);
    const asking = ++this.asking;
    if (options instanceof Promise) {
      this.show([], S.looking);
      void options.then((o) => {
        if (asking !== this.asking || this.shown?.query !== open.query) return;
        this.show(o, S.noHeadingMatch);
        this.place();
      });
    } else this.show(options, S.noMatch);
  }

  private show(options: Option[], none: string): void {
    this.items = options;
    this.active = 0;
    this.dom.replaceChildren();
    if (!options.length) {
      const el = document.createElement('div');
      el.className = 'links-none';
      el.textContent = none;
      this.dom.append(el);
      return;
    }
    options.forEach((o, i) => {
      const el = optionElement(o, (path) => this.ctx.typeIcon(path));
      el.addEventListener('click', () => void this.choose(i));
      el.addEventListener('mousemove', () => this.highlight(i));
      this.dom.append(el);
    });
    this.highlight(0);
  }

  private highlight(i: number): void {
    this.active = i;
    [...this.dom.children].forEach((el, j) => {
      el.classList.toggle('links-option-active', j === i);
      el.setAttribute('aria-selected', String(j === i));
    });
    (this.dom.children[i] as HTMLElement | undefined)?.scrollIntoView?.({ block: 'nearest' });
  }

  /** Placed again at the `[[`, at the size it now has. */
  private place(): void {
    this.pop?.move();
  }

  private hide(): void {
    const pop = this.pop;
    this.pop = null;
    this.items = [];
    pop?.close('done');
  }

  /** Keys while the list is open: whether it took them. */
  key(e: KeyboardEvent): boolean {
    if (!this.shown) return false;
    if (e.key === 'Escape') {
      this.view.dispatch(this.view.state.tr.setMeta(key, { dismiss: this.shown.from }));
      return true;
    }
    if (!this.items.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const n = this.items.length;
      this.highlight((this.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      void this.choose(this.active);
      return true;
    }
    return false;
  }

  /** A document chosen: the `[[…` typed replaced by a link to it. */
  private async choose(i: number): Promise<void> {
    const option = this.items[i];
    const open = this.shown;
    if (!option || !open) return;
    const file = option.file;
    const title = titleOf(file);
    // What was typed goes; where the link goes is kept (through what is typed meanwhile: the id may take a moment).
    this.view.dispatch(this.view.state.tr.delete(open.from, open.to).setMeta(key, { dismiss: null }));
    const tokens = keep(this.view, [open.from]);
    const put = (make: (state: EditorState) => PMNode) => {
      if (this.view.isDestroyed) return;
      const [at] = kept(this.view, tokens);
      const state = this.view.state;
      this.view.dispatch(state.tr.insert(Math.min(at?.from ?? state.selection.from, state.doc.content.size), make(state)));
    };
    const anchor = option.heading?.anchor ?? '';
    const byPath = () => put((state) => this.ctx.pathLink(relativeTarget(this.ctx.path, file.path) + (anchor ? `#${anchor}` : ''), title) ?? state.schema.text(title));
    const linksById = !!this.ctx.docLink('', '');
    const id = linksById ? await idFor(this.ctx, this.deps, file) : null;
    const made = id ? this.ctx.docLink(id, anchor) : null;
    if (!made) return byPath();
    put(() => made);
  }

  destroy(): void {
    this.hide();
    pickers.delete(this.view);
  }
}

export function pickerPlugin(ctx: LinkEditor, deps: PickerDeps): Plugin<PickerState> {
  return new Plugin<PickerState>({
    key,
    state: {
      init: () => ({ open: null, dismissed: null, pending: [] }),
      apply(tr, prev, _old, state) {
        const meta = tr.getMeta(key) as PickerMeta | undefined;
        let dismissed = meta && 'dismiss' in meta ? (meta.dismiss ?? null) : prev.dismissed === null ? null : tr.mapping.map(prev.dismissed);
        // The `[[` dismissed is gone: the next one opens the list again.
        if (dismissed !== null && state.doc.textBetween(dismissed, Math.min(dismissed + 2, state.doc.content.size), '\n', '\ufffc') !== '[[') dismissed = null;
        const settled = meta?.settled === undefined ? [] : ([] as number[]).concat(meta.settled);
        const pending = [...prev.pending.map((p) => ({ token: p.token, at: tr.mapping.map(p.at, -1) })), ...(meta?.pending ? ([] as { token: number; at: number }[]).concat(meta.pending) : [])]
          .filter((p) => !settled.includes(p.token));
        return { open: ctx.readOnly ? null : openAt(state, dismissed), dismissed, pending };
      },
    },
    props: {
      handleKeyDown: (view, e) => pickers.get(view)?.key(e) ?? false,
      // Said on the editor: `[[` lists documents here (what a test waits for, as the editor is made again with the components on).
      attributes: { 'data-link-list': '' },
    },
    view: (view) => new PickerView(view, ctx, deps),
  });
}
