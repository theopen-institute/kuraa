// Documents in documents (docs/decisions/0147-documents-in-documents.md): where a
// folder's text is, where a document goes when documents are put in it, and
// splitting and merging, over Pandoc markdown as the editor has it.
import { describe, expect, it } from 'vitest';
import type { Node } from 'prosemirror-model';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { folderTextName, isFolderText, nestedPlace, orderAfterNesting, placeAfter } from '../src/contract.js';
import { foldersWithText } from '../src/index.js';
import { bodyBlocks, cutNow, footnoteLabels, planSplit, relabelled, type SplitPlan } from '../src/split.js';

const T = pandocMarkdown;
const parse = (text: string) => T.parse(text).doc;
/** Where a phrase begins in a document, as ProseMirror counts. */
function where(doc: Node, phrase: string): number {
  let at = -1;
  doc.descendants((n, pos) => {
    if (at >= 0 || !n.isText) return at < 0;
    const i = n.text!.indexOf(phrase);
    if (i >= 0) at = pos + i;
    return false;
  });
  if (at < 0) throw new Error(`no "${phrase}"`);
  return at;
}
/** What stays when a plan is applied, as the client half applies it. */
function applied(doc: Node, plan: SplitPlan): string {
  // The cut may fall inside a paragraph: what stays is the document up to it, less the definitions dropped.
  const kept: Node[] = [];
  doc.slice(0, plan.at).content.forEach((n, offset) => {
    if (!plan.drop.some((d) => d.from === offset)) kept.push(n);
  });
  return T.serialize(doc.type.create(null, [...kept, ...plan.keep]));
}

describe('a folder’s own text', () => {
  it('is its index document, index.md first', () => {
    expect(folderTextName(['b.md', 'index.md', 'index.Rmd'])).toBe('index.md');
    expect(folderTextName(['index.Rmd', 'a.md'])).toBe('index.Rmd');
    expect(folderTextName(['a.md', 'indexes.md'])).toBeNull();
    expect(isFolderText('novel/one/index.qmd')).toBe(true);
    expect(isFolderText('novel/index-notes.md')).toBe(false);
    expect(foldersWithText(['index.md', 'a/index.md', 'a/b.md', 'c/d.md', 'c/e/index.Rmd'])).toEqual(['a', 'c/e']);
  });

  it('is where a document goes when documents are put in it, its place in the order kept', () => {
    expect(nestedPlace('notes/scene.md')).toEqual({ folder: 'notes/scene', text: 'notes/scene/index.md' });
    expect(nestedPlace('scene.Rmd')).toEqual({ folder: 'scene', text: 'scene/index.Rmd' });
    expect(nestedPlace('notes/scene/index.md')).toEqual({ folder: 'notes/scene', text: 'notes/scene/index.md' });
    expect(orderAfterNesting(['a.md', 'scene.md', 'b.md'], 'scene.md', 'scene')).toEqual(['a.md', 'scene', 'b.md']);
    expect(orderAfterNesting(['scene', 'scene.md'], 'scene.md', 'scene')).toEqual(['scene']);
    expect(placeAfter(['a.md', 'b.md', 'new.md'], 'new.md', 'a.md')).toEqual(['a.md', 'new.md', 'b.md']);
    expect(placeAfter(['a.md'], 'new.md', 'gone.md')).toEqual(['a.md', 'new.md']);
  });
});

