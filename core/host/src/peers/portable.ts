// A workspace as one of its devices hands it to another to be copied (0170, 0205, 0376): one shape, whoever hands it on
// (a hub to a server device, your settings' list, a pairing line, a server at the meeting point), read in one place
// and made in one (1072). It was declared nine times, and read by four checks that had begun to differ.
import { isHexKey } from './shapes.js';
import type { Identity } from './identity.js';
import type { RecordKind } from './records.js';

/** What a copy of a workspace is made by. */
export interface PortableWorkspace {
  id: string;
  secret: string;
  /** The first workspace of its line, where it is a fork (1069: origin.ts). */
  forkedFrom: string | null;
  /** The genesis it is under. */
  genesis: string | null;
  branch: string;
  /** Each signed in itself, every member's to hold. */
  records: unknown[];
}

/** A device a copy may come from, and where it takes TCP connections (`host:port`), if it does. */
export interface CopySource { key: string; name: string; tcp?: string }

/**
 * Your settings' store as one of its devices hands it on (0205, 0384), with a holder's vouch for the one it is given to
 * (0454). `seal`: the key what you share among your computers is sealed with (0206), as hex, where this computer has
 * one: carried only to your own computers, in the identity's line; never in what a server device is given.
 */
export interface YouSource { workspace: PortableWorkspace; from: CopySource; seal?: string }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 4096;

/** A workspace as handed on, checked to be of its shape; null where it is not. */
export function portableOf(v: unknown): PortableWorkspace | null {
  if (!isObject(v)) return null;
  const { id, secret, branch, records } = v;
  const [forkedFrom, genesis] = [v.forkedFrom ?? null, v.genesis ?? null];
  if (!isText(id) || !isText(secret) || !isText(branch) || !Array.isArray(records)) return null;
  if ((forkedFrom !== null && !isText(forkedFrom)) || (genesis !== null && !isText(genesis))) return null;
  return { id, secret, forkedFrom, genesis, branch, records };
}

/** Your settings' store as handed on, checked to be of its shape; null where it is not. */
export function youOf(v: unknown): YouSource | null {
  if (!isObject(v) || !isObject(v.from)) return null;
  const workspace = portableOf(v.workspace);
  const { key, name, tcp } = v.from;
  if (!workspace || !isText(key) || typeof name !== 'string') return null;
  return { workspace, from: { key, name, ...(isText(tcp) ? { tcp } : {}) }, ...(isHexKey(v.seal) ? { seal: v.seal } : {}) };
}

/** The records that carry keys: whom to seal to, and what was sealed to each device. */
const KEY_RECORDS: ReadonlySet<unknown> = new Set<RecordKind>(['xwing', 'backup-xwing', 'person-key', 'person-key-for', 'secret-for']);

/**
 * A workspace as your settings' list keeps it (1088): without its key records, more than half of what it was. A copy has
 * them from whichever device or server of the workspace it meets, and its own computer says its own again. Those of who
 * is in it, and by whose leave, stay: a personal backup holds none (0445), so a copy from one alone has them from here.
 * And the X-Wing keys named for the devices of a sign-out that carries the workspace's secret (the one signed out, the
 * one that passed it on): by them it is told whether that secret counts (workspaceSecret.ts, revocationCarries), and a
 * copy without them would go back to the secret of before, by which none of the others is found.
 */
export function withoutKeyRecords(w: PortableWorkspace): PortableWorkspace {
  const records = w.records.filter(isObject);
  const passing = new Set<unknown>();
  const told = new Set<unknown>();
  for (const r of records) {
    if (r.kind !== 'revoke-key' || !r.secret) continue;
    passing.add(r.by);
    told.add(r.subject);
  }
  for (const r of records) if (r.kind === 'signs' && passing.has(r.by)) told.add(r.subject);
  return { ...w, records: w.records.filter((r) => !isObject(r) || !KEY_RECORDS.has(r.kind) || (r.kind === 'xwing' && told.has(r.subject))) };
}

/** The workspace `identity` is of, to hand on; null where it is in none, or has not its secret yet. */
export async function portableFrom(identity: Pick<Identity, 'workspace' | 'pin' | 'records'>, branch: string): Promise<PortableWorkspace | null> {
  const ws = await identity.workspace();
  if (!ws?.secret) return null;
  return { id: ws.id, secret: ws.secret, forkedFrom: ws.forkedFrom, genesis: await identity.pin(), branch, records: await identity.records() };
}
