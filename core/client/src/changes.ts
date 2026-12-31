// Following the workspace's change feed (docs/decisions/0204-a-change-feed-for-every-page.md): the host
// says when the workspace's files change, to every page of it, a document open or not (the host's
// changes.ts). Held as long as the workspace is shown: come again after the host restarts or the network
// drops, sooner and sooner after it is back, and told that what changed meanwhile was said to no one. It says the
// changes of the workspace's devices and people, your backups, the downloads and the device's notifications too, where
// the host says it does (0622).

import { onCameBack } from './cameBack.js';

/**
 * What else a host's feed may say the changes of (0622): its `ready` names those it does (none, a host before it).
 * `notifications`: the device's list of them (1113), its hub's.
 */
export const FEED_TOPICS = ['peers', 'backups', 'downloads', 'notifications'] as const;
export type FeedTopic = (typeof FEED_TOPICS)[number];

/** What the page is told. */
export interface ChangeListener {
  /** Files changed: their paths from the top (folders too), or null: any may have. */
  files(paths: string[] | null): void;
  /**
   * Let in: `first`, the first time; else again, after the host or the network was away (anything may have changed).
   * `says`: what else this host's feed says the changes of (0622); none, a host of an earlier release.
   */
  ready(first: boolean, says: FeedTopic[]): void;
  /** Your settings changed (0205), here or on another computer of yours: ask for them again. */
  you?(): void;
  /** The workspace's devices and people, your backups or the downloads changed (0622): what shows them asks again. */
  told?(what: FeedTopic): void;
  /** A component told its client halves something about no document in particular (0305; 0298: its part for the person). */
  feature?(feature: string, message: unknown): void;
}

export interface FollowOptions {
  /** Nothing heard for this long (the host says it is there every half minute): taken as gone, and come again. */
  quietMs?: number;
  /** The first wait before coming again, doubled each time it fails, up to `mostMs`. */
  firstMs?: number;
  mostMs?: number;
}

/** Follow the feed through the sockets `open` makes (HostApi.changesSocket); what it returns stops it. */
export function followChanges(open: () => WebSocket, told: ChangeListener, o: FollowOptions = {}): () => void {
  const quietMs = o.quietMs ?? 75_000;
  const firstMs = o.firstMs ?? 1000;
  const mostMs = o.mostMs ?? 30_000;
  let ws: WebSocket | null = null;
  let stopped = false;
  let wait = firstMs;
  let readyOnce = false;
  let again: ReturnType<typeof setTimeout> | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;

  const heard = () => {
    clearTimeout(quiet);
    quiet = setTimeout(() => ws?.close(), quietMs);
  };
  const later = () => {
    if (stopped) return;
    clearTimeout(again);
    clearTimeout(quiet);
    // Not all at once, every page of a host that restarted.
    again = setTimeout(connect, wait * (0.75 + Math.random() * 0.5));
    wait = Math.min(wait * 2, mostMs);
  };
  function connect() {
    if (stopped) return;
    let mine: WebSocket;
    try {
      mine = open();
    } catch {
      return later();
    }
    ws = mine;
    heard();
    mine.addEventListener('message', (e) => {
      if (ws !== mine) return;
      heard();
      let m: { type?: unknown; paths?: unknown; feature?: unknown; message?: unknown; says?: unknown };
      try {
        m = JSON.parse(String(e.data)) as typeof m;
      } catch {
        return;
      }
      if (m.type === 'ready') {
        wait = firstMs;
        const first = !readyOnce;
        readyOnce = true;
        told.ready(first, Array.isArray(m.says) ? FEED_TOPICS.filter((t) => (m.says as unknown[]).includes(t)) : []);
      } else if (m.type === 'files') {
        told.files(Array.isArray(m.paths) ? m.paths.filter((p): p is string => typeof p === 'string') : null);
      } else if (m.type === 'you') {
        told.you?.();
      } else if (m.type === 'feature' && typeof m.feature === 'string' && 'message' in m) {
        told.feature?.(m.feature, m.message);
      } else if (FEED_TOPICS.includes(m.type as FeedTopic)) {
        told.told?.(m.type as FeedTopic);
      }
    });
    mine.addEventListener('close', () => {
      if (ws !== mine) return;
      ws = null;
      later();
    });
  }
  // Back on a network: at once, not at the end of a wait.
  const online = () => {
    if (ws || stopped) return;
    clearTimeout(again);
    wait = firstMs;
    connect();
  };
  globalThis.addEventListener?.('online', online);
  // Back to the front (0943): at once too; and where it was away long enough for its socket to have died without a
  // word (a phone's app suspended), that socket let go of and another made, not waited on until it is quiet too long.
  const stopBack = onCameBack((stale) => {
    if (stopped) return;
    if (ws && stale) {
      const was = ws;
      ws = null;
      was.close();
    }
    online();
  });
  connect();
  return () => {
    stopped = true;
    clearTimeout(again);
    clearTimeout(quiet);
    globalThis.removeEventListener?.('online', online);
    stopBack();
    const was = ws;
    ws = null;
    was?.close();
  };
}
