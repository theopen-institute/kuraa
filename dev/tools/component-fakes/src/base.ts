// What the fakes share (0417 §12): who the test is, what a manifest may say, the device's budget, and the clock and
// queues a host part's rounds run on, driven by the test rather than by time.
import { issuesSaid, roundDue, SPEND, type Budget, type FeatureSettings, type Person, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import type { Round, RoundOptions, Serial } from '@kuraa-writer/host-kit';

/** Who a fake's person is, as the app knows them. */
export const FAKE_PERSON: Person = Object.freeze({ name: 'Test', email: 'test@example.org', color: '#2f6f5e' });

/** A fake's person's identity ID: whose own files (`@<id>.json`) a part writes. */
export const FAKE_ME = '0'.repeat(63) + '1';

/** Every entry a manifest's `may` can say (0417 §9): a fake allows them all unless told which. */
export const EVERY_MAY = ['workspace.edit', 'workspace.header', 'workspace.create', 'workspace.move', 'workspace.delete', 'workspace.live', 'workspaces.styles', 'workspaces.own', 'workspaces.read', 'workspaces.edit', 'you.styles', 'notify', 'notifications.read', 'network', 'server.web', 'server.requests'] as const;

/** The refusal a member makes without its manifest's entry, in the words the host and the page use. */
export function refusal(feature: string, entry: string, doing: string): Error {
  return new Error(`The feature ${feature} ${doing} without its manifest saying it may ("may": ["${entry}"]).`);
}

/**
 * Settings as a feature's schema makes them (`HostFeature.settings`, 0417 §4): the value it gives, or, where they do
 * not match, a refusal in the host's words. None: them as they are. A schema that answers later (a promise) is not one
 * a fake reads.
 */
export function settingsBySchema(feature: string, schema: StandardSchemaV1<unknown, unknown> | undefined, settings: FeatureSettings): FeatureSettings {
  if (!schema) return settings;
  const r = schema['~standard'].validate(settings);
  if (r instanceof Promise) throw new Error(`${feature}'s settings schema answers later (a promise): a fake reads only one that answers at once`);
  if (r.issues) throw new Error(`These are not settings ${feature} takes (${issuesSaid(r.issues)})`);
  return r.value as FeatureSettings;
}

/** The device's budget, as the test sets it: each part told as it changes. */
export function budgetOf(initial: Budget = SPEND) {
  let now = initial;
  const told = new Set<(b: Budget) => void>();
  return {
    budget: () => now,
    onBudget(fn: (b: Budget) => void) {
      told.add(fn);
      return () => void told.delete(fn);
    },
    /** The budget changed: everyone listening told. */
    setBudget(b: Budget) {
      now = b;
      for (const fn of [...told]) fn(b);
    },
  };
}

/**
 * The host's clocks and queues (`every`, `serial`), on a time the test moves: `advance(ms)` runs each round whose time
 * comes, in order, each awaited; `tick()` strikes every clock at once. Paced by the budget as the host paces them, never
 * two rounds at once, a round that fails logged; rounds stopped and queues closed by `close`.
 */
export function clockOf(budget: () => Budget, log: (m: string) => void) {
  // A time well after the epoch, as the host's are: a battery-saving round is due at once, as on a real clock.
  let now = Date.UTC(2026, 0, 1);
  let ended = false;
  interface Clock { o: RoundOptions; next: number; soon: number | null; last: number; stopped: boolean }
  const clocks = new Set<Clock>();
  const run = async (c: Clock) => {
    c.last = now;
    try {
      await c.o.due();
    } catch (e) {
      log(`a round failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const strike = async (c: Clock) => {
    if (!c.stopped && (c.o.paced === false || roundDue(budget(), c.last, now))) await run(c);
  };
  return {
    every(o: RoundOptions): Round {
      if (!(o.ms > 0)) throw new Error(`a clock's rounds are some ms apart, not ${o.ms}`);
      const c: Clock = { o, next: now + (o.first !== undefined && o.first < o.ms ? o.first : o.ms), soon: null, last: 0, stopped: false };
      clocks.add(c);
      return {
        nudge: () => void (c.stopped || c.soon !== null || (c.soon = now + (o.soonMs ?? 2000))),
        stop: () => void ((c.stopped = true), clocks.delete(c)),
      };
    },
    serial(): Serial {
      let tail: Promise<unknown> = Promise.resolve();
      return <T>(fn: () => T | Promise<T>): Promise<T> => {
        if (ended) return Promise.reject(new Error('closed: no more work is taken'));
        const next = tail.then(fn, fn);
        tail = next.then(() => undefined, () => undefined);
        return next;
      };
    },
    /** The fake time, in ms since the epoch. */
    now: () => now,
    /** The time moved on by `ms`: each round whose time comes run, in the order they come, each awaited. */
    async advance(ms: number) {
      const until = now + ms;
      for (;;) {
        const due = [...clocks].flatMap((c) => [{ c, at: c.next, soon: false }, ...(c.soon === null ? [] : [{ c, at: c.soon, soon: true }])]).filter((d) => d.at <= until);
        if (!due.length) break;
        const first = due.reduce((a, b) => (b.at < a.at ? b : a));
        now = first.at;
        if (first.soon) {
          first.c.soon = null;
          await run(first.c);
        } else {
          first.c.next += first.c.o.ms;
          await strike(first.c);
        }
      }
      now = until;
    },
    /** Every clock struck now, as its interval would (paced by the budget); a nudge waiting is left waiting. */
    async tick() {
      for (const c of [...clocks]) await strike(c);
    },
    /** The rounds stopped and the queues closed, as the host does as a part closes. */
    close() {
      for (const c of clocks) c.stopped = true;
      clocks.clear();
      ended = true;
    },
  };
}

/** Listeners of one kind: added, told, and how many there are. */
export function listeners<A extends unknown[]>() {
  const set = new Set<(...a: A) => void>();
  return {
    add(fn: (...a: A) => void) {
      set.add(fn);
      return () => void set.delete(fn);
    },
    tell: (...a: A) => [...set].forEach((fn) => fn(...a)),
    get size() {
      return set.size;
    },
  };
}
