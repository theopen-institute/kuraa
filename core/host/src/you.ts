// Your settings (decision 0205): what is yours wherever you are, kept in a workspace of your own beside your
// identity and kept in step among your computers as any workspace is. This module is its file: one JSON object,
// `settings.json`, each setting with the time it was set, so that two computers that changed the same setting
// apart are merged to the later change, the same on every device (0025), from the files alone.
import { themeProblem, type Theme } from '@kuraa-writer/theme-kit';
import { FEATURE_ID, pointOwner } from '@kuraa-writer/host-kit';
import { NOTICE_KIND_ID, onForYou, type PersonChoices, type SwitchedFeature } from '@kuraa-writer/feature-kit';
import type { MergeResult } from '@kuraa-writer/kernel';
import { asItWas, changeOf, hasItems, isYouStep, stepsOf, withSteps, type YouSettings as SentYou, type YouStep } from '@kuraa-writer/core-routes';
import { HttpError } from './base/errors.js';
import { stable } from './featureFiles.js';
import { isHexKey, isSignature } from './peers/index.js';

/** The store's one file. */
export const YOU_FILE = 'settings.json';

/**
 * Your settings, as the page uses them. Each absent where never set. Of a list or a map, each item is kept as a setting of
 * its own, the later change of it winning (1134).
 */
export interface YouSettings {
  name?: string;
  email?: string;
  color?: string;
  /** Formats whose documents open in the Source view (1019), by id. */
  editorsOff?: string[];
  /**
   * Exceptions to `editorsOff` (0662): by workspace (as `personFeaturesIn` names them), each format's documents
   * opened as formatted text there (true) or in the Source view.
   */
  editingIn?: Record<string, Record<string, boolean>>;
  /**
   * The features for you (0417 §10: a person's, `"scope": "person"`) you switched on or off, by id: one not named is as
   * its manifest's `onByDefault` says.
   */
  personFeatures?: Record<string, boolean>;
  /**
   * Exceptions to `personFeatures` (0657): by workspace (its own id where it syncs, else its id on the list of the hub
   * that set it), each feature switched on or off there whatever the default.
   */
  personFeaturesIn?: Record<string, Record<string, boolean>>;
  /**
   * Your shortcuts (0526): by slot (`core:settings`, `<feature>:<command>`, `editor:<its key>`), the keys you gave it, as
   * key bindings write them ('Mod-Shift-b'), or '' for none. Absent, or empty: every key as at first.
   */
  shortcuts?: Record<string, string>;
  /**
   * The kinds of notification you turned off or on (1113 §4; 1114 §7), by kind: one not named is as declared (on,
   * unless its declaration has it off until turned on). A kind off is none at all, on every device of yours.
   */
  noticeKinds?: Record<string, boolean>;
  /** Your name given as the author of the files you export, where a document names none (0458): yes (absent: yes). */
  nameInFiles?: boolean;
  /**
   * Where reports of what went wrong are sent (0936): a server's address that takes them (`kuraa server reports on`).
   * Absent or empty: none sent, and Send a report… saves it to a file.
   */
  reportsTo?: string;
  /** A report sent there each day, and after Kuraa stopped unexpectedly (0936): yes (absent: no). */
  reportsDaily?: boolean;
  /**
   * Names for keys of yours no device names (0454: a browser's present key, 0174, as the app that approved it saw it:
   * "Chrome on Windows, on field-server"), by key; shown among your devices.
   */
  keyNames?: Record<string, string>;
  /**
   * The devices of yours a recovery took back knowingly (1156), by their signing keys: removed on another device before
   * it, and not said so on any (1061), as you chose to keep them.
   */
  keptKeys?: Record<string, boolean>;
  /**
   * Which of your servers each browser signs in through (0533): a browser's present key (0174), by key, and its server device's
   * key there, as the app that approved it saw them; that browser shown within its server's row among your devices.
   */
  browserServers?: Record<string, string>;
  /**
   * The device keeping your identity (0454), by its signing key: said where your devices are listed, *this device* or
   * *Ada's MacBook*. Written by the app as the identity is made, moved or kept only on one; a word, not a proof.
   */
  identityHolder?: string;
  /**
   * The workspaces as you arranged them (0463), the first first (the first nine opened by ⌘1 to ⌘9, 0532): each its
   * own id where it syncs, else its id on the list of the computer that placed it. Absent, or empty: as each computer's
   * list has them.
   */
  workspaceOrder?: string[];
  /**
   * The workspaces hidden from the workspaces' menu (0880), named as `workspaceOrder` names them: on this device
   * still, in Settings › You and Move to…, but not in the menu, and without a key. Absent, or empty: none hidden.
   */
  workspaceHidden?: string[];
  /**
   * The theme you chose (0471, step 5; 0212): a host's or one of your own, by its id, with the theme as it was when
   * chosen (shown at once as a page opens), or the app's own. Light or dark stays each device's (0302).
   */
  theme?: ThemeSetting;
  /**
   * Each feature's settings for you (0205, part 4: `ctx.you`), by its id, apart from every other feature's: each of
   * their keys merged as a setting of its own (the later change winning; 0379), so that two computers changing a
   * feature's settings apart, each a key of them, lose neither change. Given as null in a change: taken away.
   */
  features?: Record<string, Record<string, unknown>>;
  /**
   * Those set otherwise for a workspace (0669): by workspace (as `personFeaturesIn` names them), then by feature, what
   * differs from your default there (a null in it: taken away there). Given as null in a change, for a feature in a
   * workspace: none set otherwise there.
   */
  featuresIn?: Record<string, Record<string, Record<string, unknown>>>;
}

/**
 * A feature's settings for you are kept key by key, each a setting of its own: `feature:<id>:<key>`, its value, or null
 * where it was taken away (0379). Before, they were kept whole, as `feature:<id>`: still read, each of its keys as
 * set when it was, so a key changed since, on either side, is the later.
 */
