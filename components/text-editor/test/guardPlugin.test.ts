// A component's ProseMirror plugin that throws is said once and then does nothing:
// the document goes on being edited without it.
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { EditorState, Plugin, PluginKey } from 'prosemirror-state';
import { DecorationSet } from 'prosemirror-view';
import { guardPlugin } from '../src/guardPlugin.js';

const schema = new Schema({ nodes: { doc: { content: 'text*' }, text: {} } });
const typed = (state: EditorState, text: string) => state.apply(state.tr.insertText(text));

describe('a component’s plugin, guarded', () => {
  it('works as it did while it does not fail, its state found by its key and by the plugin it was', () => {
    const key = new PluginKey<number>('count');
    const plugin = new Plugin<number>({ key, state: { init: () => 0, apply: (_tr, n) => n + 1 } });
    const unkeyed = new Plugin<number>({ state: { init: () => 10, apply: (_tr, n) => n + 1 } });
    const failures: string[] = [];
    let state = EditorState.create({ schema, plugins: [guardPlugin(plugin, (_e, w) => failures.push(w)), guardPlugin(unkeyed, (_e, w) => failures.push(w))] });
    state = typed(typed(state, 'a'), 'b');
    expect(key.getState(state)).toBe(2);
    expect(plugin.getState(state)).toBe(2);
    expect(unkeyed.getState(state)).toBe(12);
    expect(failures).toEqual([]);
  });

  it('keeps its state as it was once apply throws, and is said to have failed once', () => {
    let calls = 0;
    const plugin = new Plugin<number>({
      state: { init: () => 0, apply: (_tr, n) => {
        calls++;
        if (n >= 1) throw new Error('broken');
        return n + 1;
      } },
    });
    const failures: string[] = [];
    let state = EditorState.create({ schema, plugins: [guardPlugin(plugin, (_e, w) => failures.push(w))] });
    for (const c of 'abcd') state = typed(state, c);
    expect(state.doc.textContent).toBe('abcd');
    expect(plugin.getState(state)).toBe(1);
    expect(failures).toEqual(['state.apply']);
    // Once failed, it is not asked again.
    expect(calls).toBe(2);
  });

  it('says nothing from props that throw, their `this` still the plugin', () => {
    const seen: unknown[] = [];
    const plugin: Plugin = new Plugin({
      state: { init: () => 'mine', apply: (_tr, v) => v },
      props: {
        decorations(this: Plugin, state) {
          seen.push(this.getState(state));
          throw new Error('no decorations');
        },
        handleDOMEvents: { focus: () => { throw new Error('no focus'); } },
      },
    });
    const failures: string[] = [];
    const guarded = guardPlugin(plugin, (_e, w) => failures.push(w));
    const state = EditorState.create({ schema, plugins: [guarded] });
    const decorations = guarded.props.decorations as (this: Plugin, s: EditorState) => DecorationSet | undefined;
    expect(decorations.call(guarded, state)).toBeUndefined();
    expect(seen).toEqual(['mine']);
    expect(failures).toEqual(['props.decorations']);
    // Failed: every other prop says nothing too, without being called.
    expect((guarded.props.handleDOMEvents!.focus as () => unknown)()).toBeUndefined();
    expect(failures).toEqual(['props.decorations']);
  });

  it('lets transactions pass and adds none where filterTransaction or appendTransaction throw', () => {
    const plugin = new Plugin({ filterTransaction: () => { throw new Error('no'); }, appendTransaction: () => { throw new Error('no'); } });
    const failures: string[] = [];
    let state = EditorState.create({ schema, plugins: [guardPlugin(plugin, (_e, w) => failures.push(w))] });
    state = state.applyTransaction(state.tr.insertText('hello')).state;
    expect(state.doc.textContent).toBe('hello');
    expect(failures).toEqual(['filterTransaction']);
  });

  it('makes no node view where its maker throws (the node drawn as its schema draws it), and takes its view down even once failed', () => {
    const plugin = new Plugin({
      props: { nodeViews: { doc: () => { throw new Error('no view'); } } },
      view: () => ({ update: () => { throw new Error('no update'); }, destroy: () => { destroyed++; } }),
    });
    let destroyed = 0;
    const failures: string[] = [];
    const guarded = guardPlugin(plugin, (_e, w) => failures.push(w));
    const view = guarded.spec.view!({} as never);
    const make = guarded.props.nodeViews!.doc as unknown as () => unknown;
    expect(make()).toBeUndefined();
    view.update!({} as never, {} as never);
    view.destroy!();
    expect(destroyed).toBe(1);
    expect(failures).toEqual(['props.nodeViews.doc']);
  });
});
