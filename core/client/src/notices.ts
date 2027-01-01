// What the app says (App.vue's): what went wrong last, in a banner; a note, in the toast; and the open document's own
// note beside the app's, one shown at a time.
import { computed, ref, shallowRef, watch } from 'vue';
import { useShellState } from './shellState.js';
import type { Notice, RoomStatus } from './types.js';

export function useNotices() {
  /** What went wrong last (an Error from the host, or a message), shown in plain words (ErrorBanner). */
  const error = shallowRef<unknown>(null);
  const said = shallowRef<Notice | null>(null);
  /** News that came while a note that holds its place was shown (1154): the last of it, shown after. */
  let after: Notice | null = null;
  const notice = computed({
    get: () => said.value,
    set: (n) => {
      if (said.value?.holds && n?.kind === 'info' && !n.holds) return void (after = n);
      said.value = n ?? after;
      after = null;
    },
  });
  const fail = (e: unknown) => {
    error.value = e;
  };
  /** A note in plain words, as features and editor modules give one. */
  const notify = (text: string, kind: Notice['kind'] = 'info', options?: { document?: boolean }) => {
    notice.value = { kind, text, ...(options?.document ? { document: true } : {}) };
  };
  return { error, notice, fail, notify };
}

/** The window's shared state (0635) gives the rest: the app's note (useNotices), and the open document. */
export interface DocumentNoticesContext {
  /** How the open document's room stands (rooms.ts): its own note among it. */
  status: () => RoomStatus | null;
}

/** The open document's own note beside the app's: which of them is shown, and dismissing either. */
export function useDocumentNotices(ctx: DocumentNoticesContext) {
  const { notice, path } = useShellState();
  // A note about the document being left goes with it; one about anything else (an update ready
  // to install, a folder kept in a cloud service's, how a sync went) stays until dismissed (0136).
  watch(path, () => {
    if (notice.value?.document) notice.value = null;
  });
  // One note is shown at a time: the app's or the open document's own (an outside edit merged, saving
  // going again), whichever was said last. A note kept from before this document was opened (0136)
  // is thus not in the way of what the document says, and is shown again once that fades.
  const documentNoticeGone = shallowRef<Notice | null>(null);
  const documentNotice = computed(() => {
    const n = ctx.status()?.notice ?? null;
    return n && n !== documentNoticeGone.value ? n : null;
  });
  const documentSaidLast = ref(false);
  watch(notice, (n) => {
    if (n) documentSaidLast.value = false;
  });
  watch(() => ctx.status()?.notice, (n) => {
    if (n) documentSaidLast.value = true;
  });
  const shownNotice = computed(() => (notice.value?.holds ? notice.value : documentSaidLast.value ? documentNotice.value ?? notice.value : notice.value ?? documentNotice.value));
  /** A note dismissed, or faded: the app's is let go of; the document's is not shown again. */
  function dismissNotice(n: Notice) {
    if (n === notice.value) notice.value = null;
    else documentNoticeGone.value = n;
  }
  return { shownNotice, dismissNotice };
}
