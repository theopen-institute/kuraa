// The connection to the host, said plainly while it is lost (0662: the light beside the workspace's name is how it
// syncs, not this), out of App.vue (0792 R8): the open document's, or with none open, the host's answer. After a few
// seconds, as the app tries again by itself meanwhile and a moment's loss is no news. Takes the window's shared state
// (0635) for the open document's path.
// Browser specs: polish.spec.ts, components-folder.spec.ts
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useShellState } from './shellState.js';
import type { RoomStatus, WorkspaceLink } from './types.js';

const OFFLINE_GRACE_MS = 3500;

export interface ConnectionLostOptions {
  /** The active pane's room's standing (panes.ts). */
  status: () => RoomStatus | null;
  /** The open document is one the app opens as a document (it has a room). */
  typed: () => boolean;
  /** The workspace's link to its host, as last asked (workspaceSync.ts). */
  link: () => WorkspaceLink | null;
}

export function useConnectionLost(o: ConnectionLostOptions) {
  const { path } = useShellState();
  const offline = ref(false);
  let offlineTimer: ReturnType<typeof setTimeout> | undefined;
  const hostLost = computed<boolean | null>(() => {
    if (path.value && o.typed()) {
      const status = o.status();
      return status?.connection === 'disconnected' ? true : status?.connection === 'connected' || !status?.connection ? false : null;
    }
    const link = o.link();
    return link ? !link.reachable : false;
  });
  watch(hostLost, (lost) => {
    // Trying again (connecting) neither clears the banner nor starts its time again: it is counted from the loss.
    if (lost === null) return;
    if (lost) {
      if (!offline.value && offlineTimer === undefined) offlineTimer = setTimeout(() => ((offline.value = true), (offlineTimer = undefined)), OFFLINE_GRACE_MS);
      return;
    }
    clearTimeout(offlineTimer);
    offlineTimer = undefined;
    offline.value = false;
  });
  onBeforeUnmount(() => clearTimeout(offlineTimer));
  /** The host refused the page's access code. */
  const rejected = computed(() => o.status()?.connection === 'unauthorized');
  return { offline, rejected };
}
