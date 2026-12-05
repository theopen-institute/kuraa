// The marks example tested as a component's author would, with the fakes of its contexts (0417 §12): its host part's
// routes on a workspace in memory, its page part's contributions given what each point gives them. A real host drives
// it end to end in the host's own tests (packages/host/test/features.test.ts).
import { describe, expect, it, vi } from 'vitest';
import { TextSelection } from 'prosemirror-state';
import { callRoute } from '@kuraa/feature-kit/host';
import { SHELL_MENUS, type FeatureMenuItem } from '@kuraa/feature-kit/client';
import { EDITOR_PLUGINS } from '@kuraa/editor/contract';
import { SIDEBAR_VIEWS } from '@kuraa/sidebar/contract';
import { contributionsOf, fakeEditorDocument, fakeHostContext, fakeNavigation, fakePageContext, fakeRoomState, FAKE_ME } from '@kuraa/component-test/fakes';
import { markLengthsFeature, marksFeature, writeMarks } from '../src/index.js';
import { marksClient } from '../src/client.js';
import { MARK_NOTES } from '../src/contract.js';
import { ALL, CLEAR } from '../src/routes.js';

const mine = `a.md.marks/@${FAKE_ME}.json`;
const files = { 'a.md': 'Kelp grows fast.', [mine]: writeMarks([{ id: 'm1', start: 0, end: 4, quote: 'Kelp', by: 'Test', color: '#e6b800' }])! };

describe('the marks example’s host part', () => {
  it('lists everyone’s marks with the notes other components add, and clears yours', async () => {
    const lengths = { from: 'mark-lengths', value: contributionsOf(markLengthsFeature, MARK_NOTES)[0]! };
    const host = fakeHostContext({ feature: marksFeature, files, contributions: { [MARK_NOTES.id]: [lengths] } });
    const part = marksFeature.workspace!(host);
    expect(await callRoute(part.routes, ALL)).toEqual([{ path: 'a.md', person: FAKE_ME, marks: [{ id: 'm1', start: 0, end: 4, quote: 'Kelp', by: 'Test', color: '#e6b800', notes: ['4 characters'] }] }]);
    expect(await callRoute(part.routes, CLEAR, { body: { path: 'a.md' } })).toEqual({ cleared: 'a.md' });
    expect(host.files.has(mine)).toBe(false);
    expect(host.commits).toEqual([{ paths: [mine], message: `Remove ${mine}`, by: null }]);
  });

  it('clears nothing without "workspace.delete" in its manifest, and says renames in its log', async () => {
    const host = fakeHostContext({ feature: marksFeature, files, may: ['notify'] });
    const part = marksFeature.workspace!(host);
    await expect(callRoute(part.routes, CLEAR, { body: { path: 'a.md' } })).rejects.toThrow('"may": ["workspace.delete"]');
    await host.emit('rename', { from: 'a.md', to: 'b.md', folder: false });
    expect(host.logs).toEqual(['a.md is now b.md; its marks went with it']);
  });
});

describe('the marks example’s page part', () => {
  it('clears your marks in a file from its menu, once you say so, through its host part', async () => {
    const host = fakeHostContext({ feature: marksFeature, files });
    const ctx = fakePageContext({ id: 'marks', routes: marksFeature.workspace!(host).routes, answers: { confirm: () => true } });
    const [menus] = contributionsOf(ctx.start(marksClient), SHELL_MENUS);
    const [clear] = menus!.fileMenu!('a.md') as FeatureMenuItem[];
    clear!.run();
    await vi.waitFor(() => expect(ctx.notified).toEqual([{ text: 'Your marks in a.md are cleared.', kind: 'info', document: false }]));
    expect(ctx.questions).toEqual([{ kind: 'confirm', message: 'Clear your marks in a.md? Others’ are theirs, and stay.' }]);
    expect(host.files.has(mine)).toBe(false);
  });

  it('marks the text selected in an open document as yours, and shows it in the margin', () => {
    const ctx = fakePageContext({ id: 'marks' });
    const [plugins] = contributionsOf(ctx.start(marksClient), EDITOR_PLUGINS);
    const state = fakeRoomState();
    const document = fakeEditorDocument({ path: 'a.md', text: 'Kelp grows fast.', state });
    const parts = document.open(plugins!);
    const { view } = document;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)));
    expect(parts.commands!.mark!(view)).toBe(true);
    expect(Object.values(state.entries())).toEqual([{ from: { pos: 1, assoc: 1 }, to: { pos: 5, assoc: -1 }, quote: 'Kelp', by: 'Test', color: '#2f6f5e' }]);
    expect(parts.margin!(view).map((m) => [m.pos, m.title])).toEqual([[1, 'Test marked “Kelp”']]);
  });

  it('offers its hello in navigation’s ＋, which says hello', () => {
    const ctx = fakePageContext({ id: 'marks' });
    const part = ctx.start(marksClient);
    const [view] = contributionsOf(part, SIDEBAR_VIEWS);
    expect(view!.newItems!(fakeNavigation())).toEqual([{ command: 'hello', testid: 'context:example-hello' }]);
    contributionsOf(part, SHELL_MENUS)[0]!.commands!.find((c) => c.id === 'hello')!.run!();
    expect(ctx.notified.map((n) => n.text)).toEqual(['Hello from marks.']);
  });
});
