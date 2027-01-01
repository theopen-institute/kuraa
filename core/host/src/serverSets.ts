// What the server keeping your identity sets for you (docs/decisions/0699): components for you on or off at first (your
// own switch above it), or always (no switch while it keeps your identity). Told your app with the workspaces it gives
// you (0698), kept with it among your servers, and laid over your settings where they are read here; the page lays it
// over them as it draws them (features.ts, chosenOn), so what it writes back of your choices is yours alone.
import type { ComponentSet } from './serverAdmin.js';
import type { YouSettings } from './you.js';
import { reportsOrigin } from './reports.js';

/** What a server sets for you, as it said it. */
export interface SetForYou {
  components: Record<string, ComponentSet>;
  /** Where your reports go unless you say (0936): the server's own web side. */
  reportsTo?: string;
}

/** The most components a server's word names, as kept here. */
const MOST = 500;

/**
 * A component as set, checked: on or off, fixed or not; for one that is not part of Kuraa (1152), what it is called and
 * the repository it is added from, where that is a web address with no one's name or password in it. Null for anything else.
 */
export function componentSetOf(v: unknown): ComponentSet | null {
  const s = v as Partial<ComponentSet> | null;
  if (!s || typeof s.on !== 'boolean') return null;
  const text = (x: unknown, most: number) => (typeof x === 'string' && x.trim() && x.length <= most ? x.trim() : undefined);
  const label = text(s.label, 200);
  const url = text(s.git?.url, 2000);
  const branch = text(s.git?.branch, 200);
  const folder = text(s.git?.folder, 500);
  return {
    on: s.on,
    fixed: s.fixed === true,
    ...(label ? { label } : {}),
    ...(url && /^https:\/\/[^\s/@]+(\/\S*)?$/.test(url) ? { git: { url, ...(branch ? { branch } : {}), ...(folder ? { folder } : {}) } } : {}),
  };
}

/** What a server said it sets for you, checked: components by id, each on or off, fixed or not; null for anything else. */
export function setsOf(v: unknown): SetForYou | null {
  const c = (v as { components?: unknown } | null)?.components;
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const said = (v as { reportsTo?: unknown }).reportsTo;
  const reportsTo = typeof said === 'string' ? reportsOrigin(said) : null;
  const out: Record<string, ComponentSet> = {};
  for (const [id, x] of Object.entries(c as Record<string, unknown>).slice(0, MOST)) {
    const s = componentSetOf(x);
    if (s && id.length <= 100) out[id] = s;
  }
  return { components: out, ...(reportsTo ? { reportsTo } : {}) };
}

/**
 * Your settings with what a server sets for you laid over them: a component it sets always so, so everywhere (your
 * switches and exceptions for it set aside); one it sets at first, so where you never switched it.
 */
export function withServerSets(settings: YouSettings, sets: SetForYou | null | undefined): YouSettings {
  // Where your reports go (0936): the server's, where you named none.
  if (sets?.reportsTo && !settings.reportsTo?.trim()) settings = { ...settings, reportsTo: sets.reportsTo };
  const components = Object.entries(sets?.components ?? {});
  if (!components.length) return settings;
  const personFeatures = { ...settings.personFeatures };
  const personFeaturesIn = Object.fromEntries(Object.entries(settings.personFeaturesIn ?? {}).map(([ws, m]) => [ws, { ...m }]));
  for (const [id, s] of components) {
    if (s.fixed) {
      personFeatures[id] = s.on;
      for (const m of Object.values(personFeaturesIn)) delete m[id];
    } else personFeatures[id] ??= s.on;
  }
  return { ...settings, personFeatures, ...(settings.personFeaturesIn ? { personFeaturesIn } : {}) };
}

/**
 * On a server device (0950): what the server it is on sets for the people using it, laid over what the server keeping
 * their identity sets (`account`): its word for a component over the other's; where reports go, the account's first.
 */
export function setsOnServerDevice(account: { server: string; sets: SetForYou } | null, here: { name: string; sets?: SetForYou } | null): { server: string; sets: SetForYou } | null {
  if (!here?.sets || !Object.keys(here.sets.components).length) return account;
  const reportsTo = account?.sets.reportsTo ?? here.sets.reportsTo;
  return { server: here.name, sets: { components: { ...account?.sets.components, ...here.sets.components }, ...(reportsTo ? { reportsTo } : {}) } };
}
