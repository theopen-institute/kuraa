// Following the workspace's change feed (docs/decisions/0204-a-change-feed-for-every-page.md): the host
// says when the workspace's files change, to every page of it, a document open or not (the host's
// changes.ts). Held as long as the workspace is shown: come again after the host restarts or the network
// drops, sooner and sooner after it is back, and told that what changed meanwhile was said to no one.

/** What the page is told. */
export interface ChangeListener {
  /** Files changed: their paths from the top (folders too), or null: any may have. */
  files(paths: string[] | null): void;
  /** Let in: `first`, the first time; else again, after the host or the network was away (anything may have changed). */
  ready(first: boolean): void;
  /** Your settings changed (0205), here or on another computer of yours: ask for them again. */
  you?(): void;
  /** A paired device says it changed (0181: a tablet synced): what shows something of it asks again. */
  deviceChanged?(): void;
  /** A component's host half told its client halves something about no document in particular (0305). */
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
      let m: { type?: unknown; paths?: unknown; feature?: unknown; message?: unknown };
      try {
        m = JSON.parse(String(e.data)) as typeof m;
      } catch {
        return;
      }
      if (m.type === 'ready') {
        wait = firstMs;
        const first = !readyOnce;
        readyOnce = true;
        told.ready(first);
      } else if (m.type === 'files') {
        told.files(Array.isArray(m.paths) ? m.paths.filter((p): p is string => typeof p === 'string') : null);
      } else if (m.type === 'you') {
        told.you?.();
      } else if (m.type === 'device-marks') {
        told.deviceChanged?.();
      } else if (m.type === 'feature' && typeof m.feature === 'string' && 'message' in m) {
        told.feature?.(m.feature, m.message);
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
  connect();
  return () => {
    stopped = true;
    clearTimeout(again);
    clearTimeout(quiet);
    globalThis.removeEventListener?.('online', online);
    const was = ws;
    ws = null;
    was?.close();
  };
}
