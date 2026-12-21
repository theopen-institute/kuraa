import { expect, it } from 'vitest';
import type { PaletteCommand } from '@kuraa-writer/page-kit';
import { menusOf } from '../src/menus.js';

const run = () => undefined;
const c = (id: string, label: string, keys?: string, group?: string): PaletteCommand => ({ id, label, ...(keys ? { keys } : {}), ...(group ? { group } : {}), run });

it("puts the core's commands where a computer's apps have them, every component's in Tools, each component's together (0369, step 4)", () => {
  const menus = menusOf([
    c('core:new-document', 'New Document', 'Alt-Mod-n'),
    c('core:add-workspace', 'Add a workspace…'),
    c('core:close-tab', 'Close'),
    c('core:back', 'Back', 'Ctrl-Mod-ArrowLeft'),
    c('core:beside', 'Open a Pane Beside', 'Mod-\\'),
    c('core:document-settings', 'Document Settings…'),
    c('format:insertTable', 'Insert a table', 'Mod-Alt-t', 'The open document'),
    c('core:settings', 'Settings', 'Mod-,'),
    c('core:help', 'Markdown and Shortcuts', 'Mod-/'),
    c('core:undo', 'Undo', 'Mod-z'),
    c('core:redo', 'Redo', 'Mod-Shift-z'),
    c('comments:comment', 'Comment', 'Mod-Alt-m', 'Comments'),
    c('preview:panel:preview', 'Preview', 'Mod-Shift-r', 'Preview'),
    c('comments:next', 'Next Comment', undefined, 'Comments'),
  ]);
  expect(menus).toEqual([
    { id: 'app', label: 'app', items: [{ id: 'core:settings', label: 'Settings', keys: 'Mod-,' }] },
    // ⌘N and ⌘W (the tab's) in the menu, as a computer's apps have them.
    // Add a workspace… beside New Document: a new folder, one already there, or one joined.
    {
      id: 'file',
      label: 'file',
      items: [{ id: 'core:new-document', label: 'New Document', keys: 'Mod-n' }, { id: 'core:add-workspace', label: 'Add a workspace…' }, { id: 'core:close-tab', label: 'Close', keys: 'Mod-w' }],
    },
    // Undo and Redo in Edit, in place of the webview's own (0398).
    { id: 'edit', label: 'edit', items: [{ id: 'core:undo', label: 'Undo', keys: 'Mod-z' }, { id: 'core:redo', label: 'Redo', keys: 'Mod-Shift-z' }] },
    { id: 'view', label: 'view', items: [{ id: 'core:beside', label: 'Open a Pane Beside', keys: 'Mod-\\' }] },
    // Forward greyed while there is nowhere to go (0734).
    { id: 'go', label: 'Go', items: [{ id: 'core:back', label: 'Back', keys: 'Ctrl-Mod-ArrowLeft' }, { id: 'core:forward', label: 'Forward', disabled: true }] },
    // The format's own (1000 M3) in Document, with the core's about the document, not in Tools.
    { id: 'document', label: 'Document', items: [{ id: 'core:document-settings', label: 'Document Settings…' }, { id: 'format:insertTable', label: 'Insert a table', keys: 'Mod-Alt-t' }] },
    {
      id: 'tools',
      label: 'Tools',
      items: [
        { id: 'comments:comment', label: 'Comment', keys: 'Mod-Alt-m' },
        { id: 'comments:next', label: 'Next Comment' },
        null,
        { id: 'preview:panel:preview', label: 'Preview', keys: 'Mod-Shift-r' },
      ],
    },
    { id: 'help', label: 'help', items: [{ id: 'core:help', label: 'Markdown and Shortcuts', keys: 'Mod-/' }] },
  ]);
});

it('keeps Document in the menu bar with no document open, a greyed line in it (0488), and Go with nowhere to go, Back and Forward greyed (0734)', () => {
  const noDocument = { id: 'document', label: 'Document', items: [{ id: 'menu-bar:no-document', label: 'No document open', disabled: true }] };
  const back = { id: 'core:back', label: 'Back', disabled: true };
  const forward = { id: 'core:forward', label: 'Forward', disabled: true };
  expect(menusOf([])).toEqual([{ id: 'go', label: 'Go', items: [back, forward] }, noDocument]);
  expect(menusOf([c('core:new-document', 'New Document'), c('core:forward', 'Forward', 'Ctrl-Mod-ArrowRight')])).toEqual([
    { id: 'file', label: 'file', items: [{ id: 'core:new-document', label: 'New Document', keys: 'Mod-n' }] },
    { id: 'go', label: 'Go', items: [back, { id: 'core:forward', label: 'Forward', keys: 'Ctrl-Mod-ArrowRight' }] },
    noDocument,
  ]);
});

it('lists the workspaces in Go beneath Back and Forward, a line between, each with its key; the open one greyed, without its key (0909)', () => {
  const ws = (id: string, label: string, keys?: string, disabled?: boolean): PaletteCommand => ({ ...c(`core:workspace:${id}`, label, keys, 'Workspaces'), ...(disabled ? { disabled } : {}) });
  const [go] = menusOf([c('core:back', 'Back', 'Ctrl-Mod-ArrowLeft'), ws('a', 'Fieldwork', 'Mod-1'), ws('b', 'Thesis', 'Mod-2', true), ws('c', 'Letters')]);
  expect(go).toEqual({
    id: 'go',
    label: 'Go',
    items: [
      { id: 'core:back', label: 'Back', keys: 'Ctrl-Mod-ArrowLeft' },
      { id: 'core:forward', label: 'Forward', disabled: true },
      null,
      { id: 'core:workspace:a', label: 'Fieldwork', keys: 'Mod-1' },
      { id: 'core:workspace:b', label: 'Thesis', disabled: true },
      // After the ninth, none has a key (0532).
      { id: 'core:workspace:c', label: 'Letters' },
    ],
  });
});
