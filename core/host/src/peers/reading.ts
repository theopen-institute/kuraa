// How this device last read the policy, and from which records (0.34.2): who was in, in what role, and which operations
// counted. Judging is pure, so the same records read differently can only be a change in how the rules are read, as an
// update brings: kept (`reread`) and said in Health, so that an update changing who is in is seen when it happens, not
// found later by people missing from a workspace (0.34.0 passed over App Testing's first admits, silently).
import { readIfThere } from '../base/files.js';
import { writePrivate } from '../base/keys.js';
import { hashing } from '../base/crypto.js';
import { WORKSPACE, type Policy } from './policy.js';
import { stateText } from './policyOps.js';
import { kuraaVersion } from './versions.js';
import { inState } from '../base/stateFolder.js';

/** What a reading is kept as: the records it was read from (Identity.policy's key), the release, and what it said. */
interface Kept {
  records: string;
  version: string | null;
  members: [string, string][];
  counted: string[];
  /**
   * What the rules came to (25 December): the policy's state in full (who is in which group, the permissions, the
   * spaces and their readers, sealing, who is out with what still counts of theirs), as one hash. None in a reading
   * kept by 0.36.4 or before.
   */
  state?: string;
}

/** The same records read differently: when, from which release to which (null: not a release), and what changed. */
export interface Reread {
  at: number;
  from: string | null;
  to: string | null;
  /** People in now who were not, out now who were in, and in a role other than they were: by their identities. */
  joined: string[];
  left: string[];
  roles: string[];
  /**
   * Operations counting now that did not, and no longer counting that did: said only where the rules come to
   * something else (the owner, 25 December: a workspace sealed three times had a repeat counting under 0.36.4 and not
   * under 0.37, and Health said a change counted differently where nothing was different).
   */
  counts: number;
  countsNoMore: number;
  /** Compared by what the rules come to (above). One kept before that, saying operations alone, is said no more. */
  v?: 2;
}

/** How long a reread is said in Health: long enough to be seen by an owner who opens it now and then. */
export const REREAD_SHOWN_MS = 14 * 24 * 60 * 60_000;

function keptOf(records: string, policy: Policy): Kept {
  const members = [...(policy.groups.get(WORKSPACE) ?? new Map<string, string>())].map(([who, role]) => [who, role] as [string, string]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  // The state as a genesis would carry it, but where it goes on from: the same whatever the log's beginning.
  const full = policy.state?.('');
  const state = full ? hashing('sha256').update(stateText({ ...full, after: undefined, at: undefined, who: undefined })).digest('hex') : undefined;
  return { records, version: kuraaVersion(), members, counted: [...policy.counted].sort(), ...(state ? { state } : {}) };
}

/**
 * What changed between two readings of the same records; null where nothing did. Which operations count is compared
 * only where the rules come to something else: by the state of both readings, or, against a reading kept by 0.36.4 or
 * before (which kept none), leaving out those that change nothing as the policy stands (`moot`: a workspace sealed
 * again).
 */
export function rereadOf(before: Kept, now: Kept, at: number, moot: (id: string) => boolean = () => false): Reread | null {
  const was = new Map(before.members);
  const is = new Map(now.members);
  const joined = [...is.keys()].filter((w) => !was.has(w));
  const left = [...was.keys()].filter((w) => !is.has(w));
  const roles = [...is].filter(([w, r]) => was.has(w) && was.get(w) !== r).map(([w]) => w);
  const counted = new Set(before.counted);
  const counting = new Set(now.counted);
  const same = before.state !== undefined && before.state === now.state;
  const counts = same ? 0 : now.counted.filter((id) => !counted.has(id) && !(before.state === undefined && moot(id))).length;
  const countsNoMore = same ? 0 : before.counted.filter((id) => !counting.has(id) && !(before.state === undefined && moot(id))).length;
  if (!joined.length && !left.length && !roles.length && !counts && !countsNoMore) return null;
  return { at, from: before.version, to: now.version, joined, left, roles, counts, countsNoMore, v: 2 };
}

/** The readings kept in a workspace's state (its `kuraa/` folder). */
export class Readings {
  constructor(private readonly stateDir: string) {}

  private get keptFile(): string {
    return inState(this.stateDir, 'policy-reading.json');
  }

  private get rereadFile(): string {
    return inState(this.stateDir, 'policy-reread.json');
  }

  /**
   * A reading made from `records` (Identity.policy's key): kept, and where the same records were read differently
   * last, that change kept too and returned. Errors are the caller's to log; the reading itself stands regardless.
   */
  async note(records: string, policy: Policy, at = Date.now(), kind: (id: string) => string | undefined = () => undefined): Promise<Reread | null> {
    const now = keptOf(records, policy);
    const before = await this.read<Kept>(this.keptFile);
    // Sealed again, in a workspace that is: nothing.
    const moot = (id: string) => (kind(id) === 'sealed' && policy.sealed) || (kind(id) === 'sealed-refs' && policy.sealedRefs);
    const reread = before?.records === records ? rereadOf(before, now, at, moot) : null;
    await writePrivate(this.keptFile, JSON.stringify(now));
    if (reread) await writePrivate(this.rereadFile, JSON.stringify(reread));
    return reread;
  }

  /** The last reread, while it is said (REREAD_SHOWN_MS). */
  async reread(at = Date.now()): Promise<Reread | null> {
    const r = await this.read<Reread>(this.rereadFile);
    if (!r || at - r.at >= REREAD_SHOWN_MS) return null;
    // One of before, of operations alone: not known to have changed anything (above).
    if (r.v !== 2 && !r.joined.length && !r.left.length && !r.roles.length) return null;
    return r;
  }

  private async read<T>(file: string): Promise<T | null> {
    try {
      return JSON.parse((await readIfThere(file)) ?? 'null') as T | null;
    } catch {
      return null;
    }
  }
}
