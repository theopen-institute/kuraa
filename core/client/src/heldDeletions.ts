// Files deleted many at once on another device, as the bar over the page says (1000 S4, out of App.vue): told once
// (0822), put back if you say so (0824). Which there are comes with how the workspace syncs (its link:
// workspaceSync.ts), asked again after each answer. Those deleted outside the app, held until you answer (0821), are
// a notification its host raises (1113 §5), with its own buttons.
import { useShellState } from './shellState.js';

export interface HeldDeletionsContext {
  /** How the open workspace syncs, asked again: what is held, and what is told, with it. */
  loadLink: () => Promise<unknown>;
}

export function useHeldDeletions({ loadLink }: HeldDeletionsContext) {
  const { api, fail, refreshTree } = useShellState();

  /** Files deleted on another device put back for everyone (0824): those you may change. */
  async function putBackDeletedElsewhere(id: string) {
    try {
      await api.value.putBackDeletedElsewhere(id);
      await loadLink();
      await refreshTree();
    } catch (e) {
      fail(e);
    }
  }
  /** A notice of files deleted on another device, put away here (0822), seen. */
  async function seenDeletedElsewhere(id: string) {
    try {
      await api.value.seenDeletedElsewhere(id);
      await loadLink();
    } catch (e) {
      fail(e);
    }
  }

  return { putBackDeletedElsewhere, seenDeletedElsewhere };
}
