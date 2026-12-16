// Splitting and merging documents (0147), over a document as ProseMirror has it:
// what goes into the new document and what changes in the one split, or what is
// appended to the one merged into. No DOM, no state: the client half applies it.
//
// Footnotes travel with their references: Pandoc keeps a footnote's text in a
// definition of its own (`[^1]: …`), anywhere in the document. A definition goes
// with the text that refers to it; one referred to from both sides is in both.
//
// Its footnotes, headings and header as the document's type reads them (0428 §3: `semantics.note`, `heading`,
// `make.heading`; §2: `header.block`), so another format's documents split as its nodes say.
import { Fragment, type Node } from 'prosemirror-model';
import type { DocumentType } from '@kuraa-writer/feature-kit';

/** What a split reads of a document's type: what its nodes mean, and its header's block. */
export type SplitType = Pick<DocumentType, 'semantics' | 'header'>;

/** A split, worked out: where the document is cut, the new document's title and text, and what changes in the one split. */
export interface SplitPlan {
  /** Where the document is cut: all from here goes. */
  at: number;
  /** The new document's title: the selection's text, or the heading it begins with; null to be asked. */
  title: string | null;
  /** The new document, as ProseMirror has it (no header: it is given one). */
  tail: Node;
  /** Footnote definitions to append to what stays (those after the cut that what stays refers to). */
  keep: Node[];
  /** Footnote definitions before the cut that only what goes refers to: taken out of what stays. */
  drop: { from: number; to: number }[];
}

/** Why a document cannot be split there: nothing would stay (the cursor at its start, or in its header), or nothing would go. */
export type SplitRefusal = 'start' | 'empty';

const labelsIn = (doc: Node, from: number, to: number, type: SplitType): Set<string> => {
  const out = new Set<string>();
  doc.nodesBetween(from, to, (n) => {
    const note = type.semantics?.note?.(n);
    if (note?.part === 'mark') out.add(note.label);
  });
  return out;
};

/** The footnotes' texts at the document's top level (Pandoc's definitions), with where each is. */
function definitions(doc: Node, type: SplitType): { node: Node; from: number; to: number; label: string }[] {
  const out: { node: Node; from: number; to: number; label: string }[] = [];
  doc.forEach((node, offset) => {
    const note = type.semantics?.note?.(node);
    if (note?.part === 'text') out.push({ node, from: offset, to: offset + node.nodeSize, label: note.label });
  });
  return out;
}

/** Whether a block is a footnote's text. */
const isNoteText = (node: Node, type: SplitType): boolean => type.semantics?.note?.(node)?.part === 'text';

const hasContent = (f: Fragment): boolean => {
  let any = false;
  f.descendants((n) => {
    if (any) return false;
    if ((n.isText && n.text!.trim()) || (n.isLeaf && !n.isText)) any = true;
    return !any;
  });
  return any;
};

/**
 * A document split at a selection (`from` to `to`; the same for the cursor):
 * all from the cursor (or the selection's start) goes into a new document,
 * titled by the selected text, or by the heading it begins with (taken out of
 * its text), or by what the person is asked. At the start of a paragraph, the
 * cut is before it. Never in the header (its type's `header.block`).
 */
