// Callouts, theorems, proofs and epigraphs (0498): what a div is, read from its attributes; made by `::: word` and
// Enter, or put round blocks, changed and taken away from the formatting bar's Box; the file keeps Quarto's divs.
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { pandocMarkdown as md } from '../src/index.js';
import { divKind, divKindLabel, newLabel } from '../src/divs.js';
import { readCallouts } from '../src/callouts.js';
import { crossrefsOf } from '../src/crossrefs.js';
import { BOX_CHOICES, boxAt, boxChoices, divOnEnter, divOnEnterWith, setBox } from '../src/editor/blockdivs.js';
import { PANDOC_HELP } from '../src/editor/index.js';

const parse = (src: string) => md.parse(src).doc;
const out = (doc: PMNode) => md.serialize(doc);

/** A state with the cursor at the end of the paragraph holding `text`. */
function at(src: string, text: string): EditorState {
  const doc = parse(src);
  let pos = -1;
  doc.descendants((n, p) => {
    if (pos < 0 && n.type.name === 'paragraph' && n.textContent.includes(text)) pos = p + n.nodeSize - 1;
    return pos < 0;
  });
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
}

function run(state: EditorState, cmd: Command): EditorState {
  let next = state;
  expect(cmd(state, (tr) => (next = state.apply(tr)))).toBe(true);
  return next;
}

describe('what a div is', () => {
  it('reads callouts, theorems and their kin, proofs and epigraphs; any other div is none', () => {
    expect(divKind('{.callout-note}')).toEqual({ kind: 'callout', type: 'note', title: '' });
    expect(divKind('{.callout-warning title="Mind the gap"}')).toEqual({ kind: 'callout', type: 'warning', title: 'Mind the gap' });
    expect(divKind('callout-tip')).toEqual({ kind: 'callout', type: 'tip', title: '' });
    expect(divKind('{#thm-line}')).toEqual({ kind: 'theorem', prefix: 'thm', id: 'thm-line' });
    expect(divKind('{#def-x name="X"}')).toEqual({ kind: 'theorem', prefix: 'def', id: 'def-x' });
    expect(divKind('proof')).toEqual({ kind: 'proof', title: '' });
    expect(divKind('{.proof name="Of the lemma"}')).toEqual({ kind: 'proof', title: 'Of the lemma' });
    expect(divKind('epigraph')).toEqual({ kind: 'epigraph' });
    for (const none of ['', 'columns', 'text-center', '{#fig-panel}', '{#sec-a}', '{.callout}', '{.callout-Bad}', '{.callout--}']) expect(divKind(none)).toBeNull();
    expect(divKindLabel(divKind('{.callout-note}')!)).toBe('Note');
    expect(divKindLabel(divKind('{.callout-note title="Aside"}')!)).toBe('Aside');
    expect(divKindLabel(divKind('{#cnj-a}')!)).toBe('Conjecture');
  });

  it('makes a new label from the first words, else a number, never one taken', () => {
    const taken = new Set(['thm-a-line-is', 'thm-1']);
    expect(newLabel('thm', 'Évery line, is straight!', (id) => taken.has(id))).toBe('thm-every-line-is');
    expect(newLabel('thm', 'A line is straight', (id) => taken.has(id))).toBe('thm-2');
    expect(newLabel('lem', '', () => false)).toBe('lem-1');
  });

  it('reads any kind of callout by its class (0906): a component’s, or one none here adds, named by its class', () => {
    expect(divKind('{.callout-claude}')).toEqual({ kind: 'callout', type: 'claude', title: '' });
    expect(divKind('{.callout-to-do .text-center}')).toEqual({ kind: 'callout', type: 'to-do', title: '' });
    // Quarto's own first, wherever its class is.
    expect(divKind('{.callout-claude .callout-note}')).toEqual({ kind: 'callout', type: 'note', title: '' });
    const callouts = readCallouts([{ from: 'acme.assistant', value: { kinds: [{ name: 'claude', label: 'Claude', colour: '#c15f3c' }] } }]);
    expect(divKindLabel(divKind('{.callout-claude}')!, callouts)).toBe('Claude');
    expect(divKindLabel(divKind('{.callout-claude title="Asked"}')!, callouts)).toBe('Asked');
    // Its component not here: its name, as people read it.
    expect(divKindLabel(divKind('{.callout-claude}')!)).toBe('Claude');
    expect(divKindLabel(divKind('{.callout-to-do}')!)).toBe('To do');
  });

  it('keeps a callout of any kind as it was written, its text and all, whether or not its component is here', () => {
    for (const src of ['::: {.callout-claude}\nAsk it **again**.\n\n- one\n- two\n:::\n', '::: {.callout-mystery title="Kept"}\nA line.\n:::\n', '::: callout-claude\nPlain class.\n:::\n']) {
      const doc = parse(src);
      expect(out(doc)).toBe(src);
      expect(doc.textContent).toContain(src.split('\n')[1]!.replace(/\*\*/g, ''));
    }
  });

  it('names a theorem by its name, else a heading it starts with', () => {
    const refs = crossrefsOf(parse('::: {#thm-a name="Line"}\nA.\n:::\n\n::: {#lem-b}\n## Circle\nB.\n:::\n'));
    expect(refs.get('thm-a')).toMatchObject({ number: '1', caption: 'Line' });
    expect(refs.get('lem-b')).toMatchObject({ number: '1', caption: 'Circle' });
  });
});

