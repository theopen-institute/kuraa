// A document the person may not change, as one rule (0066): no change made on the page reaches it,
// whatever makes it; the room's own changes (others' edits) still do.
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { EditorState, type Transaction } from 'prosemirror-state';
import { readOnlyGuard } from '../src/readOnly.js';

const schema = new Schema({ nodes: { doc: { content: 'text*' }, text: {} } });
const FROM_ROOM = 'from-room';

describe('a document that may not be changed', () => {
  it('takes no change made on the page while read-only, the room’s still, and any once it may be changed again', () => {
    let readOnly = true;
    let state = EditorState.create({ schema, plugins: [readOnlyGuard(() => readOnly, (tr: Transaction) => tr.getMeta(FROM_ROOM) === true)] });
    const typed = (text: string, fromRoom = false) => {
      const tr = state.tr.insertText(text);
      if (fromRoom) tr.setMeta(FROM_ROOM, true);
      state = state.apply(tr);
    };
    // A header set, a paragraph added, a replacing: each a transaction changing the document, made here.
    typed('mine');
    expect(state.doc.textContent).toBe('');
    // Others' edits, from the room.
    typed('theirs', true);
    expect(state.doc.textContent).toBe('theirs');
    readOnly = false;
    typed(' and mine');
    expect(state.doc.textContent).toBe('theirs and mine');
  });
});
