// Where everyone's annotations are in the text is found once for a document and a state of the room (0136), not by
// each of the editor's readers (its decorations, the tags and bubbles in the margin, the panel) at every transaction:
// each anchor's place costs a walk of the document. The base's contribution to the editor, with no DOM: its plugin's
// decorations and its margin asked as the editor asks them.
import { describe, expect, it } from 'vitest';
import { Schema, type Node } from 'prosemirror-model';
import { EditorState, type Plugin } from 'prosemirror-state';
import type { DecorationSet, EditorView } from 'prosemirror-view';
import type { FeatureState, Json, PageContext } from '@kuraa-writer/page-kit';
import type { MarginItem } from '@kuraa-writer/editor/contract';
import { annotationsPage } from '@kuraa-writer/annotations/client';
import { commentsKind } from '../src/client.js';

const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*', toDOM: () => ['p', 0] }, text: {} } });
const docOf = (...paragraphs: string[]): Node => schema.node('doc', null, paragraphs.map((t) => schema.node('paragraph', null, t ? [schema.text(t)] : [])));

/** A room's state for the feature, its anchors plain positions; counts each place asked for. */
function room(entries: { [id: string]: Json }) {
  const watchers = new Set<() => void>();
  const room: { asked: number; entries: { [id: string]: Json }; change(): void; state: FeatureState } = {
    asked: 0,
    entries,
    change() {
      for (const fn of [...watchers]) fn();
    },
    state: {
      me: 'ada',
      entries: () => room.entries,
      others: () => ({}),
      update: () => undefined,
      observe: (fn: () => void) => {
        watchers.add(fn);
        return () => watchers.delete(fn);
      },
      anchorAt: (pos: number) => pos,
      positionOf: (anchor: Json) => {
        room.asked++;
        return typeof anchor === 'number' ? anchor : null;
      },
    },
  };
  return room;
}

const comment = (id: string, from: number, to: number): Json => ({
  item: { id, type: 'Annotation', motivation: 'commenting', created: '2026-01-01T00:00:00Z', body: { type: 'TextualBody', value: 'Why?' }, target: { source: '../a.md', selector: [{ type: 'TextQuoteSelector', exact: 'x' }] } },
  from,
  to,
});

/** What the base contributes to the editor (`editor.plugins`), as much of it as is asked here. */
interface EditorPlugins {
  open(document: object): { plugins?(): Plugin[]; margin?(view: EditorView): MarginItem[] };
}

function open(state: FeatureState, people?: () => Promise<{ [id: string]: string }>) {
  const ctx = {
    status: () => ({ settings: {}, me: state.me }),
    person: () => ({ name: 'Ada', color: '#aa3355' }),
    people,
    // Its own per test: what is kept by context (the codebook, people's names) is not another test's.
    route: async () => ({ path: '', book: { scheme: '', label: '', codes: [] } }),
    onMessage: () => () => undefined,
    // No other feature in use: no devices' service (0298), so no marks are asked for.
    service: () => null,
    // The base, with comments the one type in use.
    contributions: () => [{ from: 'comments', value: commentsKind }],
    onContributions: () => () => undefined,
  } as unknown as PageContext;
  // The base's page part started, and its contribution to the editor given the document.
  const part = annotationsPage.page(ctx) ?? {};
  const plugins = (part.contributes ?? []).find((c) => c.point.id === 'editor.plugins')!.contribution as EditorPlugins;
  const editor = plugins.open({ path: 'a.md', schema, state, companions: async () => [], redraw: () => undefined });
  const plugin = editor.plugins!()[0] as Plugin;
  const decorations = (s: EditorState) => plugin.props.decorations!.call(plugin, s) as DecorationSet;
  return { editor, plugin, decorations };
}

/** As much of a view as the feature asks of one where nothing is drawn. */
const viewOf = (state: EditorState) => ({ state, isDestroyed: false, dispatch: () => undefined }) as unknown as EditorView;

describe('where annotations are in the text', () => {
  it('is found once for a document and a state of the room, whoever asks', () => {
    const r = room({ a: comment('a', 1, 4), b: comment('b', 8, 11) });
    const { editor, plugin, decorations } = open(r.state);
    const state = EditorState.create({ schema, doc: docOf('First one', 'Second one'), plugins: [plugin] });
    const view = viewOf(state);

    expect(decorations(state).find()).toHaveLength(2);
    expect(r.asked).toBe(4);
    // The same document, the room as it was: the margin, and the text drawn again, ask for no place again.
    expect(editor.margin!(view)).toHaveLength(2);
    decorations(state);
    editor.margin!(view);
    expect(r.asked).toBe(4);

    // The room's state changed (anyone's annotation): found again, once.
    plugin.spec.view!(view);
    r.entries = { ...r.entries, c: comment('c', 12, 15) };
    r.change();
    expect(decorations(state).find()).toHaveLength(3);
    expect(editor.margin!(view)).toHaveLength(3);
    expect(r.asked).toBe(10);
  });

  it('is found again once the editor has taken a change to the text: the room has the change only then', () => {
    const r = room({ a: comment('a', 1, 4) });
    const { editor, plugin, decorations } = open(r.state);
    const before = EditorState.create({ schema, doc: docOf('First one'), plugins: [plugin] });
    const views = plugin.spec.view!(viewOf(before));
    decorations(before);
    expect(r.asked).toBe(2);

    // Typed before the passage. Drawn while the room is still as it was (its anchors where they were)…
    const after = before.apply(before.tr.insertText('So ', 1));
    expect(decorations(after).find().map((d) => [d.from, d.to])).toEqual([[1, 4]]);
    // …then the room takes the change, the editor's views are told, and whoever asks next has it where it now is.
    r.entries = { a: comment('a', 4, 7) };
    views.update!(viewOf(after), before);
    expect(editor.margin!(viewOf(after)).map((m) => m.pos)).toEqual([4]);
    expect(r.asked).toBe(6);
  });
});