describe('making them', () => {
  it('`::: note` and Enter: a callout, the cursor in it; the file keeps Quarto’s div', () => {
    const s = run(at('Before.\n\n::: note\n', '::: note'), divOnEnter);
    expect(out(s.doc)).toBe('Before.\n\n::: {.callout-note}\n\n:::\n');
    expect(boxAt(s)?.kind).toEqual({ kind: 'callout', type: 'note', title: '' });
    const typed = run(s, (st, d) => (d?.(st.tr.insertText('Mind it.')), true));
    expect(out(typed.doc)).toBe('Before.\n\n::: {.callout-note}\nMind it.\n:::\n');
    expect(parse(out(typed.doc)).eq(typed.doc)).toBe(true);
  });

  it('`::: theorem` and Enter: a label of its own, numbered; other words and attributes as typed', () => {
    const s = run(at('::: {#thm-1}\nOne.\n:::\n\n:::: theorem\n', ':::: theorem'), divOnEnter);
    expect(out(s.doc)).toBe('::: {#thm-1}\nOne.\n:::\n\n:::: {#thm-2}\n\n::::\n');
    expect(crossrefsOf(s.doc).get('thm-2')?.number).toBe('2');
    expect(out(run(at('::: proof\n', '::: proof'), divOnEnter).doc)).toBe('::: proof\n\n:::\n');
    expect(out(run(at('::: text-center\n', '::: text'), divOnEnter).doc)).toBe('::: text-center\n\n:::\n');
    expect(out(run(at('::: {.callout-tip title="Try"}\n', '::: {'), divOnEnter).doc)).toBe('::: {.callout-tip title=Try}\n\n:::\n');
    // Not in a list, nor for `:::` alone, nor in the middle of a line.
    const item = at('- x\n', 'x');
    expect(divOnEnter(item.apply(item.tr.insertText('::: note', item.selection.from - 1, item.selection.from)))).toBe(false);
    expect(divOnEnter(at('Before.\n\n:::\n', ':::'))).toBe(false);
    const mid = at('::: note\n', '::: note');
    expect(divOnEnter(mid.apply(mid.tr.setSelection(TextSelection.create(mid.doc, 3))))).toBe(false);
  });

  it('puts the selected paragraphs in a box, changes its kind, and takes it away, its text kept', () => {
    const s = at('Every line is straight.\n\nAnd long.\n', 'Every');
    const all = s.apply(s.tr.setSelection(TextSelection.create(s.doc, 1, s.doc.content.size - 1)));
    const theorem = run(all, setBox('theorem'));
    expect(out(theorem.doc)).toBe('::: {#thm-every-line-is}\nEvery line is straight.\n\nAnd long.\n:::\n');
    const note = run(theorem, setBox('note'));
    expect(out(note.doc)).toBe('::: {.callout-note}\nEvery line is straight.\n\nAnd long.\n:::\n');
    expect(out(run(note, setBox(null)).doc)).toBe('Every line is straight.\n\nAnd long.\n');
    // Its other classes (an alignment) stay, as a div of their own.
    const centred = at('::: {.callout-tip .text-center title="Try"}\nA tip.\n:::\n', 'A tip');
    expect(out(run(centred, setBox(null)).doc)).toBe('::: text-center\nA tip.\n:::\n');
    expect(out(run(centred, setBox('epigraph')).doc)).toBe('::: {.epigraph .text-center}\nA tip.\n:::\n');
    // Nothing to take away where there is no box.
    expect(setBox(null)(at('Plain.\n', 'Plain'))).toBe(false);
  });

  it('offers each kind in the bar, the one the cursor is in chosen', () => {
    const choices = boxChoices();
    expect(choices.map((c) => c.id)).toEqual(BOX_CHOICES.map((c) => c.word ?? 'none'));
    const chosen = (s: EditorState) => choices.filter((c) => c.active?.(s)).map((c) => c.id);
    expect(chosen(at('Plain.\n', 'Plain'))).toEqual(['none']);
    expect(chosen(at('::: {#lem-x}\nAll.\n:::\n', 'All.'))).toEqual(['lemma']);
    expect(chosen(at('::: {.callout-caution}\nAll.\n:::\n', 'All.'))).toEqual(['caution']);
  });

  it('makes, offers and changes to a callout a component adds (0906), after Quarto’s, by its name', () => {
    const callouts = readCallouts([{ from: 'acme.assistant', value: { kinds: [{ name: 'claude', label: 'Claude', colour: 'pink' }] } }]);
    const s = run(at('Before.\n\n::: claude\n', '::: claude'), divOnEnterWith(() => callouts));
    expect(out(s.doc)).toBe('Before.\n\n::: {.callout-claude}\n\n:::\n');
    // Without its component, the word is a class, as any other word is.
    expect(out(run(at('::: claude\n', '::: claude'), divOnEnter).doc)).toBe('::: claude\n\n:::\n');
    const choices = boxChoices(callouts);
    expect(choices.map((c) => c.id).slice(0, 8)).toEqual(['none', 'note', 'tip', 'warning', 'caution', 'important', 'claude', 'theorem']);
    expect(choices.find((c) => c.id === 'claude')?.label).toBe('Claude');
    const note = at('::: {.callout-note}\nAll.\n:::\n', 'All.');
    const claude = run(note, setBox('claude', callouts));
    expect(out(claude.doc)).toBe('::: {.callout-claude}\nAll.\n:::\n');
    expect(choices.filter((c) => c.active?.(claude)).map((c) => c.id)).toEqual(['claude']);
  });

  it('names its words in the shortcuts sheet', () => {
    for (const word of ['::: note', '::: theorem', '::: proof', '::: epigraph']) expect(PANDOC_HELP.some((h) => h.type === word && h.enter)).toBe(true);
  });
});
