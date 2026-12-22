// One pane seen at a time (0443, changes 0343): where the window is too narrow for two side by side, the panes there, and
// one made while it is narrow, have their tabs joined into the one seen; with room for two again, they are in panes beside
// again (0489: the whole shape, as it was). What was joined is the open workspace's (1000 R6): held by its scope, so that
// another workspace's panes are never made again from it, and the panes kept for a workspace are kept as they were before
// they were joined (tabPlaces.ts), joined again as they are read where the window is narrow.
import { watch } from 'vue';
import * as L from './layout.js';
import { useShellState } from './shellState.js';
import { scopeKind, type WorkspaceScope } from './workspaceScope.js';

const JOINED = scopeKind('the panes joined into one', () => ({ list: [] as L.Joined[] }));

/** What was joined in a workspace's panes, the latest last: to undo, or to keep them as they were (tabPlaces.ts). */
export const joinedIn = (scope: WorkspaceScope): readonly L.Joined[] => scope.of(JOINED).list;

/** Joins the open workspace's panes into one where one is seen at a time (`narrow`), and puts them back beside where not. */
export function useJoinedPanes(narrow: () => boolean): void {
  const state = useShellState();
  const { layout } = state;
  watch([narrow, () => L.groupOrder(layout.value).length], ([isNarrow, panes]) => {
    const joined = state.scope.value.of(JOINED);
    if (isNarrow && panes > 1) {
      const r = L.join(layout.value);
      joined.list = [...joined.list, r.joined];
      layout.value = r.layout;
    } else if (!isNarrow && joined.list.length) {
      const was = joined.list;
      joined.list = [];
      layout.value = L.unjoin(layout.value, was);
    }
  }, { immediate: true });
}
