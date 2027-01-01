// Client side of the session layer: connect to a room on a host's relay. The
// client never seeds a room; it waits for the host's content before an editor
// is bound to it. What binds an editor is its engine's (0627: ProseMirror's,
// @kuraa-writer/session-prosemirror/client), over the room's Yjs document and
// presence given here.
import { HocuspocusProvider, WebSocketStatus } from '@hocuspocus/provider';
import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import type { Awareness } from 'y-protocols/awareness';
import { peerColour, type FeatureJson, type PresenceUser, type RoomMessage } from './model.js';
import { trackAcknowledged, unsentSince } from './acked.js';
import { hasDocument } from './content.js';
import { entriesIn, observeFeature, onSeeded, peopleIn, seededIn, updateIn, type Positions } from './features.js';
import { trackTyping } from './presence.js';

export type { PresenceUser, RoomMessage, FeatureJson } from './model.js';
export type { RoomContent } from './content.js';
export type { Positions } from './features.js';
export { FRAGMENT, peerColour } from './model.js';
export { ownIn } from './features.js';
export { trackTyping, typingIn, TYPING_FIELD, TYPING_LINGER_MS } from './presence.js';

/**
 * A feature's state in a room (0082), as one person has it: their own entries,
 * which they change, everyone else's in the room, which they see; anchors that
 * move with everyone's typing.
 */
export interface RoomFeature {
  /** Whose: the person this host is. */
  readonly me: string;
  /** Whether this person's map was seeded from their file: only then is what is changed here written back. */
  seeded(): boolean;
  /** This person's entries. */
  entries(): { [key: string]: FeatureJson };
  /** Everyone else's in the room, by person. */
  others(): { [person: string]: { [key: string]: FeatureJson } };
  update(changes: { set?: { [key: string]: FeatureJson }; remove?: string[] }): void;
  observe(fn: () => void): () => void;
  /** An anchor at a place of the document, in its engine's positions. */
  anchorAt(pos: number, assoc?: -1 | 1): FeatureJson;
  positionOf(anchor: FeatureJson): number | null;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'unauthorized';

export interface Peer extends PresenceUser {
  clientId: number;
  self: boolean;
}

export interface RoomOptions {
  /** WebSocket URL of the host's relay, e.g. ws://localhost:4321/collab */
  url: string;
  room: string;
  /** Rooms are keyed by file; older generations of the same key are discarded from the cache. */
  cacheKey: string;
  token: string;
  user: PresenceUser;
  onStatus?(status: ConnectionStatus): void;
  onPeers?(peers: Peer[]): void;
  onMessage?(message: RoomMessage): void;
  onUnsynced?(count: number): void;
  /** Where the room is cached in this browser, for the person using it (0173); else localStorage and the room's own name. */
  storage?: RoomStorage;
  /**
   * Which of this client's changes to the document are this person's typing (an editor's edit, an undo), said in their
   * presence while they type (0436): the engine's binding's to tell (0627). None: nobody is told this person types.
   */
  typed?(tr: Y.Transaction): boolean;
}

/** Where rooms are cached: the index of each file's latest room, and the database a room is kept in (null: none, nothing cached). */
export interface RoomStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  database(room: string): string | null;
}

const defaultStorage: RoomStorage = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch { /* storage unavailable (a private window): the cache is only a convenience */ }
  },
  database: (room) => room,
};

