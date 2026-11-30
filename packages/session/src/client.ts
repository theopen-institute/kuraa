// Client side of the session layer: connect to a room on a host's relay and
// bind it to a ProseMirror editor. The client never seeds a room; it waits for
// the host's content before the editor is created.
import { HocuspocusProvider, WebSocketStatus } from '@hocuspocus/provider';
import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import { redo, undo, yCursorPlugin, ySyncPlugin, ySyncPluginKey, yUndoPlugin, yXmlFragmentToProseMirrorRootNode } from 'y-prosemirror';
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { Command, Plugin, Transaction } from 'prosemirror-state';
import { FRAGMENT, type FeatureJson, type PresenceUser, type RoomMessage } from './model.js';
import { applyDocument, trackAcknowledged, unsentSince } from './acked.js';
import { anchorIn, entriesIn, observeFeature, onSeeded, peopleIn, positionIn, seededIn, updateIn } from './features.js';


/**
 * Another person's cursor, as y-prosemirror draws it but with no text of its own
 * and not editable. y-prosemirror's has invisible characters, and a click past
 * the end of a line put the caret among them, inside the cursor, where what was
 * typed never reached the document.
 */
function cursorBuilder(user: { name?: string; color?: string }): HTMLElement {
  const cursor = document.createElement('span');
  cursor.className = 'ProseMirror-yjs-cursor';
  cursor.contentEditable = 'false';
  cursor.style.borderColor = user.color ?? '#888';
  const label = document.createElement('div');
  label.style.backgroundColor = user.color ?? '#888';
  label.textContent = user.name ?? '';
  cursor.append(label);
  return cursor;
}

export type { PresenceUser, RoomMessage, ChunkOutput, ChunkRef, RunRecord, RunState, RunStep, RunBasis, MadeFrom, RunSessionInfo, RunSessionState, FeatureJson } from './model.js';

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
  plugins(): Plugin[];
  undo: Command;
  redo: Command;
  setUser(user: PresenceUser): void;
  /** The room content as ProseMirror, e.g. for a source view. */
  snapshot(schema: Schema): PMNode;
  /**
   * Whether a transaction came from the room (another client, the host) or from
   * undo/redo, rather than from this user's own editing. Plugins that tidy the
   * document after an edit should act only on this user's edits, so that two
   * clients never make the same structural change at once.
   */
  isRemote(tr: Transaction): boolean;
  /** Try to connect again now, rather than after the wait between attempts (Try again, while offline). */
  reconnect(): void;
  /**
   * Edits made here that the host has not acknowledged: the room as the host last
   * had all of this client's edits, and as it is here. Null when the host has them all.
   */
  unsent(schema: Schema): { base: PMNode; ours: PMNode } | null;
  /**
   * Edits an earlier room of this file held here that the host never had (0136: made offline, the
   * page then closed or loaded again after the host had let go of that room), as `unsent`. Null if none.
   * Once they are in this room, `settle`.
   */
  left(schema: Schema): Promise<{ base: PMNode; ours: PMNode } | null>;
  /** This room is the file's here from now on: the earlier room's cache goes. */
  settle(): void;
  /** Wait until the host has every edit made here (true), or `ms` pass (false). */
  settled(ms: number): Promise<boolean>;
  /** Make a document the room's, as a minimal difference: an edit of this client's (before the editor is made). */
  apply(doc: PMNode): void;
  /** A feature's state in the room (0082) for a person (this host's), for a document of this schema. */
  feature(id: string, schema: Schema, person: string): RoomFeature;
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

/**
 * What a cached room of an older generation holds that the host never had (0136): edits made
 * offline, the page then closed or loaded again after the host had let go of that room. Null
 * if it holds none, or cannot be read.
 */
async function leftIn(database: string, schema: Schema): Promise<{ base: PMNode; ours: PMNode } | null> {
  const old = new Y.Doc();
  let cache: IndexeddbPersistence | null = null;
  try {
    cache = new IndexeddbPersistence(database, old);
    await cache.whenSynced;
    const acked = (await cache.get(ACKED)) as unknown;
    // Kept as its bytes (an ArrayBuffer, as the cache takes one).
    const bytes = acked instanceof ArrayBuffer ? new Uint8Array(acked) : acked instanceof Uint8Array ? acked : null;
    return bytes ? unsentSince(bytes, old, schema) : null;
  } catch {
    return null;
  } finally {
    await cache?.destroy().catch(() => undefined);
    old.destroy();
  }
}

