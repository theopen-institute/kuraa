// Changes to your settings made here that the hub has not taken yet (decisions 1092, 1093): each with when it was made,
// for which host, and its steps, what was changed and nothing more; kept in this browser until the hub has it, so that a
// page closed before then loses none. Plain functions over plain values, and the browser's keeping of them: you.ts holds
// and sends them.
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { asItWas, isYouStep, valueAt, withSteps, type YouStep } from '@kuraa-writer/core-routes';
import type { YouSettings } from './api.js';
import { keptAs } from './keptAs.js';

export interface Held {
  id: string;
  /** The host it was made for (hostKey). */
  host: string;
  /** When it was made, by this page's clock. */
  at: number;
  steps: YouStep[];
  /** Made while your settings were awaited from another device of yours, and none of them known here (`stepsOver`). */
  awaited?: true;
}

const KEY = 'kuraa:you-held';

/** What a host is told apart by here: its address, whatever the access code, and on this computer whatever the port. */
export const hostKey = (hub: { baseUrl?: string }): string => keptAs(hub.baseUrl ?? '');

/** `s` without the settings named. */
export const without = (s: YouSettings, keys: string[]): YouSettings => Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k))) as YouSettings;

const placeOf = (s: YouStep) => JSON.stringify(s.path);

/** A change made now. */
export const heldNow = (host: string, steps: YouStep[], awaited: boolean): Held => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, host, at: Date.now(), steps, ...(awaited ? { awaited: true } : {}) });

/**
 * One more change held after `held`: of those before it, none sets again what it sets, so that one sent again never undoes
 * it; and what was there before is what the first of them found (`given`: those the hub may have by now, whose own word it is).
 */
export function heldWith(held: Held[], next: Held, given: (id: string) => boolean): Held[] {
  const first = new Map(held.filter((h) => !given(h.id)).flatMap((h) => h.steps.map((s) => [placeOf(s), s] as const)));
  const steps = next.steps.map(({ path, was, now }) => {
    const before = first.get(JSON.stringify(path));
    const found = before ? before.was : was;
    return { path, ...(found === undefined ? {} : { was: found }), ...(now === undefined ? {} : { now }) };
  });
  const set = new Set(steps.map(placeOf));
  return [...held.map((h) => ({ ...h, steps: h.steps.filter((s) => !set.has(placeOf(s))) })).filter((h) => h.steps.length), { ...next, steps }];
}

const one = (v: unknown) => v === undefined || typeof v !== 'object';

/**
 * The steps of a held change that are for `s`: all of them, but of one made knowing none of your settings (`awaited`). Of
 * that, one value within a setting (a shortcut, a component's switch) is the later word; a whole one (your name, a list, a
 * map), or a list taken away, only where yours is as this device had it: made here of nothing, it is no word on yours.
 */
export const stepsOver = (s: YouSettings, h: Held): YouStep[] =>
  (h.awaited ? h.steps.filter((x) => asItWas(s, x) || (x.path.length > 1 && one(x.now) && one(valueAt(s, x.path)))) : h.steps);

/** `s` with the changes held over it, the oldest first. */
export const overHeld = (s: YouSettings, held: readonly Held[]): YouSettings => held.reduce((now, h) => withSteps(now, stepsOver(now, h)), s);

function kept(): Held[] {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return (v as Partial<Held>[]).filter((h): h is Held => !!h && typeof h.id === 'string' && typeof h.host === 'string' && Number.isSafeInteger(h.at) && Array.isArray(h.steps) && h.steps.every(isYouStep));
  } catch {
    return [];
  }
}

/**
 * What is held in this browser, a host's at a time. Other windows keep theirs beside this one's: what is written is what
 * this window holds and what it never had.
 */
export function heldHere() {
  let all = kept();
  const had = new Set(all.map((h) => h.id));
  return {
    of: (host: string) => all.filter((h) => h.host === host),
    keep: (host: string, held: readonly Held[]) => {
      for (const h of held) had.add(h.id);
      all = [...all.filter((h) => h.host !== host), ...held];
      const some = [...kept().filter((h) => !had.has(h.id)), ...all];
      if (some.length) browserStorage().local.set(KEY, JSON.stringify(some));
      else browserStorage().local.remove(KEY);
    },
  };
}
