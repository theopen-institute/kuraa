// What a feature's part does on a clock and in turn (0417 §4: `every`, `serial`), kept by the host for each part, so
// that no feature keeps its own loop or queue: rounds paced by the device's budget (0389), never two at once, stopped
// as the part closes; clocks and queues that refuse work once it has.
import { roundDue, type Budget } from '@kuraa-writer/feature-kit';
import type { Round, RoundOptions, Serial } from '@kuraa-writer/host-kit';

/** What a closed part is refused (1000 K5): its queues', its clocks', and what its context would change or reach. */
export class PartClosed extends Error {
  override name = 'PartClosed';
  constructor() {
    super('closed: no more work is taken');
  }
}

/** A part's clocks and queues. */
export interface PartScheduler {
  every(o: RoundOptions): Round;
  serial(): Serial;
  /** Its clocks stopped: as the part begins to close, so that no round starts while it does. */
  stopRounds(): void;
  /** Its queues closed: once the part has closed. */
  end(): void;
}

/** Where a timer would keep the process alive for itself alone: not. */
const unref = <T>(t: T): T => {
  (t as { unref?: () => void }).unref?.();
  return t;
};

/** The clocks and queues of one part: `budget`, what the device may spend now; `log`, the part's. */
export function partScheduler(budget: () => Budget, log: (m: string) => void): PartScheduler {
  const rounds = new Set<Round>();
  let ended = false;
  return {
    every({ ms, due, first, paced = true, soonMs = 2000 }) {
      // Once it has closed, refused as its queues are (1000 K5): an interval made then nothing would ever stop.
      if (ended) throw new PartClosed();
      if (!(ms > 0)) throw new Error(`a clock's rounds are some ms apart, not ${ms}`);
      let last = 0;
      let running = false;
      let again = false;
      let stopped = false;
      let soon: ReturnType<typeof setTimeout> | null = null;
      const run = () => {
        if (stopped) return;
        if (running) {
          again = true;
          return;
        }
        running = true;
        last = Date.now();
        void (async () => due())()
          .catch((e: unknown) => log(`a round failed: ${e instanceof Error ? e.message : String(e)}`))
          .finally(() => {
            running = false;
            if (again) {
              again = false;
              run();
            }
          });
      };
      const tick = () => {
        if (!paced || roundDue(budget(), last)) run();
      };
      const timer = unref(setInterval(tick, ms));
      // A first round sooner than the clock's, where one is asked for.
      const start = first !== undefined && first < ms ? unref(setTimeout(tick, first)) : null;
      const round: Round = {
        nudge: () => {
          if (soon || stopped) return;
          soon = unref(setTimeout(() => {
            soon = null;
            run();
          }, soonMs));
        },
        stop: () => {
          stopped = true;
          again = false;
          clearInterval(timer);
          if (start) clearTimeout(start);
          if (soon) clearTimeout(soon);
          rounds.delete(round);
        },
      };
      rounds.add(round);
      return round;
    },
    serial() {
      let tail: Promise<unknown> = Promise.resolve();
      return <T>(fn: () => T | Promise<T>): Promise<T> => {
        if (ended) return Promise.reject(new PartClosed());
        const next = tail.then(fn, fn);
        tail = next.then(() => undefined, () => undefined);
        return next;
      };
    },
    stopRounds() {
      for (const r of [...rounds]) r.stop();
    },
    end() {
      this.stopRounds();
      ended = true;
    },
  };
}
