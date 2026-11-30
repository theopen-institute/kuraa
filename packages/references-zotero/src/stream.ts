// Zotero's streaming API (decision 0177, step 3: linked documents kept in
// step): a websocket that tells, as it happens, of each new version of a library
// a key reaches (topicUpdated), so a change made in Zotero reaches a linked
// document at once rather than at the next minute. The key goes in the
// subscription, to Zotero's own stream, nowhere else. When the connection
// drops it is made again, after what Zotero asks (`retry`), longer each time it
// fails, at most five minutes; the host's minute goes on meanwhile.

export const ZOTERO_STREAM = 'wss://stream.zotero.org';

interface Socket {
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: unknown) => void) | null;
  onerror: ((e: unknown) => void) | null;
  send(data: string): void;
  close(): void;
}

export interface StreamOptions {
  url?: string;
  /** The WebSocket to use (for tests); the platform's by default. */
  WebSocket?: new (url: string) => Socket;
  log?(message: string): void;
  /** Waiting, for tests. */
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (t: unknown) => void;
}

const MAX_WAIT_MS = 5 * 60_000;

/** Be told of each library (`users/123`, `groups/456`) the key reaches that has a new version. Returns how to stop. */
export function watchZotero(key: string, onChange: (library: string) => void, o: StreamOptions = {}): () => void {
  const Ws = o.WebSocket ?? (globalThis.WebSocket as unknown as StreamOptions['WebSocket']);
  if (!Ws) return () => undefined;
  const later = o.setTimeout ?? ((fn, ms) => setTimeout(fn, ms).unref?.());
  const cancel = o.clearTimeout ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  let stopped = false;
  let socket: Socket | null = null;
  let timer: unknown = null;
  let wait = 10_000;
  const connect = () => {
    if (stopped) return;
    let s: Socket;
    try {
      s = new Ws(o.url ?? ZOTERO_STREAM);
    } catch (e) {
      o.log?.(`Zotero's stream could not be reached: ${(e as Error).message}`);
      return again();
    }
    socket = s;
    s.onmessage = (e) => {
      let m: { event?: string; retry?: number; topic?: string };
      try {
        m = JSON.parse(String(e.data)) as typeof m;
      } catch {
        return;
      }
      if (m.event === 'connected') {
        if (typeof m.retry === 'number' && m.retry > 0) wait = m.retry;
        s.send(JSON.stringify({ action: 'createSubscriptions', subscriptions: [{ apiKey: key }] }));
      } else if (m.event === 'subscriptionsCreated') {
        wait = 10_000;
      } else if (m.event === 'topicUpdated' && typeof m.topic === 'string') {
        const library = /^\/((?:users|groups)\/\d+)$/.exec(m.topic)?.[1];
        if (library) onChange(library);
      }
    };
    s.onclose = () => {
      socket = null;
      again();
    };
    s.onerror = () => undefined;
  };
  const again = () => {
    if (stopped) return;
    timer = later(connect, wait);
    wait = Math.min(MAX_WAIT_MS, wait * 2);
  };
  connect();
  return () => {
    stopped = true;
    if (timer) cancel(timer);
    try {
      socket?.close();
    } catch { /* gone already */ }
  };
}
