// Work done one step at a time, in the order asked for. A step that fails fails
// only its own caller; the next step runs all the same.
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

export function serialQueue(): SerialQueue {
  let queue: Promise<unknown> = Promise.resolve();
  const mark = {};
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const step = turns ? () => turns.run(new Set([...(turns.getStore() ?? []), mark]), fn) : fn;
    const run = queue.then(step, step);
    queue = run.catch(() => undefined);
    return run;
  };
  return Object.assign(serial, { inTurn: () => !turns || !!turns.getStore()?.has(mark) });
}

/** Throw where a call that must run inside a queue's step (`what`: "Call inside serial()") does not, where that is known. */
export function assertInTurn(serial: { inTurn?: () => boolean }, what: string): void {
  if (serial.inTurn && !serial.inTurn()) throw new Error(`${what} was called outside the workspace's serial(): it must run inside it`);
}
