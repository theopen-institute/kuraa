// One pair to open and close a component's part (1000 A8, K5), whatever it is a part of: a workspace's (features.ts),
// the person's (person-parts.ts), a format's service for a workspace (format-services.ts); a server's next (1001).
// Opening takes what the part's maker gives, once, however it gives it: a part at once; a promise of one, said in the
// log (a maker gives its part at once, and starts what takes longer from there), taken when it comes, or closed then
// where the part was closed meanwhile; a throw, or a promise that rejects: its opening failed. Closing waits for the
// part's `close()` no longer than a limit, said in the log where it throws or runs over, so that no part holds the
// host's closing, or a turn others wait on, before the host has saved its rooms. And each part's life between (K5):
// once closed, its context refuses what would change or reach anything, and what it listened to is let go of.
import type { Budget } from '@kuraa-writer/feature-kit';
import { PartClosed, partScheduler, type PartScheduler } from './scheduler.js';

export { PartClosed };

/** How long a part is waited for as it closes (0189), or as it is told something in a turn others wait on. */
export const partLimits = { closeMs: 10_000 };

/** A part as opening and closing it goes: something with a `close()`, or none. */
export interface ClosablePart {
  close?(): unknown;
}

/** How a part's opening is followed, by what it is a part of. */
export interface Opening<P> {
  /** Who made it, for the log: `acme: workspace()`. */
  readonly maker: string;
  log(message: string): void;
  /** Whether a part that comes later is still wanted: not where it was closed meanwhile. */
  wanted(): boolean;
  /** The part, taken: at once, or as it comes. */
  take(part: P | undefined): void;
  /** Its maker threw, or its promise rejected (or taking it threw): it could not open. */
  failed(e: unknown): void;
}

const isThenable = (v: unknown): v is PromiseLike<unknown> => !!v && (typeof v === 'object' || typeof v === 'function') && typeof (v as { then?: unknown }).then === 'function';

/**
 * A part made by `make` and handed to `o.take`, at once or as it comes: once, whatever the maker gives. Resolves once it
 * is taken, has failed, or was closed for coming after it was wanted; never rejects.
 */
export function openPart<P extends ClosablePart>(make: () => P | PromiseLike<P | undefined> | undefined, o: Opening<P>): Promise<void> {
  let made: P | PromiseLike<P | undefined> | undefined;
  try {
    made = make();
    if (!isThenable(made)) {
      o.take(made);
      return Promise.resolve();
    }
  } catch (e) {
    o.failed(e);
    return Promise.resolve();
  }
  // Written `async` (0189): taken once it comes, said so, where before it had no routes and was never closed.
  o.log(`${o.maker} answered later (a promise); a part is given at once, and starts what takes longer from there. Taken once it comes`);
  return Promise.resolve(made).then((part) => {
    // Closed before it came: closed now.
    if (!o.wanted()) return closePart(part, (why) => o.log(`${o.maker}: closed before it came, and did not close cleanly (${why})`));
    try {
      o.take(part);
    } catch (e) {
      o.failed(e);
    }
  }, (e: unknown) => o.failed(e));
}

/**
 * Waits for `run` no longer than the limit (`partLimits.closeMs`), saying why (`said`) where it throws or runs over: what
 * a part does that its host must not hang on (its `close()`, a handler in a turn). Never throws.
 */
export async function waitedFor(run: () => unknown, said: (why: string) => void, doing = 'still going'): Promise<void> {
  const ms = partLimits.closeMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(run),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${doing} after ${ms / 1000}s: no longer waited for`)), ms);
      }),
    ]);
  } catch (e) {
    said(e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A part closed: its `close()` waited for no longer than the limit, said (`said`, why) where it throws or runs over, so
 * that the host's closing never hangs on one (0189). Never throws.
 */
export function closePart(part: ClosablePart | undefined, said: (why: string) => void): Promise<void> {
  return waitedFor(() => part?.close?.(), said, 'still closing');
}

/**
 * A part's own while it is open (1000 K5): its clocks and queues, what it listens to, and one `closed`, after which its
 * context refuses what would change something or reach beyond the part (PartClosed, as its queues refuse), and a
 * listener it asks for is let go of at once. Closed once its `close()` has returned or was no longer waited for, or
 * as it failed to open: what it still has running (a round under way, a request answered late) writes nothing then.
 */
export interface PartLife {
  readonly sched: PartScheduler;
  /** Whether it has closed. */
  readonly closed: boolean;
  /** Throws PartClosed once it has closed: asked first by each member of its context that changes or reaches anything. */
  live(): void;
  /** How to stop something it began (a listener), stopped as it closes; at once where it has closed already. Returns it. */
  kept(stop: () => void): () => void;
  /**
   * A core service as the part is given it: each member refused once it has closed, and what one returns that is a
   * function (how to stop what it began: `onRun`, `share`) stopped as it closes, not the core's to keep.
   */
  view<T extends object>(service: T): T;
  /** As it begins to close: no round begins; what its close gives its queues is still done. */
  closing(): void;
  /** Closed: its queues and clocks end, what it began is stopped, and its context refuses from now on. */
  end(): void;
}

/** A part's life, from its opening: `budget` and `log` for its clocks. */
export function partLife(budget: () => Budget, log: (m: string) => void): PartLife {
  const sched = partScheduler(budget, log);
  const stops = new Set<() => void>();
  let closed = false;
  const live = () => {
    if (closed) throw new PartClosed();
  };
  const kept = (stop: () => void): (() => void) => {
    if (closed) {
      stop();
      return () => undefined;
    }
    const once = () => {
      if (stops.delete(once)) stop();
    };
    stops.add(once);
    return once;
  };
  return {
    sched,
    get closed() {
      return closed;
    },
    live,
    kept,
    view: <T extends object>(service: T): T => new Proxy(service, {
      get: (target, key) => {
        const member: unknown = Reflect.get(target, key);
        if (typeof member !== 'function') return member;
        return (...args: unknown[]) => {
          live();
          const out: unknown = (member as (...a: unknown[]) => unknown).apply(target, args);
          return typeof out === 'function' ? kept(out as () => void) : out;
        };
      },
    }),
    closing: () => sched.stopRounds(),
    end: () => {
      if (closed) return;
      sched.end();
      closed = true;
      for (const stop of [...stops]) {
        try {
          stop();
        } catch (e) {
          log(`did not stop cleanly: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    },
  };
}
