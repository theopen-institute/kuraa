// The header's bytes recorded (0428 §8): for every corpus file and a set of changes, what a header's writes give today,
// in the text (`withHeaderFields`, the title's `write`) and in the document's header block (the editor's: the fields a
// feature sets through it, `documentFields`, and the title typed, `writeTitle`), kept in a file; and the type's one
// header (format 3.4: `header.write`, `header.title`, `header.block.write`, `header.block.title`) writing the same,
// character for character. When the editor's header code moves (0428 step 3), the new paths are held to the file.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown as md, pandocTitle, withHeaderFields } from '../src/index.js';
import { documentFields } from '../src/editor/header-form/fields.js';
import { headerSpec, writeTitle } from '../src/editor/header.js';
import { corpusFiles } from '../../../tests/format-helpers.js';

const files = [
  ...corpusFiles(/\.(md|rmd)$/i),
  // Beside the corpus: a header with comments, Windows line ends, one closed by `...`, one that is no set of fields, an
  // empty one, and none.
  { name: 'commented.md', text: '---\ntitle: The harbour # kept\nstatus: Draft\nauthor:\n  - A. One\n---\n\nBoats.\n' },
  { name: 'crlf.md', text: '---\r\ntitle: Rain\r\nstatus: Done\r\n---\r\n\r\nWet.\r\n' },
  { name: 'dots.md', text: '---\ntitle: Dots\n...\n\nText.\n' },
  { name: 'unreadable.md', text: '---\ntitle: [unclosed\n---\n\nText.\n' },
  { name: 'empty-header.md', text: '---\n---\n\nText.\n' },
  { name: 'none.md', text: 'Just text.\n' },
];

const CHANGES: [string, Record<string, unknown>][] = [
  ['status', { status: 'Draft' }],
  ['title as a field', { title: 'A title set as a field' }],
  ['authors', { author: ['Ada Lovelace', 'Charles Babbage'] }],
  ['title taken away', { title: null }],
  ['id renamed', { 'kuraa-document-id': 'k7f3q2ab', 'document-id': null }],
  ['several', { keywords: [], synopsis: 'Line one\nline two', 'target-words': 1200 }],
  ['structured', { params: { n: 10, label: 'x' } }],
];
const TITLES = ['The harbour', '  Spaced \n  out  ', '', 'Quote: "and" # not a comment'];

const sha = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const HEADER = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
/** A text written, as recorded: its header as it is now, and the whole text's hash. */
const asWritten = (text: string) => `${JSON.stringify(HEADER.exec(text)?.[0] ?? null)} ${sha(text)}`;
/** What a write gives, or that it refused. */
const attempt = <T>(fn: () => T): T | 'refused' => {
  try {
    return fn();
  } catch {
    return 'refused';
  }
};

/** A view as the editor's header code uses it: its state, and a dispatch that applies what it is given. */
function viewOf(doc: PMNode) {
  const view = { state: EditorState.create({ doc }), dispatch: (tr: Transaction) => void (view.state = view.state.apply(tr)) };
  return view;
}
const front = md.schema.nodes.front_matter!;
/** The header block's text in a document, or null where it has none. */
const blockText = (doc: PMNode) => (doc.firstChild?.type === front ? doc.firstChild.textContent : null);

describe('the header’s bytes, recorded (0428 §8)', () => {
  const header = md.header!;
  const block = header.block!;
  const lines: string[] = [];

  for (const f of files) {
    it(f.name, () => {
      const doc = md.parse(f.text).doc;
      const first = doc.firstChild && block.is(doc.firstChild) ? doc.firstChild : null;
      expect(blockText(doc)).toBe(first?.textContent ?? null);

      for (const [label, fields] of CHANGES) {
        // In the text: today's writer, and the type's header.
        const before = attempt(() => withHeaderFields(f.text, fields));
        expect(attempt(() => header.write(f.text, fields)), `${label}, in the text`).toBe(before);
        lines.push(`${f.name} | text | ${label} | ${before === 'refused' ? before : asWritten(before)}`);

        // In the document: the fields a feature sets through the editor, and the type's block.
        const view = viewOf(doc);
        documentFields(view as unknown as EditorView, headerSpec()).set(fields);
        const wrote = view.state.doc === doc ? 'unchanged' : blockText(view.state.doc);
        const now = attempt(() => block.write(first, fields));
        // Where the editor wrote nothing, the block refused or wrote what was there.
        if (wrote === 'unchanged') expect(now === 'refused' || now === (first?.textContent ?? null), `${label}, in the block`).toBe(true);
        else expect(now, `${label}, in the block`).toBe(wrote);
        lines.push(`${f.name} | block | ${label} | ${JSON.stringify(wrote)}`);
      }

      for (const typed of TITLES) {
        // In the text: the type's title, now the header's.
        const before = attempt(() => pandocTitle.write(f.text, typed));
        expect(attempt(() => header.title!.write(f.text, typed)), `title ${JSON.stringify(typed)}, in the text`).toBe(before);
        lines.push(`${f.name} | text | title ${JSON.stringify(typed)} | ${before === 'refused' ? before : asWritten(before)}`);

        // Typed in the page: the editor's, and the type's block.
        const view = viewOf(doc);
        writeTitle(view, front, typed);
        const wrote = view.state.doc === doc ? 'unchanged' : blockText(view.state.doc);
        const trimmed = typed.replace(/\s+/g, ' ').trim();
        const now = !first && !trimmed ? 'unchanged' : attempt(() => block.title!(first, typed));
        if (wrote === 'unchanged') expect(now === 'unchanged' || now === 'refused' || now === first?.textContent, `title ${JSON.stringify(typed)}, in the block`).toBe(true);
        else expect(now, `title ${JSON.stringify(typed)}, in the block`).toBe(wrote);
        lines.push(`${f.name} | block | title ${JSON.stringify(typed)} | ${JSON.stringify(wrote)}`);
      }
    });
  }

  it('writes what was recorded', async () => {
    expect(lines.length).toBe(files.length * (CHANGES.length + TITLES.length) * 2);
    await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot('./recorded/header-writes.txt');
  });

  it('makes a header block, reads its fields there, and tells it from other blocks', () => {
    const made = block.make('title: Made\nstatus: Draft');
    expect(block.is(made)).toBe(true);
    expect(block.read(made)).toEqual({ title: 'Made', status: 'Draft' });
    expect(block.read(block.make(''))).toEqual({});
    expect(block.read(block.make('title: [unclosed'))).toBeNull();
    expect(block.is(md.schema.nodes.paragraph!.create())).toBe(false);
    expect(block.write(null, { title: null })).toBeNull();
    expect(block.write(made, { title: null, status: null })).toBeNull();
    expect(header.fields?.map((f) => f.key)).toEqual(expect.arrayContaining(['title', 'author', 'date', 'bibliography', 'lang']));
    expect(header.required).toEqual(['title']);
    expect(header.title?.field).toBe('title');
  });
});
