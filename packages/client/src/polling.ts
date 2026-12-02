// What a Settings section reads again every few seconds while it is shown (the people, the syncs): read as it is
// mounted, then on a timer, until it goes.
import { onBeforeUnmount, onMounted, shallowRef, watch, type ShallowRef, type WatchStopHandle } from 'vue';
import type { HostApi, PeersInfo } from './api.js';

/** `load` as the component is mounted, and every `ms` after, until it is unmounted. */
export function usePolling(load: () => Promise<void>, ms: number): void {
  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    void load();
    timer = setInterval(() => void load(), ms);
  });
  onBeforeUnmount(() => clearInterval(timer));
}

/** One host's peers, read for every section showing them at once (the devices, a member's view), not once for each. */
interface PeersPoll {
  api: HostApi;
  info: ShallowRef<PeersInfo | null>;
  users: number;
  timer?: ReturnType<typeof setInterval>;
  load(): Promise<void>;
}
const peersPolls = new Map<HostApi, PeersPoll>();

function peersPoll(api: HostApi): PeersPoll {
  let p = peersPolls.get(api);
  if (!p) {
    const made: PeersPoll = {
      api,
      info: shallowRef<PeersInfo | null>(null),
      users: 0,
      async load() {
        try {
          made.info.value = await api.peers();
        } catch {
          made.info.value = null;
        }
      },
    };
    peersPolls.set(api, (p = made));
  }
  return p;
}

/**
 * The workspace's devices and people as its host says them (null while it does not answer), read every 3 s while
 * shown: once for all the sections showing them, however many there are; `load` reads them again now, for all.
 */
export function usePeers(api: () => HostApi) {
  const info = shallowRef<PeersInfo | null>(null);
  let poll: PeersPoll | null = null;
  let follow: WatchStopHandle | null = null;
  function leave() {
    follow?.();
    follow = null;
    if (!poll) return;
    if (--poll.users === 0) {
      clearInterval(poll.timer);
      peersPolls.delete(poll.api);
    }
    poll = null;
  }
  function join(a: HostApi) {
    leave();
    const p = (poll = peersPoll(a));
    if (++p.users === 1) {
      void p.load();
      p.timer = setInterval(() => void p.load(), 3000);
    }
    follow = watch(p.info, (v) => (info.value = v), { immediate: true });
  }
  onMounted(() => join(api()));
  // Another host while shown (another workspace): its peers, not the last one's.
  watch(api, (a) => {
    if (poll && a !== poll.api) join(a);
  });
  onBeforeUnmount(leave);
  return { info, load: () => poll?.load() ?? Promise.resolve() };
}
