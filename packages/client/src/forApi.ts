// What a part reads of the workspace's host (its syncs, reference libraries, paired devices, styles, its devices and
// people, your backups, the downloads a block needs) or of the hub (your workspaces elsewhere, a join's progress, a
// pairing code's state), through TanStack Query (0363, 0497): each answer kept under the host it is from, so one asked
// of a host no longer shown never lands on another's; asked once for every part showing it at once, and not again
// while it is being asked; read again every few seconds where it is polled, while something shows it, and no longer
// once nothing does.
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

/**
 * A number for each host's api (or the hub's, or what else is asked), for keys: another workspace shown is another
 * api, so other answers.
 */
const ids = new WeakMap<object, number>();
let lastId = 0;
export function hostKey(api: object): number {
  let id = ids.get(api);
  if (id === undefined) ids.set(api, (id = ++lastId));
  return id;
}

/** The key under which `what` of a host is kept. */
export const hostQueryKey = (api: object, what: string) => ['host', hostKey(api), what] as const;

/** How a part reads (`useForApi`). */
export interface ForApiOptions {
  /** Asked again that often (ms) while shown. */
  pollMs?: number;
  /** Asked only while this says so (a join under way); its last answer kept meanwhile. */
  enabled?: MaybeRefOrGetter<boolean>;
}

/**
 * `value`: what `ask` answers of the api shown now (a host's, the hub's), as `what` (`empty()` until it has, or where
 * it does not, or where there is no api: null); `load()` asks again; with `pollMs`, asked again that often while shown;
 * `error`: why the last asking failed, until one does not; `set`: an answer put in place, as a change made here
 * returned it.
 */
export function useForApi<T, A extends object = HostApi>(what: MaybeRefOrGetter<string>, api: MaybeRefOrGetter<A | null>, ask: (api: A) => Promise<T>, empty: () => T, o: ForApiOptions = {}) {
  const client = useQueryClient();
  const key = () => {
    const a = toValue(api);
    return a ? hostQueryKey(a, toValue(what)) : (['host', 0, toValue(what)] as const);
  };
  const enabled = computed(() => !!toValue(api) && (o.enabled === undefined || toValue(o.enabled)));
  const q = useQuery({
    queryKey: computed(key),
    queryFn: () => {
      const a = toValue(api);
      if (!a) throw new Error('Nothing to ask.');
      return ask(a);
    },
    enabled,
    // The host's answer as it came, not made deeply reactive (as the shallow refs before it): it is only read.
    shallow: true,
    ...(o.pollMs ? { refetchInterval: o.pollMs } : {}),
  });
  const value = computed<T>(() => (q.data.value === undefined ? empty() : q.data.value));
  return {
    value,
    error: q.error,
    load: async () => {
      if (enabled.value) await q.refetch();
    },
    set: (answer: T) => {
      if (toValue(api)) client.setQueryData<T>(key(), answer);
    },
  };
}

/** Put an answer of `what` for a host in place, as a change made here returned it (no need to ask again). */
export function useSetForApi<T>(what: string, api: MaybeRefOrGetter<HostApi>) {
  const client = useQueryClient();
  return (update: (was: T | undefined) => T) => client.setQueryData<T>(hostQueryKey(toValue(api), what), update);
}
