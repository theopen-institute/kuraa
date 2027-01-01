// The cursor as others' text comes in (1146): two people typing at the end of one line each have their own words
// whole, as a cursor stays behind what it stands after (our patch of y-prosemirror). The binding on a view of its own,
// with no page.
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { Schema } from 'prosemirror-model';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { ySyncPlugin } from 'y-prosemirror';

const schema = new Schema({ nodes: { doc: { content: 'p+' }, p: { content: 'text*', toDOM: () => ['p', 0] }, text: {} } });

/** Someone's editor, its changes said to the others as they are made. */
function someone(from?: Y.Doc) {
  const doc = new Y.Doc();
  if (from) Y.applyUpdate(doc, Y.encodeStateAsUpdate(from));
  const plugin = ySyncPlugin(doc.getXmlFragment('text'));
  const view = { state: EditorState.create({ schema, plugins: [plugin] }), hasFocus: () => false, dispatch: (_tr: Transaction): void => undefined };
  const made = plugin.spec.view!(view as unknown as EditorView);
  view.dispatch = (tr) => {
    const before = view.state;
    view.state = view.state.apply(tr);
    made.update?.(view as unknown as EditorView, before);
  };
  const binding = (plugin.getState(view.state) as { binding: { _forceRerender(): void } }).binding;
  binding._forceRerender();
  return {
    doc,
    text: () => view.state.doc.textBetween(0, view.state.doc.content.size, '\n'),
    at: () => view.state.selection.from,
    cursor: (pos: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos))),
    type: (letters: string) => view.dispatch(view.state.tr.insertText(letters)),
  };
}

/** Two people in one document that says `text`, each hearing the other at once. */
function two(text: string) {
  const first = new Y.Doc();
  const p = new Y.XmlElement('p');
  if (text) p.insert(0, [new Y.XmlText(text)]);
  first.getXmlFragment('text').insert(0, [p]);
  const [ada, bo] = [someone(first), someone(first)];
  ada.doc.on('update', (u: Uint8Array, origin: unknown) => origin !== 'other' && Y.applyUpdate(bo.doc, u, 'other'));
  bo.doc.on('update', (u: Uint8Array, origin: unknown) => origin !== 'other' && Y.applyUpdate(ada.doc, u, 'other'));
  return { ada, bo };
}

describe('two people typing at one place', () => {
  it('each have their own words whole, at the end of a line', () => {
    const { ada, bo } = two('So.');
    ada.cursor(4);
    bo.cursor(4);
    for (let i = 0; i < 5; i++) {
      ada.type('heron'[i]!);
      bo.type('TIDES'[i]!);
    }
    expect(ada.text()).toBe(bo.text());
    expect(['So.heronTIDES', 'So.TIDESheron']).toContain(ada.text());
  });

  it('and in the middle of one', () => {
    const { ada, bo } = two('So. End');
    ada.cursor(4);
    bo.cursor(4);
    for (let i = 0; i < 5; i++) {
      ada.type('heron'[i]!);
      bo.type('TIDES'[i]!);
    }
    expect(ada.text()).toBe(bo.text());
    expect(['So.heronTIDES End', 'So.TIDESheron End']).toContain(ada.text());
  });

  it('and a cursor goes on with what is before it as the text before that changes, and as it is deleted', () => {
    const { ada, bo } = two('So. End');
    ada.cursor(4);
    bo.cursor(1);
    bo.type('And ');
    expect(ada.at()).toBe(8);
    ada.type('!');
    expect(ada.text()).toBe('And So.! End');
    // What it stands after is taken away by the other: it stays where that was.
    bo.cursor(1);
    bo.doc.transact(() => ((bo.doc.getXmlFragment('text').get(0) as Y.XmlElement).get(0) as Y.XmlText).delete(4, 4), 'bo');
    expect(ada.text()).toBe('And  End');
    expect(ada.at()).toBe(5);
    ada.type('x');
    expect(ada.text()).toBe('And x End');
  });
});
