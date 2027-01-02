// What a document makes, drawn where it is written (0499): its references (`::: {#refs}`, where Pandoc puts the
// bibliography), its contents (`::: toc`), its lists of figures and tables (`::: lof`, `::: lot`), and the index of the
// terms marked in it (`::: index`, 1159). What the div
// holds is its title, edited as text; with nothing in it and no heading before it, the title renders give it is shown
// in its place. The list is drawn after it, not edited, and drawn again as the document changes (the numbers'
// decoration, crossrefs.ts, tells the view when, by `madeSignature`); a click on an entry goes to it.
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView, NodeView } from 'prosemirror-view';
import { parseAttrs } from '../attributes.js';
import { readCitation } from '../citations.js';
import { crossrefKind, crossrefsOf, crossrefWordsOf } from '../crossrefs.js';
import { MADE_TITLES, divKind, madeKind, type MadeKind } from '../divs.js';
import { indexTerms } from '../indexed.js';
import { classesOf } from '../looks.js';
import { bibliographyOf, describeEntry, type Bibliography } from './citations.js';

/** The kinds drawn by `MadeView`: a glossary is its own definition list, drawn as written. */
export const LISTED: readonly MadeKind[] = ['refs', 'toc', 'lof', 'lot', 'index'];

export const isListed = (attrs: string): boolean => {
  const k = madeKind(attrs);
  return !!k && LISTED.includes(k);
};

/** One entry of a made list: what it says, how deep it is (a heading's level), and where what it names is. */
export interface MadeEntry { text: string; level: number; pos: number | null; key?: string }

/**
 * The headings of a document for its contents: levels 1 to 3, not those marked `.unlisted`, nor one in a made div or
 * a callout (a heading it starts with is its title), nor one naming a theorem, as renders list them.
 */
function headings(doc: PMNode): MadeEntry[] {
  const out: MadeEntry[] = [];
  const names = new Set<number>();
  doc.descendants((node, pos) => {
    if (node.type.name === 'fenced_div') {
      const attrs = String(node.attrs.attrs);
      const kind = divKind(attrs)?.kind;
      if (madeKind(attrs) || kind === 'callout') return false;
      if (kind === 'theorem' && node.firstChild?.type.name === 'heading') names.add(pos + 1);
    }
    if (node.type.name !== 'heading') return node.isBlock && !node.isTextblock;
    if (names.has(pos)) return false;
    const level = Number(node.attrs.level) || 1;
    if (level <= 3 && !parseAttrs(String(node.attrs.attrs ?? '')).classes.includes('unlisted') && node.textContent.trim()) out.push({ text: node.textContent.trim(), level, pos });
    return false;
  });
  return out;
}

/** The keys a document cites, in the order first cited: not labels it numbers (`@fig-a`). */
export function citedKeys(doc: PMNode): string[] {
  const keys = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name === 'citation') for (const it of readCitation(String(node.attrs.text))?.items ?? []) if (!crossrefKind(it.key)) keys.add(it.key);
    return true;
  });
  return [...keys];
}

/** A made list's entries: the contents' headings, the figures or tables numbered, the works cited (by `bib`). */
export function madeEntries(doc: PMNode, kind: MadeKind, bib?: Bibliography): MadeEntry[] {
  if (kind === 'toc') return headings(doc);
  if (kind === 'lof' || kind === 'lot') {
    const words = crossrefWordsOf(doc);
    const want = kind === 'lof' ? 'fig' : 'tbl';
    return [...crossrefsOf(doc).values()].filter((r) => r.kind === want && !r.sub).map((r) => ({ text: `${words.title(r.kind)} ${r.number}${r.caption ? `${words.delim} ${r.caption}` : ''}`, level: 1, pos: r.pos }));
  }
  if (kind === 'index') return indexTerms(doc).map((t) => ({ text: t.times > 1 ? `${t.term} (${t.times})` : t.term, level: 1, pos: t.pos }));
  if (kind !== 'refs') return [];
  const keys = citedKeys(doc);
  const known = keys.map((key) => ({ key, e: bib?.entries.get(key) })).filter((x) => x.e);
  // As a bibliography lists them: by author, then year.
  known.sort((a, b) => (a.e!.authors[0] ?? a.e!.title).localeCompare(b.e!.authors[0] ?? b.e!.title) || a.e!.year.localeCompare(b.e!.year));
  const unknown = keys.filter((k) => !bib?.entries.has(k));
  return [
    ...known.map(({ key, e }) => ({ text: describeEntry(e!) || key, level: 1, pos: null, key })),
    ...unknown.map((key) => ({ text: `@${key}`, level: 1, pos: null, key })),
  ];
}

