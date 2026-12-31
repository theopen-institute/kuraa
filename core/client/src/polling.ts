// The workspace's devices and people, as its host says them: read as its change feed says they changed (0622), and once
// a minute besides, for what no event says (this computer's network, as it learns it); every 3 s from a host whose
// feed does not say them (an earlier release's). Once for every section showing them at once (TanStack Query keeps one
// answer for each host: forApi.ts, 0363).
import { toValue, type MaybeRefOrGetter } from 'vue';
import type { HostApi, PeersInfo } from './api.js';
import { useForApi } from './forApi.js';
import { pollUnlessFed } from './feedSays.js';

/** Its devices and people (null while it does not answer); `load` reads them again now, for every section. */
export function usePeers(api: MaybeRefOrGetter<HostApi>) {
  const { value: info, load, known } = useForApi<PeersInfo | null>('peers', api, (a) => a.peers().catch(() => null), () => null, { pollMs: pollUnlessFed(() => toValue(api), 'peers', 3000, 60_000) });
  return { info, load, known };
}