/**
 * The rooms' clients made in this page (0178: a document open in two panes is in its room twice): each other's
 * presence is this person's own, so their cursors are not drawn as someone else's, and they are not other people.
 */
const pageClients = new Set<number>();

export function connectRoom(options: RoomOptions): RoomConnection {
  const ydoc = new Y.Doc();
  const fragment = ydoc.getXmlFragment(FRAGMENT);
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
    if (fragment.length > 0) resolveReady();
  });

  let unsynced = 0;
  const waiting = new Set<(arrived: boolean) => void>();
  // While edits made here are on their way, the room as the host last had them all is kept with the
  // cache (0136): they are known for what they are when the page is next opened, whatever became of the room.
  // One kept by an earlier page stays as it is: edits that page made are still not the host's.
  let held = false;
  cache?.once('synced', () => void cache?.get(ACKED).then((was) => (held ||= was !== undefined), () => undefined));
  const acked = trackAcknowledged(ydoc, () => unsynced, (state) => {
    if (held) return;
    held = true;
    void cache?.set(ACKED, state.slice().buffer as ArrayBuffer).catch(() => undefined);
  });
  let settle: ReturnType<typeof setTimeout> | undefined;
  const arrived = () => {
    clearTimeout(settle);
    held = false;
    void cache?.del(ACKED).catch(() => undefined);
  };

  // The host records name and email for co-author credit; they travel with the connection.
  const params = new URLSearchParams({ name: options.user.name, email: options.user.email, color: options.user.color });
  const provider = new HocuspocusProvider({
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

  const emitPeers = () => {
    const peers: Peer[] = [];
    awareness.getStates().forEach((state, clientId) => {
      const u = (state as { user?: PresenceUser }).user;
      if (u) peers.push({ ...u, clientId, self: clientId === ydoc.clientID || pageClients.has(clientId) });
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
    pageClients.delete(ydoc.clientID);
    acked.stop();
    for (const fn of [...waiting]) fn(false);
    provider.destroy();
    void cache?.destroy();
    ydoc.destroy();
  };

  return {
    ready,
    plugins: () => [
      ySyncPlugin(fragment),
      // Not this page's own other editors of the room (0178): their cursors are this person's, not someone's.
      yCursorPlugin(awareness, { cursorBuilder, awarenessStateFilter: (own, other) => own !== other && !pageClients.has(other) }),
      yUndoPlugin(),
    ],
    undo: (state, dispatch) => (dispatch ? undo(state) : true),
    isRemote: (tr) => (tr.getMeta(ySyncPluginKey) as { isChangeOrigin?: boolean } | undefined)?.isChangeOrigin === true,
    redo: (state, dispatch) => (dispatch ? redo(state) : true),
    setUser,
    reconnect: () => void provider.configuration.websocketProvider.connect(),
    snapshot: (schema) => yXmlFragmentToProseMirrorRootNode(fragment, schema),
    unsent: (schema) => acked.unsent(schema),
    left: async (schema) => (previousDatabase ? leftIn(previousDatabase, schema) : null),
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
    apply: (doc) => applyDocument(ydoc, doc),
    feature: (id, schema, person) => ({
      me: person,
      seeded: () => seededIn(ydoc, id, person),
      entries: () => entriesIn(ydoc, id, person),
      others: () => Object.fromEntries(peopleIn(ydoc, id).filter((p) => p !== person).map((p) => [p, entriesIn(ydoc, id, p)])),
      update: (changes) => updateIn(ydoc, id, person, changes),
      observe: (fn) => observeFeature(ydoc, id, fn),
      anchorAt: (pos, assoc) => anchorIn(ydoc, schema, pos, assoc),
      positionOf: (anchor) => positionIn(ydoc, schema, anchor),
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
