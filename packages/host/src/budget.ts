// What this device saves (0389, step 3): the facts its app tells its host (the platform's `device`, as the page has
// it), and its person's choices, kept by its hub, made one budget, as the page makes its own (budgetOf). One for the
// hub, given to each of its workspaces' hosts; a host on its own (a server, a test) has one of its own, with nothing
// told it: spending, unless its choices say otherwise.
//
// What saving does is the core's (the owner's lists, 0389): here are its paces, read where each thing is paced.
import { budgetOf, sameBudget, DEFAULT_SAVE_CHOICES, type Budget, type SaveChoices } from '@kuraa-writer/feature-kit';
import { deviceFacts, type DeviceFacts } from '@kuraa-writer/feature-kit/platform';

export class DeviceBudget {
  private told: DeviceFacts = {};
  private choices: SaveChoices = DEFAULT_SAVE_CHOICES;
  private now: Budget = budgetOf({});
  private readonly listeners = new Set<(b: Budget) => void>();

  /** The budget now. */
  budget(): Budget {
    return this.now;
  }

  /** The facts as last told. */
  facts(): DeviceFacts {
    return this.told;
  }

  /** Told when the budget changes (not when a fact changes that changes nothing). */
  onBudget(fn: (b: Budget) => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  /** What the app says of the device: only the contract's facts are taken (deviceFacts). */
  setFacts(said: unknown): void {
    this.told = deviceFacts(said);
    this.made();
  }

  /** Its person's choices for this device, as kept. */
  setChoices(choices: SaveChoices): void {
    this.choices = choices;
    this.made();
  }

  private made(): void {
    const next = budgetOf(this.told, this.choices);
    if (sameBudget(next, this.now)) return;
    this.now = next;
    for (const fn of this.listeners) {
      try {
        fn(next);
      } catch {
        // One listener failing is no reason for the others not to hear.
      }
    }
  }
}

/** The core's paces while saving battery (0389), beside what they are otherwise. */
export const SAVING_BATTERY = {
  /** Looking for missing devices: 1, 4, 15 minutes, then every 30 (else 15 s, 1, 2, 4, 8 minutes: reach.ts). */
  lookupsMs: [60_000, 4 * 60_000, 15 * 60_000, 30 * 60_000],
  /** Whether each server holds this device's work (else each minute). */
  holdingMs: 5 * 60_000,
  /** What this device offers to run, said again (else every 5 minutes). */
  offersMs: 15 * 60_000,
  /** Runs waiting for a device that is offline, tried again (else each minute). */
  waitingMs: 5 * 60_000,
  /** Online copies synced on their own (else the host's `onlineSyncMs`, 5 minutes). */
  onlineSyncMs: 30 * 60_000,
} as const;

/** Something done on a clock, paced by the budget: `again()` starts its wait anew (the budget changed); `stop()`. */
export interface Paced {
  again(): void;
  stop(): void;
}

/**
 * Run `fn` again and again, `ms()` after each time, read anew each time (so a change of budget takes effect at the
 * next, or at once with `again()`); `ms()` null: not now, asked again after `idleMs`. Never keeps the process alive.
 */
export function paced(fn: () => unknown, ms: () => number | null, idleMs: number): Paced {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const next = () => {
    clearTimeout(timer);
    if (stopped) return;
    const wait = ms();
    timer = setTimeout(() => {
      if (wait !== null) {
        try {
          void Promise.resolve(fn()).catch(() => undefined);
        } catch {
          // As a failed promise: the next time is still kept.
        }
      }
      next();
    }, wait ?? idleMs);
    timer.unref?.();
  };
  next();
  return {
    again: next,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
