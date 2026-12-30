// Math typeset in the editor (0495): TeX, as Pandoc and Quarto read `$…$` and `$$…$$`, drawn by KaTeX where a look
// says `typeset: 'tex'`. Only the page shows it: the file keeps the TeX, and renders typeset it through Pandoc.
//
// KaTeX's code is loaded the first time a document has math (its styles are the editor's, client.ts; its fonts load as
// first used). It is run untrusted (`trust: false`:
// no \href, \url, \includegraphics or \html… of its own), so what a document's math draws is text and lines alone.
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView as PMView } from 'prosemirror-view';
import type { NodeLook } from '@kuraa-writer/prosemirror-kit';
import type { NodeViewContext } from './nodeviews.js';

type Katex = typeof import('katex').default;

let katex: Katex | null = null;
let loading: Promise<Katex> | null = null;

/** KaTeX, loaded once. */
export function loadKatex(): Promise<Katex> {
  return (loading ??= import('katex').then((m) => (katex = m.default)));
}

/** KaTeX, where it has loaded (null until then). */
export const katexLoaded = (): Katex | null => katex;

/** What typesetting gave: the formula drawn, the names it only defines (it draws nothing), or why it could not be. */
export type Typeset = { html: string } | { defines: string[] } | { error: string };

/**
 * TeX typeset by KaTeX with the document's definitions (`macros`, as documentMacros gives them). Its errors are said,
 * not drawn: the editor shows the TeX, and why, in its place.
 */
export function typesetTex(k: Katex, tex: string, display: boolean, macros: Record<string, string>): Typeset {
  try {
    // A copy: a definition in this formula is its own, as in TeX's group, not the next one's.
    const mine = { ...macros };
    const source = DEFINES.test(tex) ? asKatexDefinitions(tex) : tex;
    let defined: string[] = [];
    if (DEFINES.test(tex)) {
      // What it defines is among the document's (documentMacros read it there): typeset as it was, not as defined again.
      const own: Record<string, string> = {};
      k.renderToString(source, { globalGroup: true, throwOnError: true, trust: false, strict: 'ignore', macros: own });
      defined = Object.keys(own);
      for (const name of defined) delete mine[name];
    }
    const html = k.renderToString(source, { displayMode: display, throwOnError: true, trust: false, strict: 'ignore', output: 'htmlAndMathml', macros: mine });
    // Definitions alone draw nothing: said as what they define.
    if (defined.length && /<span class="katex-html" aria-hidden="true"><\/span>/.test(html)) return { defines: defined };
    return { html };
  } catch (e) {
    return { error: e instanceof Error ? e.message.replace(/^KaTeX parse error: /, '') : String(e) };
  }
}

/** A definition of TeX's that KaTeX reads, or one it does not that we say its way. */
export const DEFINES = /\\(?:newcommand|renewcommand|providecommand|def|gdef|edef|xdef|let|DeclareMathOperator|DeclarePairedDelimiter)\b/;

/**
 * `\DeclareMathOperator{\tr}{tr}`, which KaTeX does not know (LaTeX's amsmath, as Pandoc's PDF reads it), as the
 * `\newcommand` with `\operatorname` it means; the starred form's limits too.
 */
export function asKatexDefinitions(tex: string): string {
  return tex.replace(/\\DeclareMathOperator(\*?)\s*\{?\s*(\\[A-Za-z]+)\s*\}?\s*\{([^{}]*)\}/g, (_m, star: string, name: string, body: string) => `\\newcommand{${name}}{\\operatorname${star}{${body}}}`);
}

/** The definitions of each document, read once for each state of it. */
const read = new WeakMap<PMNode, { key: string; macros: Record<string, string> }>();

/**
 * What a document defines for its math, in its order: what the format says it defines outside its math (Pandoc's
 * `header-includes`), then each typeset block and chip whose TeX defines something (Quarto's way: a `$$` block of
 * `\newcommand`s). Read by KaTeX itself (`globalGroup`), so they mean what they would mean in it.
 */
export function documentMacros(k: Katex, doc: PMNode, looks: Record<string, NodeLook>, outside?: (doc: PMNode) => string): { key: string; macros: Record<string, string> } {
  const known = read.get(doc);
  if (known) return known;
  const parts: string[] = [];
  const before = outside?.(doc);
  if (before && DEFINES.test(before)) parts.push(before);
  doc.descendants((node) => {
    const look = looks[node.type.name];
    if (!look?.typeset) return true;
    const tex = look.kind === 'code' ? node.textContent : String(node.attrs[look.attr] ?? '');
    if (DEFINES.test(tex)) parts.push(tex);
    return look.kind !== 'atom';
  });
  const key = parts.join('\n');
  const macros: Record<string, string> = {};
  for (const part of parts) {
    try {
      // One at a time, so that one that cannot be read leaves the others.
      k.renderToString(asKatexDefinitions(part), { globalGroup: true, throwOnError: true, trust: false, strict: 'ignore', macros });
    } catch {
      // Its own error is shown where it is.
    }
  }
  const found = { key, macros };
  read.set(doc, found);
  return found;
}

/** Each view's typeset parts, and the definitions they were last drawn with: when those change, all are drawn again. */
const drawn = new WeakMap<PMView, { key: string; parts: Set<() => void> }>();

/** A typeset part of a view, drawn again as its document's definitions change. Gives what stops it. */
export function typesetPart(view: PMView, redraw: () => void): () => void {
  let mine = drawn.get(view);
  if (!mine) drawn.set(view, (mine = { key: '', parts: new Set() }));
  mine.parts.add(redraw);
  return () => mine.parts.delete(redraw);
}

/** The definitions a part of a view drew with: changed since the last, its other parts drawn again. */
export function drewWith(view: PMView, key: string, self: () => void): void {
  const mine = drawn.get(view);
  if (!mine || mine.key === key) return;
  mine.key = key;
  for (const redraw of mine.parts) if (redraw !== self) redraw();
}

/** The math typeset in a view, with what its document defines (0495). Null: KaTeX not loaded yet. */
export function typesetIn(view: PMView, ctx: Pick<NodeViewContext, 'looks' | 'texDefinitions'>, tex: string, display: boolean, self: () => void): ReturnType<typeof typesetTex> | null {
  const k = katexLoaded();
  if (!k) return null;
  const { key, macros } = documentMacros(k, view.state.doc, ctx.looks ?? {}, ctx.texDefinitions);
  const out = typesetTex(k, tex, display, macros);
  drewWith(view, key, self);
  return out;
}

/** Typeset HTML (KaTeX's, run untrusted) as the page's elements. */
export function typesetElement(html: string, tag: 'span' | 'div'): HTMLElement {
  const el = document.createElement(tag);
  el.className = 'editor-typeset';
  el.innerHTML = html;
  return el;
}