const FEATURE_PREFIX = 'feature:';
/** The setting a feature's setting for you is kept as; with no `key`, that they were kept whole as before 0379. */
export const featureSetting = (id: string, key?: string) => `${FEATURE_PREFIX}${id}${key === undefined ? '' : `:${key}`}`;
/** The most a feature's settings for you may take, as JSON. */
const MOST_FEATURE_BYTES = 64 * 1024;
const featureSettings = (v: unknown): Record<string, unknown> | undefined => (isObjectValue(v) && JSON.stringify(v).length <= MOST_FEATURE_BYTES ? v : undefined);
function isObjectValue(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/**
 * An item of a list or a map (1134): `item:<setting>:<where in it>`, each part URI-encoded, as a step says its place
 * (`YouStep.path`); its value `{ is: … }`, or null where it was taken away. Two devices that each change an item apart so
 * lose neither. Before, each list was kept whole, by the setting's own name (`wholeOf`): still read, each of its items as
 * set when it was.
 */
const ITEM_PREFIX = 'item:';
const itemName = (path: readonly string[]) => `${ITEM_PREFIX}${path.map(encodeURIComponent).join(':')}`;
function itemPath(name: string): string[] | undefined {
  if (!name.startsWith(ITEM_PREFIX)) return undefined;
  try {
    const path = name.slice(ITEM_PREFIX.length).split(':').map(decodeURIComponent);
    return isYouStep({ path }) && isList(path[0]!) ? path : undefined;
  } catch {
    return undefined;
  }
}
/** Whether a setting's items are kept so: every list and map but a component's settings, which 0379 has kept key by key. */
const isList = (k: string): boolean => k !== 'features' && hasItems(k);
/** The entry that kept a place's list whole before 1134: the setting's own, or that of a feature in a workspace (0669). */
const wholeOf = ([k, ws, id]: readonly string[]): string => (k === 'featuresIn' ? featureInKey(id!, ws!) : k!);

/** Your lists and maps as the file keeps them: each item the later of its own entry and the whole kept before. */
function listsOf(e: Record<string, Kept>): SentYou {
  const before: Record<string, unknown> = {};
  for (const k of KEYS) if (isList(k) && e[k]) before[k] = CHECKS[k](e[k].value);
  const steps = Object.entries(e).flatMap(([name, x]): YouStep[] => {
    const path = itemPath(name);
    if (!path || (e[wholeOf(path)]?.at ?? 0) > x.at) return [];
    return [isObjectValue(x.value) && x.value.is !== undefined ? { path, now: x.value.is as NonNullable<YouStep['now']> } : { path }];
  });
  return withSteps({ ...before, featuresIn: featuresInOf(e) } as SentYou, steps);
}

/** A feature's settings set otherwise in a workspace, as kept whole before 1134 (0669): `featureIn:<feature>:<workspace, URI-encoded>`. */
const FEATURE_IN_PREFIX = 'featureIn:';
const featureInKey = (id: string, ws: string) => `${FEATURE_IN_PREFIX}${id}:${encodeURIComponent(ws)}`;
const workspaceKeyOk = (ws: string) => ws.length > 0 && ws.length <= 200;

/** Those kept whole, by workspace, then by feature. */
function featuresInOf(e: Record<string, Kept>): Record<string, Record<string, Record<string, unknown>>> | undefined {
  const out: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const [k, x] of Object.entries(e)) {
    if (!k.startsWith(FEATURE_IN_PREFIX) || !isObjectValue(x.value) || !Object.keys(x.value).length) continue;
    const rest = k.slice(FEATURE_IN_PREFIX.length);
    const colon = rest.indexOf(':');
    if (colon < 0) continue;
    const id = rest.slice(0, colon);
    let ws: string;
    try {
      ws = decodeURIComponent(rest.slice(colon + 1));
    } catch {
      continue;
    }
    if (!FEATURE_ID.test(id) || !workspaceKeyOk(ws)) continue;
    (out[ws] ??= {})[id] = x.value;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * A setting as kept: its value, and when it was set (ms since 1970, by the computer that set it); and, since 0673, the
 * key of yours that set it and its signature (`settingsSaidText`), with, where one signature says a whole change (a
 * browser's, through its server device), the hashes of every setting it changed (`batch`).
 */
export interface Kept {
  value: unknown;
  at: number;
  by?: string;
  sig?: string;
  batch?: string[];
}

/** The most settings one signature says (0673). */
export const MOST_BATCH = 1000;
const HASH = /^[0-9a-f]{64}$/;

/**
 * Each feature's settings for you, assembled from what the file keeps of them: by feature, each key with its value
 * (null: taken away) and when it was set, the later of its own entry and the whole kept before (0379).
 */
function featureKeys(e: Record<string, Kept>): Map<string, Map<string, Kept>> {
  const whole = new Map<string, Kept>();
  const keys = new Map<string, Map<string, Kept>>();
  for (const [k, x] of Object.entries(e)) {
    if (!k.startsWith(FEATURE_PREFIX)) continue;
    const rest = k.slice(FEATURE_PREFIX.length);
    const colon = rest.indexOf(':');
    const id = colon < 0 ? rest : rest.slice(0, colon);
    if (!FEATURE_ID.test(id)) continue;
    if (colon < 0) whole.set(id, x);
    else {
      if (!keys.has(id)) keys.set(id, new Map());
      keys.get(id)!.set(rest.slice(colon + 1), x);
    }
  }
  const out = new Map<string, Map<string, Kept>>();
  for (const id of new Set([...whole.keys(), ...keys.keys()])) {
    const w = whole.get(id);
    const before = w && isObjectValue(w.value) ? w.value : {};
    const own = keys.get(id) ?? new Map<string, Kept>();
    const merged = new Map<string, Kept>();
    for (const key of new Set([...Object.keys(before), ...own.keys()])) {
      const mine = own.get(key);
      merged.set(key, mine && (!w || mine.at > w.at) ? mine : { value: before[key] ?? null, at: w?.at ?? 0 });
    }
    out.set(id, merged);
  }
  return out;
}

/**
 * A feature's settings as the page has them: its keys that are set (not taken away); none where none are. Not held to
 * the most a change may give: keys set apart on two computers may come to more, and none of them is lost for it.
 */
function featureObject(keys: Map<string, Kept>): Record<string, unknown> | undefined {
  const o: Record<string, unknown> = {};
  for (const [key, x] of keys) if (x.value !== null && x.value !== undefined) o[key] = x.value;
  return Object.keys(o).length ? o : undefined;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const strings = (v: unknown): string[] | undefined => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : undefined);
const text = (v: unknown, max: number): string | undefined => (typeof v === 'string' ? v.slice(0, max) : undefined);
const COLOR = /^#[0-9a-f]{6}$/i;
/** Names for keys: each a key (64 hex digits) and a name of at most 200 characters; the rest passed over. */
const keyNames = (v: unknown): Record<string, string> | undefined =>
  isObject(v) ? Object.fromEntries(Object.entries(v).filter(([k, n]) => isHexKey(k) && typeof n === 'string' && !!n.trim() && n.length <= 200)) as Record<string, string> : undefined;

/** Browsers and their server devices (0533): each a key and a key; the rest passed over. */
const browserServers = (v: unknown): Record<string, string> | undefined =>
  isObject(v) ? Object.fromEntries(Object.entries(v).filter(([k, serverDevice]) => isHexKey(k) && isHexKey(serverDevice))) as Record<string, string> : undefined;

/** The workspaces' order (0463): ids, each once, at most 500; the rest passed over. */
const workspaceOrder = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? [...new Set(v.filter((id): id is string => typeof id === 'string' && !!id && id.length <= 200))].slice(0, 500) : undefined;

/** Your shortcuts (0526): each a slot's name and its keys, or '' for none; at most 1000, the rest passed over. */
const shortcuts = (v: unknown): Record<string, string> | undefined =>
  (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([id, k]) => id.length <= 200 && typeof k === 'string' && k.length <= 60).slice(0, 1000)) as Record<string, string> : undefined);

/** Features switched on or off (0417 §10): each a feature's id and true or false; the rest passed over. */
const switchedBy = (idOk: (id: string) => boolean) => (v: unknown): Record<string, boolean> | undefined => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([id, on]) => idOk(id) && typeof on === 'boolean')) as Record<string, boolean> : undefined);
const switched = switchedBy((id) => FEATURE_ID.test(id));

/**
 * Exceptions to a person's features (0657) or to how documents open (0662, 1019): by workspace id (at most 200 characters,
 * 500 of them), each workspace's switches; one with none dropped.
 */
const switchedInBy = (idOk: (id: string) => boolean) => (v: unknown): Record<string, Record<string, boolean>> | undefined => {
  if (!isObject(v)) return undefined;
  const out: Record<string, Record<string, boolean>> = {};
  const each = switchedBy(idOk);
  for (const [ws, m] of Object.entries(v).slice(0, 500)) {
    const on = ws && ws.length <= 200 ? each(m) : undefined;
    if (on && Object.keys(on).length) out[ws] = on;
  }
  return out;
};
const switchedIn = switchedInBy((id) => FEATURE_ID.test(id));
/** A format's id, as a document type's (`rmarkdown`, `pandoc-markdown`, a component's own). */
const editingIn = switchedInBy((id) => id.length > 0 && id.length <= 100);

/** The theme you chose: a host's, one of your own or one that comes with the app (0558), with the theme then; or the app's own. */
export type ThemeSetting = { from: 'host' | 'own' | 'kuraa'; id: string; theme: Theme } | { from: 'app' };
const themeSetting = (v: unknown): ThemeSetting | undefined => {
  if (!isObject(v)) return undefined;
  if (v.from === 'app') return { from: 'app' };
  if ((v.from !== 'host' && v.from !== 'own' && v.from !== 'kuraa') || typeof v.id !== 'string' || !v.id || v.id.length > 200) return undefined;
  if (themeProblem(v.theme) !== null || JSON.stringify(v.theme).length > 200_000) return undefined;
  return { from: v.from, id: v.id, theme: v.theme as Theme };
};

