// The core's paces while saving battery (0389), and something done on a clock paced by the budget: read where each
// thing is paced, the sync core among them, which reads them without the budget (budget.ts, which brings the feature
// kit's budgets and the platform kit's device facts: 0601 §5 step 6). In the sync core's leaf (src/base, 0792 R2).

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

/**
 * How long letting go of the devices is waited for as the app goes away, once everything is saved (0984): Kuraa's hub
 * (Hub.suspend) and the notes app's host (NotesHost.suspend) alike, as a phone's system stops an app that has not said
 * it is done.
 */
export const LET_GO_MS = 4000;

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