describe('splitting', () => {
  const TEXT = '---\ntitle: Arrival\nstatus: First draft\n---\n\nWe came at dawn.\n\nThe tide was out.\n\n## The harbour\n\nBoats lay on their sides.\n';

  it('puts what follows the cursor in a new document, titled by the heading it begins with', () => {
    const doc = parse(TEXT);
    const at = where(doc, 'The harbour');
    const plan = planSplit(doc, T, at) as SplitPlan;
    expect(plan.title).toBe('The harbour');
    expect(T.serialize(plan.tail).trim()).toBe('Boats lay on their sides.');
    expect(applied(doc, plan)).toContain('The tide was out.');
    expect(applied(doc, plan)).not.toContain('Boats');
  });

  it('cuts inside a paragraph at the cursor, and before a paragraph at its start; a selection is its title', () => {
    const doc = parse(TEXT);
    const mid = planSplit(doc, T, where(doc, 'was out')) as SplitPlan;
    expect(mid.title).toBeNull();
    expect(T.serialize(mid.tail)).toMatch(/^was out\.\n\n## The harbour/);
    const start = planSplit(doc, T, where(doc, 'The tide')) as SplitPlan;
    expect(T.serialize(start.tail)).toMatch(/^The tide was out\./);
    expect(applied(doc, start).trim().endsWith('We came at dawn.')).toBe(true);
    const from = where(doc, 'The tide');
    const chosen = planSplit(doc, T, from, from + 'The tide'.length) as SplitPlan;
    expect(chosen.title).toBe('The tide');
  });

  it('refuses where nothing would stay, or nothing would go', () => {
    const doc = parse(TEXT);
    expect(planSplit(doc, T, 1)).toBe('start');
    expect(planSplit(doc, T, where(doc, 'We came'))).toBe('start');
    expect(planSplit(doc, T, doc.content.size)).toBe('empty');
  });

  it('takes footnotes with the text that refers to them, and keeps those both sides refer to on both', () => {
    const text = 'One[^a] and two[^b].\n\nThree[^b] and four[^c].\n\n[^a]: Note a.\n\n[^b]: Note b.\n\n[^c]: Note c.\n';
    const doc = parse(text);
    const plan = planSplit(doc, T, where(doc, 'Three')) as SplitPlan;
    const tail = T.serialize(plan.tail);
    expect(tail).toContain('[^b]: Note b.');
    expect(tail).toContain('[^c]: Note c.');
    expect(tail).not.toContain('Note a.');
    const head = applied(doc, plan);
    expect(head).toContain('[^a]: Note a.');
    expect(head).toContain('[^b]: Note b.');
    expect(head).not.toContain('Note c.');
  });

  it('drops from what stays a footnote only what goes refers to', () => {
    const doc = parse('One[^a].\n\n[^z]: Note z.\n\n[^a]: Note a.\n\nTwo[^z].\n');
    const plan = planSplit(doc, T, where(doc, 'Two')) as SplitPlan;
    expect(T.serialize(plan.tail)).toContain('[^z]: Note z.');
    expect(plan.drop).toHaveLength(1);
    expect(applied(doc, plan)).not.toContain('Note z.');
  });
});

describe('a split, once the new document is made', () => {
  it('cuts the document as it is now: where others typed before the cut, further on; where they changed what goes, not at all', () => {
    const planned = parse('One.\n\n[^z]: Note z.\n\nTwo[^z] and three.\n');
    const plan = planSplit(planned, T, where(planned, 'Two')) as SplitPlan;
    // Text typed at the start: the same text still ends it, further on.
    const longer = parse('Before. One.\n\n[^z]: Note z.\n\nTwo[^z] and three.\n');
    const cut = cutNow(planned, plan, longer)!;
    expect(cut.at).toBe(where(longer, 'Two') - 1);
    expect(longer.nodeAt(cut.drop[0]!.from)?.type.name).toBe('footnote_def');
    // Nothing changed: where it was planned.
    expect(cutNow(planned, plan, planned)).toEqual({ at: plan.at, drop: plan.drop });
    // What goes changed: not cut.
    expect(cutNow(planned, plan, parse('One.\n\n[^z]: Note z.\n\nTwo[^z] and four.\n'))).toBeNull();
  });
});

describe('merging', () => {
  it('appends a document’s body, its footnotes relabelled where the other has them', () => {
    const into = parse('Here[^1].\n\n[^1]: Mine.\n');
    const next = parse('---\ntitle: Next\n---\n\nThere[^1].\n\n[^1]: Theirs.\n');
    const blocks = relabelled(bodyBlocks(next, T), footnoteLabels(into, T), T);
    const merged = T.serialize(into.type.create(null, [...bodyBlocks(into, T), ...blocks]));
    expect(merged).toContain('Here[^1]');
    expect(merged).toContain('There[^1-2]');
    expect(merged).toContain('[^1-2]: Theirs.');
    expect(merged).not.toContain('title: Next');
  });
});