/** Each setting's check: its value as kept, or undefined where it is not one. */
const CHECKS: { [K in Exclude<keyof YouSettings, 'features' | 'featuresIn'>]-?: (v: unknown) => YouSettings[K] } = {
  name: (v) => text(v, 200),
  email: (v) => text(v, 320),
  color: (v) => (typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : undefined),
  editorsOff: strings,
  editingIn,
  personFeatures: switched,
  personFeaturesIn: switchedIn,
  keyNames,
  keptKeys: switchedBy(isHexKey),
  browserServers,
  identityHolder: (v) => (isHexKey(v) ? v : undefined),
  workspaceOrder,
  workspaceHidden: workspaceOrder,
  shortcuts,
  noticeKinds: switchedBy((id) => NOTICE_KIND_ID.test(id)),
  nameInFiles: (v) => (typeof v === 'boolean' ? v : undefined),
  reportsTo: (v) => text(v, 300),
  reportsDaily: (v) => (typeof v === 'boolean' ? v : undefined),
  theme: themeSetting,
};
const KEYS = Object.keys(CHECKS) as (keyof typeof CHECKS)[];

/** A setting kept, or undefined where the file's entry is not one. */
function kept(v: unknown): Kept | undefined {
  if (!isObject(v) || typeof v.at !== 'number' || !Number.isFinite(v.at) || !('value' in v)) return undefined;
  const out: Kept = { value: v.value, at: v.at };
  // Who said it (0673), where it is of its form: else as if unsigned.
  if (isHexKey(v.by) && isSignature(v.sig)) {
    const batch = v.batch;
    if (batch === undefined) Object.assign(out, { by: v.by, sig: v.sig });
    else if (Array.isArray(batch) && batch.length > 0 && batch.length <= MOST_BATCH && batch.every((h) => typeof h === 'string' && HASH.test(h))) Object.assign(out, { by: v.by, sig: v.sig, batch: batch as string[] });
  }
  return out;
}

/**
 * Whether the file's text can be read as your settings: none, or a JSON object. One that cannot is never written over
 * (0809): what it held is in git's history, and a write from nothing would take every setting from every computer.
 */
export function youReadable(textOf: string): boolean {
  if (!textOf.trim()) return true;
  try {
    return isObject(JSON.parse(textOf));
  } catch {
    return false;
  }
}

/** The file's text as its entries; what is not JSON, or not an object, is none. */
function entries(textOf: string): Record<string, Kept> {
  let v: unknown;
  try {
    v = textOf.trim() ? JSON.parse(textOf) : {};
  } catch {
    return {};
  }
  if (!isObject(v)) return {};
  const out: Record<string, Kept> = {};
  for (const [k, e] of Object.entries(v)) {
    const x = kept(e);
    if (x) out[k] = x;
  }
  return out;
}

/** The file's entries as kept, each with who said it where it says (0673): for them to be judged (settingsTaken.ts). */
export const readEntries = (textOf: string): Record<string, Kept> => entries(textOf);

/** Entries as the file keeps them. */
export const entriesText = (e: Record<string, Kept>): string => stable(e);

/** Your settings from the file's text: each one kept and of its kind; the rest passed over. */
export function readYou(textOf: string): YouSettings {
  const e = entries(textOf);
  const lists = listsOf(e);
  const out: YouSettings = {};
  for (const k of KEYS) {
    const v = CHECKS[k](isList(k) ? lists[k] : e[k]?.value);
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  for (const [id, keys] of featureKeys(e)) {
    const v = featureObject(keys);
    if (v) (out.features ??= {})[id] = v;
  }
  for (const [ws, m] of Object.entries(lists.featuresIn ?? {})) {
    if (!workspaceKeyOk(ws)) continue;
    for (const [id, v] of Object.entries(m)) if (FEATURE_ID.test(id) && v) ((out.featuresIn ??= {})[ws] ??= {})[id] = v;
  }
  return out;
}

/**
 * The file with `change` made at `at`: each setting given, checked, and dated. With `fill`, only those the file does
 * not have yet (what a browser kept before the store, sent once: a computer joining takes your settings, rather
 * than overwriting them). Settings of other kinds the file holds (a newer Kuraa's) are kept as they are.
 */
export function changeYou(textOf: string, change: Partial<Record<keyof YouSettings, unknown>>, at: number, o: { fill?: boolean } = {}): string {
  const e = entries(textOf);
  const lists = listsOf(e);
  /** Whether the file has anything of a list, or of a feature's settings in a workspace. */
  const known = (path: string[]) => !!e[wholeOf(path)] || Object.keys(e).some((name) => name.startsWith(`${itemName(path)}:`));
  // A list, given whole: each item that changed dated apart (1134), one taken away kept as null.
  const setItems = (list: SentYou) => {
    for (const { path, now } of stepsOf(lists, list)) {
      const k = itemName(path);
      e[k] = { value: now === undefined ? null : { is: now }, at: Math.max(at, (e[k]?.at ?? 0) + 1, (e[wholeOf(path)]?.at ?? 0) + 1) };
    }
  };
  for (const k of KEYS) {
    if (!(k in change)) continue;
    const v = CHECKS[k](change[k]);
    if (v === undefined) continue;
    if (isList(k)) {
      if (!o.fill || !known([k])) setItems({ [k]: v });
      continue;
    }
    if (o.fill && e[k]) continue;
    // Never dated before what it replaces: a computer whose clock is behind still makes the later change.
    e[k] = { value: v, at: Math.max(at, (e[k]?.at ?? 0) + 1) };
  }
  // Each feature's settings for you, given whole, or null (all taken away): each key that changed dated apart (0379),
  // one taken away kept as null, so that the later of a change and a taking away wins, whichever computer made it.
  if (isObjectValue(change.features)) {
    const now = featureKeys(e);
    for (const [id, given] of Object.entries(change.features)) {
      if (!FEATURE_ID.test(id)) continue;
      const v = given === null ? {} : featureSettings(given);
      if (v === undefined) continue;
      const was = now.get(id);
      if (o.fill && was?.size) continue;
      const whole = e[`${FEATURE_PREFIX}${id}`]?.at ?? 0;
      for (const key of new Set([...Object.keys(v), ...(was?.keys() ?? [])])) {
        const value = v[key] ?? null;
        if (stable(value) === stable(was?.get(key)?.value ?? null)) continue;
        const k = `${FEATURE_PREFIX}${id}:${key}`;
        e[k] = { value, at: Math.max(at, (e[k]?.at ?? 0) + 1, whole + 1) };
      }
    }
  }
  // Each feature's settings set otherwise in a workspace (0669), given whole, or null (none there).
  if (isObjectValue(change.featuresIn)) {
    for (const [ws, m] of Object.entries(change.featuresIn)) {
      if (!workspaceKeyOk(ws) || !isObjectValue(m)) continue;
      for (const [id, given] of Object.entries(m)) {
        if (!FEATURE_ID.test(id)) continue;
        const v = given === null ? null : featureSettings(given);
        if (v === undefined) continue;
        if (o.fill && known(['featuresIn', ws, id])) continue;
        setItems({ featuresIn: { [ws]: { [id]: v } } } as SentYou);
      }
    }
  }
  return stable(e);
}

/**
 * The file with the steps of a change made at `at` (1093), each over what it holds now. `late`, made before now: not one
 * whose place was set since then, unless it is still as it was: set back, or dated later by a device whose clock is
 * ahead, and nobody changed it (1110); or its list was kept whole (before 1134), and another of it changed.
 */
export function stepYou(textOf: string, steps: readonly YouStep[], at: number, late = false): string {
  const e = entries(textOf);
  const now = readYou(textOf) as SentYou;
  const features = featureKeys(e);
  const setAt = (path: string[]): number => {
    const [k, a, b] = path as [string, string, string];
    if (k === 'features') return features.get(a)?.get(b)?.at ?? 0;
    return Math.max(e[wholeOf(path)]?.at ?? 0, isList(k) ? (e[itemName(path)]?.at ?? 0) : 0);
  };
  const some = steps.filter((s) => !late || setAt(s.path) < at || asItWas(now, s));
  const change = changeOf(now, some);
  const large = [...Object.entries(change.features ?? {}), ...Object.values(change.featuresIn ?? {}).flatMap((m) => Object.entries(m))].find(([, v]) => v && !featureSettings(v));
  if (large) throw new HttpError(413, `The settings of “${large[0]}” are too large to keep`);
  return changeYou(textOf, change, at);
}

/**
 * The later of two entries of one setting: dated alike, by the value and then by who said it (0673). The one rule, for the
 * merge and for what a computer takes of the store (settingsTaken.ts), so that every device comes to the same (1110).
 */
export function laterOf(p: Kept, q: Kept): Kept {
  if (p.at !== q.at) return p.at > q.at ? p : q;
  const [pv, qv] = [stable(p.value), stable(q.value)];
  if (pv !== qv) return pv > qv ? p : q;
  return stable(p) >= stable(q) ? p : q;
}

/** When the last of the file's settings was set; 0 with none. */
export const lastSet = (textOf: string): number => Object.values(entries(textOf)).reduce((n, e) => Math.max(n, e.at), 0);

/**
 * Two versions of the file merged by setting: each the later one (`laterOf`), whichever side it is on. Settings of other
 * kinds are merged the same way. Never a conflict.
 */
export function mergeYouFile(_base: string, a: string, b: string): MergeResult {
  const [x, y] = [entries(a), entries(b)];
  const out: Record<string, Kept> = {};
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    const [p, q] = [x[k], y[k]];
    out[k] = p && q ? laterOf(p, q) : (p ?? q)!;
  }
  return { text: stable(out), conflicts: 0 };
}