export function planSplit(doc: Node, type: SplitType, from: number, to: number = from): SplitPlan | SplitRefusal {
  const $from = doc.resolve(from);
  const at = $from.depth > 0 && $from.parentOffset === 0 ? $from.before($from.depth) : from;
  const first = doc.firstChild;
  const headerEnd = first && type.header?.block?.is(first) ? first.nodeSize : 0;
  if (at <= headerEnd) return 'start';
  const end = doc.content.size;
  if (at >= end) return 'empty';
  let content = doc.slice(at, end).content;
  if (!hasContent(content)) return 'empty';
  let title: string | null = null;
  if (to > from) title = doc.textBetween(from, to, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || null;
  else if (content.firstChild && (type.semantics?.heading?.(content.firstChild) ?? null) !== null && content.firstChild.textContent.trim() && at === $from.before(Math.max(1, $from.depth))) {
    title = content.firstChild.textContent.replace(/\s+/g, ' ').trim().slice(0, 200);
    content = content.cut(content.firstChild.nodeSize);
    if (!hasContent(content)) return 'empty';
  }
  const before = labelsIn(doc, 0, at, type);
  const after = labelsIn(doc, at, end, type);
  const defs = definitions(doc, type);
  // What goes: its blocks but the definitions among them, then every definition it refers to, wherever it was.
  const blocks: Node[] = [];
  content.forEach((n) => {
    if (!isNoteText(n, type)) blocks.push(n);
  });
  for (const d of defs) if (after.has(d.label)) blocks.push(d.node);
  const tail = doc.type.createAndFill(null, Fragment.from(blocks)) ?? doc.type.create(null, Fragment.from(blocks));
  return {
    at,
    title,
    tail,
    keep: defs.filter((d) => d.from >= at && before.has(d.label)).map((d) => d.node),
    drop: defs.filter((d) => d.to <= at && !before.has(d.label) && after.has(d.label)).map(({ from: f, to: t }) => ({ from: f, to: t })),
  };
}

/**
 * Where a split planned on one version of a document (`planned`) cuts the
 * document as it is now (`now`), others having typed meanwhile (the new
 * document is made before the text is taken): the same text must still end
 * it, else null (nothing is taken, rather than the wrong text). The footnote
 * definitions to drop found where they are now, or passed over.
 */
export function cutNow(planned: Node, plan: SplitPlan, now: Node): { at: number; drop: { from: number; to: number }[] } | null {
  const at = now.content.size - (planned.content.size - plan.at);
  if (at < 0 || !now.slice(at).content.eq(planned.slice(plan.at).content)) return null;
  const shift = at - plan.at;
  const drop: { from: number; to: number }[] = [];
  for (const r of plan.drop) {
    const was = planned.nodeAt(r.from);
    const from = [r.from, r.from + shift].find((p) => p >= 0 && p + (r.to - r.from) <= at && !!was && !!now.nodeAt(p)?.eq(was));
    if (from !== undefined) drop.push({ from, to: from + (r.to - r.from) });
  }
  return { at, drop };
}

/**
 * Footnote labels of a document to be appended to another, renamed where the
 * other has them already (`1` → `1-2`), so each note keeps its own text: the
 * blocks to append, as they are or relabelled.
 */
export function relabelled(blocks: readonly Node[], taken: ReadonlySet<string>, type: SplitType): Node[] {
  const used = new Set(taken);
  const map = new Map<string, string>();
  const labelOf = (old: string): string => {
    if (!taken.has(old)) return old;
    let next = map.get(old);
    if (!next) {
      let n = 2;
      while (used.has(`${old}-${n}`)) n++;
      next = `${old}-${n}`;
      used.add(next);
      map.set(old, next);
    }
    return next;
  };
  const visit = (node: Node): Node => {
    const note = type.semantics?.note?.(node);
    if (note) {
      // Its label written where Pandoc's notes keep it (their `label`): the one format with notes.
      const label = labelOf(note.label);
      if (label !== note.label) return node.type.create({ ...node.attrs, label }, node.content.size ? mapContent(node.content) : node.content, node.marks);
    }
    return node.content.size ? node.copy(mapContent(node.content)) : node;
  };
  const mapContent = (f: Fragment): Fragment => {
    const out: Node[] = [];
    f.forEach((c) => out.push(visit(c)));
    return Fragment.from(out);
  };
  return blocks.map(visit);
}

/** The footnote labels a document has, referred to or defined. */
export function footnoteLabels(doc: Node, type: SplitType): Set<string> {
  const out = new Set<string>();
  doc.descendants((n) => {
    const note = type.semantics?.note?.(n);
    if (note) out.add(note.label);
  });
  return out;
}

/** A document's blocks but its header (its type's `header.block`): what is appended when it is merged into another. */
export function bodyBlocks(doc: Node, type: SplitType): Node[] {
  const out: Node[] = [];
  doc.forEach((n) => {
    if (!type.header?.block?.is(n)) out.push(n);
  });
  return out;
}
