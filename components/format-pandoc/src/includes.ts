// A document included in another (1157): Quarto's `{{< include _methods.qmd >}}`, alone in a paragraph, which puts that
// document's text there as it renders. Read here for the editor, which shows it as a box naming the document, for what a
// document refers to (references.ts: it follows the document as it moves), and for writing it as it is (serialize.ts).
import type { Node as PMNode } from 'prosemirror-model';

/** An include as written: what is before the file's name, the name (in quotes or not), and what is after it. */
const INCLUDE = /^(\{\{<[ \t]+include[ \t]+)("[^"\n]+"|'[^'\n]+'|[^\s"'<>]+)([ \t]+>\}\})$/;

export interface Include {
  /** The file, as written, without its quotes: relative to the document it is in. */
  file: string;
  /** Where its name is in the text, its quotes within. */
  from: number;
  to: number;
}

/** What a line of text includes; null where it is no include. */
export function includeOf(text: string): Include | null {
  const m = INCLUDE.exec(text);
  if (!m) return null;
  const name = m[2]!;
  return { file: /^["']/.test(name) ? name.slice(1, -1) : name, from: m[1]!.length, to: m[1]!.length + name.length };
}

/** What a paragraph includes, where it is that alone, in plain text. */
export function includeIn(node: PMNode): Include | null {
  if (node.type.name !== 'paragraph' || node.childCount !== 1 || !node.firstChild!.isText || node.firstChild!.marks.length) return null;
  return includeOf(node.textContent);
}