// ---------------------------------------------------------------------------
// Credentials sealed for your own computers (0206, choice B)

/**
 * A credential's name in the store: a backup's token by its site (`online/github.com`, `online/git.example.org_8443`)
 * or a feature's by its name (`features.cover/unsplash`, `features.references-zotero/key`,
 * `features.device-remarkable/pairing`; a component's from elsewhere by its feature's whole id, its publisher's with it:
 * `features.acme.words/key`). Kept as `credential:<name>`, its value sealed (sealing.ts), or null where it was taken out (kept so, as a
 * feature's settings taken away are, so that the later of sealing and taking out wins, whichever computer did it).
 * Never given to a page: read apart from your settings (`readSealed`).
 */
export const CREDENTIAL_NAME = /^(online|features\.[a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)?)\/[a-z0-9][a-z0-9._-]{0,63}$/;
const CREDENTIAL_PREFIX = 'credential:';
/**
 * Whether you let a credential be on all your computers, where you said (`travel:<name>`): where you did not, its
 * component's word, yes for one that travels and no for one that asks first (0206: reMarkable's pairing; 0440).
 */
const TRAVEL_PREFIX = 'travel:';
/** The most a sealed credential may take. */
const MOST_SEALED = 64 * 1024;

/**
 * A sealed setting as kept (0661): what is sealed (null: taken out), when, and, where a computer of yours wrote it since
 * 0661, its signing key and signature over the setting's name, what is sealed and when (`settingEntryText`). Kept as
 * `{ sealed, by, sig }`; one from before, as the sealed text alone (or null).
 */
export interface SealedEntry {
  sealed: string | null;
  at: number;
  by?: string;
  sig?: string;
}

/** What a computer of yours signs for a sealed setting it writes (0661): by the setting's name, what is sealed (null: taken out), and when. */
export type SignEntry = (name: string, sealed: string | null, at: number) => { by: string; sig: string };

/** A sealed setting as kept, of either form; undefined where it is not one (too long, or of no form). */
function sealedEntry(x: Kept, most: number): SealedEntry | undefined {
  const v = x.value;
  const fits = (t: unknown): t is string | null => t === null || (typeof t === 'string' && t.length <= most);
  if (fits(v)) return { sealed: v, at: x.at };
  if (isObject(v) && fits(v.sealed) && isHexKey(v.by) && isSignature(v.sig)) return { sealed: v.sealed, at: x.at, by: v.by, sig: v.sig };
  return undefined;
}

/** A sealed setting as written: signed where it is given how (0661), else as the sealed text alone. */
const sealedValue = (name: string, sealed: string | null, at: number, sign?: SignEntry): unknown => (sign ? { sealed, ...sign(name, sealed, at) } : sealed);

/**
 * The credentials sealed in the store, by name (none taken out); those taken out (`out`: the store held them once, so
 * none given before 0440 is put there again by itself); and whether you let each travel (`travel`), where you said.
 */
export function readSealed(textOf: string): { sealed: Record<string, string>; travel: Record<string, boolean>; out: string[] } {
  const sealed: Record<string, string> = {};
  const travel: Record<string, boolean> = {};
  const out: string[] = [];
  for (const [k, x] of Object.entries(entries(textOf))) {
    if (k.startsWith(CREDENTIAL_PREFIX)) {
      const name = k.slice(CREDENTIAL_PREFIX.length);
      const e = CREDENTIAL_NAME.test(name) ? sealedEntry(x, MOST_SEALED) : undefined;
      if (e && e.sealed !== null) sealed[name] = e.sealed;
      else if (e) out.push(name);
    } else if (k.startsWith(TRAVEL_PREFIX)) {
      const name = k.slice(TRAVEL_PREFIX.length);
      if (CREDENTIAL_NAME.test(name) && typeof x.value === 'boolean') travel[name] = x.value;
    }
  }
  return { sealed, travel, out };
}

/** Each credential's entry, as kept (0661: with who signed it, to be judged by the reader), by name. */
export function readSealedEntries(textOf: string): Record<string, SealedEntry> {
  const out: Record<string, SealedEntry> = {};
  for (const [k, x] of Object.entries(entries(textOf))) {
    if (!k.startsWith(CREDENTIAL_PREFIX)) continue;
    const name = k.slice(CREDENTIAL_PREFIX.length);
    const e = CREDENTIAL_NAME.test(name) ? sealedEntry(x, MOST_SEALED) : undefined;
    if (e) out[name] = e;
  }
  return out;
}

/**
 * A credential's or a server's entry as kept (0661), by the setting's name; undefined where the name is neither, or the
 * entry is of no form.
 */
export function sealedEntryOf(name: string, x: Kept): SealedEntry | undefined {
  if (name.startsWith(CREDENTIAL_PREFIX)) return CREDENTIAL_NAME.test(name.slice(CREDENTIAL_PREFIX.length)) ? sealedEntry(x, MOST_SEALED) : undefined;
  if (name.startsWith(SERVER_PREFIX)) return serverEntry(name.slice(SERVER_PREFIX.length), x);
  return undefined;
}

/** The setting a credential's entry is kept as (and signed by, 0661). */
export const credentialSetting = (name: string) => `${CREDENTIAL_PREFIX}${name}`;

/**
 * The file with credentials sealed (a value) or taken out (null), and travel allowed or not, at `at`; each entry signed
 * where `sign` is given (0661), with the date it is kept at.
 */
export function changeSealed(textOf: string, change: { sealed?: Record<string, string | null>; travel?: Record<string, boolean> }, at: number, sign?: SignEntry): string {
  const e = entries(textOf);
  const when = (k: string) => Math.max(at, (e[k]?.at ?? 0) + 1);
  const set = (k: string, value: unknown) => {
    e[k] = { value, at: when(k) };
  };
  for (const [name, v] of Object.entries(change.sealed ?? {})) {
    if (!CREDENTIAL_NAME.test(name) || (v !== null && (typeof v !== 'string' || v.length > MOST_SEALED))) continue;
    const k = credentialSetting(name);
    if (v === null && !e[k]) continue;
    const t = when(k);
    e[k] = { value: sealedValue(k, v, t, sign), at: t };
  }
  for (const [name, v] of Object.entries(change.travel ?? {})) if (CREDENTIAL_NAME.test(name) && typeof v === 'boolean') set(`${TRAVEL_PREFIX}${name}`, v);
  return stable(e);
}