/** What a made list depends on, in a word (a hash): the decoration that tells its view to draw it again carries it. */
export function madeSignature(doc: PMNode, kind: MadeKind, pos: number): string {
  const entries = kind === 'refs' ? citedKeys(doc).join(' ') : madeEntries(doc, kind).map((e) => `${e.level}${e.text}`).join('\n');
  const said = `${untitled(doc, pos) ? 'u' : 't'}:${entries}`;
  let h = 5381;
  for (let i = 0; i < said.length; i++) h = ((h * 33) ^ said.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Whether a made div has no title: nothing written in it, and no heading straight before it. */
export function untitled(doc: PMNode, pos: number): boolean {
  const node = doc.nodeAt(pos);
  if (!node || node.textContent.trim()) return false;
  const $pos = doc.resolve(pos);
  const before = $pos.index() > 0 ? $pos.parent.child($pos.index() - 1) : null;
  return before?.type.name !== 'heading';
}

const el = (tag: string, className: string, text?: string): HTMLElement => {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** A made list: its title (what the div holds), then what the document makes of it. */
export class MadeView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private list: HTMLElement;
  private kind: MadeKind;
  private bib: Bibliography | null;
  private off: (() => void) | null = null;

  constructor(private node: PMNode, private view: EditorView, private getPos: () => number | undefined, ctx: EditorContext | undefined) {
    this.kind = madeKind(String(node.attrs.attrs))!;
    this.dom = el('div', 'format-pandoc-div format-pandoc-made');
    this.contentDOM = el('div', 'format-pandoc-made-title');
    this.list = el('div', 'format-pandoc-made-list');
    this.list.contentEditable = 'false';
    this.dom.append(this.contentDOM, this.list);
    this.bib = this.kind === 'refs' && ctx ? bibliographyOf(ctx) : null;
    if (this.bib) {
      this.off = this.bib.subscribe(() => this.draw());
      void this.bib.refresh(view.state.doc);
    }
    this.list.addEventListener('mousedown', (e) => e.preventDefault());
    this.list.addEventListener('click', (e) => {
      const at = Number((e.target as Element).closest<HTMLElement>('[data-pos]')?.dataset.pos);
      if (Number.isNaN(at)) return;
      const doc = this.view.state.doc;
      if (at >= doc.content.size) return;
      this.view.dispatch(this.view.state.tr.setSelection(TextSelection.near(doc.resolve(at + 1))).scrollIntoView());
      this.view.focus();
    });
    this.draw();
  }

  private draw(): void {
    const attrs = String(this.node.attrs.attrs);
    this.dom.dataset.attrs = attrs;
    this.dom.dataset.made = this.kind;
    this.dom.dataset.testid = `made:${this.kind}`;
    const classes = classesOf(attrs);
    if (classes) this.dom.dataset.classes = classes;
    else delete this.dom.dataset.classes;
    const pos = this.getPos();
    const doc = this.view.state.doc;
    const none = pos !== undefined && untitled(doc, pos);
    this.dom.toggleAttribute('data-untitled', none);
    this.dom.style.setProperty('--format-pandoc-made-title', JSON.stringify(MADE_TITLES[this.kind]));
    const entries = madeEntries(doc, this.kind, this.bib ?? undefined);
    this.list.replaceChildren();
    if (!entries.length) {
      this.list.append(el('div', 'format-pandoc-made-empty', {
        refs: 'Nothing cited yet: the works cited will be listed here.',
        toc: 'No headings yet: the contents will be listed here.',
        lof: 'No numbered figures yet: they will be listed here.',
        lot: 'No numbered tables yet: they will be listed here.',
        index: 'No terms marked yet: words marked [so]{.index} will be listed here.',
        glossary: '',
      }[this.kind]));
      return;
    }
    for (const e of entries) {
      const row = el('div', 'format-pandoc-made-entry', e.text);
      row.style.setProperty('--format-pandoc-made-level', String(e.level - 1));
      if (e.pos !== null) row.dataset.pos = String(e.pos);
      if (e.key && this.bib?.loaded && !this.bib.entries.has(e.key)) {
        row.classList.add('format-pandoc-made-unknown');
        row.title = `Not in the bibliography: ${e.key}`;
      }
      this.list.append(row);
    }
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type || madeKind(String(node.attrs.attrs)) !== this.kind) return false;
    this.node = node;
    if (this.bib) void this.bib.refresh(this.view.state.doc);
    this.draw();
    return true;
  }

  stopEvent(e: Event): boolean {
    return this.list.contains(e.target as Node);
  }

  ignoreMutation(m: { target: Node; type: string }): boolean {
    return m.type !== 'selection' && this.list.contains(m.target);
  }

  destroy(): void {
    this.off?.();
  }
}