describe('who a comment is shown as by (0136)', () => {
  /** A comment that names its writer (by Ada's identity, and a name). */
  const by = (id: string, from: number, to: number, name: string): Json => {
    const c = comment(id, from, to) as { item: { [key: string]: Json } };
    return { ...c, item: { ...c.item, creator: { id: 'urn:kuraa:person:ada', type: 'Person', name } } } as unknown as Json;
  };
  const othersOf = (r: ReturnType<typeof room>, others: { [person: string]: { [id: string]: Json } }) => {
    r.state.others = () => others;
    return r;
  };

  it('is whose own map (and file) it is in, by the name the workspace knows them by, not the name it gives', async () => {
    // Bo's comment, in his own map, says it is Ada's.
    const r = othersOf(room({}), { bo: { f: by('f', 1, 4, 'Ada') } });
    let asked = 0;
    const { editor, plugin } = open(r.state, async () => {
      asked++;
      return { ada: 'Ada', bo: 'Bo' };
    });
    const state = EditorState.create({ schema, doc: docOf('First one'), plugins: [plugin] });
    plugin.spec.view!(viewOf(state));
    await new Promise((go) => setTimeout(go, 0));
    expect(editor.margin!(viewOf(state)).map((m) => m.title)).toEqual(['Bo: Why?']);
    // Known, nobody new: not asked again.
    editor.margin!(viewOf(state));
    expect(asked).toBe(1);
  });

  it('is the name it gives only where nobody by its owner’s ID is known; yours by your name here, where the workspace says none', async () => {
    const r = othersOf(room({ m: by('m', 6, 9, 'Someone else') }), { cy: { c: by('c', 1, 4, 'Cy') } });
    const { editor, plugin } = open(r.state, async () => ({}));
    const state = EditorState.create({ schema, doc: docOf('First one'), plugins: [plugin] });
    plugin.spec.view!(viewOf(state));
    await new Promise((go) => setTimeout(go, 0));
    expect(editor.margin!(viewOf(state)).map((m) => m.title).sort()).toEqual(['Ada: Why?', 'Cy: Why?']);
  });
});

describe('a comment’s thread resolved', () => {
  const resolved = (value: string, created: string): Json => ({ item: { id: 'r', type: 'Annotation', motivation: 'moderating', created, body: { type: 'TextualBody', value, purpose: 'moderating' }, target: 'urn:uuid:a' } });

  it('is gone from the text and the margin, whoever resolved it, until it is reopened', () => {
    const r = room({ 'urn:uuid:a': comment('urn:uuid:a', 1, 4), 'urn:uuid:b': comment('urn:uuid:b', 6, 9) });
    r.state.others = () => ({ bo: { r: resolved('resolved', '2026-01-02T00:00:00Z') } });
    const { editor, plugin, decorations } = open(r.state);
    const state = EditorState.create({ schema, doc: docOf('First one'), plugins: [plugin] });
    expect(decorations(state).find().map((d) => d.from)).toEqual([6]);
    expect(editor.margin!(viewOf(state)).map((m) => m.key)).toEqual(['urn:uuid:b']);
    plugin.spec.view!(viewOf(state));
    r.entries = { ...r.entries, mine: resolved('reopened', '2026-01-03T00:00:00Z') };
    r.change();
    expect(editor.margin!(viewOf(state)).map((m) => m.key)).toEqual(['urn:uuid:a', 'urn:uuid:b']);
  });
});

describe('what the feature draws in the text', () => {
  it('is nothing where it fails, said once: the editor is not stopped by it (0136)', () => {
    const r = room({ a: comment('a', 1, 4) });
    let broken = true;
    const positionOf = r.state.positionOf;
    r.state.positionOf = (anchor) => {
      if (broken) throw new Error('no such place');
      return positionOf(anchor);
    };
    const { plugin, decorations } = open(r.state);
    const state = EditorState.create({ schema, doc: docOf('First one'), plugins: [plugin] });
    const said: unknown[][] = [];
    const error = console.error;
    console.error = (...a: unknown[]) => void said.push(a);
    try {
      expect(decorations(state).find()).toEqual([]);
      expect(decorations(state).find()).toEqual([]);
      expect(said).toHaveLength(1);
      expect(String(said[0]![0])).toContain('annotations could not draw in the text');
      // Mended (the room's state is another): drawn again.
      broken = false;
      expect(decorations(state).find()).toHaveLength(1);
    } finally {
      console.error = error;
    }
  });
});