// ---------------------------------------------------------------------------
// The workspaces you are in, for your other computers (0376)

/**
 * Each workspace you are in is a setting of its own, `workspace:<id>`, its value sealed (yourWorkspaces.ts: what a
 * computer of yours copies it by, and its name), or null where you are out of it; and each computer of yours that
 * holds it one more, `holder:<id>/<device key>`, its value sealed (that device's name), or null where it was taken
 * off that computer. Apart, so that two computers adding themselves at once both stay: merged as every setting is,
 * the later winning. That it was deleted (0545) is one more, `deleted:<id>`, sealed too (yourWorkspaces.ts): never
 * written with the entry, so that a computer that was off and writes the entry later (a new name, a new secret) does
 * not bring it back (1000 B10). It is kept for good, a few hundred bytes for each workspace deleted, as no computer can
 * tell that no other is still to write the entry. Never given to a page: read apart from your settings
 * (`readWorkspaces`).
 */
const WORKSPACE_PREFIX = 'workspace:';
const HOLDER_PREFIX = 'holder:';
const DELETED_PREFIX = 'deleted:';
/** A workspace's id as the peer layer has it: hex. */
export const WORKSPACE_ID = /^[0-9a-f]{16,128}$/;
/** The most a workspace's sealed entry may take (its records with it). */
const MOST_WORKSPACE = 1024 * 1024;
const MOST_HOLDER = 4 * 1024;
/** The most what is said of its deletion may take, sealed. */
const MOST_DELETED = 1024;

/**
 * A workspace in the store as kept: sealed (null: you are out of it), with when; each holder, sealed (null: taken off
 * it), with when; and what is said of its deletion, sealed (absent: nothing).
 */
export interface StoredWorkspace {
  sealed: string | null;
  at: number;
  holders: { key: string; sealed: string | null; at: number }[];
  deleted?: string;
}

/** The setting names a workspace's entry, a holder and its deletion are kept as: what each is sealed bound to. */
export const workspaceSetting = (id: string) => `${WORKSPACE_PREFIX}${id}`;
export const holderSetting = (id: string, key: string) => `${HOLDER_PREFIX}${id}/${key}`;
export const deletedSetting = (id: string) => `${DELETED_PREFIX}${id}`;

/**
 * The workspaces your store lists, by id, as kept: each sealed (or null), with its holders and what is said of its
 * deletion (one with no entry beside it: as an entry marked out). A holder with neither is passed over.
 */
export function readWorkspaces(textOf: string): Record<string, StoredWorkspace> {
  const kept = entries(textOf);
  const out: Record<string, StoredWorkspace> = {};
  for (const [k, x] of Object.entries(kept)) {
    if (!k.startsWith(WORKSPACE_PREFIX)) continue;
    const id = k.slice(WORKSPACE_PREFIX.length);
    if (WORKSPACE_ID.test(id) && (x.value === null || (typeof x.value === 'string' && x.value.length <= MOST_WORKSPACE))) out[id] = { sealed: x.value, at: x.at, holders: [] };
  }
  for (const [k, x] of Object.entries(kept)) {
    if (!k.startsWith(DELETED_PREFIX)) continue;
    const id = k.slice(DELETED_PREFIX.length);
    if (WORKSPACE_ID.test(id) && typeof x.value === 'string' && x.value.length <= MOST_DELETED) (out[id] ??= { sealed: null, at: 0, holders: [] }).deleted = x.value;
  }
  for (const [k, x] of Object.entries(kept)) {
    if (!k.startsWith(HOLDER_PREFIX)) continue;
    const [id, key, more] = k.slice(HOLDER_PREFIX.length).split('/');
    if (more !== undefined || !id || !key || !out[id] || !isHexKey(key)) continue;
    if (x.value === null || (typeof x.value === 'string' && x.value.length <= MOST_HOLDER)) out[id].holders.push({ key, sealed: x.value, at: x.at });
  }
  return out;
}

/** What changes in the store of the workspaces it lists. */
export interface WorkspacesChange {
  workspaces?: Record<string, string | null>;
  holders?: { id: string; key: string; sealed: string | null }[];
  /**
   * What is said of a workspace's deletion, sealed; `again`: the same said again, with the key now, so dated just after
   * what it says again and not now, or it would win over what another computer said since (that you opened it again).
   */
  deleted?: Record<string, { sealed: string; again?: true }>;
  /**
   * TRANSITION(1088, until 0.41): entries saying the same with less in them, sealed: each only where the one it stands for, by its date (`of`),
   * is there still, and dated just after it and not now, so that what another computer said meanwhile (a new secret)
   * wins, whether it reaches this file before this is written or after.
   */
  leaner?: Record<string, { sealed: string; of: number }>;
}

/**
 * The file with workspaces' entries sealed (a value) or marked out (null), holders sealed or taken off (null), and what
 * is said of a deletion, at `at`. A null for one the file does not have is passed over: there is nothing to take out.
 */
export function changeWorkspaces(textOf: string, change: WorkspacesChange, at: number): string {
  const e = entries(textOf);
  const set = (k: string, value: string | null, most: number) => {
    if (value !== null && (typeof value !== 'string' || value.length > most)) return;
    if (value === null && !e[k]) return;
    e[k] = { value, at: Math.max(at, (e[k]?.at ?? 0) + 1) };
  };
  for (const [id, v] of Object.entries(change.workspaces ?? {})) if (WORKSPACE_ID.test(id)) set(workspaceSetting(id), v, MOST_WORKSPACE);
  for (const [id, v] of Object.entries(change.leaner ?? {})) {
    const had = e[workspaceSetting(id)];
    if (had && had.value !== null && had.at === v.of && v.sealed.length <= MOST_WORKSPACE) e[workspaceSetting(id)] = { value: v.sealed, at: v.of + 1 };
  }
  for (const h of change.holders ?? []) if (WORKSPACE_ID.test(h.id) && isHexKey(h.key)) set(holderSetting(h.id, h.key), h.sealed, MOST_HOLDER);
  for (const [id, d] of Object.entries(change.deleted ?? {})) {
    if (!WORKSPACE_ID.test(id) || d.sealed.length > MOST_DELETED) continue;
    const k = deletedSetting(id);
    e[k] = { value: d.sealed, at: d.again && e[k] ? e[k].at + 1 : Math.max(at, (e[k]?.at ?? 0) + 1) };
  }
  return stable(e);
}

/**
 * The file with these settings, each dated as given, where it has none as late: what a carry moves to another name
 * (0754), said as it was set, so that what was set there since stands, and two computers carrying it say the same.
 */
export function withLater(textOf: string, given: Record<string, Pick<Kept, 'value' | 'at'>>): string {
  const e = entries(textOf);
  for (const [name, k] of Object.entries(given)) if (!e[name] || e[name].at < k.at) e[name] = { value: k.value, at: k.at };
  return stable(e);
}

// ---------------------------------------------------------------------------
// Your servers (0442)

/**
 * Each server paired with you is a setting of its own, `server:<its key>`, its value sealed (serverEntry.ts: its name,
 * where to reach it, when it was paired), or null where it was removed; and each of its fields changed since one more
 * (1000 R5), `server:<its key>/<when paired>/<field>`, with `server:<its key>/off` once it was removed, so that two
 * computers changing different fields at once both keep theirs. Never given to a page: read apart from your settings
 * (`readServerEntries`).
 */
