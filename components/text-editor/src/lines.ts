// The client side of the `lines` layout hint: source files edited in ProseMirror,
// one node per line (see components/format-text). Highlighting runs CodeMirror's
// parsers over the document text, outside any CodeMirror editor, and shows the
// result as decorations, so remote cursors and presence work as in prose. CodeMirror's parsers come with CodeMirror, when a
// lines document is first highlighted (codemirrorLater.ts, 0997): until then, the file is shown unhighlighted.
import type { DocumentLines } from '@kuraa-writer/format-kit';
import type { Node as PMNode, NodeType, Schema, Slice } from 'prosemirror-model';
import { Plugin, PluginKey, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { Mapping, StepMap } from 'prosemirror-transform';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap } from 'prosemirror-commands';
import type { TreeFragment, Tree } from '@lezer/common';
import { codemirror, loadCodemirror } from './codemirrorLater.js';
import { historyKeys } from './editing.js';

/** What a type's documents are as lines (0428 §1: `DocumentType.lines`). */
type Lines = DocumentLines;

/** Files longer than this are shown without highlighting. */
const MAX_HIGHLIGHT = 2_000_000;

/** The document as text (lines joined by '\n'), and where each line starts in the text and in the document. */
function textOf(doc: PMNode): { text: string; textStarts: number[]; docStarts: number[] } {
  const parts: string[] = [];
  const textStarts: number[] = [];
  const docStarts: number[] = [];
  let text = 0;
  doc.forEach((line, offset) => {
    textStarts.push(text);
    docStarts.push(offset + 1);
    const content = line.textContent;
    parts.push(content);
    text += content.length + 1;
  });
  return { text: parts.join('\n'), textStarts, docStarts };
}

function changedRange(a: string, b: string) {
  const min = Math.min(a.length, b.length);
  let from = 0;
  while (from < min && a.charCodeAt(from) === b.charCodeAt(from)) from++;
  let toA = a.length;
  let toB = b.length;
  while (toA > from && toB > from && a.charCodeAt(toA - 1) === b.charCodeAt(toB - 1)) {
    toA--;
    toB--;
  }
  return { fromA: from, toA, fromB: from, toB };
}

interface Highlight {
  text: string;
  language: string | undefined;
  fragments: readonly TreeFragment[];
  decorations: DecorationSet;
  /**
   * Each line as it is shown: its length, and its marks by where they are in it. After a change, the
   * lines that read the same at the start and at the end keep the decorations they have (0136).
   */
  lines: string[];
  /** Where each line started in the document these are for, and that document's size. */
  docStarts: number[];
  size: number;
}

/** The language a lines document is highlighted as: fixed by the type, or from the file's path and first line. */
export function languageFor(hint: Lines, path: string, doc: PMNode): string | undefined {
  return hint.language ?? hint.languageOf?.(path, doc.firstChild?.textContent ?? '');
}

const highlightKey = new PluginKey<Highlight>('lines-highlight');

/**
 * Syntax highlighting for a lines document, re-parsing incrementally after each change.
 *
 * The decorations too are changed only where they differ (0136). Making the whole set again on every
 * keystroke cost a quarter of a second in a file of 5,000 lines and eight seconds in one of 20,000:
 * ProseMirror places each decoration by looking through all of them for every line. Now the marks
 * are worked out for every line (which is quick), compared with what each line had, and only the
 * lines between the first and the last that differ are given new decorations; the rest are moved
 * with the text. A change that makes text far from it read differently (a string or a comment
 * opened) differs to the end, and is all made again there, as before.
 */
