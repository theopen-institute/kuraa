// A shape's items and their categories managed in place (0607): the edits the editor's controls make, over Pandoc's
// Markdown, in an open document whose guard sees each of them.
import { afterEach, describe, expect, it } from 'vitest';
import { TextSelection, type Transaction } from 'prosemirror-state';
import { fakeEditorDocument, fakePageContext } from '@kuraa-writer/component-fakes';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { partTakes, readShape, type Shape } from '@kuraa-writer/shapes/contract';
import { checkDocument } from '../src/check.js';
import { shapesEditor } from '../src/editor.js';
import { addGroup, addItem, deleteGroup, holdersOf, itemUnderHeading, moveGroupBy, moveGroupTo, moveItem, moveItemAtCursor, moveItemBy, ungroup, type Holder } from '../src/lists.js';
import { forget, known } from '../src/store.js';

const MAP_SHAPE: Shape = readShape({
  id: 'study.map',
  name: 'Concept map',
  applies: { field: 'kind', is: 'map' },
  guard: 'headings',
  body: 'any* section(arguments) any* section(next-steps) any*',
  parts: {
    arguments: { heading: { words: ['Arguments'], id: 'arguments' }, content: '(list(claim*) | claim-category | any)*' },
    'claim-category': { heading: {}, label: 'Category', content: '(list(claim*) | any)*' },
    claim: { item: {}, label: 'Claim' },
    'next-steps': { heading: { words: ['Next steps'], id: 'next-steps' }, content: '(tasklist(plan*) | list(plan*) | any)*' },
    plan: { item: {}, label: 'Step' },
  },
}).shape!;

const MAP = `---
title: Trust
kind: map
---

## Arguments {#arguments}

- Trust is slow

### At the market

- Prices say who belongs
- Stalls are kept by families

### At home

- Credit is given to kin

## Next steps {#next-steps}
`;

const sem = pandocMarkdown.semantics!;

function opened(written: string) {
  known.value = { shapes: new Map([[MAP_SHAPE.id, MAP_SHAPE]]), documents: [], byId: new Map(), byPath: new Map(), given: [], problems: [] };
  const document = fakeEditorDocument({ type: pandocMarkdown, text: written, path: 'study/map.md' });
  document.open({ open: (d) => shapesEditor(fakePageContext(), d) });
  const view = document.view;
  const holders = () => holdersOf(checkDocument(pandocMarkdown, view.state.doc, 'study/map.md').checked, view.state.doc, sem);
  const section = (words: string) => holders().find((h) => h.words === words)!;
  const group = (words: string) => holders().flatMap((h) => h.groups).find((g) => g.words === words)!;
  const apply = (tr: Transaction | null) => {
    expect(tr).not.toBeNull();
    view.dispatch(tr!);
  };
  const text = () => pandocMarkdown.serialize(view.state.doc);
  return { view, holders, section, group, apply, text };
}

afterEach(() => forget());

describe('what a section takes', () => {
  it('reads its items and its categories from its expression, a task list where its first list is one', () => {
    expect(partTakes(MAP_SHAPE, 'arguments')).toEqual({ items: { part: 'claim', task: false }, groups: ['claim-category'] });
    expect(partTakes(MAP_SHAPE, 'claim-category')).toEqual({ items: { part: 'claim', task: false }, groups: [] });
    expect(partTakes(MAP_SHAPE, 'next-steps')).toEqual({ items: { part: 'plan', task: true }, groups: [] });
    expect(partTakes(MAP_SHAPE, 'claim')).toEqual({ items: null, groups: [] });
  });

  it('reads a document’s sections, their own items and their categories', () => {
    const d = opened(MAP);
    const args: Holder = d.section('Arguments');
    expect(args.items).toHaveLength(1);
    expect(args.groups.map((g) => [g.words, g.items.length, g.level])).toEqual([['At the market', 2, 3], ['At home', 1, 3]]);
    expect(args.ownEnd).toBe(args.groups[0]!.from);
    expect(d.section('Next steps').items).toHaveLength(0);
  });
});