export interface RoomConnection {
  /** Resolves once the host's content has arrived. */
  ready: Promise<void>;
  /** The room's Yjs document, for an engine's binding (0627): its document is the root type FRAGMENT. */
  readonly doc: Y.Doc;
  /** Who is in the room, and where (their cursors, as an engine's binding says them). */
  readonly awareness: Awareness;
  /**
   * Whether a client in the room is someone else: neither this connection nor another of this page's in the same room
   * (0178: a document open in two panes), whose presence is this person's own.
   */
  someoneElse(clientId: number): boolean;
  setUser(user: PresenceUser): void;
  /**
   * Try to connect again now, rather than after the wait between attempts (Try again, while offline; the page back to
   * the front). `stale`: a connection that says it is open is not believed either (0943: the page was away long enough
   * for it to have died without a word), and made anew; the room syncs again as it joins, so nothing typed is lost.
   */
  reconnect(o?: { stale?: boolean }): void;
  /**
   * Edits made here that the host has not acknowledged: the room as the host last
   * had all of this client's edits, and as it is here, each read by `read` (the
   * engine's binding's). Null when the host has them all.
   */
  unsent<D>(read: (ydoc: Y.Doc) => D): { base: D; ours: D } | null;
  /**
   * Edits an earlier room of this file held here that the host never had (0136: made offline, the
   * page then closed or loaded again after the host had let go of that room), as `unsent`. Null if none.
   * Once they are in this room, `settle`.
   */
  left<D>(read: (ydoc: Y.Doc) => D): Promise<{ base: D; ours: D } | null>;
  /** This room is the file's here from now on: the earlier room's cache goes. */
  settle(): void;
  /** Wait until the host has every edit made here (true), or `ms` pass (false). */
  settled(ms: number): Promise<boolean>;
  /** Change the room's Yjs document as one edit of this client's (the engine's binding's: a document carried in). */
  transact(change: (ydoc: Y.Doc) => void): void;
  /** A feature's state in the room (0082) for a person (this host's), its anchors made and read by the engine's binding. */
  feature(id: string, person: string, positions: Positions): RoomFeature;
  /** Be told when the room is seeded for a feature after it opened (one turned on meanwhile). Returns how to stop. */
  onSeeded(fn: () => void): () => void;
  /** Close, and forget this room's cache here (the room was replaced: nothing will open it again). */
  forget(): void;
  destroy(): void;
}

const CACHE_INDEX = 'kuraa:room-cache';

/** Where a cached room keeps the room as the host last had all of this client's edits, while it holds edits not yet sent (0136). */
const ACKED = 'acked';
/** How long after the host and a room agree what is kept of edits not yet sent is let go of: what was on its way has arrived. */
const ACKED_SETTLE_MS = 5000;

/** The cached room of an older generation of the same file, if this browser has one: not this room. */
function previousRoom(storage: RoomStorage, cacheKey: string, room: string): string | null {
  if (!storage.database(room)) return null;
  try {
    const previous = (JSON.parse(storage.get(CACHE_INDEX) ?? '{}') as Record<string, string>)[cacheKey];
    return previous && previous !== room ? previous : null;
  } catch {
    // Unreadable: the cache is only a convenience.
    return null;
  }
}

/** This room is the file's from now on: an older generation's cache goes (what it held that the host had not, taken first: `left`). */
function settleCache(storage: RoomStorage, cacheKey: string, room: string): void {
  if (!storage.database(room)) return;
  try {
    const index = JSON.parse(storage.get(CACHE_INDEX) ?? '{}') as Record<string, string>;
    const previous = index[cacheKey];
    const old = previous && previous !== room ? storage.database(previous) : null;
    if (old) indexedDB.deleteDatabase(old);
    index[cacheKey] = room;
    storage.set(CACHE_INDEX, JSON.stringify(index));
  } catch {
    // Storage may be unavailable (private windows); the cache is only a convenience.
  }
}

/** What is kept as `ACKED`, as its bytes (an ArrayBuffer, as the cache takes one); null for none. */
const bytesKept = (kept: unknown): Uint8Array | null => (kept instanceof ArrayBuffer ? new Uint8Array(kept) : kept instanceof Uint8Array ? kept : null);

/**
 * What a cached room of an older generation holds that the host never had (0136): edits made
 * offline, the page then closed or loaded again after the host had let go of that room. Null
 * if it holds none, or cannot be read.
 */
