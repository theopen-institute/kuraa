// The text's right-click menu (0791), without a page: the word whose spelling it offers, and its groups.
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { grouped, wordAt } from '../src/textMenu.js';

const schema = new Schema({
  nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*' }, text: {} },
  marks: { strong: {} },
});
const para = (...parts: (string | [string])[]) => schema.node('doc', null, [schema.node('paragraph', null, parts.map((p) => (typeof p === 'string' ? schema.text(p) : schema.text(p[0], [schema.marks.strong!.create()]))))]);

describe('the word right-clicked (for its spelling)', () => {
  it('is the whole word, from inside it or at either edge, across its marks', () => {
    const doc = para('the bee’s ', ['ns'], 'et-like hive');
    // The paragraph's text begins at 1.
    const at = (text: string, offset: number) => 1 + doc.textContent.indexOf(text) + offset;
    expect(wordAt(doc, at('bee’s', 2))?.word).toBe('bee’s');
    expect(wordAt(doc, at('bee’s', 0))?.word).toBe('bee’s');
    expect(wordAt(doc, at('bee’s', 5))?.word).toBe('bee’s');
    const w = wordAt(doc, at('et-', 1))!;
    expect(w.word).toBe('nset');
    expect(doc.textBetween(w.from, w.to)).toBe('nset');
  });

  it('is none between words, nor in a number', () => {
    const doc = para('in 1890 or so');
    expect(wordAt(doc, 1 + 'in 18'.length)).toBeNull();
    expect(wordAt(doc, 1 + 'in 1890 '.length - 1)).toBeNull();
  });
});

describe('the menu as groups', () => {
  it('has a line before each group that follows one with items, none before the first, empty groups left out', () => {
    const item = (label: string, divided?: boolean) => ({ label, run: () => undefined, ...(divided ? { divided } : {}) });
    const menu = grouped([[], [item('Cut'), item('Copy')], [], [item('Comment')], [item('Add a row'), item('Delete', true)]]);
    expect(menu.map((i) => [i.label, !!i.divided])).toEqual([['Cut', false], ['Copy', false], ['Comment', true], ['Add a row', true], ['Delete', true]]);
  });
});
