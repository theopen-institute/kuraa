// Your settings' store as one of its devices hands it on (0205, 0384), and as a server device is given it: a leaf
// (0792 R4), so the routes that check what a device sends (http.ts's) need not import the store's keeper
// (youStore.ts), which starts hosts.
import { isHexKey, portableOf, type YouSource } from './peers/index.js';

/**
 * The store as a server device is given it (0384), from what a computer of yours sends with its approval, or null where it is
 * not one: never the key what you share is sealed with (0206), nor the computer's address on its own loopback, which
 * on the server would be another program's. The server device reaches the computer by its key, as any device of yours does.
 */
export function forServerDevice(v: unknown): YouSource | null {
  const { workspace, from } = (v ?? {}) as { workspace?: unknown; from?: { key?: unknown; name?: unknown } | null };
  const w = portableOf(workspace);
  if (!w || !/^[0-9a-f]{16,128}$/.test(w.id) || w.records.length > 10_000) return null;
  if (!isHexKey(from?.key) || typeof from.name !== 'string' || from.name.length > 200) return null;
  return { workspace: w, from: { key: from.key, name: from.name } };
}
