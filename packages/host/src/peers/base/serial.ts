// Work done one step at a time, in the order asked for. A step that fails fails
// only its own caller; the next step runs all the same. In the sync core's leaf (peers/base, 0792 R2).
import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * The steps running, where they run (0613 2H): so that what must be called inside a queue's step says so where it is
 * not (`inTurn`, assertInTurn), rather than in a comment alone; and a step asked from inside a step of its own queue,
 * which waits for it forever if that step waits for it, said once it has waited long (0831 R2). Only where the host runs
 * from its source (development and tests): a build runs without it, nothing kept for each step.
 */
const turns: AsyncLocalStorage<readonly Step[]> | null = import.meta.url.endsWith('.ts') ? new AsyncLocalStorage() : null;

/**
 * A step running: its queue, whether it has ended (what it set going, a timer or a listener, may run after it, no longer
 * inside it), where it was asked for (with `slow`), and the watches on steps asked from inside it.
 */
interface Step {
  readonly queue: object;
  readonly from: Error | null;
  done: boolean;
  watches: ReturnType<typeof setTimeout>[];
}

declare const turnOf: unique symbol;

/**
 * A step of a queue, given to the function it runs (0831 R2): what must run inside one of the queue's steps takes it,
 * so that the type checker says so where a comment did, and what runs in a step passes it on. Opaque, and the step's
 * alone: passed on, never kept past it.
 */
export interface Turn {
  readonly [turnOf]: true;
}

/** A queue: `fn` run after every step asked for before it, given the step's turn. */
export interface SerialQueue {
  <T>(fn: (turn: Turn) => Promise<T>): Promise<T>;
  /** Whether this runs inside one of this queue's steps (always true where that is not known: a build). */
  inTurn(): boolean;
}

/** How long a step, or a request, may wait or take before the log says so (a second: as a person notices). */
export const SLOW_MS = 1000;

/**
 * How long a step asked from inside a step of its own queue waits behind it before that is said (0831 R2). Not refused
 * when asked: most such asks are not waited for by the step they are asked in (a listener's, a connection the step
 * closed, another queue's step it set going) and run once it ends; one it waits for never runs, nor does the step
 * end, and this says where.
 */
export const STUCK_MS = 10 * SLOW_MS;

/** A step that waited for its turn, or held the queue, at least the queue's `slowMs`: how long each, and where it was asked for. */
export interface SlowStep {
  waited: number;
  ran: number;
  /** Where the step was asked for: its stack, written out only when it is read (V8 does so only then). */
  from: Error;
  /**
   * Asked from inside the step holding the queue, which has held it STUCK_MS since, the step not run (`ran` 0): where
   * that step was asked for. If it waits for this one, neither ends.
   */
  inside?: Error;
}

/**
 * A queue: with `slow`, each step that waited for its turn, or held the queue, at least `slowMs` said to `said`, with
 * where it was asked for: what made a request slow where the queue was busy (a phone syncing: whose work held it).
 */
export function serialQueue(slow?: { slowMs: number; said: (s: SlowStep) => void }): SerialQueue {
  let queue: Promise<unknown> = Promise.resolve();
  const mark = {};
  const serial = <T>(given: (turn: Turn) => Promise<T>): Promise<T> => {
    let fn = given;
    const from = slow ? new Error('asked here') : null;
    if (slow) {
      const asked = Date.now();
      fn = async (turn) => {
        const started = Date.now();
        try {
          return await given(turn);
        } finally {
          const ran = Date.now() - started;
          const waited = started - asked;
          if (ran >= slow.slowMs || waited >= slow.slowMs) slow.said({ waited, ran, from: from! });
        }
      };
    }
    if (!turns) {
      const step = () => fn({} as Turn);
      const run = queue.then(step, step);
      queue = run.catch(() => undefined);
      return run;
    }
    const holding = turns.getStore()?.find((s) => s.queue === mark && !s.done);
    if (holding) watchInside(holding, from ?? new Error('asked here'), slow?.said);
    const step = () => {
      const s: Step = { queue: mark, from, done: false, watches: [] };
      const end = () => {
        s.done = true;
        for (const w of s.watches) clearTimeout(w);
      };
      try {
        const r = turns.run([...(turns.getStore() ?? []), s], fn, s as unknown as Turn);
        void Promise.resolve(r).then(end, end);
        return r;
      } catch (e) {
        end();
        throw e;
      }
    };
    const run = queue.then(step, step);
    queue = run.catch(() => undefined);
    return run;
  };
  return Object.assign(serial, { inTurn: () => !turns || !!turns.getStore()?.some((s) => s.queue === mark) });
}

/** A step asked from inside `holding`, a step of its own queue: said where `holding` still runs STUCK_MS later (to the queue's `said`, else the console). */
function watchInside(holding: Step, from: Error, said: ((s: SlowStep) => void) | undefined): void {
  const asked = Date.now();
  const w = setTimeout(() => {
    if (holding.done) return;
    const s: SlowStep = { waited: Date.now() - asked, ran: 0, from, ...(holding.from ? { inside: holding.from } : {}) };
    if (said) said(s);
    else console.warn(stuckLine('a queue', s));
  }, STUCK_MS);
  (w as { unref?: () => void }).unref?.();
  holding.watches.push(w);
}

/** Where a slow step was asked for, in a line: its stack's first frames past the queue's own, each as function (file:line). */
export function whereAsked(s: SlowStep, frames = 6): string {
  const lines = (s.from.stack ?? '').split('\n').slice(1).map((l) => l.trim().replace(/^at /, ''));
  const own = (l: string) => /serial\.(ts|js)|serialQueue|Object\.serial|Host\.serial/.test(l);
  return lines.filter((l) => !own(l)).slice(0, frames).map((l) => l.replace(/\(?(?:file:\/\/)?[^()\s]*\/([^/()\s]+:\d+):\d+\)?/, '($1)')).join(' < ');
}

/** A step asked inside the step holding its queue, waiting STUCK_MS (SlowStep.inside), in a line: `queue` its queue's name. */
export function stuckLine(queue: string, s: SlowStep): string {
  const holder = s.inside ? `; the step holding it asked by ${whereAsked({ ...s, from: s.inside })}` : '';
  return `stuck? ${queue}: a step asked inside the step holding it has waited ${s.waited} ms, by ${whereAsked(s)}${holder}: if that step waits for it, neither ends`;
}

/** Throw where a call that must run inside a queue's step (`what`: "Call inside serial()") does not, where that is known. */
export function assertInTurn(serial: { inTurn?: () => boolean }, what: string): void {
  if (serial.inTurn && !serial.inTurn()) throw new Error(`${what} was called outside the workspace's serial(): it must run inside it`);
}
