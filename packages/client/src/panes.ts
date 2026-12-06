// The main area's panes (0178, App.vue's): groups of tabs in a tree of splits (layout.ts), each group's own beside its
// tabs, and each pane's live editor. The active group's tab shown is what is open.
import { computed, reactive, shallowReactive, shallowRef, watch } from 'vue';
import type { FileAccess } from './api.js';
import type Editor from './Editor.vue';
import * as L from './layout.js';
import type { RoomStatus } from './types.js';
import type { Viewing } from './versions.js';

/** Each group's own, beside its tabs: who may change its file, a past version shown in its place, its Source view. */
export interface Pane {
  viewing: Viewing | null;
  showSource: boolean;
  /** Who may change the file shown (0066), and which file that was said of; null until known. */
  access: FileAccess | null;
  accessKnown: boolean;
  accessOf: string | null;
  accessAsked: number;
  viewAsked: number;
}

export interface PanesContext {
  /** A pane's room's standing, by its group, as the core keeps it (rooms.ts): null while it has none open. */
  standing: (group: string) => RoomStatus | null;
}

export function usePanes(ctx: PanesContext) {
  /**
   * The main area's panes (0178): groups of tabs in a tree of splits (layout.ts). The active group's tab shown is
   * what is open: a document (`path`), or a folder in one of the folder views (`mainView`).
   */
  const layout = shallowRef<L.Layout>(L.single());
  const panes = shallowReactive(new Map<string, Pane>());
  const newPane = (): Pane => reactive({ viewing: null, showSource: false, access: null, accessKnown: false, accessOf: null, accessAsked: 0, viewAsked: 0 }) as Pane;
  /** A group's own: made with it, gone with it. */
  watch(() => Object.keys(layout.value.groups).join('\n'), () => {
    const ids = new Set(Object.keys(layout.value.groups));
    for (const id of ids) if (!panes.has(id)) panes.set(id, newPane());
    for (const id of [...panes.keys()]) if (!ids.has(id)) panes.delete(id);
  }, { immediate: true });
  const NO_PANE = newPane();
  const paneOf = (group: string): Pane => panes.get(group) ?? NO_PANE;
  const activePane = computed(() => paneOf(layout.value.active));
  /** A group's tab shown, and the file it shows (null for a folder's view, or none). */
  const tabOf = (group: string): L.Tab | null => L.shownTab(layout.value.groups[group]);
  /** What a tab's place (0178) is kept by: the tab, and what it shows (0192). */
  const placeKey = (tab: string, t: L.TabTarget): string => `${tab}|${JSON.stringify(L.targetOf(t))}`;
  const placeKeyOf = (t: L.Tab | null): string | null => (t ? placeKey(t.id, t) : null);
  const pathOf = (group: string): string | null => {
    const t = tabOf(group);
    return t?.kind === 'file' ? t.path : null;
  };
  /** The open document: the active group's file. */
  const path = computed(() => pathOf(layout.value.active));
  /** The active pane's room's standing, as the core keeps it. */
  const status = computed(() => ctx.standing(layout.value.active));
  /** The active pane's, as one value to read and set. */
  const viewing = computed({ get: () => activePane.value.viewing, set: (v) => (activePane.value.viewing = v) });
  const showSource = computed({ get: () => activePane.value.showSource, set: (v) => (activePane.value.showSource = v) });

  /** Each pane's live editor, by group (0178). */
  type EditorInstance = InstanceType<typeof Editor>;
  const paneEditors = shallowReactive(new Map<string, EditorInstance>());
  /** Each group's ref, made once, so a render does not take it down and set it again. */
  const editorRefs = new Map<string, (c: unknown) => void>();
  function editorRef(group: string) {
    let r = editorRefs.get(group);
    if (!r) {
      r = (c) => {
        const e = (c as EditorInstance | null) ?? null;
        if (e) {
          if (paneEditors.get(group) !== e) paneEditors.set(group, e);
        } else if (paneEditors.has(group)) paneEditors.delete(group);
      };
      editorRefs.set(group, r);
    }
    return r;
  }
  /** The open document's live editor (the active pane's): its find bar, outline and format commands, for the menu. */
  const editor = computed(() => paneEditors.get(layout.value.active) ?? null);

  // A pane shows another tab: what it had of the one before (a past version, the Source view) goes.
  watch(() => L.groupOrder(layout.value).map((g) => `${g}:${placeKeyOf(tabOf(g)) ?? ''}`).join('\n'), (now, was) => {
    const before = new Set((was ?? '').split('\n'));
    for (const line of now.split('\n')) {
      if (before.has(line)) continue;
      const p = panes.get(line.slice(0, line.indexOf(':')));
      if (!p) continue;
      p.viewing = null;
      p.showSource = false;
    }
  });

  return { layout, panes, NO_PANE, paneOf, tabOf, placeKey, placeKeyOf, pathOf, path, status, viewing, showSource, paneEditors, editorRefs, editorRef, editor };
}
