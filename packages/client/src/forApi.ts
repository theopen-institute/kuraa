// What a Settings part reads of the workspace's host (its syncs, reference libraries, paired devices, styles, its
// devices and people), through TanStack Query (0363): each answer kept under the host it is from, so one asked of a
// host no longer shown never lands on another's; asked once for every part showing it at once; read again every few
// seconds where it is polled, while something shows it, and no longer once nothing does.
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { QueryClient, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { HostApi } from './api.js';

/**
 * The page's cache of answers. Not asked again on its own (a window focused, the network back) nor tried again on an
 * error: a part that polls asks again on its next round, as before.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, gcTime: 60_000 } } });
}

/** A number for each host's api, for keys: another workspace shown is another api, so other answers. */
const ids = new WeakMap<HostApi, number>();
let lastId = 0;
export function hostKey(api: HostApi): number {
  let id = ids.get(api);
  if (id === undefined) ids.set(api, (id = ++lastId));
  return id;
}

/** The key under which `what` of a host is kept. */
export const hostQueryKey = (api: HostApi, what: string) => ['host', hostKey(api), what] as const;

/**
 * `value`: what `ask` answers of the api shown now, as `what` (`empty()` until it has, or where it does not); `load()`
 * asks again; with `pollMs`, asked again that often while shown.
 */
export function useForApi<T>(what: string, api: MaybeRefOrGetter<HostApi>, ask: (api: HostApi) => Promise<T>, empty: () => T, o: { pollMs?: number } = {}) {
  const q = useQuery({
    queryKey: computed(() => hostQueryKey(toValue(api), what)),
    queryFn: () => ask(toValue(api)),
    // The host's answer as it came, not made deeply reactive (as the shallow refs before it): it is only read.
    shallow: true,
    ...(o.pollMs ? { refetchInterval: o.pollMs } : {}),
  });
  const value = computed<T>(() => (q.data.value === undefined ? empty() : q.data.value));
  return { value, load: async () => void (await q.refetch()) };
}

/** Put an answer of `what` for a host in place, as a change made here returned it (no need to ask again). */
export function useSetForApi<T>(what: string, api: MaybeRefOrGetter<HostApi>) {
  const client = useQueryClient();
  return (update: (was: T | undefined) => T) => client.setQueryData<T>(hostQueryKey(toValue(api), what), update);
}
