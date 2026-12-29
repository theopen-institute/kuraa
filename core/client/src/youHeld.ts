// Changes to your settings made here that the hub has not taken yet (decision 1091): each with when it was made, kept in
// this browser until the hub has it, so that a page closed before then loses none. A component's settings as what was
// changed of them alone, since what else the hub keeps of them may not be known here. Plain functions over plain values,
// and the browser's keeping of them: you.ts holds and sends them.
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { YouSettings } from './api.js';
import { differences, layered, type Differences } from './youLayers.js';

export interface Held {
  /** When it was made: the hub takes it only over what was set before then. */
  at: number;
  /** Settings of yours but components', each whole. */
  change: YouSettings;
  /** What was changed of components' settings, by component. */
  components: Record<string, Differences>;
  /** Made while your settings were awaited from another device of yours, so knowing none of them (`over`). */
  awaited?: true;
}

const KEY = 'kuraa:you-held';
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** `s` without the settings named. */
export const without = (s: YouSettings, keys: string[]): YouSettings => Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k))) as YouSettings;

/** A change made now, components' settings given whole: what differs in each from what it has (`now`). */
export function heldOf(c: YouSettings, now: (id: string) => FeatureSettings): Held {
  const components: Record<string, Differences> = {};
  for (const [id, given] of Object.entries(c.features ?? {})) {
    const d = differences(now(id), given as FeatureSettings | null);
    if (d) components[id] = d;
  }
  return { at: Date.now(), change: without(c, ['features']), components };
}

export const holdsNothing = (h: Held): boolean => !Object.keys(h.change).length && !Object.keys(h.components).length;

/** Of a change, what a later one (`by`) does not set again: components' settings each on its own. */
export function lessThan(h: Held, by: Held): Held {
  const change = without(h.change, Object.keys(by.change).filter((k) => k !== 'featuresIn'));
  if (change.featuresIn && by.change.featuresIn) {
    const left = Object.entries(change.featuresIn).map(([ws, m]) => [ws, Object.fromEntries(Object.entries(m).filter(([id]) => !(id in (by.change.featuresIn![ws] ?? {}))))] as const);
    change.featuresIn = Object.fromEntries(left.filter(([, m]) => Object.keys(m).length));
    if (!Object.keys(change.featuresIn).length) delete change.featuresIn;
  }
  const components = Object.entries(h.components).map(([id, d]) => [id, Object.fromEntries(Object.entries(d).filter(([k]) => !(k in (by.components[id] ?? {}))))] as const);
  return { ...h, change, components: Object.fromEntries(components.filter(([, d]) => Object.keys(d).length)) };
}

/**
 * The same as made while your settings are awaited: components' settings alone. The others are often whole lists (your
 * shortcuts, what is on), which made knowing none of yours would replace yours with next to nothing: they stay this
 * browser's, filled in where you have none, as at a computer's first joining (0205).
 */
export const asAwaited = (h: Held): Held => ({ at: h.at, change: {}, components: h.components, awaited: true });

/**
 * A held change as one to `s`, components' settings whole as the hub takes them (null: none left). Of one made while your
 * settings were awaited, a list or a map only where `s` has none, for the same reason: a value alone is the later word.
 */
export function over(s: YouSettings, h: Held): YouSettings {
  const features = Object.entries(h.components).map(([id, d]) => {
    const has = (s.features?.[id] ?? {}) as FeatureSettings;
    const given = h.awaited ? Object.fromEntries(Object.entries(d).filter(([k, v]) => v === null || typeof v !== 'object' || has[k] === undefined)) : d;
    const now = layered(has, given);
    return [id, Object.keys(now).length ? now : null] as const;
  });
  return features.length ? { ...h.change, features: Object.fromEntries(features) } : { ...h.change };
}

/** Those kept in this browser as it was last closed. */
export function loadHeld(): Held[] {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((h): h is Held => isObject(h) && Number.isSafeInteger(h.at) && isObject(h.change) && isObject(h.components) && Object.values(h.components).every(isObject));
  } catch {
    return [];
  }
}

export function keepHeld(held: Held[]): void {
  const some = held.filter((h) => !holdsNothing(h));
  if (some.length) browserStorage().local.set(KEY, JSON.stringify(some));
  else browserStorage().local.remove(KEY);
}
