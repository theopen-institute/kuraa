// What a client's room holds that the host has not yet acknowledged. A room can
// be replaced under a client (another device's room taken in its place): the
// edits on their way to the old one are then carried to the new one, as a
// difference from the room as the host last had all of this client's edits.
// Read as documents by the room's engine's binding (`read`, 0627).
import * as Y from 'yjs';

export interface Acknowledged {
  /**
   * The room as the host last had all of this client's edits, and as it is here, each read by `read`, if it holds
   * edits of this client the host has not acknowledged; else null.
   */
  unsent<D>(read: (ydoc: Y.Doc) => D): { base: D; ours: D } | null;
  stop(): void;
}

/**
 * Follow a client's room: `unsynced` is how many of its updates the host has
 * not acknowledged (the provider's count). Just before an edit made here while
 * the host has everything, the room is kept as it is (one copy, until the host
 * has everything again), so what was made since is known.
 */
export function trackAcknowledged(ydoc: Y.Doc, unsynced: () => number, kept?: (acked: Uint8Array) => void): Acknowledged {
  let acked: Uint8Array | null = null;
  const before = (tr: Y.Transaction) => {
    if (tr.local && unsynced() === 0) {
      acked = Y.encodeStateAsUpdate(ydoc);
      // Kept where it outlives the page (0136), for edits the host never had when the page is next opened.
      kept?.(acked);
    }
  };
  ydoc.on('beforeTransaction', before);
  return {
    unsent(read) {
      if (!acked || unsynced() === 0) return null;
      return unsentSince(acked, ydoc, read);
    },
    stop: () => ydoc.off('beforeTransaction', before),
  };
}

/** A room as the host last had all of a client's edits (`acked`, as kept then), and as it is in `ydoc`, each read by `read`. */
export function unsentSince<D>(acked: Uint8Array, ydoc: Y.Doc, read: (ydoc: Y.Doc) => D): { base: D; ours: D } {
  const base = new Y.Doc();
  Y.applyUpdate(base, acked);
  try {
    return { base: read(base), ours: read(ydoc) };
  } finally {
    base.destroy();
  }
}