const SERVER_PREFIX = 'server:';
/** A server's key (0099): 32 bytes, as hex. */
export const SERVER_KEY = /^[0-9a-f]{64}$/;
/** What a server's key is followed by in the name of one of its own settings: any field, so that a newer Kuraa's is kept. */
const SERVER_PART = /^\/(?:off|\d{1,16}\/[a-z]{1,20}(?:\/[0-9a-f]{32})?)$/;
const MOST_SERVER = 8 * 1024;
/** The most one field of a server may take, sealed: a list of workspaces, or what it sets for you. */
const MOST_SERVER_FIELD = 512 * 1024;
/** The most a server's setting of this name (less `server:`) may take; none where no server's setting is called so. */
const mostServer = (name: string): number | undefined =>
  SERVER_KEY.test(name) ? MOST_SERVER : SERVER_KEY.test(name.slice(0, 64)) && SERVER_PART.test(name.slice(64)) ? MOST_SERVER_FIELD : undefined;
const serverEntry = (name: string, x: Kept): SealedEntry | undefined => {
  const most = mostServer(name);
  return most === undefined ? undefined : sealedEntry(x, most);
};

/** The setting name a server's entry, or one of its fields', is kept as (by its name less `server:`): what it is sealed bound to. */
export const serverSetting = (name: string) => `${SERVER_PREFIX}${name}`;

/** Whether a setting is a server's: its entry, or one of its fields. */
export const isServerSetting = (setting: string) => setting.startsWith(SERVER_PREFIX);

/** The keys of the servers your store lists (none removed), as kept: neither judged (0661: readServerEntries) nor opened. */
export function readServers(textOf: string): string[] {
  return Object.entries(readServerEntries(textOf)).flatMap(([name, e]) => (e.sealed !== null && SERVER_KEY.test(name) ? [name] : []));
}

/**
 * Each server's entry and fields, as kept (0661: with who signed it, to be judged by the reader), by name less `server:`:
 * the server's key, or its key and which of its settings (serverEntry.ts); null where taken away.
 */
export function readServerEntries(textOf: string): Record<string, SealedEntry> {
  const out: Record<string, SealedEntry> = {};
  for (const [k, x] of Object.entries(entries(textOf))) {
    if (!k.startsWith(SERVER_PREFIX)) continue;
    const name = k.slice(SERVER_PREFIX.length);
    const e = serverEntry(name, x);
    if (e) out[name] = e;
  }
  return out;
}

/**
 * A server's setting as it is to be written: sealed, or null, taken away. `after`: dated after that too, which it is to
 * count over. `again`: the same said again, with the settings key now, so dated just after what it says again and not
 * now, or it would win over what another computer said since. `at`: the same said under another name, dated as it was.
 */
export type ServerWrite = string | null | { sealed: string; after?: number; again?: true; at?: number };

/**
 * The file with servers' settings, by name less `server:`, sealed (a value) or taken away (null), at `at`; each signed
 * where `sign` is given (0661). A null for one it does not have is passed over.
 */
export function changeServers(textOf: string, change: Record<string, ServerWrite>, at: number, sign?: SignEntry): string {
  const e = entries(textOf);
  for (const [name, w] of Object.entries(change)) {
    const { sealed: v, after = 0, again, at: dated = at } = w !== null && typeof w === 'object' ? w : { sealed: w };
    const most = mostServer(name);
    if (most === undefined || (v !== null && (typeof v !== 'string' || v.length > most))) continue;
    const k = serverSetting(name);
    if (v === null && !e[k]) continue;
    const next = (e[k]?.at ?? 0) + 1;
    const t = again ? next : Math.max(dated, next, after + 1);
    e[k] = { value: sealedValue(k, v, t, sign), at: t };
  }
  return stable(e);
}

// ---------------------------------------------------------------------------
// Since when your sealed settings are signed (0661)

/**
 * `settings-signed`: since when your computers sign the sealed settings they write (credentials, servers), said and
 * signed by the computer that said it (`settingsSignedText`). An entry unsigned and dated from then on is no computer of
 * yours' (a server device's, or a Kuraa from before), and is not taken. Since when is in the value, not the entry's date, so that
 * an entry dated far ahead moves nothing.
 */
const SETTINGS_SIGNED = 'settings-signed';

/** Since when, as kept, and who said it; null where none is (or not of the form). */
export function readSettingsSigned(textOf: string): { since: number; by: string; sig: string } | null {
  const v = entries(textOf)[SETTINGS_SIGNED]?.value;
  return isObject(v) && Number.isSafeInteger(v.since) && (v.since as number) > 0 && isHexKey(v.by) && isSignature(v.sig) ? { since: v.since as number, by: v.by, sig: v.sig } : null;
}

/** The file with since when said, at `at`. */
export function changeSettingsSigned(textOf: string, said: { since: number; by: string; sig: string }, at: number): string {
  const e = entries(textOf);
  e[SETTINGS_SIGNED] = { value: { since: said.since, by: said.by, sig: said.sig }, at: Math.max(at, (e[SETTINGS_SIGNED]?.at ?? 0) + 1) };
  return stable(e);
}

/**
 * `settings-all-signed` (0673): since when your computers sign every setting they write, as `settings-signed` says it
 * for what they seal (`settingsAllSignedText`). An entry of any other kind unsigned and dated from then on is a server device's,
 * or a Kuraa's from before, and is not taken.
 */
export const ALL_SIGNED = 'settings-all-signed';

/** Since when every setting is signed, as kept, and who said it; null where none is. */
export function readSettingsAllSigned(textOf: string): { since: number; by: string; sig: string } | null {
  const v = entries(textOf)[ALL_SIGNED]?.value;
  return isObject(v) && Number.isSafeInteger(v.since) && (v.since as number) > 0 && isHexKey(v.by) && isSignature(v.sig) ? { since: v.since as number, by: v.by, sig: v.sig } : null;
}

/** The file with since when every setting is signed said, at `at`. */
export function changeSettingsAllSigned(textOf: string, said: { since: number; by: string; sig: string }, at: number): string {
  const e = entries(textOf);
  e[ALL_SIGNED] = { value: { since: said.since, by: said.by, sig: said.sig }, at: Math.max(at, (e[ALL_SIGNED]?.at ?? 0) + 1) };
  return stable(e);
}

// ---------------------------------------------------------------------------
// The settings key (0454)

/**
 * What is sealed in your store is sealed with the settings key (sealing.ts), which reaches each computer of yours sealed
 * to that computer's box key. Three kinds of setting, each merged as every setting is, the later winning:
 * - `settings-key`: which key is sealed with now (its id, `keyId`) and which signing key made it so, signed by that key
 *   with the time it is dated by (0655: `sig`; one from before is said unsigned);
 * - `box:<signing key>`: a computer's box key (X25519, its public half), and that signing key's signature over it, so
 *   that no one but that computer names where the key is sealed to it;
 * - `settings-key-for:<signing key>`: the settings key sealed to that computer's box key, and its id; since 0655 also
 *   the box it was sealed to and the signing key that sealed it, whose signature it carries (`box`, `by`, `sig`);
 * - `settings-key-backup`: the settings key sealed to your backup key's X-Wing half (0806, step 1), as one sealed to a
 *   computer is, so that your recovery key alone opens a copy of your store. A Kuraa from before reads none such.
 * Never given to a page.
 */
const KEY_NOW = 'settings-key';
const KEY_FOR_PREFIX = 'settings-key-for:';
const BOX_PREFIX = 'box:';
// TRANSITION(1058, until 0.41): a request for a new settings key, as a Kuraa from before wrote one in your store; read
// no more, and named here only so that it is taken for no setting of yours (settingKind).
const KEY_ANEW = 'settings-key-anew';
const KEY_BACKUP = 'settings-key-backup';
const KEY_ID = /^[0-9a-f]{16}$/;

