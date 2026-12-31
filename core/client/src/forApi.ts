// What a part reads of the workspace's host (its syncs, reference libraries, paired devices, styles, its devices and
// people, your backups, the downloads a block needs) or of the hub (your workspaces elsewhere, a join's progress, a
// pairing code's state), through TanStack Query (0363, 0497): each answer kept under the host it is from, so one asked
// of a host no longer shown never lands on another's; asked once for every part showing it at once, and not again
// while it is being asked; read again every few seconds where it is polled, while something shows it, and no longer
// once nothing does.
import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { hostKey, hostQueryKey, makeQueryClient } from '@kuraa-writer/feature-ui/queries';
import type { HostApi } from './api.js';

// The page's cache and the keys, feature-ui's (0524), so that a component's parts, reading through its `useForHost`,
// read the same cache, their hosts numbered as the core's are.
export { hostKey, hostQueryKey, makeQueryClient };

/** How a part reads (`useForApi`). */
export interface ForApiOptions {
  /** Asked again that often (ms) while shown; as a function, as often as it says each time (false: not again). */
  pollMs?: number | (() => number | false);
  /** Asked only while this says so (a join under way); its last answer kept meanwhile. */
  enabled?: MaybeRefOrGetter<boolean>;
}

/**
 * `value`: what `ask` answers of the api shown now (a host's, the hub's), as `what` (`empty()` until it has, or where
 * it does not, or where there is no api: null); `load()` asks again; with `pollMs`, asked again that often while shown;
 * `error`: why the last asking failed, until one does not; `set`: an answer put in place, as a change made here
 * returned it; `known`: whether there is an answer yet (`value` is not `empty()` for want of one).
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
    known: computed(() => q.data.value !== undefined),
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
