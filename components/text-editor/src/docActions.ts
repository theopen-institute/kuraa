// What other panels do to the live document: put a past version in its place
// (as an edit, so everyone sees it and it can be undone), and find a search
// match in it. Free of Vue; the editor calls them on its ProseMirror view. How a match is found in a text is the page's
// one copy, feature-kit's (`matchInText`, `occurrences`, 0423 step 5), which the core reads too.
import type { DocumentType } from '@kuraa-writer/format-kit';
import { matchInText, occurrences, type MatchTarget } from '@kuraa-writer/page-kit';
import type { Node as PMNode } from 'prosemirror-model';
import { Selection, TextSelection, type Transaction, type EditorState } from 'prosemirror-state';

/**
 * A transaction that makes the document read as `text`, changing only what
 * differs (the blocks before and after a change stay as they are, with
 * everyone's cursors in them). Null if it already does.
 */
export function replaceWithText(state: EditorState, type: DocumentType, text: string): Transaction | null {
  const next = type.parse(text).doc;
  const r = minimalReplace(state.doc, next);
  return r && state.tr.replace(r.start, r.endA, next.slice(r.start, r.endB));
}

/** The smallest replace that turns `from` into `to`: positions in `from`, and the end of the slice of `to`; null where they are alike. */
export function minimalReplace(from: PMNode, to: PMNode): { start: number; endA: number; endB: number } | null {
  const start = from.content.findDiffStart(to.content);
  if (start === null) return null;
  let { a: endA, b: endB } = from.content.findDiffEnd(to.content)!;
  // When the change repeats nearby text, the end can run before the start.
  const overlap = start - Math.min(endA, endB);
  if (overlap > 0) {
    endA += overlap;
    endB += overlap;
  }
  return { start, endA, endB };
}

export type { MatchTarget };

/** The text of a node's textblocks, joined by newlines, with each character's document position (-1 between blocks). */
function textWithPositions(node: PMNode, offset: number): { text: string; pos: number[] } {
  let text = '';
  const pos: number[] = [];
  const visit = (n: PMNode, at: number) => {
    if (n.isText) {
      for (let i = 0; i < n.text!.length; i++) pos.push(at + i);
      text += n.text;
      return;
    }
    if (n.isTextblock && text) {
      text += '\n';
      pos.push(-1);
    }
    n.forEach((child, childOffset) => visit(child, at + 1 + childOffset));
  };
  if (node.isText) visit(node, offset);
  else node.forEach((child, childOffset) => visit(child, offset + 1 + childOffset));
  return { text, pos };
}

/** The `nth` occurrence (or the last there is) of `query` in a node, as a document range. */
function nthIn(node: PMNode, offset: number, query: string, caseSensitive: boolean, nth: number): { from: number; to: number } | null {
  const { text, pos } = textWithPositions(node, offset);
  const found = occurrences(text, query, caseSensitive).filter((i) => !pos.slice(i, i + query.length).includes(-1));
  if (!found.length) return null;
  const i = found[Math.min(nth, found.length - 1)]!;
  return { from: pos[i]!, to: pos[i + query.length - 1]! + 1 };
}

/**
 * Where a search match is in the live document. The match was found in the
 * document's text (by line); the text is serialized again here and the line
 * found (the nearest that has the phrase), then the block that holds it, then
 * the phrase inside that block (the same occurrence, counting from the block's
 * start). If the phrase is not in the block as the editor shows it (it was in
 * markup), the start of the block.
 */
export function locateMatch(type: DocumentType, doc: PMNode, target: MatchTarget): { from: number; to: number } | null {
  const text = type.serialize(doc);
  const found = matchInText(text, target);
  if (!found) return null;
  const { line, column, inLine, offset } = found;

  // A source file: one node per line.
  if (type.lines) {
    if (line < doc.childCount) {
      let at = 0;
      for (let i = 0; i < line; i++) at += doc.child(i).nodeSize;
      return nthIn(doc.child(line), at, target.query, target.caseSensitive, inLine.indexOf(column));
    }
    return null;
  }

  const parsed = type.parse(text);
  if (parsed.blocks.length === doc.childCount) {
    let k = parsed.blocks.findIndex((b) => offset >= b.from && offset < b.to);
    if (k < 0) k = parsed.blocks.length - 1;
    const block = parsed.blocks[k]!;
    const nth = occurrences(text.slice(block.from, offset), target.query, target.caseSensitive).length;
    let at = 0;
    for (let i = 0; i < k; i++) at += doc.child(i).nodeSize;
    return nthIn(doc.child(k), at, target.query, target.caseSensitive, nth) ?? { from: at, to: at };
  }
  // Blocks that do not line up: the same occurrence in the whole document.
  return nthIn(doc, -1, target.query, target.caseSensitive, occurrences(text.slice(0, offset), target.query, target.caseSensitive).length);
}

/** A selection for a range `locateMatch` gave: the phrase, or a cursor near a block's start. */
export function selectionFor(doc: PMNode, range: { from: number; to: number }): Selection {
  if (range.from === range.to) return Selection.near(doc.resolve(Math.min(range.from + 1, doc.content.size)));
  return TextSelection.create(doc, range.from, range.to);
}
