// Find in the document (prosemirror-search, 0160): matches are where the words are,
// whatever setting case aside does to the characters before them (0136), never in a
// code block; what replaces them is inserted as typed.
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { findCount, findMatches, findPlugin, placeOf, putBack, replaceAll, replaceOne, setQuery, step } from '../src/find.js';
import { foldCase } from '../src/docActions.js';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'text*' },
    code: { group: 'block', content: 'text*', code: true },
    text: {},
  },
});
const doc = (...paragraphs: string[]) => schema.node('doc', null, paragraphs.map((t) => schema.node('paragraph', null, t ? [schema.text(t)] : [])));

/** Enough of a view for find's functions: its state, whether it may be changed, and dispatch. */
function viewOf(d = doc(), editable = true) {
  const view = {
    editable,
    state: EditorState.create({ doc: d, plugins: [findPlugin()] }),
    dispatch(tr: Transaction) {
      view.state = view.state.apply(tr);
    },
  };
  return view as typeof view & EditorView;
}
const found = (view: EditorView) => findMatches(view.state).map((m) => view.state.doc.textBetween(m.from, m.to));
const selected = (view: EditorView) => view.state.doc.textBetween(view.state.selection.from, view.state.selection.to);

describe('foldCase (finding a Search result in the document)', () => {
  it('sets case aside with every character where it was', () => {
    expect(foldCase('The Tide')).toBe('the tide');
    // İ in lower case is two characters (i and a combining dot): kept as it is.
    expect('İ'.toLowerCase()).toHaveLength(2);
    expect(foldCase('İzmir Tide')).toBe('İzmir tide');
    expect(foldCase('İİ İ TIDE')).toHaveLength('İİ İ TIDE'.length);
    // Characters outside the first plane keep their two halves.
    expect(foldCase('𝒜 İ Tide')).toBe('𝒜 İ tide');
  });
});

describe('find', () => {
  it('finds a word where it is, after characters whose lower case is longer', () => {
    const view = viewOf(doc('İstanbul’da İyi Tide today', 'No tide.'));
    setQuery(view, 'tide', false);
    expect(found(view)).toEqual(['Tide', 'tide']);
    // As with case kept, which never changed the text.
    setQuery(view, 'Tide', true);
    expect(found(view)).toEqual(['Tide']);
    setQuery(view, 'İYI', false);
    expect(found(view)).toEqual(['İyi']);
  });

  it('looks in no code block, takes the query as written, and for nothing finds nothing', () => {
    const view = viewOf(schema.node('doc', null, [schema.node('code', null, [schema.text('tide (a.b)')]), schema.node('paragraph', null, [schema.text('tide (a.b) axb')])]));
    setQuery(view, 'tide', false);
    expect(findMatches(view.state)).toEqual([{ from: 13, to: 17 }]);
    setQuery(view, '(a.b)', false);
    expect(found(view)).toEqual(['(a.b)']);
    setQuery(view, '', false);
    expect(findMatches(view.state)).toEqual([]);
  });

  it('selects the match at the cursor as it is typed, and goes round from it', () => {
    const view = viewOf(doc('one tide', 'two tide', 'three tide'));
    setQuery(view, 'tide', false);
    expect(findCount(view.state)).toEqual({ total: 3, current: 1 });
    step(view, 1);
    expect(findCount(view.state)).toEqual({ total: 3, current: 2 });
    step(view, -1);
    step(view, -1);
    expect(findCount(view.state)).toEqual({ total: 3, current: 3 });
    expect(selected(view)).toBe('tide');
  });

  it('looks from where the cursor was as the bar opened, and puts it back there', () => {
    const view = viewOf(doc('one tide', 'two tide', 'three tide'));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 12)));
    const origin = placeOf(view);
    setQuery(view, 'tide', false, origin.head);
    expect(findCount(view.state)).toEqual({ total: 3, current: 2 });
    setQuery(view, 'TIDE', true, origin.head);
    expect(findCount(view.state)).toEqual({ total: 0, current: 0 });
    setQuery(view, 'tide', false, origin.head);
    expect(findCount(view.state).current).toBe(2);
    putBack(view, origin);
    expect(view.state.selection.from).toBe(12);
    expect(view.state.selection.empty).toBe(true);
  });

  it('replaces the selected match then goes to the next, or all, as typed', () => {
    const view = viewOf(doc('İyi Tide, tide', 'tide'));
    setQuery(view, 'tide', false);
    replaceOne(view, '$1 sea\\n');
    expect(view.state.doc.child(0).textContent).toBe('İyi $1 sea\\n, tide');
    expect(findCount(view.state)).toEqual({ total: 2, current: 1 });
    replaceAll(view, 'sea');
    expect(view.state.doc.textContent).toBe('İyi $1 sea\\n, seasea');
    expect(findMatches(view.state)).toEqual([]);
  });

  it('replaces nothing in a document that may not be changed (0066)', () => {
    const view = viewOf(doc('one tide', 'two tide'), false);
    setQuery(view, 'tide', false);
    replaceOne(view, 'sea');
    replaceAll(view, 'sea');
    expect(view.state.doc.textContent).toBe('one tidetwo tide');
  });
});
