// Files deleted many at once, as the bars over the page ask and say (1000 S4, out of App.vue): those deleted outside the
// app held until you answer (0821), and those deleted on another device told once (0822), put back if you say so (0824).
// Which there are comes with how the workspace syncs (its link: workspaceSync.ts), asked again after each answer.
import { useShellState } from './shellState.js';

export interface HeldDeletionsContext {
  /** How the open workspace syncs, asked again: what is held, and what is told, with it. */
  loadLink: () => Promise<unknown>;
}

export function useHeldDeletions({ loadLink }: HeldDeletionsContext) {
  const { api, fail, refreshTree } = useShellState();

  /** Your answer to files deleted outside the app, many at once, held (0821): they go for everyone, or are put back. */
  async function answerHeld(answer: 'delete' | 'restore') {
    try {
      await api.value.answerHeldDeletions(answer);
      await loadLink();
      await refreshTree();
    } catch (e) {
      fail(e);
    }
  }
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

  return { answerHeld, putBackDeletedElsewhere, seenDeletedElsewhere };
}
