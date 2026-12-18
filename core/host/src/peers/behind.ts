// Since when each device connected has lacked this device's latest work (0112: a server's; 0551: any device's; 0896).
//
// A device that lacks it is said behind since it was first seen to; one that holds it all is not behind. One behind that
// is seen to have taken more in (how far it has got, its `mark`, changed) lacks only what came after: it is behind
// since the oldest of this device's heads it still lacks was first seen here, never sooner than before. Kept from when
// it first lacked any, a server that took in all but the newest each time, as one does while someone types, was said
// behind since then, an hour on end, and was no longer relied on (Bringing.syncsThroughServer); while one that takes
// in an old change at a time, its newest withheld, is still behind since that newest came.

/** One of this device's heads: its branch and commit. */
export interface Head {
  branch: string;
  commit: string;
}

/** How many of this device's heads are kept, the oldest let go of first. */
const HEADS_KEPT = 32;

export class Behind {
  /** Since when each device behind has been, by its key (ms since 1970). */
  readonly since = new Map<string, number>();
  /** How far each device behind had got, last it was looked at. */
  private readonly marks = new Map<string, string>();
  /** This device's heads as it has had them, the oldest first, each with when it was first seen here. */
  private readonly heads: (Head & { at: number })[] = [];

  constructor(private readonly now: () => number = Date.now) {}

  /** This device's head now: kept, if it is a new one. */
  noteHead(head: Head): void {
    const newest = this.heads.at(-1);
    if (newest?.branch === head.branch && newest.commit === head.commit) return;
    this.heads.push({ ...head, at: this.now() });
    if (this.heads.length > HEADS_KEPT) this.heads.shift();
  }

  /** A device no longer behind, or no longer known to be: whether it had been. */
  forget(key: string): boolean {
    this.marks.delete(key);
    return this.since.delete(key);
  }

  /**
   * A device seen: whether it `holds` this device's latest work, how far it has got (`mark`), and whether it holds any
   * one head (`holdsOne`, asked only when it has got further while still behind). Whether its time changed.
   */
  async seen(key: string, holds: boolean, mark: string, branch: string | undefined, holdsOne: (head: Head) => Promise<boolean>): Promise<boolean> {
    if (holds) return this.forget(key);
    const before = this.since.get(key);
    if (before === undefined) {
      this.since.set(key, this.now());
      this.marks.set(key, mark);
      return true;
    }
    if (this.marks.get(key) === mark) return false;
    this.marks.set(key, mark);
    const lacks = await this.lacksSince(holdsOne, branch);
    if (lacks === null || lacks <= before) return false;
    this.since.set(key, lacks);
    return true;
  }

  /** When the oldest of this device's heads on `branch` that a device lacks was first seen here; null: none known. */
  private async lacksSince(holdsOne: (head: Head) => Promise<boolean>, branch: string | undefined): Promise<number | null> {
    for (const h of this.heads) {
      if (h.branch !== branch) continue;
      if (!(await holdsOne(h))) return h.at;
    }
    return null;
  }
}
