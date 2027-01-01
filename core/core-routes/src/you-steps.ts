// A change to your settings as its steps (decision 1093): each one thing set or taken away, by where it is (a shortcut,
// a format, one setting of a component), with what was there as it was made. A setting that is a list or a map is so
// changed by what was changed of it, never by the whole of it as some page had it: the page makes the steps and holds
// them until the hub has them, the hub makes them over what it keeps. Plain functions over plain values, for both.
import type { Json } from '@kuraa-writer/feature-kit';
import type { YouSettings } from './hub-yours.js';

/** One thing changed: where, what was there (absent: nothing), and what is there now (absent: taken away). */
export interface YouStep {
  path: string[];
  was?: Json;
  now?: Json;
}

/**
 * How deep each setting is changed: a set of words by each word in it, a map by each entry so many levels down; one not
 * named here (your name, the workspaces' order, your theme) only as a whole.
 */
const WITHIN: { [K in keyof YouSettings]?: number | 'set' } = {
  editorsOff: 'set', workspaceHidden: 'set',
  shortcuts: 1, personFeatures: 1, noticeKinds: 1, keyNames: 1, keptKeys: 1, browserServers: 1,
  editingIn: 2, personFeaturesIn: 2, features: 2, featuresIn: 3,
};
const within = (k: string): number | 'set' | undefined => (Object.hasOwn(WITHIN, k) ? WITHIN[k as keyof YouSettings] : undefined);
const levels = (k: string): number => {
  const d = within(k);
  return d === 'set' ? 1 : (d ?? 0);
};

/** Whether a setting is changed item by item: a list or a map, not one thing. */
export const hasItems = (k: string): boolean => levels(k) > 0;

type Tree = Record<string, unknown>;
const isTree = (v: unknown): v is Tree => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (t: unknown, k: string): unknown => (isTree(t) && Object.hasOwn(t, k) ? t[k] : undefined);
/** Values compared whatever order their keys are in; nothing there and null are not the same (0669: taken away in a place). */
const ordered = (v: unknown): unknown => (Array.isArray(v) ? v.map(ordered) : isTree(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordered(v[k])])) : v);
const same = (a: unknown, b: unknown) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));

/** What is at a step's place. */
export function valueAt(s: YouSettings, path: readonly string[]): unknown {
  const [k, ...rest] = path as [string, ...string[]];
  const v = own(s, k);
  if (within(k) === 'set') return Array.isArray(v) && v.includes(rest[0]) ? true : undefined;
  const at = rest.reduce<unknown>(own, v);
  return k === 'features' && at === null ? undefined : at;
}

/** Whether what is at a step's place is still as it was when the step was made. */
export const asItWas = (s: YouSettings, step: YouStep): boolean => same(valueAt(s, step.path), step.was);

/** Whether `v`, as it came, is a step of a setting there is. */
export function isYouStep(v: unknown): v is YouStep {
  if (!isTree(v) || !Array.isArray(v.path) || !v.path.length || !v.path.every((p) => typeof p === 'string' && p !== '__proto__')) return false;
  return v.path.length === levels(v.path[0] as string) + 1;
}

/** Every place `deep` levels down in `v`. */
function places(v: unknown, deep: number): string[][] {
  if (!deep) return [[]];
  return isTree(v) ? Object.entries(v).flatMap(([k, x]) => (deep > 1 && !isTree(x) ? [] : places(x, deep - 1).map((p) => [k, ...p]))) : [];
}

/**
 * What `change` (each setting it names whole; of components' settings, only the components and workspaces named) changes
 * of `s`, step by step.
 */
export function stepsOf(s: YouSettings, change: YouSettings): YouStep[] {
  const steps: YouStep[] = [];
  const partial = (k: string) => (k === 'features' ? 1 : k === 'featuresIn' ? 2 : 0);
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined) continue;
    const deep = levels(k);
    const all = within(k) === 'set' ? [...((s[k as 'editorsOff'] ?? []) as string[]), ...(v as string[])].map((w) => [w]) : [...places(own(s, k), deep), ...places(v, deep)];
    const named = places(v, partial(k)).map((p) => JSON.stringify(p));
    const seen = new Set<string>();
    for (const rest of all) {
      const path = [k, ...rest];
      const key = JSON.stringify(path);
      if (seen.has(key) || !named.includes(JSON.stringify(rest.slice(0, partial(k)))) || rest.includes('__proto__')) continue;
      seen.add(key);
      const [was, now] = [valueAt(s, path), valueAt(change, path)];
      if (!same(was, now)) steps.push({ path, ...(was === undefined ? {} : { was: was as Json }), ...(now === undefined ? {} : { now: now as Json }) });
    }
  }
  return steps;
}

/** `s` with the steps made. A map within a setting left with nothing in it goes. */
export function withSteps(s: YouSettings, steps: readonly YouStep[]): YouSettings {
  const out: Tree = { ...s };
  const put = (v: unknown, path: readonly string[], now: unknown): unknown => {
    if (!path.length) return now;
    const [k, ...rest] = path as [string, ...string[]];
    const t: Tree = isTree(v) ? { ...v } : {};
    const next = put(own(t, k), rest, now);
    if (next === undefined || (rest.length && isTree(next) && !Object.keys(next).length)) delete t[k];
    else t[k] = next;
    return t;
  };
  for (const { path, now } of steps) {
    const [k, ...rest] = path as [string, ...string[]];
    if (within(k) === 'set') {
      const others = ((out[k] ?? []) as string[]).filter((w) => w !== rest[0]);
      out[k] = now === undefined ? others : (out[k] as string[] | undefined)?.includes(rest[0]!) ? out[k] : [...others, rest[0]!];
    } else out[k] = put(out[k], rest, now);
    if (out[k] === undefined) delete out[k];
  }
  return out as YouSettings;
}

/** The steps made over `s`, as a change: each setting they touch whole, components' settings each on its own (null: none left). */
export function changeOf(s: YouSettings, steps: readonly YouStep[]): YouSettings {
  const next = withSteps(s, steps);
  const out: Tree = {};
  for (const { path: [k, a, b] } of steps) {
    if (k === 'features') ((out.features ??= {}) as Tree)[a!] = own(next.features, a!) ?? null;
    else if (k === 'featuresIn') {
      const all = (out.featuresIn ??= {}) as Record<string, Tree>;
      (all[a!] ??= {})[b!] = own(own(next.featuresIn, a!), b!) ?? null;
    } else if (own(next, k!) !== undefined) out[k!] = own(next, k!);
  }
  return out as YouSettings;
}
