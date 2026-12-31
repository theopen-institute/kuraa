// What a client's room holds that the host has not yet acknowledged. A room can
// be replaced under a client (another device's room taken in its place): the
// edits on their way to the old one are then carried to the new one, as a
// difference from the room as the host has it without them.
// Read as documents by the room's engine's binding (`read`, 0627).
import * as Y from 'yjs';

export interface Acknowledged {
  /**
   * The room as the host has it without this client's edits it has not acknowledged, and as it is here, each read by
   * `read`, if there are such edits; else null.
   */
  unsent<D>(read: (ydoc: Y.Doc) => D): { base: D; ours: D } | null;
  /** The host has every edit made here. */
  arrived(): void;
  stop(): void;
}

export interface AcknowledgedOptions {
  /** Kept where it outlives the page (0136), for edits the host never had when the page is next opened. */
  keep?: (acked: Uint8Array) => void;
  /** What an earlier page kept so, its edits still not known to be the host's; none where it kept none. */
  earlier?: Promise<Uint8Array | null>;
  /** The origin of what is read into the room from this device's own cache: no word of the host's. */
  cache?: () => unknown;
}

/**
 * Follow a client's room: `unsynced` is how many of its updates the host has
 * not acknowledged (the provider's count). As an edit is made here while the
 * host has everything, the room as it was before is kept (one copy, until the
 * host has everything again), and what comes from the host meanwhile is added
 * to it (1137): the two differ by the edits made here alone, never by what
 * others typed.
 */
export function trackAcknowledged(ydoc: Y.Doc, unsynced: () => number, o: AcknowledgedOptions = {}): Acknowledged {
  let acked: Uint8Array | null = null;
  // Kept by an earlier page: this one's own edits come after those, and begin nothing anew.
  let ofEarlier = false;
  // What came from the host while what an earlier page kept is still being read.
  let since: Uint8Array[] | null = o.earlier ? [] : null;
  const befores = new WeakMap<Y.Transaction, Uint8Array>();
  const holds = (state: Uint8Array) => {
    acked = state;
    if (!since) o.keep?.(state);
  };
  const before = (tr: Y.Transaction) => {
    if (tr.local && !ofEarlier && (!acked || unsynced() === 0)) befores.set(tr, Y.encodeStateAsUpdate(ydoc));
  };
  // Told only of what changed something: the editor's binding makes a transaction of every click, with nothing in it.
  const updated = (update: Uint8Array, origin: unknown, _doc: Y.Doc, tr: Y.Transaction) => {
    if (tr.local) {
      const was = befores.get(tr);
      if (was) holds(was);
    } else if (origin !== o.cache?.() || origin === undefined) {
      since?.push(update);
      if (acked) holds(Y.mergeUpdates([acked, update]));
    }
  };
  ydoc.on('beforeTransaction', before);
  ydoc.on('update', updated);
  void o.earlier?.then((was) => {
    // Null where the host had everything meanwhile (arrived), or the room is closed.
    const came = since;
    since = null;
    if (!came) return;
    if (was) {
      ofEarlier = true;
      holds(Y.mergeUpdates([was, ...came]));
    } else if (acked) o.keep?.(acked);
  }, () => {
    since = null;
  });
  return {
    unsent(read) {
      if (!acked || unsynced() === 0) return null;
      return unsentSince(acked, ydoc, read);
    },
    arrived() {
      acked = since = null;
      ofEarlier = false;
    },
    stop: () => {
      since = null;
      ydoc.off('beforeTransaction', before);
      ydoc.off('update', updated);
    },
  };
}

/** A room as the host has it without a client's edits not sent (`acked`, as kept), and as it is in `ydoc`, each read by `read`. */
export function unsentSince<D>(acked: Uint8Array, ydoc: Y.Doc, read: (ydoc: Y.Doc) => D): { base: D; ours: D } {
  const base = new Y.Doc();
  Y.applyUpdate(base, acked);
  try {
    return { base: read(base), ours: read(ydoc) };
  } finally {
    base.destroy();
  }
}