export function highlightPlugin(hint: Lines, path: string): Plugin<Highlight> {
  const compute = (doc: PMNode, previous: Highlight | null): Highlight => {
    const { text, textStarts, docStarts } = textOf(doc);
    const size = doc.content.size;
    const language = languageFor(hint, path, doc);
    const cm = codemirror();
    const lang = cm?.language(language);
    if (!cm || !lang || text.length > MAX_HIGHLIGHT) return { text, language, fragments: [], decorations: DecorationSet.empty, lines: [], docStarts, size };
    // Earlier parse trees are reusable only for the same language (a #! line may have changed it).
    const same = previous && previous.language === language ? previous : null;
    let fragments = same ? same.fragments : [];
    if (same && fragments.length) fragments = cm.TreeFragment.applyChanges(fragments, [changedRange(same.text, text)]);
    const tree: Tree = lang.parser.parse(text, fragments);
    // Each line's marks, by where they are in the line; highlightTree reports ranges in order. A mark over
    // several lines (a string, a comment) is each line's part of it.
    const count = textStarts.length;
    const endOf = (l: number) => (l + 1 < count ? textStarts[l + 1]! - 1 : text.length);
    const marks: ([number, number, string][] | undefined)[] = new Array<[number, number, string][] | undefined>(count);
    let line = 0;
    cm.highlightTree(tree, cm.highlighter, (from, to, classes) => {
      while (line + 1 < count && textStarts[line + 1]! <= from) line++;
      while (line > 0 && textStarts[line]! > from) line--;
      let a = from;
      for (let l = line; l < count && a < to; l++) {
        const start = textStarts[l]!;
        if (a < start) a = start;
        const b = Math.min(to, endOf(l));
        if (b > a) (marks[l] ??= []).push([a - start, b - start, classes]);
      }
    });
    const lines = new Array<string>(count);
    for (let l = 0; l < count; l++) {
      const length = endOf(l) - textStarts[l]!;
      const m = marks[l];
      lines[l] = m ? `${length}:${m.map((x) => `${x[0]} ${x[1]} ${x[2]}`).join(',')}` : String(length);
    }
    const decorate = (fromLine: number, toLine: number): Decoration[] => {
      const out: Decoration[] = [];
      for (let l = fromLine; l < toLine; l++) {
        for (const [a, b, classes] of marks[l] ?? []) out.push(Decoration.inline(docStarts[l]! + a, docStarts[l]! + b, { class: classes }));
      }
      return out;
    };
    const made = (decorations: DecorationSet): Highlight => ({ text, language, fragments: cm.TreeFragment.addTree(tree, fragments), decorations, lines, docStarts, size });
    if (!same || same.lines.length === 0) return made(DecorationSet.create(doc, decorate(0, count)));

    // The lines that read as they did, from the start and from the end: theirs are kept.
    const was = same.lines;
    const most = Math.min(was.length, count);
    let head = 0;
    while (head < most && was[head] === lines[head]) head++;
    let tail = 0;
    while (tail < most - head && was[was.length - 1 - tail] === lines[count - 1 - tail]) tail++;
    // What is between them, in the document as it was and as it is. Up to it nothing has moved.
    const start = head < was.length ? same.docStarts[head]! - 1 : same.size;
    const wasEnd = tail > 0 ? same.docStarts[was.length - tail]! - 1 : same.size;
    const end = tail > 0 ? docStarts[count - tail]! - 1 : size;
    if (wasEnd === start && end === start) return made(same.decorations);
    // The lines kept move with the text; those between are dropped (their place is replaced), and made again.
    const moved = same.decorations.map(new Mapping([new StepMap([start, wasEnd - start, end - start])]), doc);
    return made(moved.add(doc, decorate(head, count - tail)));
  };
  return new Plugin<Highlight>({
    key: highlightKey,
    state: {
      init: (_, state) => compute(state.doc, null),
      // Its language come, or CodeMirror's parsers (below): made again from the start, with it.
      apply: (tr, value, _old, state) => (tr.getMeta(highlightKey) === 'loaded' ? compute(state.doc, null) : tr.docChanged ? compute(state.doc, value) : value),
    },
    props: { decorations: (state) => highlightKey.getState(state)?.decorations },
    // A language not loaded yet (they load as first wanted, 0336), or CodeMirror not yet (0997): asked for, and the file
    // highlighted once it comes. Asked again as the language changes (a #! line written).
    view: (view) => {
      let asked: string | undefined;
      let gone = false;
      const ask = () => {
        const name = highlightKey.getState(view.state)?.language;
        const cm = codemirror();
        if (!name || name === asked || (cm && !cm.languagePending(name))) return;
        asked = name;
        loadCodemirror().then((c) => c.loadLanguage(name)).then((l) => {
          if (l && !gone && highlightKey.getState(view.state)?.language === name) view.dispatch(view.state.tr.setMeta(highlightKey, 'loaded'));
        }, () => undefined);
      };
      ask();
      return { update: ask, destroy: () => void (gone = true) };
    },
  });
}

/** The indentation the file uses: a tab, or its smallest run of leading spaces. */
function indentUnit(doc: PMNode, language?: string): string {
  let tabs = 0;
  let spaced = 0;
  let smallest = Infinity;
  let seen = 0;
  doc.forEach((line) => {
    if (seen++ > 2000) return;
    const lead = /^[ \t]*/.exec(line.textContent)![0];
    if (!lead || lead.length === line.textContent.length) return;
    if (lead.startsWith('\t')) tabs++;
    else {
      spaced++;
      if (lead.length >= 2) smallest = Math.min(smallest, lead.length);
    }
  });
  if (tabs > spaced) return '\t';
  if (smallest !== Infinity) return ' '.repeat(Math.min(smallest, 8));
  return ' '.repeat(language === 'python' || language === 'julia' ? 4 : 2);
}

