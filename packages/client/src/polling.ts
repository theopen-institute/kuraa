// The workspace's devices and people, as its host says them: read every 3 s while a section shows them, once for every
// section showing them at once (TanStack Query keeps one answer for each host: forApi.ts, 0363).
import type { MaybeRefOrGetter } from 'vue';
import type { HostApi, PeersInfo } from './api.js';
import { useForApi } from './forApi.js';

/** Its devices and people (null while it does not answer); `load` reads them again now, for every section. */
export function usePeers(api: MaybeRefOrGetter<HostApi>) {
  const { value: info, load } = useForApi<PeersInfo | null>('peers', api, (a) => a.peers().catch(() => null), () => null, { pollMs: 3000 });
  return { info, load };
}
