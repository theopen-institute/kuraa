// The header in the editor (docHeader.ts, format-pandoc's editor module's until 0428 step 3): kept out of reach of the
// cursor and of typing; edits made on purpose, and other people's, go through. Made from the type's header alone.
import { describe, expect, it } from 'vitest';
import { baseKeymap } from 'prosemirror-commands';
import { AllSelection, EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { DELIBERATE_EDIT, type EditorContext } from '@kuraa-writer/prosemirror-kit';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { headerPlugins, headerViews, openHeader } from '../src/docHeader.js';

const REMOTE = 'test:remote';
function stateOf(src: string) {
  const ctx: EditorContext = {
    schema: md.schema,
    readOnly: false,
    history: { undo: () => false, redo: () => false },
    isRemote: (tr: Transaction) => tr.getMeta(REMOTE) === true,
    ui: { askText: async () => null, askConfirm: async () => false },
    service: () => null,
  };
  return EditorState.create({ doc: md.parse(src).doc, plugins: headerPlugins(md, ctx) });
}
const SRC = '---\ntitle: A\n---\n\nFirst.\n\nSecond.\n';
const end = (s: EditorState) => s.doc.firstChild!.nodeSize;

describe('the header in the editor', () => {
  it('draws the block the type’s header says holds it as the title, and guards it where the page may be changed', () => {
    expect(Object.keys(headerViews(md, { readOnly: false }))).toEqual(['front_matter']);
    expect(headerPlugins(md, { readOnly: true, isRemote: () => false })).toEqual([]);
    expect(headerPlugins(md, { readOnly: false, isRemote: () => false })).toHaveLength(2);
  });

  it('moves a cursor put in the header to the start of the text', () => {
    let s = stateOf(SRC);
    s = s.apply(s.tr.setSelection(TextSelection.create(s.doc, 2)));
    expect(s.selection.from).toBe(end(s) + 1);
    expect(s.selection.empty).toBe(true);
  });

  it('starts Select All after the header', () => {
    let s = stateOf(SRC);
    s = s.apply(s.tr.setSelection(new AllSelection(s.doc)));
    expect(s.selection.from).toBe(end(s) + 1);
    expect(s.selection.to).toBe(s.doc.content.size - 1);
  });

  it('keeps typing from changing or deleting it', () => {
    const s = stateOf(SRC);
    expect(s.applyTransaction(s.tr.insertText('x', 2)).state.doc.eq(s.doc)).toBe(true);
    expect(s.applyTransaction(s.tr.delete(0, end(s) + 3)).state.doc.eq(s.doc)).toBe(true);
    // Elsewhere, typing works.
    expect(s.apply(s.tr.insertText('x', end(s) + 1)).doc.child(1).textContent).toBe('xFirst.');
  });

  it('lets edits made on purpose, and other people’s, through', () => {
    const s = stateOf(SRC);
    const node = md.schema.nodes.front_matter!.create(null, md.schema.text('title: B'));
    const mine = s.apply(s.tr.replaceWith(0, end(s), node).setMeta(DELIBERATE_EDIT, true));
    expect(mine.doc.firstChild!.textContent).toBe('title: B');
    const theirs = s.apply(s.tr.insertText('x', 2).setMeta(REMOTE, true));
    expect(theirs.doc.firstChild!.textContent).toBe('txitle: A');
  });

  it('takes nothing with Backspace at the start of the text: a picture there was joined into the header and lost (0891)', () => {
    const backspace = (src: string, emptied = false) => {
      let s = stateOf(src);
      const at = end(s) + 1;
      if (emptied) s = s.apply(s.tr.delete(at, at + s.doc.child(1).content.size));
      s = s.apply(s.tr.setSelection(TextSelection.create(s.doc, at)));
      const view = { state: s } as unknown as EditorView;
      const e = { key: 'Backspace', preventDefault: () => {} } as KeyboardEvent;
      return s.plugins.some((p) => p.props.handleKeyDown?.call(p, view, e));
    };
    // ProseMirror's own Backspace there joins the block into the header's, which holds text alone: the picture went.
    let s = stateOf('---\ntitle: A\n---\n\n![](x.png)\n\nMore.\n');
    s = s.apply(s.tr.setSelection(TextSelection.create(s.doc, end(s) + 1)));
    baseKeymap.Backspace!(s, (tr) => (s = s.apply(tr)));
    expect(md.serialize(s.doc)).not.toContain('x.png');
    // Taken by the header's guard first: nothing happens, as at the start of any document.
    expect(backspace('---\ntitle: A\n---\n\n![](x.png)\n\nMore.\n')).toBe(true);
    expect(backspace(SRC)).toBe(true);
    // An empty first block is still taken away, as ever.
    expect(backspace(SRC, true)).toBe(false);
  });

  it('leaves documents without a header alone', () => {
    let s = stateOf('Only text.\n');
    s = s.apply(s.tr.setSelection(TextSelection.create(s.doc, 1)));
    expect(s.selection.from).toBe(1);
    expect(s.apply(s.tr.insertText('x', 1)).doc.textContent).toBe('xOnly text.');
  });
});

describe('the open document’s header (OpenDocumentHeader)', () => {
  function viewOf(src: string) {
    let state = EditorState.create({ doc: md.parse(src).doc });
    const view = {
      get state() { return state; },
      dispatch(tr: Transaction) { state = state.apply(tr); },
    };
    return { header: openHeader(md, view)!, text: () => md.serialize(state.doc), doc: () => state.doc };
  }

  it('reads the header block', () => {
    expect(viewOf('---\ntitle: A\n---\n\nText.\n').header.text()).toBe('title: A');
    expect(viewOf('Text.\n').header.text()).toBe(null);
  });

  it('adds, replaces and removes it', () => {
    const { header, text } = viewOf('Text.\n');
    header.write('title: A');
    expect(text()).toBe('---\ntitle: A\n---\n\nText.\n');
    header.write('title: B\nlang: fr');
    expect(text()).toBe('---\ntitle: B\nlang: fr\n---\n\nText.\n');
    header.write(null);
    expect(text()).toBe('Text.\n');
  });

  it('leaves an empty paragraph when a document that was only a header loses it', () => {
    const { header, doc } = viewOf('---\ntitle: A\n---\n');
    header.write(null);
    expect(doc().childCount).toBe(1);
    expect(doc().firstChild!.type.name).toBe('paragraph');
  });

  it('reads and sets fields, the rest as it was, and leaves a header that cannot be read alone', () => {
    const { header, text } = viewOf('---\ntitle: A # kept\nstatus: Draft\n---\n\nText.\n');
    expect(header.get('status')).toBe('Draft');
    header.set({ status: 'Done' });
    expect(text()).toBe('---\ntitle: A # kept\nstatus: Done\n---\n\nText.\n');
    const broken = viewOf('---\ntitle: [unclosed\n---\n\nText.\n');
    expect(broken.header.get('title')).toBeUndefined();
    broken.header.set({ status: 'Done' });
    expect(broken.text()).toBe('---\ntitle: [unclosed\n---\n\nText.\n');
  });
});
