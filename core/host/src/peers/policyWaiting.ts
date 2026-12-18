// Work held back for policy operations this device lacks (0071), bounded and shown (0899, R2): what waits, for which
// operations, since when, and from whom; and past a limit, the operations given up on, so the work is judged by the
// policy held here. The bookkeeping alone, apart from the fetching (bringing.ts), so it can be tried on its own.

/** How long work waits for an operation while some device is connected and asked, before it is judged without it. */
export const POLICY_WAIT_MS = 60 * 60_000;

/** One piece of work held back: a device's branch, or its space. */
export interface PolicyWait {
  /** The branch waited on, or `space`. */
  what: string;
  /** The device whose work it is (its key). */
  from: string;
  /** The operations it names that this device lacks. */
  ops: string[];
  /** Since when it has waited while some device was connected and asked; null, no device asked yet. */
  since: number | null;
}

/** What a wait came to this time: the first time said, and the operations given up on, if any. */
export interface WaitOutcome {
  first: boolean;
  gaveUp: string[];
}

export class PolicyWaiting {
  private readonly waits = new Map<string, PolicyWait>();
  /** Operations waited on past the limit: known from now on as held by no device, so work naming them is judged by the policy held (gate.ts, known). */
  readonly givenUp = new Set<string>();

  constructor(private readonly limitMs = POLICY_WAIT_MS) {}

  /**
   * Work waits for operations: noted under its key. `asked`: some device was connected and asked for them now; the
   * wait is counted only from the first such time, as nothing can come while no device is there to bring it. Past
   * the limit, the operations are given up on and the wait ends: the work is judged without them at the next try.
   */
  waiting(key: string, what: string, from: string, ops: string[], asked: boolean, now = Date.now()): WaitOutcome {
    const had = this.waits.get(key);
    const since = had?.since ?? (asked ? now : null);
    if (since !== null && asked && now - since >= this.limitMs) {
      for (const op of ops) this.givenUp.add(op);
      this.waits.delete(key);
      return { first: !had, gaveUp: ops };
    }
    this.waits.set(key, { what, from, ops, since });
    return { first: !had, gaveUp: [] };
  }

  /** The work came in, or no longer waits. */
  done(key: string): void {
    this.waits.delete(key);
  }

  has(key: string): boolean {
    return this.waits.has(key);
  }

  /** Every wait, as it stands. */
  list(): PolicyWait[] {
    return [...this.waits.values()];
  }

  /** The devices whose work waits, each once. */
  devices(): string[] {
    return [...new Set(this.list().map((w) => w.from))];
  }
}