/** The settings key's entries, as kept. */
export interface StoredKeys {
  /**
   * Which key is sealed with now (null: none said yet, or not of its form: one unsigned, from before 0655, too), which
   * signing key said so, when, and its signature over them (settingsKeyNowText).
   */
  current: { id: string; by: string; at: number; sig: string } | null;
  /** When `settings-key` is dated, whatever it holds (0 where there is none): a new one is dated after it. */
  currentAt: number;
  /** The key sealed to each computer's box key, by its signing key. */
  sealedFor: Record<string, SealedFor>;
  /**
   * Each computer's box key, by its signing key, with that key's signature over it; and its X-Wing key with its word for
   * it (0755: xwingKeyMessage), where it says one, which your identity's holder names (xwingNamed.ts). A Kuraa from
   * before reads the box alone.
   */
  boxes: Record<string, BoxSaid>;
  /** The key sealed to your backup key's X-Wing half (0806, step 1), signed by the computer that sealed it; null where none. */
  backup: Required<SealedFor> | null;
}

/** A computer's box key in your settings, and its X-Wing key where it says one (0755). */
export interface BoxSaid {
  box: string;
  proof: string;
  xwing?: string;
  xwingProof?: string;
}

const XWING_KEY = /^[0-9a-f]{2432}$/;

/** What the settings key may be sealed to (SealedFor's box): a box key, or an X-Wing key (0755). */
const sealedToKey = (v: unknown): v is string => isHexKey(v) || (typeof v === 'string' && XWING_KEY.test(v));

/** What the settings key sealed to a computer may be, as text: to an X-Wing key, about 1.6 KB. */
const MOST_SEALED_KEY = 2048;
/** A box entry as kept: its X-Wing key only with its word, both of their form. */
const boxSaid = (v: { box: string; proof: string; xwing?: unknown; xwingProof?: unknown }): BoxSaid => ({
  box: v.box,
  proof: v.proof,
  ...(typeof v.xwing === 'string' && XWING_KEY.test(v.xwing) && isSignature(v.xwingProof) ? { xwing: v.xwing, xwingProof: v.xwingProof } : {}),
});

/**
 * The settings key sealed to one computer: its id and what was sealed; since 0655 the box it was sealed to, and the
 * signing key that sealed it with its signature (sealedForText). One from before has none of these three. Since 0755 the
 * "box" may be the computer's X-Wing key (2432 hex), what is sealed `xwing-2` (0802): a Kuraa from before reads none such.
 */
