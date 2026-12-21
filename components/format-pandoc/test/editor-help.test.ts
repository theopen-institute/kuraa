// The Markdown and shortcuts sheet lists what is bound: every key with a
// modifier that a Pandoc document binds is named in the editor's help, and
// the help names no key that is not bound.
import { describe, expect, it } from 'vitest';
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import { pandocMarkdown as md } from '../src/index.js';
import { pandocEditor, pandocKeys } from '../src/editor/index.js';

const ctx: EditorContext = {
  schema: md.schema,
  readOnly: false,
  history: { undo: () => false, redo: () => false },
  isRemote: () => false,
  ui: { askText: async () => null, askConfirm: async () => false },
  service: () => null,
};

/** Keys someone has to be told about: with ⌘/Ctrl or ⌥/Alt, or a function key. */
const taught = (key: string) => /(^|-)(Mod|Alt|Ctrl)-|F\d+$/.test(key);

describe('the shortcuts sheet', () => {
  it('names every key with a modifier that a Pandoc document binds', () => {
    const helped = new Set((pandocEditor.help ?? []).flatMap((h) => h.keys ?? []));
    const bound = Object.keys(pandocKeys(md.schema, ctx)).filter(taught);
    expect(bound.length).toBeGreaterThan(10);
    expect(bound.filter((k) => !helped.has(k))).toEqual([]);
  });

  it('names no key that is not bound', () => {
    const bound = new Set(Object.keys(pandocKeys(md.schema, ctx)));
    const helped = (pandocEditor.help ?? []).flatMap((h) => h.keys ?? []);
    expect(helped.filter((k) => !bound.has(k))).toEqual([]);
  });

  it('says what each line is, and how to type it, press it or both', () => {
    for (const h of pandocEditor.help ?? []) {
      expect(h.does).toBeTruthy();
      expect(!!h.type || !!h.keys?.length).toBe(true);
      if (h.enter) expect(h.type).toBeTruthy();
    }
  });

  it('has one line for a thing, with its cue and its keys side by side', () => {
    const bold = (pandocEditor.help ?? []).filter((h) => h.does === 'Bold');
    expect(bold).toEqual([expect.objectContaining({ type: '**bold**', keys: ['Mod-b'] })]);
  });
});

describe('the commands the app’s menus list (1000 M3)', () => {
  it('are among the module’s commands, each with the keys its key bindings give it', () => {
    const menu = pandocEditor.menu ?? [];
    const commands = pandocEditor.commands!(ctx) as unknown as Record<string, unknown>;
    const keys = pandocKeys(md.schema, ctx);
    expect(menu.map((c) => c.id)).toEqual(['insertTable', 'nextConflict']);
    for (const c of menu) {
      expect(typeof commands[c.id]).toBe('function');
      expect(c.keys && keys[c.keys]).toBe(commands[c.id]);
    }
    // The next conflict offered while the document keeps some, not only where it may be changed.
    expect(menu.find((c) => c.id === 'nextConflict')?.when).toBe('conflicts');
  });
});
