// A source file's highlighting, changed only where it differs after an edit (0136), is what
// highlighting the whole file afresh gives, whatever the edit.
import { beforeAll, describe, expect, it } from 'vitest';
import { Schema, type Node as PMNode } from 'prosemirror-model';
import { EditorState, type Transaction } from 'prosemirror-state';
import type { DecorationSet } from 'prosemirror-view';
import { highlightPlugin } from '../src/lines.js';
import { loadCodemirror } from '../src/codemirrorLater.js';

const schema = new Schema({ nodes: { doc: { content: 'line+' }, line: { content: 'text*', toDOM: () => ['div', 0] }, text: {} } });
const docOf = (text: string) => schema.node('doc', null, text.split('\n').map((t) => schema.node('line', null, t ? [schema.text(t)] : [])));
const plugin = () => highlightPlugin({ kind: 'lines', language: 'python' } as never, 'a.py');
const stateOf = (doc: PMNode) => EditorState.create({ schema, doc, plugins: [plugin()] });

/** The marks shown, as the text each covers and its classes, in order. */
function shown(state: EditorState): string[] {
  const set = state.plugins[0]!.props.decorations!.call(state.plugins[0]!, state) as DecorationSet;
  return set.find()
    .map((d) => ({ from: d.from, to: d.to, classes: (d as unknown as { type: { attrs: { class: string } } }).type.attrs.class }))
    .sort((a, b) => a.from - b.from || a.to - b.to)
    .map((d) => `${d.from}-${d.to} ${d.classes} ${JSON.stringify(state.doc.textBetween(d.from, d.to, '\n'))}`);
}

const SOURCE = ['import os', '', 'def tide(height, when="noon"):', '    """How high the water is.', '', '    At a time of day."""', '    # metres', '    return height * 2 + len(when)', '', 'class Shore:', '    low = 0.4', "    name = 'north'", ''].join('\n');

describe('highlighting a source file', () => {
  // Loaded as a page loads it, the first time it is wanted (0336), with CodeMirror (0997); a file opened before they come
  // is highlighted once they do.
  beforeAll(async () => {
    expect(await (await loadCodemirror()).loadLanguage('python')).not.toBeNull();
  });

  it('marks what it did when made afresh: keywords, strings over several lines, comments', () => {
    const marks = shown(stateOf(docOf(SOURCE)));
    expect(marks.some((m) => m.endsWith('"def"'))).toBe(true);
    expect(marks.some((m) => m.endsWith('"# metres"'))).toBe(true);
    // A string over three lines is marked on each line that has any of it.
    expect(marks.some((m) => m.endsWith('"\\"\\"\\"How high the water is."'))).toBe(true);
    expect(marks.some((m) => m.endsWith('"    At a time of day.\\"\\"\\""'))).toBe(true);
  });

  it('after any edit shows what highlighting the whole file afresh shows', () => {
    // A generator of its own, so a failure can be made again.
    let seed = 20261129;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    const pieces = ['x', ' ', '"', '"""', '#', "'", '(', ')', 'def ', 'return ', '1', ':', '\\'];
    let state = stateOf(docOf(SOURCE));
    for (let i = 0; i < 400; i++) {
      const size = state.doc.content.size;
      let tr: Transaction = state.tr;
      const kind = random(6);
      // A place in a line's text.
      const place = () => {
        const $pos = state.doc.resolve(Math.min(size - 1, 1 + random(size - 1)));
        return $pos.depth === 0 ? $pos.pos + 1 : $pos.pos;
      };
      if (kind <= 1) tr = tr.insertText(pieces[random(pieces.length)]!, place());
      else if (kind === 2) {
        // Delete within one line.
        const $from = state.doc.resolve(place());
        const to = Math.min($from.end(), $from.pos + 1 + random(4));
        if (to > $from.pos) tr = tr.delete($from.pos, to);
      } else if (kind === 3) tr = tr.split(place());
      else if (kind === 4) {
        // Join a line with the next, or take some lines out.
        const index = random(state.doc.childCount);
        let at = 0;
        for (let l = 0; l <= index; l++) at += state.doc.child(l).nodeSize;
        if (at < size && random(2)) tr = tr.join(at);
        else if (state.doc.childCount > 3 && index + 1 < state.doc.childCount) tr = tr.delete(at, at + state.doc.child(index + 1).nodeSize);
      } else {
        // Lines put in, as a paste or someone else's edit is.
        const lines = docOf(['', 'if x: """', 'y = "z"  # why', '"""'].slice(random(3)).join('\n'));
        const index = random(state.doc.childCount + 1);
        let at = 0;
        for (let l = 0; l < index; l++) at += state.doc.child(l).nodeSize;
        tr = tr.insert(at, lines.content);
      }
      if (!tr.docChanged) continue;
      state = state.apply(tr);
      expect(shown(state), `after edit ${i}: ${JSON.stringify(state.doc.textBetween(0, state.doc.content.size, '\n'))}`).toEqual(shown(stateOf(state.doc)));
    }
  });

  it('costs a keystroke far less than highlighting the whole file does', () => {
    const lines = Array.from({ length: 3000 }, (_, i) => `def f${i}(x, y="s"):  # comment ${i}`).join('\n');
    const doc = docOf(lines);
    const t0 = performance.now();
    let state = stateOf(doc);
    const afresh = performance.now() - t0;
    const middle = Math.floor(doc.content.size / 2);
    const t1 = performance.now();
    for (let i = 0; i < 10; i++) state = state.apply(state.tr.insertText('x', middle));
    const each = (performance.now() - t1) / 10;
    console.log(`3,000 lines: highlighted afresh in ${afresh.toFixed(0)} ms, a keystroke in ${each.toFixed(1)} ms`);
    // It was as much as highlighting it all again (each keystroke made every decoration again).
    expect(each).toBeLessThan(afresh / 3);
    expect(shown(state)).toEqual(shown(stateOf(state.doc)));
  });
});