describe('items and categories managed in place', () => {
  it('adds an item at the foot of a section’s own items and of a category’s, a task in an empty Next steps', () => {
    const d = opened(MAP);
    d.apply(addItem(d.view.state, sem, d.section('Arguments')));
    d.view.dispatch(d.view.state.tr.insertText('Kin lend first'));
    expect(d.text()).toContain('- Trust is slow\n- Kin lend first\n\n### At the market');
    d.apply(addItem(d.view.state, sem, d.group('At home')));
    d.view.dispatch(d.view.state.tr.insertText('Debts are remembered'));
    expect(d.text()).toContain('- Credit is given to kin\n- Debts are remembered\n');
    d.apply(addItem(d.view.state, sem, d.section('Next steps')));
    d.view.dispatch(d.view.state.tr.insertText('Ask the stall keepers'));
    expect(d.text()).toMatch(/## Next steps \{#next-steps\}\n\n- \[ \] Ask the stall keepers\n$/);
  });

  it('adds a category at a section’s end, its heading below the section’s, and Enter’s first item under it', () => {
    const d = opened(MAP);
    d.apply(addGroup(d.view.state, sem, d.section('Arguments')));
    d.view.dispatch(d.view.state.tr.insertText('At the mosque'));
    expect(d.text()).toContain('- Credit is given to kin\n\n### At the mosque\n\n## Next steps');
    d.apply(itemUnderHeading(d.view.state, sem, d.group('At the mosque')));
    d.view.dispatch(d.view.state.tr.insertText('Alms are public'));
    expect(d.text()).toContain('### At the mosque\n\n- Alms are public\n\n## Next steps');
    // Under a heading with a list already: first in it.
    d.apply(itemUnderHeading(d.view.state, sem, d.group('At the market')));
    d.view.dispatch(d.view.state.tr.insertText('Haggling is a greeting'));
    expect(d.text()).toContain('### At the market\n\n- Haggling is a greeting\n- Prices say who belongs');
  });

  it('moves an item into a category and out of one, a list left empty taken away with it', () => {
    const d = opened(MAP);
    const own = d.section('Arguments').items[0]!;
    d.apply(moveItem(d.view.state, sem, own, d.group('At home')));
    expect(d.text()).toContain('## Arguments {#arguments}\n\n### At the market');
    expect(d.text()).toContain('- Credit is given to kin\n- Trust is slow\n');
    const kin = d.group('At home').items[0]!;
    d.apply(moveItem(d.view.state, sem, kin, d.section('Arguments')));
    expect(d.text()).toContain('## Arguments {#arguments}\n\n- Credit is given to kin\n\n### At the market');
    expect(d.text()).toContain('### At home\n\n- Trust is slow\n');
  });

  it('moves an item up and down among its list’s items', () => {
    const d = opened(MAP);
    const [first, second] = d.group('At the market').items;
    d.apply(moveItemBy(d.view.state, first!, 1));
    expect(d.text()).toContain('- Stalls are kept by families\n- Prices say who belongs');
    d.apply(moveItemBy(d.view.state, d.group('At the market').items[1]!, -1));
    expect(d.text()).toContain('- Prices say who belongs\n- Stalls are kept by families');
    expect(moveItemBy(d.view.state, second!, 1)).toBeNull();
  });

  it('moves the item at the cursor from place to place, through the categories and back, the cursor staying in it', () => {
    const d = opened(MAP);
    const holders = () => holdersOf(checkDocument(pandocMarkdown, d.view.state.doc, 'study/map.md').checked, d.view.state.doc, sem);
    const step = (by: -1 | 1) => d.apply(moveItemAtCursor(d.view.state, sem, holders(), by));
    const inIt = () => {
      const { $head } = d.view.state.selection;
      return [$head.parent.textContent, $head.parentOffset];
    };
    const slow = d.section('Arguments').items[0]!;
    d.view.dispatch(d.view.state.tr.setSelection(TextSelection.create(d.view.state.doc, slow.from + 7)));
    const at = inIt();
    expect(at[0]).toBe('Trust is slow');
    // Into the category after, first in it; through it; into the last, whose end is the end.
    step(1);
    expect(d.text()).toContain('## Arguments {#arguments}\n\n### At the market\n\n- Trust is slow\n- Prices say who belongs');
    step(1);
    step(1);
    expect(d.text()).toContain('- Stalls are kept by families\n- Trust is slow\n\n### At home');
    step(1);
    step(1);
    expect(d.text()).toContain('- Credit is given to kin\n- Trust is slow\n\n## Next steps');
    expect(moveItemAtCursor(d.view.state, sem, holders(), 1)).toBeNull();
    expect(inIt()).toEqual(at);
    // And back, to where it began: the section itself, its list begun again.
    for (let i = 0; i < 5; i++) step(-1);
    expect(d.text()).toBe(MAP);
    expect(inIt()).toEqual(at);
    expect(moveItemAtCursor(d.view.state, sem, holders(), -1)).toBeNull();
    // In no item: nothing to move.
    d.view.dispatch(d.view.state.tr.setSelection(TextSelection.create(d.view.state.doc, d.section('Arguments').from + 1)));
    expect(moveItemAtCursor(d.view.state, sem, holders(), 1)).toBeNull();
  });

  it('puts a category dragged before another or last, with all it holds, and leaves one dropped where it is', () => {
    const d = opened(MAP);
    const args = () => d.section('Arguments');
    expect(moveGroupTo(d.view.state, args(), d.group('At home'), 1)).toBeNull();
    expect(moveGroupTo(d.view.state, args(), d.group('At home'), 2)).toBeNull();
    d.apply(moveGroupTo(d.view.state, args(), d.group('At home'), 0));
    expect(d.text()).toContain('- Trust is slow\n\n### At home\n\n- Credit is given to kin\n\n### At the market');
    d.apply(moveGroupTo(d.view.state, args(), d.group('At home'), 2));
    expect(d.text()).toBe(MAP);
  });

  it('moves a category, takes one away keeping what it holds, and deletes one', () => {
    const d = opened(MAP);
    const args = () => d.section('Arguments');
    d.apply(moveGroupBy(d.view.state, args(), d.group('At home'), -1));
    expect(d.text()).toContain('### At home\n\n- Credit is given to kin\n\n### At the market');
    d.apply(ungroup(d.view.state, sem, args(), d.group('At the market')));
    expect(d.text()).toContain('## Arguments {#arguments}\n\n- Trust is slow\n- Prices say who belongs\n- Stalls are kept by families\n\n### At home');
    expect(d.text()).not.toContain('At the market');
    d.apply(deleteGroup(d.view.state, d.group('At home')));
    expect(d.text()).toContain('- Stalls are kept by families\n\n## Next steps');
    expect(d.text()).not.toContain('Credit');
  });
});
