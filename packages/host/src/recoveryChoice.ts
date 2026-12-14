// Which of a person's signing keys a recovery keeps as theirs (0702, H3; 0708). Whoever had the identity's key may have
// vouched for keys of their own, so a recovery keeps only the keys it is told to, never every key the workspaces know:
// by default those that count now and were vouched for by one of the identity's keys this device knew as the person's,
// or that the log had when the recovery key was made (0761). The same choice for the preview the page shows, the recovery itself, and signing in
// again with a recovery key, where no page asks.
import type { KeyEvent } from './peers/kel.js';
import type { PersonScope } from './person-scope.js';
import type { Person } from './peers/person.js';

/** A recovery's choice of keys: whose the recovery key is, the keys offered, and those kept unless told otherwise. */
export interface RecoveryChoice {
  id: string;
  name: string;
  /** Every key offered: those that count now, and those any of the identity's keys along its log vouched for; none revoked. */
  keys: string[];
  /** Those kept where nothing else is asked: counting now, vouched for by an identity key known here to be the person's. */
  suggested: string[];
  /** For each key offered that was vouched for, the identity key that did and when (the first such vouch). */
  vouched: { key: string; by: string; at: number }[];
  /** Keys revoked by the identity's key the recovery replaces, which it may take back (`undo`), with their devices' names. */
  revoked: { key: string; names: string[] }[];
}

/**
 * The keys to offer and suggest (pure): `counting`, the keys the workspaces count as the person's now; `vouches`, the
 * vouches by the identity's keys along its log; `trusted`, the identity keys known to be the person's; `revoked`, keys
 * revoked, which are offered only to take back.
 */
export function chooseKeys(o: { counting: readonly string[]; vouches: readonly { key: string; by: string }[]; trusted: ReadonlySet<string>; revoked: readonly string[] }): { keys: string[]; suggested: string[] } {
  const revoked = new Set(o.revoked);
  const counting = new Set(o.counting);
  const keys = [...new Set([...o.counting, ...o.vouches.map((v) => v.key)])].filter((k) => !revoked.has(k));
  const suggested = keys.filter((k) => counting.has(k) && o.vouches.some((v) => v.key === k && o.trusted.has(v.by)));
  return { keys, suggested };
}

/** The keys a recovery keeps: those asked for (`keep`) among those offered; nothing asked, those suggested. Never one not offered. */
export function keysToKeep(c: Pick<RecoveryChoice, 'keys' | 'suggested'>, keep?: readonly string[]): string[] {
  if (!keep) return [...c.suggested];
  const offered = new Set(c.keys);
  return [...new Set(keep)].filter((k) => offered.has(k));
}

/** What working out a recovery's choice reads: the line, the person's keys here, and what the workspaces know. */
export interface RecoveryChoiceFrom {
  scope: Pick<PersonScope, 'identityLog' | 'knownKeys' | 'keysSeen' | 'vouchesOf'>;
  readRecoveryLine(line: string): { id: string; name: string };
  recoveryJudged(line: string, heard: readonly KeyEvent[]): Promise<{ state: { events: KeyEvent[] }; made: string[] }>;
  readPerson(): Promise<Person | null>;
}

/** The choice a recovery with `line` offers (RecoveryChoice), from the log gathered and what the workspaces know (0702, principle 4). */
export async function recoveryChoice(from: RecoveryChoiceFrom, line: string): Promise<RecoveryChoice & { heard: KeyEvent[] }> {
  const who = from.readRecoveryLine(line);
  const heard = await from.scope.identityLog(who.id);
  // Refused here where the log gathered shows the recovery key used already (0702, H2).
  const judged = await from.recoveryJudged(line, heard);
  const chain = new Set(judged.state.events.map((e) => e.key));
  const p = await from.readPerson();
  const here = p && p.id === who.id ? p : null;
  // Keys revoked by the identity's key the recovery replaces (0454; 0453, H1), to take back, as whoever had that key may
  // have revoked them. Where the identity is not here, its key now is not known here: every revocation.
  const current = here ? here.publicKey.toString('hex') : null;
  const revoked = ((await from.scope.keysSeen(who.id)).revoked ?? []).filter((r) => !current || r.by === current).map((r) => ({ key: r.key, names: r.names }));
  const counting = await from.scope.knownKeys(who.id);
  const vouches = (await from.scope.vouchesOf(who.id)).filter((v) => chain.has(v.by)).sort((a, b) => a.at - b.at);
  // The person's for sure: the identity's keys as this device followed them, and those up to the event that committed to
  // the recovery key (0761: the log names that point, fixed when the key was made).
  const trusted = new Set([...judged.made, ...(here?.events.map((e) => e.key) ?? [])]);
  const { keys, suggested } = chooseKeys({ counting, vouches, trusted, revoked: revoked.map((r) => r.key) });
  const vouched = keys.flatMap((k) => {
    const v = vouches.find((x) => x.key === k);
    return v ? [{ key: k, by: v.by, at: v.at }] : [];
  });
  return { id: who.id, name: who.name, keys, suggested, vouched, revoked, heard };
}
