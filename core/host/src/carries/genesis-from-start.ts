// TRANSITION(0915, until 0.36): the pin moved from a workspace's old genesis to the fresh start its devices followed, which is its genesis now.
//
// Until 0915 a workspace began with a genesis naming its owner and, after it, a fresh start (0712) saying its whole
// policy, which every device followed by a rule of its own copy (0746: the owner's, by the genesis's word, going on
// from that genesis, lifting no drop), keeping only the genesis. Since 0915 the genesis carries its state, the pin is
// the genesis, and a start from before is read as the genesis it is (policyOps.ts, readEntry). So a device still
// pinned to a genesis of the old form, with a start from it on record, moves its pin to the start it followed, once, by
// the rule it followed it by: the rule lives here alone, and goes with the carry. A start no device follows leaves the
// pin where it is: the old genesis is read as one whose state is its owner alone.
import { opCounts } from '../peers/cuts.js';
import { identitiesOf, personOfKey, whoOf } from '../peers/who.js';
import { WORKSPACE } from '../peers/policy.js';
import type { SignedEntry } from '../peers/policyOps.js';
import { signedEntry, type MemberRecord } from '../peers/records.js';
import { carry, type WorkspaceContext } from './carry.js';

/** The operations an entry has in its past, by their parents (itself not among them). */
function pastOf(entries: readonly SignedEntry[], id: string): Set<string> {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out = new Set<string>();
  const waiting = [...(byId.get(id)?.parents ?? [])];
  while (waiting.length) {
    const next = waiting.pop()!;
    if (out.has(next)) continue;
    out.add(next);
    waiting.push(...(byId.get(next)?.parents ?? []));
  }
  return out;
}

/** The operations that have an entry in their past (itself not among them). */
function futureOf(entries: readonly SignedEntry[], id: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const e of entries) for (const p of e.parents) children.set(p, [...(children.get(p) ?? []), e.id]);
  const out = new Set<string>();
  const waiting = [...(children.get(id) ?? [])];
  while (waiting.length) {
    const next = waiting.pop()!;
    if (out.has(next)) continue;
    out.add(next);
    waiting.push(...(children.get(next) ?? []));
  }
  return out;
}

/** The keys a workspace's owner dropped, as its operations say without judging them (0712, step 5): by a key of theirs, or by the key itself. */
function droppedByOwner(entries: readonly SignedEntry[], owner: string, personOf: (e: SignedEntry) => string | null): Set<string> {
  const out = new Set<string>();
  for (const e of entries) if (e.op.t === 'drop' && !!owner && (e.signer === e.op.key || personOf(e) === owner)) out.add(e.op.key);
  return out;
}

/**
 * Why a device did not follow a fresh start, or null where it did (0712, step 5; 0746): it goes on from the genesis
 * the device is pinned to; its signer is the person that genesis names as owner, who signs as its owner and keeps the
 * place in it; no `owner` operation is before it; its signing key is dropped neither by them nor by itself; and every
 * key they dropped before it is still out in it.
 */
function whyNotFollow(entries: readonly SignedEntry[], e: SignedEntry, signer: string | null, pin: string, personOf: (e: SignedEntry) => string | null): string | null {
  if (e.op.t !== 'start') return 'not a fresh start';
  const genesis = entries.find((x) => x.id === pin);
  if (!genesis || genesis.op.t !== 'genesis' || !('admins' in genesis.op) || e.op.from !== pin) return 'it goes on from another history of this workspace';
  const owner = genesis.op.admins[0] ?? '';
  if (!owner || signer !== owner) return 'it is not signed by the owner its genesis names';
  const st = e.op.state;
  if (st.owner !== owner || st.groups.find(([g]) => g === WORKSPACE)?.[1].find(([w]) => w === owner)?.[1] !== 'admin') return 'it names another owner';
  const after = futureOf(entries, e.id);
  if (entries.some((x) => x.op.t === 'owner' && !after.has(x.id))) return 'the owner may have changed before it, which only the old rules could tell';
  const dropped = droppedByOwner(entries.filter((x) => !after.has(x.id) && x.id !== e.id), owner, personOf);
  if (dropped.has(e.signer)) return 'it is signed by a key its owner dropped';
  const out = new Set(st.dropped.map(([k]) => k));
  const past = pastOf(entries, e.id);
  for (const x of entries) if (x.op.t === 'drop' && past.has(x.id) && dropped.has(x.op.key) && !out.has(x.op.key)) return 'it lets a dropped key back in';
  return null;
}

