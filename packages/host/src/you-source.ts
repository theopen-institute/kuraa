// Your settings' store as one of its devices hands it on (0205, 0384), and as a server device is given it: a leaf
// (0792 R4), so the routes that check what a device sends (http.ts's) need not import the store's keeper
// (youStore.ts), which starts hosts.
import { isHexKey } from './peers/shapes.js';

/**
 * The store as one of its devices knows it, for another computer of yours to copy (copyFromDevice): given with the
 * holder's vouch for it (0454; person.ts, youOf).
 */
export interface YouSource {
  workspace: { id: string; secret: string; forkedFrom: string | null; genesis: string | null; branch: string; records: unknown[] };
  from: { key: string; name: string; tcp?: string };
  /**
   * The key what you share among your computers is sealed with (0206), as hex, where this computer has one: carried
   * only to your own computers, in the identity's line; never in what a server device is given.
   */
  seal?: string;
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 4096;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * The store as a server device is given it (0384), from what a computer of yours sends with its approval, or null where it is
 * not one: never the key what you share is sealed with (0206), nor the computer's address on its own loopback, which
 * on the server would be another program's. The server device reaches the computer by its key, as any device of yours does.
 */
export function forServerDevice(v: unknown): YouSource | null {
  if (!isRecord(v) || !isRecord(v.workspace) || !isRecord(v.from)) return null;
  const w = v.workspace;
  const f = v.from;
  if (!isText(w.id) || !/^[0-9a-f]{16,128}$/.test(w.id) || !isText(w.secret) || !isText(w.branch) || !Array.isArray(w.records) || w.records.length > 10_000) return null;
  if (!isText(f.key) || !isHexKey(f.key) || typeof f.name !== 'string' || f.name.length > 200) return null;
  const orNull = (x: unknown) => (isText(x) ? x : null);
  return {
    workspace: { id: w.id, secret: w.secret, forkedFrom: orNull(w.forkedFrom), genesis: orNull(w.genesis), branch: w.branch, records: w.records },
    from: { key: f.key, name: f.name },
  };
}