export interface SealedFor {
  id: string;
  sealed: string;
  box?: string;
  by?: string;
  sig?: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The settings key's entries your store holds. */
export function readKeys(textOf: string): StoredKeys {
  const out: StoredKeys = { current: null, currentAt: 0, sealedFor: {}, boxes: {}, backup: null };
  for (const [k, x] of Object.entries(entries(textOf))) {
    const v = x.value;
    if (k === KEY_NOW) {
      out.currentAt = x.at;
      if (isObj(v) && typeof v.id === 'string' && KEY_ID.test(v.id) && isHexKey(v.by) && isSignature(v.sig)) out.current = { id: v.id, by: v.by, at: x.at, sig: v.sig };
    } else if (k.startsWith(KEY_FOR_PREFIX)) {
      const sig = k.slice(KEY_FOR_PREFIX.length);
      if (isHexKey(sig) && isObj(v) && typeof v.id === 'string' && KEY_ID.test(v.id) && typeof v.sealed === 'string' && v.sealed.length <= MOST_SEALED_KEY) {
        out.sealedFor[sig] = { id: v.id, sealed: v.sealed, ...(sealedToKey(v.box) && isHexKey(v.by) && isSignature(v.sig) ? { box: v.box, by: v.by, sig: v.sig } : {}) };
      }
    } else if (k.startsWith(BOX_PREFIX)) {
      const sig = k.slice(BOX_PREFIX.length);
      if (isHexKey(sig) && isObj(v) && isHexKey(v.box) && isSignature(v.proof)) out.boxes[sig] = boxSaid({ ...v, box: v.box, proof: v.proof });
    } else if (k === KEY_BACKUP) {
      if (isObj(v) && typeof v.id === 'string' && KEY_ID.test(v.id) && typeof v.sealed === 'string' && v.sealed.length <= MOST_SEALED_KEY && typeof v.box === 'string' && XWING_KEY.test(v.box) && isHexKey(v.by) && isSignature(v.sig)) {
        out.backup = { id: v.id, sealed: v.sealed, box: v.box, by: v.by, sig: v.sig };
      }
    }
  }
  return out;
}

/** A change to the settings key's entries: each given set (or, as null, taken away), the rest as they are. */
export interface KeysChange {
  /** Dated by `at` as it is signed (`sig`, settingsKeyNowText): kept only where that is after what the file has. */
  current?: { id: string; by: string; at: number; sig: string };
  sealedFor?: Record<string, Required<SealedFor> | null>;
  boxes?: Record<string, BoxSaid | null>;
  /** The key sealed to your backup key's X-Wing half (0806), or, as null, taken away. */
  backup?: Required<SealedFor> | null;
}

/** The file with the settings key's entries changed, at `at` (the key sealed with now, at its own). */
export function changeKeys(textOf: string, change: KeysChange, at: number): string {
  const e = entries(textOf);
  const set = (k: string, value: unknown) => {
    if (value === null && !e[k]) return;
    e[k] = { value, at: Math.max(at, (e[k]?.at ?? 0) + 1) };
  };
  const c = change.current;
  // Dated as signed, never again: a later one meanwhile (another computer's) is the one, and this one is not said.
  if (c && KEY_ID.test(c.id) && isHexKey(c.by) && isSignature(c.sig) && Number.isSafeInteger(c.at) && c.at > (e[KEY_NOW]?.at ?? 0)) e[KEY_NOW] = { value: { id: c.id, by: c.by, sig: c.sig }, at: c.at };
  for (const [sig, v] of Object.entries(change.sealedFor ?? {})) {
    if (isHexKey(sig)) set(`${KEY_FOR_PREFIX}${sig}`, v && KEY_ID.test(v.id) && sealedToKey(v.box) && isHexKey(v.by) && isSignature(v.sig) ? { id: v.id, sealed: v.sealed, box: v.box, by: v.by, sig: v.sig } : null);
  }
  for (const [sig, v] of Object.entries(change.boxes ?? {})) if (isHexKey(sig)) set(`${BOX_PREFIX}${sig}`, v && isHexKey(v.box) ? boxSaid(v) : null);
  const b = change.backup;
  if (b !== undefined) set(KEY_BACKUP, b && KEY_ID.test(b.id) && XWING_KEY.test(b.box) && isHexKey(b.by) && isSignature(b.sig) ? { id: b.id, sealed: b.sealed, box: b.box, by: b.by, sig: b.sig } : null);
  return stable(e);
}

// ---------------------------------------------------------------------------
// Your devices stated afresh (0702), no longer (0727)

/**
 * `statement:<signing key>`: a device's statement as one of your devices (0702), which your identity's holder wrote for
 * a device vouched for before statements once you confirmed it. Since 0712 step 5 such a device is in none of your
 * workspaces, your settings among them, so it could never take one: confirming is gone (0727), and nothing writes or
 * reads these. One written before is kept as it is, judged as the proof it carries (settingKind), not signed again.
 */
const STATEMENT_PREFIX = 'statement:';

// ---------------------------------------------------------------------------
// Your personal backups (0422)

/**
 * Each personal backup of a workspace is a setting of its own, `backup:<workspace id>/<name>`: its kind (the feature
 * that describes it and its kind there, `sync-git.git`) and its address, or null once it was removed. By the
 * workspace's own id, the same on each of your computers, so that each keeps the same backups;
 * apart, so that two computers adding one at once both keep theirs. Not sealed: a server device reads them (0382, 0384). An
 * address never carries a password: its site's token is a credential.
 */
const BACKUP_PREFIX = 'backup:';
/** A backup's name, as its address makes it (`online-ada-notes`): its remote's, where one is made for it. */
export const BACKUP_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
/** A kind of backup: its feature's id (its publisher's with it: `acme.words`), a dot, and the kind's own id there (`sync-git.git`). */
export const BACKUP_KIND = /^[a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)?\.[a-z0-9][a-z0-9-]*$/;
/**
 * Whether a kind of backup is copied from: where its feature (`acme.words` of `acme.words.git`) is on for you, as the page
 * reads your choices (feature-kit's `onForYou`, 1000 R7), by the feature as it is here (`features`); one not here is on
 * unless you turned it off.
 */
export const backupKindOn = (choices: PersonChoices, features: readonly SwitchedFeature[] = []) => (kind: string): boolean => {
  const id = pointOwner(kind);
  return onForYou(features.find((f) => f.id === id) ?? { id, onByDefault: true }, choices);
};
const MOST_ADDRESS = 2048;

/**
 * A repository Kuraa made for a backup (0466), as the site knows it (0544): the site, and the id the site gave it, the
 * same while it is renamed or moved. Kept so that only one Kuraa made is ever deleted from Kuraa, and that one alone.
 */
export interface MadeRepository {
  site: string;
  id: string;
}

/** One personal backup as your settings keep it. */
export interface StoredBackup {
  /** The workspace's own id. */
  workspace: string;
  name: string;
  kind: string;
  url: string;
  /** Where Kuraa made its repository (0544): which, on which site. */
  made?: MadeRepository;
}

/** An address as it may be kept and shown: no user:password@ in it. */
export function shownUrl(url: string): string {
  return url.trim().replace(/^([a-z][a-z0-9+.-]*:\/\/)[^@/]*@/i, '$1');
}

/** A site as tokens are kept by (`github.com`, `example.org_8443`), and a site's id for a repository: short, plain. */
const MADE_SITE = /^[a-z0-9.-]+(_\d+)?$/i;
const MADE_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const madeOf = (v: unknown): MadeRepository | undefined =>
  isObject(v) && typeof v.site === 'string' && typeof v.id === 'string' && MADE_SITE.test(v.site) && v.site.length <= 255 && MADE_ID.test(v.id) ? { site: v.site, id: v.id } : undefined;

const backupOf = (workspace: string, name: string, v: unknown): StoredBackup | null => {
  if (!isObject(v) || typeof v.kind !== 'string' || typeof v.url !== 'string') return null;
  if (!BACKUP_KIND.test(v.kind) || !v.url.trim() || v.url.length > MOST_ADDRESS) return null;
  const made = madeOf(v.made);
  return { workspace, name, kind: v.kind, url: shownUrl(v.url), ...(made ? { made } : {}) };
};

/** The backups your settings keep, every workspace's (those removed left out), by workspace and then name. */
export function readBackups(textOf: string): StoredBackup[] {
  const out: StoredBackup[] = [];
  for (const [k, x] of Object.entries(entries(textOf))) {
    if (!k.startsWith(BACKUP_PREFIX)) continue;
    const [workspace, name, more] = k.slice(BACKUP_PREFIX.length).split('/');
    if (more !== undefined || !workspace || !name || !WORKSPACE_ID.test(workspace) || !BACKUP_NAME.test(name)) continue;
    const b = backupOf(workspace, name, x.value);
    if (b) out.push(b);
  }
  return out.sort((a, b) => a.workspace.localeCompare(b.workspace) || a.name.localeCompare(b.name));
}

/** A backup added or changed (`backup`), or removed (null). */
export interface BackupChange {
  workspace: string;
  name: string;
  backup: { kind: string; url: string; made?: MadeRepository } | null;
}

/** The file with backups added, changed or removed, at `at`. One it does not have is not removed; one as it is, not dated again. */
export function changeBackups(textOf: string, change: readonly BackupChange[], at: number): string {
  const e = entries(textOf);
  for (const c of change) {
    if (!WORKSPACE_ID.test(c.workspace) || !BACKUP_NAME.test(c.name)) continue;
    const k = `${BACKUP_PREFIX}${c.workspace}/${c.name}`;
    const b = c.backup && backupOf(c.workspace, c.name, c.backup);
    if (c.backup && !b) continue;
    if (!b && !e[k]) continue;
    const value = b ? { kind: b.kind, url: b.url, ...(b.made ? { made: b.made } : {}) } : null;
    if (e[k] && stable(e[k].value) === stable(value)) continue;
    e[k] = { value, at: Math.max(at, (e[k]?.at ?? 0) + 1) };
  }
  return stable(e);
}

// ---------------------------------------------------------------------------
// Lines of Health you dismissed (1157)

/**
 * `dismissed:<workspace id>/<change>`: a change to who may do what that had no effect, whose line in the workspace's
 * Health you dismissed (0937), on whichever device. A setting for each, so that two dismissed at once are both kept.
 */
const DISMISSED_PREFIX = 'dismissed:';
const CHANGE_ID = /^[0-9a-f]{64}$/;

/** The changes whose lines you dismissed in a workspace, by their IDs. */
export function readDismissed(textOf: string, workspace: string): string[] {
  const of = `${DISMISSED_PREFIX}${workspace}/`;
  return Object.entries(entries(textOf)).filter(([k, x]) => k.startsWith(of) && x.value === true && CHANGE_ID.test(k.slice(of.length))).map(([k]) => k.slice(of.length));
}

/** The file with a change's line dismissed, at `at`. */
export function dismissChange(textOf: string, workspace: string, change: string, at: number): string {
  if (!WORKSPACE_ID.test(workspace) || !CHANGE_ID.test(change)) return textOf;
  const e = entries(textOf);
  const k = `${DISMISSED_PREFIX}${workspace}/${change}`;
  if (e[k]?.value === true) return textOf;
  e[k] = { value: true, at: Math.max(at, (e[k]?.at ?? 0) + 1) };
  return stable(e);
}

/**
 * The file with what another store of yours had (`had`: one put aside, or a lost identity's, 0752) where this one has
 * nothing of it yet: your settings, and with `backups` those too, as set when the last of them was (1093). What is sealed
 * there, and its workspaces, are not brought: each is said again by the device that has it.
 */
export function fillYou(textOf: string, had: string, o: { backups?: boolean } = {}): string {
  const at = lastSet(had);
  const filled = changeYou(textOf, readYou(had), at, { fill: true });
  if (!o.backups) return filled;
  const there = entries(filled);
  const lacking = readBackups(had).filter((b) => !there[`${BACKUP_PREFIX}${b.workspace}/${b.name}`]);
  return changeBackups(filled, lacking.map(({ workspace, name, kind, url, made }) => ({ workspace, name, backup: { kind, url, ...(made ? { made } : {}) } })), at);
}

// ---------------------------------------------------------------------------
// Who may write which (0673)

/**
 * A setting's kind, as your computers judge who wrote it (settingsTaken.ts):
 * - `proof`: the settings key's entries and the times your computers sign from, each carrying its own proof, checked
 *   where it is read (settingsKeys.ts, settingsSigned.ts); a server device asks for a new key (0660); a device's statement
 *   (0702, written no longer: 0727), signed by your identity;
 * - `sealed`: a credential or a server, signed in its value by the computer that sealed it (0661);
 * - `held`: a workspace of yours and who holds it (0376), which a server device says of the workspaces it holds (0583);
 * - `said`: every other, your settings themselves, that a workspace of yours was deleted (1000 B10), and any kind a newer
 *   Kuraa adds: taken only as a key of yours signed it.
 */
export type SettingKind = 'proof' | 'sealed' | 'held' | 'said';

export function settingKind(name: string): SettingKind {
  if (name === KEY_NOW || name === KEY_ANEW || name === SETTINGS_SIGNED || name === ALL_SIGNED || name.startsWith(KEY_FOR_PREFIX) || name.startsWith(BOX_PREFIX) || name.startsWith(STATEMENT_PREFIX)) return 'proof';
  if (name.startsWith(CREDENTIAL_PREFIX) || name.startsWith(SERVER_PREFIX)) return 'sealed';
  if (name.startsWith(WORKSPACE_PREFIX) || name.startsWith(HOLDER_PREFIX)) return 'held';
  return 'said';
}
