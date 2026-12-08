// What a component's part reads of the host (0520): through the page's one cache of answers, TanStack Query's, as the
// core's own parts read theirs (0363, 0497), whatever Vue app the part is drawn in. Each answer kept under the host the
// page shows, so one asked of a host no longer shown never lands on another's; asked once for every part showing it at
// once, and never a second time while it is being asked (asked again meanwhile: once more, after it); read again every
// so often where it is polled, while something shows it and the page is not hidden, and no longer once nothing does.
// Neither TanStack Query nor its types are a component's to import: these are.
import { computed, getCurrentInstance, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { useInfiniteQuery, useQuery, type InfiniteData, type UseInfiniteQueryOptions, type UseQueryOptions } from '@tanstack/vue-query';
import { hostKey, pageQueryClient, shownHost } from './page-queries.js';

/**
 * How a part reads (`useForHost`, `useForHostPages`).
 * @since feature-ui 0.5
 */
export interface ForHostOptions<T> {
  /**
   * Asked again that often (ms) while something shows it and the page is not hidden; or, from its last answer, how
   * often (false: not again, a copy still being made one moment, made the next).
   */
  pollMs?: number | ((answer: T | undefined) => number | false);
  /** Asked only while this says so; its last answer kept meanwhile. */
  enabled?: MaybeRefOrGetter<boolean>;
  /** Its answer is good this long (ms): not asked again before, as a part is drawn again, and `stale` says so after. 0 where not said. */
  freshMs?: number;
  /** Asked again as the page is shown again (the window back from behind others, the app from the background). */
  whenShown?: boolean;
  /** While what is asked changes (`what`), the answer to what was asked before is shown until the new one comes. */
  keep?: boolean;
  /** Shown until the first answer comes, where there is none yet (what a part drawn again showed last). */
  placeholder?: () => T | undefined;
}

/**
 * What a part reads (`useForHost`).
 * @since feature-ui 0.5
 */
export interface ForHost<T> {
  /** The answer (or the placeholder, or the answer kept); undefined until there is one. */
  value: ComputedRef<T | undefined>;
  /** Why the last asking failed, until one does not (null). */
  error: ComputedRef<Error | null>;
  /** Being asked now. */
  asking: ComputedRef<boolean>;
  /** What `value` shows is not this one's answer: the placeholder, or the answer to what was asked before (`keep`). */
  placeholder: ComputedRef<boolean>;
  /** Older than `freshMs`. */
  stale: ComputedRef<boolean>;
  /** When the answer shown came (ms since 1970; 0: none yet): it changes with each answer, the same or not. */
  answeredAt: ComputedRef<number>;
  /** Ask again: at once, or, while it is being asked, once more after that. */
  load(): Promise<void>;
  /** Put an answer in place, as a change made here returned it, for every part showing it (no need to ask again). */
  set(answer: T): void;
}

/** Where no Vue app is (an effect scope of a test's own): one for all. */
const NO_APP = {};

/**
 * The host the answers are kept under: the one the page shows, or, on a page that says none (a test's), the Vue app the
 * part is drawn in, so that each mounted apart asks anew.
 */
function where(): () => object | null {
  const app: object = getCurrentInstance()?.appContext ?? NO_APP;
  return () => {
    const h = shownHost();
    return h === undefined ? app : h;
  };
}

/** The key of `what`, under the host: a part's, apart from the core's own. */
const keyOf = (host: () => object | null, what: MaybeRefOrGetter<readonly unknown[]>) =>
  computed(() => {
    const h = host();
    return ['host', h ? hostKey(h) : 0, 'part', ...toValue(what)] as const;
  });

/** Ask again, never twice at once: at once where it is not being asked, else once more after it (one for all asked meanwhile). */
function oneAtATime(asking: () => boolean, refetch: (o: { cancelRefetch: boolean }) => Promise<unknown>, enabled: () => boolean): () => Promise<void> {
  let again: Promise<void> | null = null;
  return () => {
    if (!enabled()) return Promise.resolve();
    if (!asking()) return refetch({ cancelRefetch: false }).then(() => undefined);
    again ??= refetch({ cancelRefetch: false }).then(() => {
      again = null;
      return refetch({ cancelRefetch: false });
    }).then(() => undefined);
    return again;
  };
}

/**
 * What `ask` answers of the host the page shows, kept as `what` (its key: your component's id first, or, where parts of
 * several components ask the same of one service, its owner's; then what makes it this one, a folder, an item). `ask`
 * reads through the part's `ctx` (its routes, a service), and never answers undefined (null for nothing). Called in a
 * component's `setup`, in whatever Vue app it is drawn in.
 * @since feature-ui 0.5
 */
export function useForHost<T>(what: MaybeRefOrGetter<readonly unknown[]>, ask: () => Promise<T>, o: ForHostOptions<T> = {}): ForHost<T> {
  const client = pageQueryClient();
  const key = keyOf(where(), what);
  const enabled = computed(() => o.enabled === undefined || toValue(o.enabled));
  const poll = o.pollMs;
  // Its options as Query reads them: their types, generic in T, are more than TypeScript follows through Vue's refs.
  const q = useQuery({
    queryKey: key,
    queryFn: ask,
    enabled,
    // The host's answer as it came, not made deeply reactive: it is only read.
    shallow: true,
    staleTime: o.freshMs ?? 0,
    refetchOnWindowFocus: o.whenShown ? 'always' : false,
    ...(poll === undefined ? {} : { refetchInterval: typeof poll === 'number' ? poll : (query: { state: { data: T | undefined } }) => poll(query.state.data) }),
    placeholderData: (previous: T | undefined) => (o.keep ? previous : undefined) ?? o.placeholder?.(),
  } as unknown as UseQueryOptions<unknown, Error>, client);
  return {
    value: computed(() => q.data.value as T | undefined),
    error: computed(() => q.error.value),
    asking: computed(() => q.isFetching.value),
    placeholder: computed(() => q.isPlaceholderData.value),
    stale: computed(() => q.isStale.value),
    answeredAt: computed(() => q.dataUpdatedAt.value),
    load: oneAtATime(() => q.isFetching.value, (r) => q.refetch(r), () => enabled.value),
    set: (answer: T) => void client.setQueryData<T>(key.value, answer),
  };
}

/**
 * How a part reads a list a page at a time (`useForHostPages`).
 * @since feature-ui 0.5
 */
export interface ForHostPagesOptions<A, P> extends Omit<ForHostOptions<A>, 'pollMs' | 'placeholder'> {
  /** Where the first page starts (`ask`'s argument for it). */
  first: P;
  /** Where the page after `last` starts, from the pages so far; undefined: there is none. */
  next: (last: A, all: readonly A[]) => P | undefined;
  /** Shown as its first page until the first answer comes, where there is none yet. */
  placeholder?: () => A | undefined;
}

/**
 * What a part reads a page at a time (`useForHostPages`).
 * @since feature-ui 0.5
 */
export interface ForHostPages<A> {
  /** The pages so far, in order; undefined until the first has come. */
  pages: ComputedRef<readonly A[] | undefined>;
  error: ComputedRef<Error | null>;
  /** Being asked now (the first page, all of them again, or the next). */
  asking: ComputedRef<boolean>;
  /** The next page being asked for. */
  askingMore: ComputedRef<boolean>;
  /** There is a page after those so far. */
  hasMore: ComputedRef<boolean>;
  /** What `pages` shows is not this one's: the placeholder, or the pages of what was asked before (`keep`). */
  placeholder: ComputedRef<boolean>;
  /** When the pages shown came (0: none yet). */
  answeredAt: ComputedRef<number>;
  /** The next page, where there is one and nothing is being asked (else nothing more). */
  more(): Promise<void>;
  /** Every page so far asked again, one after another: at once, or once more after what is being asked. */
  load(): Promise<void>;
}

/**
 * A list read a page at a time, `ask` given where each starts (`first`, then what `next` says): kept, keyed and asked as
 * `useForHost`'s answers are; asked again (`load`), every page so far is, as one answer.
 * @since feature-ui 0.5
 */
export function useForHostPages<A, P>(what: MaybeRefOrGetter<readonly unknown[]>, ask: (at: P) => Promise<A>, o: ForHostPagesOptions<A, P>): ForHostPages<A> {
  const client = pageQueryClient();
  const key = keyOf(where(), what);
  const enabled = computed(() => o.enabled === undefined || toValue(o.enabled));
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }: { pageParam: P }) => ask(pageParam),
    initialPageParam: o.first,
    getNextPageParam: (last: A, all: A[]) => o.next(last, all),
    enabled,
    shallow: true,
    staleTime: o.freshMs ?? 0,
    refetchOnWindowFocus: o.whenShown ? 'always' : false,
    placeholderData: (previous: InfiniteData<A, P> | undefined) => {
      if (o.keep && previous) return previous;
      const p = o.placeholder?.();
      return p === undefined ? undefined : { pages: [p], pageParams: [o.first] };
    },
  } as unknown as UseInfiniteQueryOptions<unknown, Error, InfiniteData<unknown, unknown>>, client);
  const askingMore = computed(() => q.isFetchingNextPage.value);
  return {
    pages: computed(() => q.data.value?.pages as readonly A[] | undefined),
    error: computed(() => q.error.value),
    asking: computed(() => q.isFetching.value),
    askingMore,
    hasMore: computed(() => !!q.hasNextPage.value),
    placeholder: computed(() => q.isPlaceholderData.value),
    answeredAt: computed(() => q.dataUpdatedAt.value),
    more: async () => {
      // Not from a placeholder's pages (another list's), nor while anything is being asked.
      if (!enabled.value || q.isPlaceholderData.value || q.isFetching.value || !q.hasNextPage.value) return;
      await q.fetchNextPage({ cancelRefetch: false });
    },
    load: oneAtATime(() => q.isFetching.value, (r) => q.refetch(r), () => enabled.value),
  };
}
