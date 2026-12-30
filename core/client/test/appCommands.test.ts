// The core's commands (appCommands.ts): a format's own (Insert a table, Next conflict) listed from its editor module's
// menu, not named by the core (1000 M3).
import { describe, expect, it, vi } from 'vitest';
import { ref, shallowRef } from 'vue';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { OpenDocument } from '@kuraa-writer/page-kit';
import type { FormatMenuCommand } from '@kuraa-writer/prosemirror-kit';
import { useAppCommands, type AppCommandsContext } from '../src/appCommands.js';
import * as L from '../src/layout.js';
import { testShellState, withShellState } from '../src/shellState.js';

const MENU: FormatMenuCommand[] = [
  { id: 'insertTable', label: 'Insert a table', keys: 'Mod-Alt-t' },
  { id: 'nextConflict', label: 'Next conflict', keys: 'F8', when: 'conflicts' },
  { id: 'goTop', label: 'Go to the top', when: 'always' },
];

function commands(o: { menu?: FormatMenuCommand[]; readOnly?: boolean; conflicts?: number; source?: boolean; lines?: boolean } = {}) {
  const command = vi.fn((_name: string) => true);
  const doc = { command } as unknown as OpenDocument;
  const state = testShellState({ layout: shallowRef(L.single({ kind: 'file', path: 'a.md' })) });
  const ctx: AppCommandsContext = {
    hasSource: () => !o.lines,
    activeTab: () => null,
    stillThere: () => true,
    newDocumentKeys: () => undefined,
    newDocument: () => undefined,
    canAddWorkspace: () => false,
    addWorkspace: () => undefined,
    goTab: () => undefined,
    tabKeys: () => true,
    stepTab: () => undefined,
    stepPane: () => undefined,
    goToPane: () => undefined,
    movePane: () => undefined,
    moveTab: () => undefined,
    workspaces: () => [],
    openWorkspace: () => undefined,
    splitPane: () => undefined,
    splitWindow: () => undefined,
    closePane: () => undefined,
    closeTab: () => undefined,
    navigationDrawn: () => false,
    navHidden: ref(false),
    setNavHidden: () => undefined,
    type: () => ({ id: 'pandoc-markdown', ...(o.lines ? { lines: {} } : {}) }) as unknown as DocumentType,
    viewing: () => null,
    document: () => doc,
    showSource: ref(!!o.source),
    formatBar: ref(false),
    setFormatBar: () => undefined,
    readOnly: () => !!o.readOnly,
    conflicts: () => o.conflicts ?? 0,
    formatMenu: () => o.menu ?? MENU,
    openSettings: () => undefined,
    toggleHelp: () => undefined,
    changeShortcuts: () => undefined,
    coreKeys: () => '',
    // A key you changed (0526): the table's on ⌥⌘T, as the editor binds it now.
    editorKeys: (keys) => (keys === 'Mod-Alt-t' ? 'Mod-Shift-t' : keys),
    undo: () => undefined,
    featureCommands: () => [],
  };
  const { coreCommands } = withShellState(state, () => useAppCommands(ctx));
  const list = coreCommands();
  return { list, ids: list.map((c) => c.id).filter((id) => !id.startsWith('core:')), command };
}

describe("a format's commands (1000 M3)", () => {
  it('are listed from its editor module, with their keys as they are now, done by name in the open document', () => {
    const { list, ids, command } = commands();
    expect(ids).toEqual(['format:insertTable', 'format:goTop']);
    expect(list.find((c) => c.id === 'format:insertTable')).toMatchObject({ label: 'Insert a table', keys: 'Mod-Shift-t' });
    list.find((c) => c.id === 'format:insertTable')!.run();
    expect(command).toHaveBeenCalledWith('insertTable');
    // None the core names itself.
    expect(list.some((c) => /insert-table|next-conflict/.test(c.id))).toBe(false);
  });

  it('each where its `when` holds: the next conflict while the document keeps some, not what changes it where it may not be changed', () => {
    expect(commands({ conflicts: 2 }).ids).toEqual(['format:insertTable', 'format:nextConflict', 'format:goTop']);
    expect(commands({ conflicts: 2, readOnly: true }).ids).toEqual(['format:nextConflict', 'format:goTop']);
  });

  it('none where the open editor has none (its module off, or a format with no menu), nor in the Source view or a laid-out type', () => {
    expect(commands({ menu: [], conflicts: 2 }).ids).toEqual([]);
    expect(commands({ source: true, conflicts: 2 }).ids).toEqual([]);
    expect(commands({ lines: true, conflicts: 2 }).ids).toEqual([]);
  });
});
