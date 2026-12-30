// Finding in several documents shown as one text (1115): one count over them, next and previous on from one into the
// next and round, those with no editor yet found in by their text and given an editor as they are come to, all replaced
// in each that may be changed; and in one document alone, the same.
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { codeIn, findPlugin } from '../src/find.js';
import { Finder } from '../src/finder.js';

const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*' }, text: {} } });
const stateOf = (text: string) =>
  EditorState.create({ doc: schema.node('doc', null, text.split('\n').map((t) => schema.node('paragraph', null, t ? [schema.text(t)] : []))), plugins: [codeIn(undefined), findPlugin()] });

/** Enough of a view for find's functions (find.test.ts's). */
function viewOf(text: string, editable: boolean) {
  const view = {
    editable,
    dom: { querySelector: () => null },
    state: stateOf(text),
    dispatch(tr: Transaction) {
      view.state = view.state.apply(tr);
    },
    focus: () => undefined,
  };
  return view as typeof view & EditorView;
}

interface Given { text: string; editor?: boolean; readOnly?: boolean; closed?: boolean }

/** Documents by their paths, in order: those with an editor, and those whose text is read; the bar opened in `at`. */
function shown(given: { [path: string]: Given }, at: string) {
  const views = new Map<string, ReturnType<typeof viewOf>>();
  const make = (p: string) => views.set(p, viewOf(given[p]!.text, !given[p]!.readOnly));
  for (const [p, d] of Object.entries(given)) if (d.editor) make(p);
  const opened: string[] = [];
  const finder = new Finder({
    paths: () => Object.keys(given),
    view: (p) => views.get(p) ?? null,
    read: async (p) => stateOf(given[p]!.text),
    open: async (p) => {
      if (given[p]!.closed) return false;
      opened.push(p);
      make(p);
      return true;
    },
  }, at);
  const text = (p: string) => views.get(p)?.state.doc.textContent;
  const selected = () => [...views].flatMap(([p, v]) => (v.state.selection.empty ? [] : [`${p}:${v.state.selection.from}`]));
  return { finder, opened, text, selected };
}
const yes = async () => true;

describe('finding in documents shown as one text', () => {
  const three = { a: { text: 'one tide\ntwo tide', editor: true }, b: { text: 'none here' }, c: { text: 'Tide, tide' } };

  it('counts over them all, and goes on into the next with a match, its editor made, and round', async () => {
    const { finder, opened, selected } = shown(three, 'a');
    await finder.read();
    finder.look('tide', false);
    expect(finder.count()).toEqual({ total: 4, current: 1 });
    await finder.step(1);
    expect(finder.count()).toEqual({ total: 4, current: 2 });
    expect(opened).toEqual([]);
    await finder.step(1);
    expect(finder.count()).toEqual({ total: 4, current: 3 });
    // The one gone to alone selected; the document without a match passed over, no editor made for it.
    expect(selected()).toEqual(['c:1']);
    expect(opened).toEqual(['c']);
    await finder.step(1);
    await finder.step(1);
    expect(finder.count()).toEqual({ total: 4, current: 1 });
    await finder.step(-1);
    expect(finder.count()).toEqual({ total: 4, current: 4 });
    await finder.step(-1);
    await finder.step(-1);
    expect(finder.count()).toEqual({ total: 4, current: 2 });
    expect(selected()).toEqual(['a:15']);
  });

  it('typing stays in the document the cursor is in: another is gone to by next', async () => {
    const { finder, opened, selected } = shown({ a: { text: 'nothing', editor: true }, b: { text: 'a tide' } }, 'a');
    await finder.read();
    finder.look('tide', false);
    expect(finder.count()).toEqual({ total: 1, current: 0 });
    expect(opened).toEqual([]);
    await finder.step(1);
    expect(finder.count()).toEqual({ total: 1, current: 1 });
    expect(selected()).toEqual(['b:3']);
  });

  it('passes over one that cannot be opened, and goes on from where one has clicked', async () => {
    const { finder, selected } = shown({ a: { text: 'tide', editor: true }, b: { text: 'tide', closed: true }, c: { text: 'tide', editor: true }, d: { text: 'tide', editor: true } }, 'a');
    await finder.read();
    finder.look('tide', false);
    await finder.step(1);
    expect(selected()).toEqual(['c:1']);
    finder.from('d');
    expect(selected()).toEqual([]);
    await finder.step(-1);
    expect(selected()).toEqual(['c:1']);
  });

  it('replaces the one selected, then goes on; one that may only be read is passed over as it is', async () => {
    const { finder, text, selected } = shown({ a: { text: 'tide', editor: true, readOnly: true }, b: { text: 'tide tide' } }, 'a');
    await finder.read();
    finder.look('tide', false);
    await finder.replaceOne('sea');
    expect(text('a')).toBe('tide');
    expect(selected()).toEqual(['b:1']);
    await finder.replaceOne('sea');
    expect(text('b')).toBe('sea tide');
    expect(selected()).toEqual(['b:5']);
  });

  it('replaces all once asked, in each that may be changed, and says how many were left', async () => {
    const given = { a: { text: 'tide', editor: true }, b: { text: 'tide tide' }, c: { text: 'tide', editor: true, readOnly: true }, d: { text: 'tide', readOnly: true }, e: { text: 'none' } };
    const { finder, text, opened } = shown(given, 'a');
    await finder.read();
    finder.look('tide', false);
    const asked: number[][] = [];
    expect(await finder.replaceAll('sea', async (...n) => {
      asked.push(n);
      return false;
    })).toBe(0);
    // What is known to be only read is not counted; d is found to be as it opens.
    expect(asked).toEqual([[4, 3]]);
    expect([text('a'), opened]).toEqual(['tide', []]);
    expect(await finder.replaceAll('sea', yes)).toBe(2);
    expect([text('a'), text('b'), text('c'), text('d')]).toEqual(['sea', 'sea sea', 'tide', 'tide']);
    expect(opened).toEqual(['b', 'd']);
  });

  it('finds in one alone, round from its end to its start', async () => {
    const { finder } = shown({ a: { text: 'tide\ntide', editor: true } }, 'a');
    finder.look('tide', false);
    const at = [finder.count().current];
    for (const dir of [1, 1, -1] as const) {
      await finder.step(dir);
      at.push(finder.count().current);
    }
    expect(at).toEqual([1, 2, 1, 2]);
  });
});
