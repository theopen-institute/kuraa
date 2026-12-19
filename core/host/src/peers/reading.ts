// How this device last read the policy, and from which records (0.34.2): who was in, in what role, and which operations
// counted. Judging is pure, so the same records read differently can only be a change in how the rules are read, as an
// update brings: kept (`reread`) and said in Health, so that an update changing who is in is seen when it happens, not
// found later by people missing from a workspace (0.34.0 passed over App Testing's first admits, silently).
import { join } from 'node:path';
import { readIfThere } from '../base/files.js';
import { writePrivate } from '../base/keys.js';
import { WORKSPACE, type Policy } from './policy.js';
import { kuraaVersion } from './versions.js';

/** What a reading is kept as: the records it was read from (Identity.policy's key), the release, and what it said. */
interface Kept {
  records: string;
  version: string | null;
  members: [string, string][];
  counted: string[];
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
  /** Operations counting now that did not, and no longer counting that did. */
  counts: number;
  countsNoMore: number;
}

/** How long a reread is said in Health: long enough to be seen by an owner who opens it now and then. */
export const REREAD_SHOWN_MS = 14 * 24 * 60 * 60_000;

function keptOf(records: string, policy: Policy): Kept {
  const members = [...(policy.groups.get(WORKSPACE) ?? new Map<string, string>())].map(([who, role]) => [who, role] as [string, string]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { records, version: kuraaVersion(), members, counted: [...policy.counted].sort() };
}

/** What changed between two readings of the same records; null where nothing did. */
export function rereadOf(before: Kept, now: Kept, at: number): Reread | null {
  const was = new Map(before.members);
  const is = new Map(now.members);
  const joined = [...is.keys()].filter((w) => !was.has(w));
  const left = [...was.keys()].filter((w) => !is.has(w));
  const roles = [...is].filter(([w, r]) => was.has(w) && was.get(w) !== r).map(([w]) => w);
  const counted = new Set(before.counted);
  const counting = new Set(now.counted);
  const counts = now.counted.filter((id) => !counted.has(id)).length;
  const countsNoMore = before.counted.filter((id) => !counting.has(id)).length;
  if (!joined.length && !left.length && !roles.length && !counts && !countsNoMore) return null;
  return { at, from: before.version, to: now.version, joined, left, roles, counts, countsNoMore };
}

/** The readings kept in a workspace's state (its `kuraa/` folder). */
export class Readings {
  constructor(private readonly stateDir: string) {}

  private get keptFile(): string {
    return join(this.stateDir, 'policy-reading.json');
  }

  private get rereadFile(): string {
    return join(this.stateDir, 'policy-reread.json');
  }

  /**
   * A reading made from `records` (Identity.policy's key): kept, and where the same records were read differently
   * last, that change kept too and returned. Errors are the caller's to log; the reading itself stands regardless.
   */
  async note(records: string, policy: Policy, at = Date.now()): Promise<Reread | null> {
    const now = keptOf(records, policy);
    const before = await this.read<Kept>(this.keptFile);
    const reread = before?.records === records ? rereadOf(before, now, at) : null;
    await writePrivate(this.keptFile, JSON.stringify(now));
    if (reread) await writePrivate(this.rereadFile, JSON.stringify(reread));
    return reread;
  }

  /** The last reread, while it is said (REREAD_SHOWN_MS). */
  async reread(at = Date.now()): Promise<Reread | null> {
    const r = await this.read<Reread>(this.rereadFile);
    return r && at - r.at < REREAD_SHOWN_MS ? r : null;
  }

  private async read<T>(file: string): Promise<T | null> {
    try {
      return JSON.parse((await readIfThere(file)) ?? 'null') as T | null;
    } catch {
      return null;
    }
  }
}