/**
 * The fresh start from `genesis` every device followed, as `records` say (0746): of those that are one to follow, the
 * least ID; null where none is. Its signer's person as the start was made: a key revoked since still signed it as theirs
 * where its revokers had seen it (0708). `why` hears each start not followed.
 */
export function followedStart(records: MemberRecord[], workspace: string, genesis: string, why?: (start: string, reason: string) => void): string | null {
  const ops = records.filter((r) => r.kind === 'policy' && r.workspace === workspace);
  const starts = ops.filter((r) => r.op?.t === 'start' && r.op.from === genesis).sort((a, b) => (a.subject < b.subject ? -1 : 1));
  if (!starts.length) return null;
  const entries = ops.map(signedEntry);
  const ids = identitiesOf(records);
  const stated = whoOf(records, ids);
  const vouched = whoOf(records, ids, false);
  for (const r of starts) {
    const e = signedEntry(r);
    const cut = stated.personOf.has(e.signer) ? undefined : stated.cut.get(e.signer);
    const signer = stated.personOf.get(e.signer)?.key ?? (cut && opCounts(cut, e.id, (h) => pastOf(entries, h)) ? cut.person : null);
    const reason = whyNotFollow(entries, e, signer, genesis, (x) => personOfKey(vouched, x.signer));
    if (reason === null) return r.subject;
    why?.(r.subject, reason);
  }
  return null;
}

/**
 * The fresh start a device still pinned to a genesis of the old form followed from it, as its records say; null where
 * there is none to move to: the pin a genesis of today's form (carried, or made since 0915), or no start from it
 * followed (said in the log, with why each start is not: the old genesis is read as its owner alone).
 */
async function startToPin(id: { workspace(): Promise<{ id: string } | null>; pin(): Promise<string | null>; records(): Promise<MemberRecord[]> }, log: (m: string) => void): Promise<string | null> {
  const ws = await id.workspace();
  const pin = await id.pin();
  if (!ws || !pin) return null;
  const records = await id.records();
  const at = records.find((r) => r.kind === 'policy' && r.workspace === ws.id && r.subject === pin);
  if (!at || at.op?.t !== 'genesis' || !('admins' in at.op)) return null;
  if (!records.some((r) => r.kind === 'policy' && r.workspace === ws.id && r.op?.t === 'start' && r.op.from === pin)) return null;
  const start = followedStart(records, ws.id, pin, (s, why) => log(`a fresh start of this workspace's policy not followed (${s.slice(0, 8)}): ${why}`));
  if (!start) log('no fresh start of this workspace is one to follow: read from its genesis, its owner its one admin');
  return start;
}

/**
 * The pin moved, where a place (a workspace, or your settings' store: settings-genesis-from-start.ts) is still pinned
 * to a genesis of the old form with a start from it followed: what both carries do.
 */
export const pinToStart = {
  needed: async ({ host, log }: Pick<WorkspaceContext, 'host' | 'log'>) => !!host.peers && !!(await startToPin(host.peers.node.identity, log)),
  carry: async ({ host, log }: Pick<WorkspaceContext, 'host' | 'log'>) => {
    if (!host.peers) return;
    const id = host.peers.node.identity;
    const start = await startToPin(id, () => undefined);
    if (!start) return;
    await id.setPin(start);
    log(`pinned to the fresh start its devices followed (${start.slice(0, 8)}), its genesis now`);
    // Where the policy begins moved: the members and topics as it has them now.
    await host.peers.node.membersChanged().catch(() => undefined);
  },
};

export default carry({
  id: 'genesis-from-start',
  record: '0915',
  version: '0.34.0',
  until: '0.36',
  scope: 'workspace',
  what: 'pinned to the fresh start its devices followed, which is its genesis now, not the old genesis before it',
  ...pinToStart,
});
