// Shapes in the editor (0586 §7): the guard in an open document's state. An edit of the person's own that breaks what
// holds is refused; the same from the room (another person, a merge, Undo) comes through; typing elsewhere, and a
// document that came in not fitting, stay editable.
import { afterEach, describe, expect, it } from 'vitest';
import type { Node } from 'prosemirror-model';
import { fakeEditorDocument, fakePageContext, FAKE_REMOTE } from '@kuraa-writer/component-fakes';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { readShape, type Shape } from '@kuraa-writer/format-kit/shapes';
import { shapesEditor } from '../src/editor.js';
import { forget, known } from '../src/store.js';

const shapeOf = (value: unknown): Shape => readShape(value).shape!;

const MAP_SHAPE = shapeOf({
  id: 'khaani.concept-map',
  name: 'Concept map',
  applies: { field: 'khaani-type', is: 'concept-map' },
  guard: 'headings',
  body: 'any* section(observations) any* section(arguments) any* section(next-steps) any*',
  parts: {
    observations: { heading: { words: ['Observations'], id: 'observations' } },
    arguments: { heading: { words: ['Arguments'], id: 'arguments' } },
    'next-steps': { heading: { words: ['Next steps'], id: 'next-steps' } },
  },
});

const FORM_SHAPE = shapeOf({
  id: 'survey.visit',
  name: 'Visit questionnaire',
  applies: { field: 'form', is: 'visit' },
  body: 'intro q-age any*',
  parts: {
    intro: { fixed: true, text: 'Answer every question.' },
    'q-age': { 'fixed-label': 'How old are you?', field: { id: 'age', type: 'number', required: true, label: 'Age' } },
  },
});

const MAP = `---
title: Trust
khaani-type: concept-map
---

## Observations {#observations}

Seen at dawn.

## Arguments {#arguments}

Trust is slow.

## Next steps {#next-steps}

Ask again.
`;

const FORM = `---
title: A visit
form: visit
---

Answer every question.

How old are you? [42]{#age .field}
`;

function opened(text: string, shapes: Shape[]) {
  known.value = { shapes: new Map(shapes.map((s) => [s.id, s])), documents: [], byId: new Map(), byPath: new Map(), given: [], problems: [] };
  const document = fakeEditorDocument({ type: pandocMarkdown, text, path: 'study/doc.md' });
  document.open({ open: (d) => shapesEditor(fakePageContext(), d) });
  return document;
}

/** Where a block whose words are these is, from its start to its end. */
function blockOf(doc: Node, words: string): { from: number; to: number } {
  let at: { from: number; to: number } | null = null;
  doc.descendants((n, pos) => {
    if (!at && n.isTextblock && n.textContent === words) at = { from: pos, to: pos + n.nodeSize };
    return !at;
  });
  if (!at) throw new Error(`no block “${words}”`);
  return at;
}

const text = (d: ReturnType<typeof fakeEditorDocument>) => pandocMarkdown.serialize(d.view.state.doc);

afterEach(() => forget());

describe('the guard, in an open document', () => {
  it('keeps a concept map’s headings from the person’s own edits, and lets the room’s through', () => {
    const d = opened(MAP, [MAP_SHAPE]);
    const view = d.view;
    const heading = blockOf(view.state.doc, 'Arguments');
    view.dispatch(view.state.tr.delete(heading.from, heading.to));
    expect(text(d)).toBe(MAP);
    // Words typed in a paragraph, and a paragraph taken away: let through.
    const p = blockOf(view.state.doc, 'Trust is slow.');
    view.dispatch(view.state.tr.insertText(' Very.', p.to - 1));
    expect(text(d)).toContain('Trust is slow. Very.');
    const q = blockOf(view.state.doc, 'Seen at dawn.');
    view.dispatch(view.state.tr.delete(q.from, q.to));
    expect(text(d)).not.toContain('Seen at dawn.');
    // From the room (someone else, a merge, Undo): the heading goes.
    const h = blockOf(view.state.doc, 'Arguments');
    view.dispatch(view.state.tr.delete(h.from, h.to).setMeta(FAKE_REMOTE, true));
    expect(text(d)).not.toContain('## Arguments');
    // Come in not fitting, it stays editable; what still holds is still kept.
    const steps = blockOf(view.state.doc, 'Ask again.');
    view.dispatch(view.state.tr.insertText(' Soon.', steps.to - 1));
    expect(text(d)).toContain('Ask again. Soon.');
    const next = blockOf(view.state.doc, 'Next steps');
    view.dispatch(view.state.tr.delete(next.from, next.to));
    expect(text(d)).toContain('## Next steps');
  });

  it('keeps a form’s fixed words and a required answer, and lets an answer change', () => {
    const d = opened(FORM, [FORM_SHAPE]);
    const view = d.view;
    const intro = blockOf(view.state.doc, 'Answer every question.');
    view.dispatch(view.state.tr.insertText('Do ', intro.from + 1));
    expect(text(d)).toBe(FORM);
    const age = blockOf(view.state.doc, 'How old are you? 42');
    const at = age.to - 3;
    view.dispatch(view.state.tr.insertText('3', at + 1, at + 2));
    expect(text(d)).toContain('[43]{#age .field}');
    view.dispatch(view.state.tr.delete(at, at + 2));
    expect(text(d)).toContain('[43]{#age .field}');
  });

  it('keeps nothing for a document no shape applies to', () => {
    const d = opened(MAP.replace('khaani-type: concept-map', 'khaani-type: observation'), [MAP_SHAPE]);
    const view = d.view;
    const heading = blockOf(view.state.doc, 'Arguments');
    view.dispatch(view.state.tr.delete(heading.from, heading.to));
    expect(text(d)).not.toContain('## Arguments');
  });
});
