// Work done one step at a time, in the order asked for. A step that fails fails
// only its own caller; the next step runs all the same. In the sync core's leaf (peers/base, 0792 R2).
import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * The queues whose step is running, where it runs (0613 2H): so that what must be called inside a queue's step says so
 * where it is not (`inTurn`, assertInTurn), rather than in a comment alone. Only where the host runs from its source
 * (development and tests): a build runs without it, nothing kept for each step.
 */
const turns: AsyncLocalStorage<ReadonlySet<object>> | null = import.meta.url.endsWith('.ts') ? new AsyncLocalStorage() : null;

/** A queue: `fn` run after every step asked for before it. */
export interface SerialQueue {
  <T>(fn: () => Promise<T>): Promise<T>;
  /** Whether this runs inside one of this queue's steps (always true where that is not known: a build). */
  inTurn(): boolean;
}

/** How long a step, or a request, may wait or take before the log says so (a second: as a person notices). */
export const SLOW_MS = 1000;

/** A step that waited for its turn, or held the queue, at least the queue's `slowMs`: how long each, and where it was asked for. */
export interface SlowStep {
  waited: number;
  ran: number;
  /** Where the step was asked for: its stack, written out only when it is read (V8 does so only then). */
  from: Error;
}

/**
 * A queue: with `slow`, each step that waited for its turn, or held the queue, at least `slowMs` said to `said`, with
 * where it was asked for: what made a request slow where the queue was busy (a phone syncing: whose work held it).
 */
export function serialQueue(slow?: { slowMs: number; said: (s: SlowStep) => void }): SerialQueue {
  let queue: Promise<unknown> = Promise.resolve();
  const mark = {};
  const serial = <T>(given: () => Promise<T>): Promise<T> => {
    let fn = given;
    if (slow) {
      const asked = Date.now();
      const from = new Error('asked here');
      fn = async () => {
        const started = Date.now();
        try {
          return await given();
        } finally {
          const ran = Date.now() - started;
          const waited = started - asked;
          if (ran >= slow.slowMs || waited >= slow.slowMs) slow.said({ waited, ran, from });
        }
      };
    }
    const step = turns ? () => turns.run(new Set([...(turns.getStore() ?? []), mark]), fn) : fn;
    const run = queue.then(step, step);
    queue = run.catch(() => undefined);
    return run;
  };
  return Object.assign(serial, { inTurn: () => !turns || !!turns.getStore()?.has(mark) });
}

/** Where a slow step was asked for, in a line: its stack's first frames past the queue's own, each as function (file:line). */
export function whereAsked(s: SlowStep, frames = 6): string {
  const lines = (s.from.stack ?? '').split('\n').slice(1).map((l) => l.trim().replace(/^at /, ''));
  const own = (l: string) => /serial\.(ts|js)|serialQueue|Object\.serial|Host\.serial/.test(l);
  return lines.filter((l) => !own(l)).slice(0, frames).map((l) => l.replace(/\(?(?:file:\/\/)?[^()\s]*\/([^/()\s]+:\d+):\d+\)?/, '($1)')).join(' < ');
}

/** Throw where a call that must run inside a queue's step (`what`: "Call inside serial()") does not, where that is known. */
export function assertInTurn(serial: { inTurn?: () => boolean }, what: string): void {
  if (serial.inTurn && !serial.inTurn()) throw new Error(`${what} was called outside the workspace's serial(): it must run inside it`);
}