/** Positions of the line nodes the selection touches. */
function selectedLines(state: EditorState, lineType: NodeType): number[] {
  const { from, to } = state.selection;
  const out: number[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type === lineType) out.push(pos);
    return false;
  });
  return out;
}

function lineCommands(schema: Schema, hint: Lines, path: string): Record<string, Command> {
  const lineType = schema.nodes[hint.line]!;
  const inLine = (state: EditorState) => state.selection.$from.parent.type === lineType;

  // A new line, indented like the one it came from.
  const newline: Command = (state, dispatch) => {
    if (!inLine(state)) return false;
    if (dispatch) {
      const tr = state.tr.deleteSelection();
      const $pos = tr.selection.$from;
      const line = $pos.parent;
      const indent = /^[ \t]*/.exec(line.textBetween(0, $pos.parentOffset))![0];
      tr.split($pos.pos, 1, [{ type: lineType, attrs: line.attrs }]);
      if (indent) tr.insertText(indent);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

  const indent: Command = (state, dispatch) => {
    if (!inLine(state)) return false;
    const unit = indentUnit(state.doc, languageFor(hint, path, state.doc));
    if (dispatch) {
      const lines = selectedLines(state, lineType);
      const tr = state.tr;
      if (state.selection.empty || lines.length < 2) tr.insertText(unit);
      else for (const pos of lines.reverse()) tr.insertText(unit, pos + 1);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

  const outdent: Command = (state, dispatch) => {
    if (!inLine(state)) return false;
    const unit = indentUnit(state.doc, languageFor(hint, path, state.doc));
    if (dispatch) {
      const tr = state.tr;
      for (const pos of selectedLines(state, lineType).reverse()) {
        const text = state.doc.nodeAt(pos)!.textContent;
        const n = text.startsWith('\t') ? 1 : Math.min(/^ */.exec(text)![0].length, unit === '\t' ? 4 : unit.length);
        if (n) tr.delete(pos + 1, pos + 1 + n);
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

  return { Enter: newline, 'Shift-Enter': newline, Tab: indent, 'Shift-Tab': outdent };
}

const NEWLINE = /\r\n|\r|\n/g;

function insertsNewline(trs: readonly Transaction[]): boolean {
  return trs.some((tr) => tr.steps.some((step) => {
    const slice = (step as { slice?: Slice }).slice;
    let found = false;
    slice?.content.descendants((n) => {
      if (n.isText && /[\r\n]/.test(n.text!)) found = true;
      return !found;
    });
    return found;
  }));
}

/** The terminator most lines use; '\n' if none do. */
function usualEol(doc: PMNode, attr: string): string {
  const counts = new Map<string, number>();
  doc.forEach((line, _, i) => {
    const eol = String(line.attrs[attr] ?? '');
    if (eol && i < doc.childCount - 1) counts.set(eol, (counts.get(eol) ?? 0) + 1);
  });
  let best = '\n';
  let most = 0;
  for (const [eol, n] of counts) if (n > most) [best, most] = [eol, n];
  return best;
}

/**
 * Text arriving with line breaks in it (pasted or dropped) becomes separate
 * lines, ended the way the file's lines usually are, as in other editors.
 */
function splitPlugin(schema: Schema, hint: Lines): Plugin {
  const lineType = schema.nodes[hint.line]!;
  return new Plugin({
    appendTransaction(trs, _old, state) {
      if (!insertsNewline(trs)) return null;
      const broken: { pos: number; node: PMNode }[] = [];
      state.doc.forEach((node, pos) => {
        if (/[\r\n]/.test(node.textContent)) broken.push({ pos, node });
      });
      if (!broken.length) return null;
      const tr = state.tr;
      const usual = usualEol(state.doc, hint.eolAttr);
      for (const { pos, node } of broken.reverse()) {
        let eol = String(node.attrs[hint.eolAttr] ?? '');
        for (const m of [...node.textContent.matchAll(NEWLINE)].reverse()) {
          const at = pos + 1 + m.index;
          tr.delete(at, at + m[0].length);
          tr.split(at, 1, [{ type: lineType, attrs: { ...node.attrs, [hint.eolAttr]: eol } }]);
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, [hint.eolAttr]: usual });
          eol = usual;
        }
      }
      return tr;
    },
  });
}

/** Everything a lines document needs in the editor, besides the session's plugins. */
export function linesPlugins(schema: Schema, hint: Lines, path: string, history: { undo: Command; redo: Command }): Plugin[] {
  return [
    highlightPlugin(hint, path),
    splitPlugin(schema, hint),
    keymap(lineCommands(schema, hint, path)),
    historyKeys(history),
    keymap(baseKeymap),
    // Copy lines as lines (the default puts a blank line between blocks).
    new Plugin({ props: { clipboardTextSerializer: (slice) => slice.content.textBetween(0, slice.content.size, '\n') } }),
  ];
}
