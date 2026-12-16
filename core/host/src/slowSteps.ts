// The steps of a start, timed, and those that take long said in the log: a phone's workspaces took 10 s or more to
// open on some launches, and once never did, with nothing in its log between the hub starting and its workspaces
// open, so nothing said which step they waited on. Now a step that took longer than a second is said once it is
// done, and one still under way is said at 5 s, 30 s and 2 minutes, so a step that never ends (or a process the
// system froze in it) is named too. A start that goes as it should says nothing.

import { SLOW_MS } from './base/serial.js';

/** A step that took longer than this is said once it is done: a second, as slow requests and queue steps are. */
export const SLOW_STEP_MS = SLOW_MS;
/** A step that took this long or longer is named in a slow whole's line, with its time. */
export const PART_MS = 50;
/** A step still under way is said at each of these, from its start. */
export const STILL_AT_MS = [5_000, 30_000, 120_000] as const;

export interface StepTimer {
  /** The step about to run, by what it does ("reading the identity"): the one before it ended, said if it was slow. */
  begin(step: string): void;
  /** The last step ended, said if it was slow; and the whole, if it was. Nothing more is said after. */
  done(): void;
}

/**
 * Time `what`'s steps (a workspace's host starting, its devices being reached), saying in `log` those that are slow:
 * `<what>: <step> took 2345 ms`, `<what>: still <step>, after 5 s`, and `<what> took 12345 ms in all`.
 */
export function stepTimer(what: string, log: (m: string) => void, o: { slowMs?: number; stillAtMs?: readonly number[]; now?: () => number } = {}): StepTimer {
  const slowMs = o.slowMs ?? SLOW_STEP_MS;
  const stillAt = o.stillAtMs ?? STILL_AT_MS;
  const now = o.now ?? Date.now;
  const started = now();
  let step: string | null = null;
  let since = started;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let ended = false;
  // Every step's time, for the whole's line: a start slow in all, with no one step over a second, says where it went.
  const took: [string, number][] = [];
  const endStep = () => {
    for (const t of timers) clearTimeout(t);
    timers = [];
    if (step === null) return;
    const ms = now() - since;
    took.push([step, ms]);
    if (ms > slowMs) log(`${what}: ${step} took ${ms} ms`);
    step = null;
  };
  return {
    begin(next) {
      if (ended) return;
      endStep();
      step = next;
      since = now();
      timers = stillAt.map((ms) => {
        const t = setTimeout(() => log(`${what}: still ${next}, after ${ms >= 60_000 ? `${ms / 60_000} min` : `${ms / 1000} s`}`), ms);
        // Never what keeps a process running.
        (t as { unref?: () => void }).unref?.();
        return t;
      });
    },
    done() {
      if (ended) return;
      endStep();
      ended = true;
      const ms = now() - started;
      if (ms <= slowMs) return;
      const parts = took.filter(([, t]) => t >= PART_MS).map(([s, t]) => `${s} ${t} ms`);
      log(`${what} took ${ms} ms in all${parts.length ? ` (${parts.join(', ')})` : ''}`);
    },
  };
}

/**
 * The parts of a stop, timed (0774): a workspace's stopping took two to seven seconds after everything was saved, and
 * its log said only the whole. Its parts may overlap (pushing to the online copies while the devices are let go of),
 * so each is said with its own time, not as a share of the whole; those under PART_MS are left out.
 */
export class StopParts {
  private readonly took: [string, number][] = [];
  private readonly now: () => number;
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** `part`, under way: its time kept once it ends, however it ends. */
  time<T>(part: string, under: Promise<T>): Promise<T> {
    const since = this.now();
    return under.finally(() => this.add(part, this.now() - since));
  }

  /** A part timed elsewhere (a step of the devices' letting go). */
  add(part: string, ms: number): void {
    this.took.push([part, ms]);
  }

  /** `; <part> 1234 ms, …` for the stop's line, in the order they ended; nothing if none took long enough. */
  said(): string {
    const parts = this.took.filter(([, ms]) => ms >= PART_MS).map(([p, ms]) => `${p} ${ms} ms`);
    return parts.length ? `; ${parts.join(', ')}` : '';
  }
}
