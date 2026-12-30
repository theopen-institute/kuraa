// What the window reads of the open workspace's host again and again (0831 R9), as queries of the page's cache (0363,
// forApi.ts): how the workspace syncs (its devices and people, your backups, deletions held or made elsewhere, its
// history checked); who may change each file shown and its link outside the workspace (0066, 0191); whether you may
// make a file in a folder (0508). Each answer kept under the host it is from, so one asked of a workspace no longer open never lands
// on the one open (no "asked !== api" guards); read again as the host's change feed says it changed (0622: the feed's
// `told` asks again whatever is kept under its topic, these too) and every few seconds only where it does not; and not
// at all while the window is hidden (a query's interval waits for the page to be seen again).
import { computed, onScopeDispose, watch, type Ref } from 'vue';
import { useQueries, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { FileAccess, HostApi, ImportStanding, OutsideLinkView } from './api.js';
import type { FeedTopic } from './changes.js';
import { pollUnlessFed } from './feedSays.js';
import { hostQueryKey } from './forApi.js';
import { onOtherwise } from './lastAnswers.js';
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
 * How the open workspace syncs (navigation.ts `linkFrom`), from six queries of its host: null until each has answered
 * (or while it is not open); `load` asks them again now.
 */
export function useWorkspaceLink(o: WorkspaceLinkOptions) {
  const polled = () => (o.savingBattery() ? LINK_SAVING_MS : LINK_MS);
  /** One of the six, `fed` by the feed's topic `what` where it says its changes (none: never fed). */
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
  const notKept = part('not-kept', (api) => api.notKept().catch(() => null));
  const history = part('history-checked', (api) => api.historyChecked().catch(() => null));
  const parts = [peers, backups, held, elsewhere, notKept, history];

  const link = computed<WorkspaceLink | null>((was) => {
    if (!o.ready.value) return null;
    const p = peers.data.value;
    const b = backups.data.value;
    const h = held.data.value;
    const e = elsewhere.data.value;
    const k = notKept.data.value;
    const c = history.data.value;
    if (p === undefined || b === undefined || h === undefined || e === undefined || k === undefined || c === undefined) return null;
    const next = linkFrom({ peers: p, backups: b, held: h, elsewhere: e, notKept: k, history: c });
    // How it syncs, kept as it was where nothing changed: those told of it are told of a change alone.
    if (next.state && was?.state && JSON.stringify(next.state) === JSON.stringify(was.state)) next.state = was.state;
    return next;
  });

  /** Asked again now (an answer given, a sync done), all six. */
  async function load() {
    if (!o.ready.value) return;
    await Promise.all(parts.map((q) => q.refetch()));
  }

  return { link, load };
}

/** Who may change a file, and its link, asked again this often while it is shown; a minute apart while the device saves its battery (0389). */
const FILE_MS = 10_000;
const FILE_SAVING_MS = 60_000;

/** What a file's query holds: which host and file it was said of, and what was said (null: nothing, or none). */
interface Said<T> {
  of: string;
  said: T | null;
}

export interface FileQueriesOptions {
  api: Readonly<Ref<HostApi>>;
  /** The files shown now: each asked of while it is. */
  paths: () => readonly string[];
  savingBattery: () => boolean;
  /** How an import stands against the workspace it is from (0415, step 2): where the page has a hub that may hold that workspace. */
  standing?: (path: string) => Promise<ImportStanding | null>;
}

/**
 * Who may change each file shown (0066) and its link to something outside the workspace (0191), one query each for each
 * file, kept under the host and the file: read again every ten seconds while shown (rules come from other devices too),
 * and as `load` says (the history moved, permissions saved). Not answered (offline, a host from before 0191), what was
 * known of the file stands.
 */
export function useFileQueries(o: FileQueriesOptions) {
  const client = useQueryClient();
  const every = () => (o.savingBattery() ? FILE_SAVING_MS : FILE_MS);
  const ofPath = (api: HostApi, p: string) => `${api.baseUrl}|${p}`;
  /** One query of `what` for each file shown; what it says by host and file (none: not known yet). */
  function perFile<T>(what: string, ask: (api: HostApi, p: string) => Promise<T | null>) {
    return useQueries({
      queries: () => {
        const api = o.api.value;
        return [...new Set(o.paths())].map((p) => {
          const queryKey = keyOf(api, what, p);
          return {
            queryKey,
            queryFn: async (): Promise<Said<T>> => {
              try {
                return { of: ofPath(api, p), said: await ask(api, p) };
              } catch {
                // Not answered: what was known stands; nothing known, nothing said (which is known now).
                return client.getQueryData<Said<T>>(queryKey) ?? { of: ofPath(api, p), said: null };
              }
            },
            refetchInterval: every,
          };
        });
      },
      combine: (results) => new Map(results.flatMap((r) => (r.data ? [[r.data.of, r.data.said] as const] : []))),
      // The host's answers as they came: only read.
      shallow: true,
    });
  }
  const access = perFile<FileAccess>('access', (api, p) => api.access(p));
  // Begun from what the page last had of a file shown (1100), and the host says otherwise, or did not say: asked again.
  onScopeDispose(onOtherwise((at) => {
    if (at.startsWith(`${o.api.value.baseUrl}/api/access?`)) void client.invalidateQueries({ queryKey: hostQueryKey(o.api.value, 'access') });
  }));
  const links = perFile<OutsideLinkView>('outside-link', async (api, p) => {
    const l = await api.outsideLink(p);
    // An import (0415, step 2): how it stands against its source, where the hub holds that.
    return l?.state === 'pinned' && o.standing ? { ...l, standing: await o.standing(p).catch(() => null) } : l;
  });

  return {
    /** Who may change a file shown: undefined until the host has answered (or failed to), null where it could not say. */
    accessOf: (p: string): FileAccess | null | undefined => access.value.get(ofPath(o.api.value, p)),
    /** A file's link outside the workspace: null where it has none, or nothing is known. */
    linkOf: (p: string): OutsideLinkView | null => links.value.get(ofPath(o.api.value, p)) ?? null,
    /** Both asked again, for every file shown (the history moved). */
    load: () => {
      void client.invalidateQueries({ queryKey: hostQueryKey(o.api.value, 'access') });
      void client.invalidateQueries({ queryKey: hostQueryKey(o.api.value, 'outside-link') });
    },
    /** Who may change files asked again, for every file shown (permissions saved). */
    loadAccess: () => void client.invalidateQueries({ queryKey: hostQueryKey(o.api.value, 'access') }),
    /** A file's link asked again now. */
    loadLink: (p: string) => client.refetchQueries({ queryKey: keyOf(o.api.value, 'outside-link', p), exact: true }),
  };
}

export interface MayMakeQueryOptions {
  api: Readonly<Ref<HostApi>>;
  /** The folder asked of as it changes ('' the top). */
  folder: Readonly<Ref<string>>;
  /** Whether there may be rules (the workspace shared, or not known yet): with none, nothing is asked. */
  shared: Readonly<Ref<boolean>>;
  savingBattery: () => boolean;
}

/**
 * Whether you may make a file in a folder (0508), one query for each folder, kept under the host and the folder: the
 * folder `folder` names read again as often as who may change a file is; any other as it is asked (`mayMakeIn`), what
 * was said kept as long. `here`: undefined until said, or where it could not be; `load` asks them all again.
 */
export function useMayMakeQueries(o: MayMakeQueryOptions) {
  const client = useQueryClient();
  const every = () => (o.savingBattery() ? FILE_SAVING_MS : FILE_MS);
  const options = (api: HostApi, folder: string) => ({ queryKey: keyOf(api, 'may-make', folder), queryFn: () => api.mayMake(folder) });
  const q = useQuery(() => ({ ...options(o.api.value, o.folder.value), enabled: o.shared.value, refetchInterval: every }));
  // What ＋'s folder is said changed: the rules did (another device's, which no feed tells), so what was said of any other
  // folder is let go of too, asked again as it is next asked; not left for as long as it is kept (a folder's menu, opened
  // as ＋ came back, offered nothing to make).
  watch(() => q.data.value, (now, before) => {
    if (before !== undefined && now !== undefined && now !== before) {
      void client.invalidateQueries({ queryKey: hostQueryKey(o.api.value, 'may-make'), refetchType: 'none' });
    }
  });
  return {
    here: computed(() => (q.isError.value ? undefined : q.data.value)),
    /** Asked of the host, what it said kept a while; refused where it does not answer. */
    mayMakeIn: (folder: string) => client.fetchQuery({ ...options(o.api.value, folder), staleTime: every() }),
    load: () => void client.invalidateQueries({ queryKey: hostQueryKey(o.api.value, 'may-make') }),
  };
}