async function leftIn<D>(database: string, read: (ydoc: Y.Doc) => D): Promise<{ base: D; ours: D } | null> {
  const old = new Y.Doc();
  let cache: IndexeddbPersistence | null = null;
  try {
    cache = new IndexeddbPersistence(database, old);
    await cache.whenSynced;
    const bytes = bytesKept(await cache.get(ACKED));
    return bytes ? unsentSince(bytes, old, read) : null;
  } catch {
    return null;
  } finally {
    await cache?.destroy().catch(() => undefined);
    old.destroy();
  }
}

/** The longest wait between tries to reach a host on this device (0985). */
export const HERE_MOST_MS = 4000;

/** Whether a host's address is this device's own (loopback): an app's host, on a phone or a computer. */
export function hostOnThisDevice(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname.endsWith('.localhost');
  } catch {
    return false;
  }
}

/**
 * The rooms' clients made in this page (0178: a document open in two panes is in its room twice): each other's
 * presence is this person's own, so their cursors are not drawn as someone else's, and they are not other people.
 */
const pageClients = new Set<number>();

export function connectRoom(options: RoomOptions): RoomConnection {
  const ydoc = new Y.Doc();
  // An older generation's cache is kept until what it holds that the host never had is taken (left).
  const storage = options.storage ?? defaultStorage;
  const database = storage.database(options.room);
  const previous = previousRoom(storage, options.cacheKey, options.room);
  const previousDatabase = previous ? storage.database(previous) : null;
  if (!previous) settleCache(storage, options.cacheKey, options.room);
  let cache: IndexeddbPersistence | null = null;
  try {
    // None where nothing may be kept (a shared computer, 0173): the room only in memory.
    cache = database ? new IndexeddbPersistence(database, ydoc) : null;
  } catch {
    cache = null;
  }

  let resolveReady!: () => void;
  const ready = new Promise<void>((r) => (resolveReady = r));

  // Uncommitted edits cached from an earlier visit let the editor open before the host answers.
  cache?.once('synced', () => {
    if (hasDocument(ydoc)) resolveReady();
  });

  let unsynced = 0;
  const waiting = new Set<(arrived: boolean) => void>();
  // While edits made here are on their way, the room as the host has it without them is kept with the
  // cache (0136): they are known for what they are when the page is next opened, whatever became of the room.
  // One kept by an earlier page is gone on from: edits that page made are still not the host's.
  const acked = trackAcknowledged(ydoc, () => unsynced, cache ? {
    keep: (state) => void cache?.set(ACKED, state.slice().buffer as ArrayBuffer).catch(() => undefined),
    earlier: cache.whenSynced.then(() => cache!.get(ACKED)).then(bytesKept),
    cache: () => cache,
  } : {});
  let settle: ReturnType<typeof setTimeout> | undefined;
  const arrived = () => {
    clearTimeout(settle);
    acked.arrived();
    void cache?.del(ACKED).catch(() => undefined);
  };

  // The host records name and email for co-author credit; they travel with the connection.
  const params = new URLSearchParams({ name: options.user.name, email: options.user.email, color: options.user.color });
  const provider = new HocuspocusProvider({
    // A host on this device is tried again every few seconds at the most (0985), not every half minute as one across
    // a network: it is busy or starting again, and back in a moment.
    ...(hostOnThisDevice(options.url) ? { maxDelay: HERE_MOST_MS } : {}),
    url: `${options.url}${options.url.includes('?') ? '&' : '?'}${params}`,
    name: options.room,
    document: ydoc,
    token: options.token,
    onStatus: ({ status }) => {
      options.onStatus?.(status === WebSocketStatus.Connected ? 'connected' : status === WebSocketStatus.Connecting ? 'connecting' : 'disconnected');
    },
    onAuthenticationFailed: () => options.onStatus?.('unauthorized'),
    onSynced: ({ state }) => {
      if (state) resolveReady();
      // A page opened again in the same room sends what its cache held as it joins: arrived, a little after.
      clearTimeout(settle);
      if (state) settle = setTimeout(() => (unsynced ? undefined : arrived()), ACKED_SETTLE_MS);
    },
    onStateless: ({ payload }) => {
      try {
        options.onMessage?.(JSON.parse(payload) as RoomMessage);
      } catch {
        // Ignore malformed messages.
      }
    },
    onUnsyncedChanges: ({ number }) => {
      unsynced = number;
      if (!number) arrived();
      if (!number) for (const fn of [...waiting]) fn(true);
      options.onUnsynced?.(number);
    },
  });

  const awareness = provider.awareness!;
  pageClients.add(ydoc.clientID);
  const setUser = (user: PresenceUser) => awareness.setLocalStateField('user', user);
  setUser(options.user);
  const typed = options.typed;
  const stopTyping = typed ? trackTyping(ydoc, awareness, (tr) => typed(tr)) : () => {};
  // Not this page's own other editors of the room (0178): their cursors are this person's, not someone's.
  const someoneElse = (clientId: number) => clientId !== ydoc.clientID && !pageClients.has(clientId);

  const emitPeers = () => {
    const peers: Peer[] = [];
    awareness.getStates().forEach((state, clientId) => {
      const u = (state as { user?: PresenceUser }).user;
      // Its colour checked as it comes in (L5, 0613): each peer says its own.
      if (u) peers.push({ ...u, color: peerColour(u.color), clientId, self: clientId === ydoc.clientID || pageClients.has(clientId) });
    });
    options.onPeers?.(peers);
  };
  awareness.on('change', emitPeers);
  emitPeers();

  let destroyed = false;
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(settle);
    awareness.off('change', emitPeers);
    stopTyping();
    pageClients.delete(ydoc.clientID);
    acked.stop();
    for (const fn of [...waiting]) fn(false);
    provider.destroy();
    void cache?.destroy();
    ydoc.destroy();
  };

  return {
    ready,
    doc: ydoc,
    awareness,
    someoneElse,
    setUser,
    reconnect: (o) => {
      const socket = provider.configuration.websocketProvider;
      // Closed here as the provider closes one it hears nothing on (its checkConnection), the wait before trying again
      // taken back at once by connect.
      if (o?.stale && socket.status === WebSocketStatus.Connected) socket.onClose({ event: { code: 4408, reason: 'back' } as CloseEvent });
      void socket.connect();
    },
    unsent: (read) => acked.unsent(read),
    left: async (read) => (previousDatabase ? leftIn(previousDatabase, read) : null),
    settle: () => settleCache(storage, options.cacheKey, options.room),
    settled: (ms) => new Promise<boolean>((resolve) => {
      if (!unsynced) return resolve(true);
      const done = (arrived: boolean) => {
        clearTimeout(timer);
        waiting.delete(done);
        resolve(arrived);
      };
      const timer = setTimeout(() => done(false), ms);
      waiting.add(done);
    }),
    transact: (change) => ydoc.transact(() => change(ydoc)),
    feature: (id, person, positions) => ({
      me: person,
      seeded: () => seededIn(ydoc, id, person),
      entries: () => entriesIn(ydoc, id, person),
      others: () => Object.fromEntries(peopleIn(ydoc, id).filter((p) => p !== person).map((p) => [p, entriesIn(ydoc, id, p)])),
      update: (changes) => updateIn(ydoc, id, person, changes),
      observe: (fn) => observeFeature(ydoc, id, fn),
      anchorAt: (pos, assoc) => positions.anchorAt(ydoc, pos, assoc),
      positionOf: (anchor) => positions.positionOf(ydoc, anchor),
    }),
    onSeeded: (fn) => onSeeded(ydoc, fn),
    forget: () => {
      destroy();
      try {
        if (database) indexedDB.deleteDatabase(database);
      } catch {
        // Storage may be unavailable; nothing was kept then.
      }
    },
    destroy,
  };
}
