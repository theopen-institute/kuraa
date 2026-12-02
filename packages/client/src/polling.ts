// What a Settings section reads again every few seconds while it is shown (the people, the syncs): read as it is
// mounted, then on a timer, until it goes.
import { onBeforeUnmount, onMounted, shallowRef } from 'vue';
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

/** The workspace's devices and people as its host says them (null while it does not answer), read every 3 s while shown. */
export function usePeers(api: () => HostApi) {
  const info = shallowRef<PeersInfo | null>(null);
  async function load() {
    try {
      info.value = await api().peers();
    } catch {
      info.value = null;
    }
  }
  usePolling(load, 3000);
  return { info, load };
}
