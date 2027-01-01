// The connection to the host, said plainly while it is lost (0662: the light beside the workspace's name is how it
// syncs, not this), out of App.vue (0792 R8): the open document's, or with none open, the host's answer. After a few
// seconds, as the app tries again by itself meanwhile and a moment's loss is no news. Takes the window's shared state
// (0635) for the open document's path.
// Browser specs: polish.spec.ts, components-folder.spec.ts
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { onCameBack } from './cameBack.js';
import { useShellState } from './shellState.js';
import type { RoomStatus, WorkspaceLink } from './types.js';

const OFFLINE_GRACE_MS = 3500;
/**
 * Where the host is this app's own, on this device (1015): no network lies between them, and it is lost only while the
 * app starts it again, which it does by itself (a phone, back after the system took the host's socket). Longer than that
 * takes, so what is said is that something is wrong, not that it is starting.
 */
const OWN_HOST_GRACE_MS = 12_000;

export interface ConnectionLostOptions {
  /** The active pane's room's standing (panes.ts). */
  status: () => RoomStatus | null;
  /** The open document is one the app opens as a document (it has a room). */
  typed: () => boolean;
  /** The workspace's link to its host, as last asked (workspaceSync.ts). */
  link: () => WorkspaceLink | null;
  /** The host is this app's own, started by it on this device. */
  own: () => boolean;
  /** The host's address. */
  baseUrl: () => string;
}

/**
 * Whether the host is there, however long it takes to say so (1158): on this device a request it can't take is refused
 * at once, so one that waits has a host at work, which says nothing on its sockets meanwhile either.
 */
const there = (baseUrl: string) => fetch(baseUrl, { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false);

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
  const say = () => {
    offline.value = true;
    offlineTimer = undefined;
  };
  /** The time a loss is given, from now. */
  const begin = () => {
    clearTimeout(offlineTimer);
    if (!o.own()) {
      offlineTimer = setTimeout(say, OFFLINE_GRACE_MS);
      return;
    }
    // This app's own, asked before it is called lost: busy, it answers when it can, and its connections are given the
    // same time again to be made; lost still after that, it is said.
    const mine: ReturnType<typeof setTimeout> = setTimeout(() => void there(o.baseUrl()).then((answered) => {
      if (offlineTimer !== mine) return;
      if (answered) offlineTimer = setTimeout(say, OWN_HOST_GRACE_MS);
      else say();
    }), OWN_HOST_GRACE_MS);
    offlineTimer = mine;
  };
  const end = () => {
    clearTimeout(offlineTimer);
    offlineTimer = undefined;
    offline.value = false;
  };
  watch(hostLost, (lost) => {
    // Trying again (connecting) neither clears the banner nor starts its time again: it is counted from the loss.
    if (lost === null) return;
    if (!lost) end();
    else if (!offline.value && offlineTimer === undefined) begin();
  });
  // The page back in front (0943): its connections are made again now, so a loss from before is counted from here. A
  // timer the system froze with the page had run out the moment it was back, and said the loss at once (1015).
  const stopBack = onCameBack(() => {
    if (!offline.value && offlineTimer === undefined) return;
    end();
    begin();
  });
  onBeforeUnmount(() => {
    clearTimeout(offlineTimer);
    stopBack();
  });
  /** The host refused the page's access code. */
  const rejected = computed(() => o.status()?.connection === 'unauthorized');
  return { offline, rejected };
}
