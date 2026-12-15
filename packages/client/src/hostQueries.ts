// What the window reads of the open workspace's host again and again (0831 R9), as queries of the page's cache (0363,
// forApi.ts): how the workspace syncs (its devices and people, your backups, deletions held or made elsewhere, its
// history checked). Each answer kept under the host it is from, so one asked of a workspace no longer open never lands
// on the one open (no "asked !== api" guards); read again as the host's change feed says it changed (0622: the feed's
// `told` asks again whatever is kept under its topic, these too) and every few seconds only where it does not; and not
// at all while the window is hidden (a query's interval waits for the page to be seen again).
import { computed, type Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import type { HostApi } from './api.js';
import type { FeedTopic } from './changes.js';
import { pollUnlessFed } from './feedSays.js';
import { hostQueryKey } from './forApi.js';
import { linkFrom, peersForLink } from './navigation.js';
import type { WorkspaceLink } from './types.js';

/** How often the workspace's link is read again where the feed does not say it; while the device saves its battery (0389), as seldom as that. */
const LINK_MS = 5000;
const LINK_SAVING_MS = 30_000;
/** Its devices and people, where the feed says their changes: once a minute besides, for what no event says (polling.ts). */
const PEERS_FED_MS = 60_000;

/**
 * The key `what` is kept under for a host: under the feed's topic where it is one, so that what the feed says changed is
 * asked again (an invalidation matches the keys that begin with its own).
 */
const keyOf = (api: HostApi, what: FeedTopic | string, part: string) => [...hostQueryKey(api, what), part] as const;

export interface WorkspaceLinkOptions {
  api: Readonly<Ref<HostApi>>;
  /** Whether the workspace is open: nothing is asked meanwhile. */
  ready: Readonly<Ref<boolean>>;
  /** The device saves its battery (0389): asked as seldom as while it did. */
  savingBattery: () => boolean;
}

/**
 * How the open workspace syncs (navigation.ts `linkFrom`), from five queries of its host: null until each has answered
 * (or while it is not open); `load` asks them again now.
 */
export function useWorkspaceLink(o: WorkspaceLinkOptions) {
  const polled = () => (o.savingBattery() ? LINK_SAVING_MS : LINK_MS);
  /** One of the five, `fed` by the feed's topic `what` where it says its changes (none: never fed). */
  function part<T>(what: FeedTopic | string, ask: (api: HostApi) => Promise<T>, fed?: { topic: FeedTopic; ms: number | false }) {
    return useQuery(() => {
      const api = o.api.value;
      return {
        queryKey: keyOf(api, what, 'link'),
        queryFn: () => ask(api),
        enabled: o.ready.value,
        refetchInterval: fed ? pollUnlessFed(() => api, fed.topic, polled, fed.ms) : polled,
        // The host's answer as it came: only read.
        shallow: true,
      };
    });
  }
  const peers = part('peers', peersForLink, { topic: 'peers', ms: PEERS_FED_MS });
  const backups = part('backups', (api) => api.backups().catch(() => null), { topic: 'backups', ms: false });
  const held = part('held-deletions', (api) => api.heldDeletions().catch(() => null));
  const elsewhere = part('deleted-elsewhere', (api) => api.deletedElsewhere().catch(() => null));
  const history = part('history-checked', (api) => api.historyChecked().catch(() => null));
  const parts = [peers, backups, held, elsewhere, history];

  const link = computed<WorkspaceLink | null>((was) => {
    if (!o.ready.value) return null;
    const p = peers.data.value;
    const b = backups.data.value;
    const h = held.data.value;
    const e = elsewhere.data.value;
    const c = history.data.value;
    if (p === undefined || b === undefined || h === undefined || e === undefined || c === undefined) return null;
    const next = linkFrom({ peers: p, backups: b, held: h, elsewhere: e, history: c });
    // How it syncs, kept as it was where nothing changed: those told of it are told of a change alone.
    if (next.state && was?.state && JSON.stringify(next.state) === JSON.stringify(was.state)) next.state = was.state;
    return next;
  });

  /** Asked again now (an answer given, a sync done), all five. */
  async function load() {
    if (!o.ready.value) return;
    await Promise.all(parts.map((q) => q.refetch()));
  }

  return { link, load };
}
