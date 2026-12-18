// A list's cue after a line break, and a superscript typed as x^2 (0891): rules the editor fires as the last character
// is typed, run here as it runs them.
import { describe, expect, it } from 'vitest';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import type { InputRule } from 'prosemirror-inputrules';
import { pandocMarkdown as md } from '../src/index.js';
import { afterBreakRule, caretSuperscript } from '../src/editor/index.js';

const n = md.schema.nodes;
type Rule = { match: RegExp; handler: (s: EditorState, m: RegExpMatchArray, start: number, end: number) => Transaction | null };

/** The text typed into a paragraph (the line break where `\n` is), then the last character, as the rule sees it. */
function typed(rule: InputRule | null, text: string, last: string): EditorState {
  let state = EditorState.create({ doc: md.parse('Start\n').doc });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1)).delete(1, 6));
  for (const [i, line] of text.split('\n').entries()) {
    if (i) state = state.apply(state.tr.replaceSelectionWith(n.hard_break!.create()));
    if (line) state = state.apply(state.tr.insertText(line));
  }
  const $at = state.selection.$from;
  const before = $at.parent.textBetween(0, $at.parentOffset, undefined, '￼') + last;
  const r = rule as unknown as Rule;
  const m = r.match.exec(before);
  const tr = m && r.handler(state, m, $at.pos - (m[0].length - last.length), $at.pos);
  return tr ? state.apply(tr) : state.apply(state.tr.insertText(last));
}
const out = (s: EditorState) => md.serialize(s.doc).trim();

describe('a list’s cue after a line break', () => {
  const bullets = afterBreakRule(/￼([-+*])\s$/, n.bullet_list, n.hard_break, n.paragraph, (x) => ({ bullet: x[1] }));
  const numbers = afterBreakRule(/￼(\d+)\.\s$/, n.ordered_list, n.hard_break, n.paragraph, (x) => ({ order: Number(x[1]) }));

  it('makes the line after the break a list’s first item, the line before it a paragraph', () => {
    const s = typed(bullets, 'Advantages:\n-', ' ');
    expect(s.doc.childCount).toBe(2);
    expect(s.doc.child(0).type).toBe(n.paragraph);
    expect(s.doc.child(0).textContent).toBe('Advantages:');
    expect(s.doc.child(1).type).toBe(n.bullet_list);
    // The cursor in the new item, to type it.
    expect(s.selection.$from.node(-1).type).toBe(n.list_item);
    expect(out(s.apply(s.tr.insertText('Cheap')))).toBe('Advantages:\n\n- Cheap');
    expect(out(typed(numbers, 'Steps:\n3.', ' ').apply(typed(numbers, 'Steps:\n3.', ' ').tr.insertText('Go')))).toBe('Steps:\n\n3. Go');
  });

  it('leaves a dash typed anywhere else as it is', () => {
    expect(out(typed(bullets, 'A - B', ' '))).toBe('A - B');
  });
});

describe('a superscript typed as x^2', () => {
  const rule = caretSuperscript(md.schema.marks.superscript);

  it('raises what follows ^ once a space or a stop is typed, the space itself not raised', () => {
    const s = typed(rule, 'E = mc^2', ' ');
    expect(out(s)).toBe('E = mc^2^');
    expect(s.doc.textContent).toBe('E = mc2 ');
    expect(s.storedMarks?.some((m) => m.type === md.schema.marks.superscript) ?? false).toBe(false);
    expect(out(typed(rule, 'the 10^th', '.'))).toBe('the 10^th^.');
  });

  it('leaves ^ alone at a word’s start, and a note’s ^[', () => {
    expect(out(typed(rule, 'a ^b', ' '))).toBe('a \\^b');
    expect(typed(rule, 'x^[', 'n').doc.textContent).toBe('x^[n');
  });
});
