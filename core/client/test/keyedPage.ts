// The page with everything of the shell's that answers to keys registered (1000 S8, pageKeys.ts), and what each did said:
// for the tests of the keys, and of the standard features' own against them (apps/web/test/keys.test.ts).
import { onTestFinished, vi } from 'vitest';
import { ref, shallowRef } from 'vue';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { useAppCommands, type AppCommandsContext } from '../src/appCommands.js';
import { useAppKeys, type AppKeysContext } from '../src/appKeys.js';
import type { HubWorkspace } from '../src/api.js';
import type { FileOps } from '../src/fileOps.js';
import * as L from '../src/layout.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useShortcuts } from '../src/shortcuts.js';
import { useWorkspaceKeys } from '../src/workspaceKeys.js';
import { makeYourSettings } from '../src/yourSettings.js';

const ws = (id: string): HubWorkspace => ({ id, name: id, peers: false });

export function keyedPage(o: { tabKeys?: boolean; workspaces?: string[]; editors?: Record<string, FormatEditor>; coreList?: boolean } = {}) {
  const did: string[] = [];
  const say = (what: string) => () => void did.push(what);
  const undo = vi.fn((redo: boolean) => (did.push(redo ? 'redo' : 'undo'), true));
  const state = testShellState({
    layout: shallowRef(L.single({ kind: 'file', path: 'a.md' })), hub: shallowRef((o.workspaces ?? ['one', 'two']).map(ws)), chosen: ref('one'),
    fileOps: () => ({ undo }) as unknown as FileOps,
  });
  const [helpOpen, settingsOpen, pageAlone] = [ref(false), ref(false), ref(false)];
  const component = vi.fn((_e: KeyboardEvent) => false);
  const typed = ref(false);
  const yours = makeYourSettings({ changed: () => undefined });
  const shortcuts = useShortcuts({ inBrowser: false, yours });
  onTestFinished(() => shortcuts.resetAll());
  shortcuts.resetAll();
  shortcuts.register(state.keys, () => o.editors ?? {});
  withShellState(state, () => {
    useAppKeys({
      shell: () => ({}) as never, helpOpen, settingsOpen, pageAlone, navigationDrawn: () => true, navHidden: ref(false), setNavHidden: (h) => did.push(`nav ${h}`),
      updateWaiting: ref(null), showReleaseNotes: say('notes'), openSettings: say('settings'), toggleHelp: say('help'), newDocument: say('new'),
      splitPane: (side) => did.push(`split ${side}`), goTab: (dir) => did.push(`go ${dir}`), tabKeys: o.tabKeys ?? true,
      stepTab: (s) => did.push(`tab ${s}`), showTabAt: (n) => did.push(`tab at ${n}`), stepPane: (s) => did.push(`pane ${s}`), goToPane: (s) => did.push(`pane ${s}`), movePane: (s) => did.push(`pane moved ${s}`), moveTab: (s) => did.push(`tab moved ${s}`),
      commandKey: component, commandsTyped: () => typed.value,
    } as AppKeysContext);
    useWorkspaceKeys({ inBrowser: false, settingsOpen: () => settingsOpen.value, open: (id) => did.push(`open ${id}`), yours });
    useAppCommands({
      activeTab: () => null, stillThere: () => true, newDocumentKeys: () => undefined, canAddWorkspace: () => false, tabKeys: () => true, workspaces: () => [],
      navigationDrawn: () => false, navHidden: ref(false), type: () => ({ id: 'md' }), hasSource: () => true, viewing: () => null, document: () => null, showSource: ref(false), formatBar: ref(true),
      setFormatBar: (shown: boolean) => did.push(`bar ${shown}`), readOnly: () => false, conflicts: () => 0, formatMenu: () => [], coreKeys: (id: string) => shortcuts.keysOf(id), editorKeys: (k: string) => k,
      featureCommands: () => [],
    } as unknown as AppCommandsContext);
  });
  return { keys: state.keys, did, state, helpOpen, settingsOpen, pageAlone, component, typed, shortcuts };
}
