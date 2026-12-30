// Find in the document (prosemirror-search, 0160; the find feature's since 0313): matches are where the words are,
// whatever setting case aside does to the characters before them (0136), never in a
// code block; what replaces them is inserted as typed.
import { describe, expect, it } from 'vitest';
import { Schema, type Node as ProseMirrorNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { codeIn, findCount, findMatches, findPlugin, placeOf, putBack, query, replaceAll, replaceOne, setQuery, step } from '../src/find.js';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'text*' },
    code: { group: 'block', content: 'text*', code: true },
    text: {},
  },
});
const doc = (...paragraphs: string[]) => schema.node('doc', null, paragraphs.map((t) => schema.node('paragraph', null, t ? [schema.text(t)] : [])));

/** Enough of a view for find's functions: its state, whether it may be changed, dispatch, and a page that draws no match (reveal, 1078). */
function viewOf(d = doc(), editable = true, code?: (node: ProseMirrorNode) => boolean) {
  const view = {
    editable,
    dom: { querySelector: () => null },
    state: EditorState.create({ doc: d, plugins: [codeIn(code), findPlugin()] }),
    dispatch(tr: Transaction) {
      view.state = view.state.apply(tr);
    },
  };
  return view as typeof view & EditorView;
}
const found = (view: EditorView) => findMatches(view.state).map((m) => view.state.doc.textBetween(m.from, m.to));
const selected = (view: EditorView) => view.state.doc.textBetween(view.state.selection.from, view.state.selection.to);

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

  it('takes what is code from the document’s type, where it says (semantics.code)', () => {
    const d = schema.node('doc', null, [schema.node('code', null, [schema.text('tide')]), schema.node('paragraph', null, [schema.text('tide')])]);
    // A type whose paragraphs are code, and its code block not: as it says, not as the schema's flag has it.
    const view = viewOf(d, true, (node) => node.type.name === 'paragraph');
    setQuery(view, 'tide', false);
    expect(findMatches(view.state)).toEqual([{ from: 1, to: 5 }]);
  });

  it('selects the match at the cursor as it is typed, and goes from it to the document’s ends', () => {
    const view = viewOf(doc('one tide', 'two tide', 'three tide'));
    setQuery(view, 'tide', false);
    expect(findCount(view.state)).toEqual({ total: 3, current: 1 });
    expect(step(view, -1)).toBe(false);
    expect(step(view, 1)).toBe(true);
    expect(findCount(view.state)).toEqual({ total: 3, current: 2 });
    expect(step(view, 1)).toBe(true);
    expect(step(view, 1)).toBe(false);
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

  it('replaces the selected match, or all, as typed', () => {
    const view = viewOf(doc('İyi Tide, tide', 'tide'));
    setQuery(view, 'tide', false);
    expect(replaceOne(view, '$1 sea\\n')).toBe(true);
    expect(view.state.doc.child(0).textContent).toBe('İyi $1 sea\\n, tide');
    expect(findCount(view.state)).toEqual({ total: 2, current: 0 });
    // None selected now: nothing replaced.
    expect(replaceOne(view, 'sea')).toBe(false);
    replaceAll(view, query('tide', false), 'sea');
    expect(view.state.doc.textContent).toBe('İyi $1 sea\\n, seasea');
    expect(findMatches(view.state)).toEqual([]);
  });

  it('replaces nothing in a document that may not be changed (0066)', () => {
    const view = viewOf(doc('one tide', 'two tide'), false);
    setQuery(view, 'tide', false);
    expect(replaceOne(view, 'sea')).toBe(false);
    replaceAll(view, query('tide', false), 'sea');
    expect(view.state.doc.textContent).toBe('one tidetwo tide');
  });
});
