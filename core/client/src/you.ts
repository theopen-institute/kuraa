// Your settings, kept by the hub where it keeps them (decision 0205): in a workspace of your own, kept in step among
// your computers. The page asks for them as the hub becomes known, filling in the store with what this browser kept
// before (only where the store has nothing yet: a computer joining takes your settings), applies what another
// computer of yours changed as it is told (0204's feed), and sends each change made here. Where the hub does not
// keep them (a host that is not yours, or one not given a store), the page keeps them, as before.
//
// **Set differently on this device** (0201, step 2; shown as 1085 has it): a setting of yours may be overridden here.
// Its value is then kept in this browser alone (`kuraa:you-here`, through the feature kit's storage, so each person
// signed in has their own: 0173), applied over yours, and never sent; given up again, yours applies.
//
// **A component's settings for you set otherwise** (0669): in a workspace (`featuresIn`, yours, sent), or on this device
// (`kuraa:you-features-here`, this browser's), each what differs from your default there (youLayers.ts); a component
// given them laid for the open workspace on this device, and told as that workspace changes. Only where your settings
// follow you (kept, not only read).
//
// **Only read** (0582): where the hub reads your settings as another process on its computer keeps them (`pnpm dev`,
// as the desktop app keeps them), they are shown, and a change made here is kept in this browser alone
// (`kuraa:you-read-only`), laid over them, never sent.
import { ref, shallowRef, watch } from 'vue';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import type { PageYou } from '@kuraa-writer/page-kit';
import { asAwaited, heldOf, holdsNothing, keepHeld, lessThan, loadHeld, over, without, type Held } from './youHeld.js';
import { differences, layered, routed, type Differences, type YouPlace } from './youLayers.js';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { ApiError, type HubApi, type YouSettings } from './api.js';
import type { SetBy } from './hubApi.js';
import { settingsAwaited } from './hubYourSettings.js';
import { useShellState } from './shellState.js';

export interface YouOptions {
  /** Whether the hub's person is the page's (its owner, 0047). */
  owner: () => boolean;
  /** Your settings as this page has them now (kept in this browser). */
  local: () => YouSettings;
  /** Apply your settings: the hub's, with this device's overrides over them. */
  apply: (s: YouSettings) => void;
  /** The open workspace, as `featuresIn` names it (0669: as 0657's exceptions do); null with none open. */
  workspaceKey?: () => string | null;
}

/** A setting of yours this page has (yourSettings.ts): as it is now, and taken as another device of yours set it. */
export interface YouRow<T> {
  now: () => T | undefined;
  take: (value: T) => void;
}
export type YouRows = { [K in YouKey]?: YouRow<NonNullable<YouSettings[K]>> };

/** Your settings as `rows` have them, and applied to each of them it names: `useYou`'s `local` and `apply`. */
export function walked(rows: YouRows): Pick<YouOptions, 'local' | 'apply'> {
  const all = Object.entries(rows) as [YouKey, YouRow<unknown>][];
  return {
    local: () => Object.fromEntries(all.map(([k, r]) => [k, r.now()]).filter(([, v]) => v !== undefined)) as YouSettings,
    apply: (s) => {
      for (const [k, r] of all) if (s[k] !== undefined && s[k] !== null) r.take(s[k]);
    },
  };
}

/** Where a component's settings for you are set otherwise (0669): on this device, and in which workspaces. */
export interface FeatureSetOtherwise {
  here: boolean;
  in: string[];
}

/**
 * Settings' view of where a component's settings for you may be set (0669): the workspaces of this hub to offer, by
 * their key (as 0657's exceptions name them); where a component's are set otherwise; its settings as a place has them,
 * for its panel to draw (`SettingsPanelFrame.you`); and a place's given up.
 */
export interface YouPlacesView {
  workspaces: { key: string; name: string }[];
  set: (id: string) => FeatureSetOtherwise;
  at: (id: string, place: YouPlace) => PageYou;
  reset: (id: string, place: YouPlace) => void;
}

/** A setting of yours, by its name. */
export type YouKey = keyof YouSettings;

/** Your settings set differently on this device, for Settings to show and change (0239); given only where yours follow you (0205). */
export interface DeviceOverrides {
  /** The settings set differently here. */
  on: YouKey[];
  /** Your settings as your other devices have them. */
  yours: YouSettings;
  /** Set one differently here (its value now kept here alone), or give that up (yours applies again). */
  toggle: (key: YouKey, on: boolean) => void;
}

const HERE_KEY = 'kuraa:you-here';
/** Changes made here while the hub only reads your settings (0582): laid over them, in this browser alone. */
const READ_ONLY_KEY = 'kuraa:you-read-only';
/** A feature's settings for you, where the hub does not keep your settings: in this browser (0205, part 4). */
export const featureKey = (id: string) => `kuraa:you-feature:${id}`;
/** A component's settings for you set otherwise on this device (0669), by component: what differs from your default. */
const FEATURES_HERE_KEY = 'kuraa:you-features-here';
/**
 * Components' settings for you as the hub last kept them (0857), in this browser: read in their place until it answers
 * again, so that a component is drawn as you left it from its start (the file tree's folders closed), not first as with
 * none and then again a moment later, as they come (on a phone, a second or more after the files).
 */
const KNOWN_KEY = 'kuraa:you-features-known';
type Known = Pick<YouSettings, 'features' | 'featuresIn'>;

function loadKnown(): Known | null {
  try {
    const v = JSON.parse(browserStorage().local.get(KNOWN_KEY) ?? 'null') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Known) : null;
  } catch {
    return null;
  }
}

function loadFeaturesHere(): Record<string, Differences> {
  try {
    const v = JSON.parse(browserStorage().local.get(FEATURES_HERE_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Differences>) : {};
  } catch {
    return {};
  }
}

/** Each component's settings set otherwise in each workspace (`featuresIn`), by component: as JSON, to tell which changed. */
function inByFeature(s: YouSettings): Map<string, string> {
  const by = new Map<string, Record<string, unknown>>();
  for (const [ws, m] of Object.entries(s.featuresIn ?? {})) for (const [id, d] of Object.entries(m)) if (d) by.set(id, { ...by.get(id), [ws]: d });
  return new Map([...by].map(([id, m]) => [id, JSON.stringify(m)]));
}

/** This device's overrides, as kept. */
function loadHere(): YouSettings {
  try {
    const v = JSON.parse(browserStorage().local.get(HERE_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as YouSettings) : {};
  } catch {
    return {};
  }
}

/** What to fill the store with from this browser: what was set here (an empty name or email is none). */
export function fillable(s: YouSettings): YouSettings {
  return Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined && v !== '')) as YouSettings;
}

/** Whether the hub refused a change, which asked again it would refuse again; not reached, or not able to now: false. */
const refusedFor = (e: unknown): boolean => e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;

/** Takes the window's shared state (0635): the hub the page uses. */
export function useYou(o: YouOptions) {
  const { hubApi } = useShellState();
  /** The hub keeps your settings: changes go to it. */
  const kept = ref(false);
  /** The hub only reads them (0582): changes stay in this browser (`readHere`). */
  const readOnly = ref(false);
  /** What the server keeping your identity sets for you (0699), as the hub says with them: laid over them as drawn. */
  const setBy = shallowRef<SetBy | null>(null);
  let readHere: YouSettings = loadReadHere();
  /** This device's overrides (Only on this device). */
  const here = ref<YouSettings>(loadHere());
  /** Your settings as the hub keeps them, as last heard; `everywhere`, the same for the page to show. */
  let yours: YouSettings = {};
  const everywhere = shallowRef<YouSettings>({});
  /** What was applied last, so that asking again applies only a change. */
  let last = '';
  let asking: HubApi | null = null;
  /**
   * Requests to the hub, numbered as sent, and the newest change's number: an answer to asking that was sent before
   * a change is older than it, and is dropped (the change's own answer is newer). The changes not answered yet, by
   * number, laid over an answer to asking, which the hub may have given before it had them.
   */
  let sent = 0;
  let newestChange = 0;
  const unanswered = new Map<number, Held>();
  /** Those of them the hub did not get (not reached, 1000 S8): sent again once it answers. */
  const unsent = new Set<number>();
  /**
   * Changes made here before the hub said that it keeps your settings (1000 C3), oldest first; and those of an earlier
   * page it never had (1091). Laid over its answer and sent then, or they were undone by it. A component's as what was
   * changed alone, as it is not known yet what else the hub keeps of it (sent whole, it would take the rest away).
   */
  let early: Held[] = loadHeld();
  /** Your settings are awaited from another device of yours (1018), as the hub last said: it has none of them yet. */
  let awaiting = false;
  /** Askings of the hub on their way. */
  let onItsWay = 0;
  /**
   * Whether the hub asked has said if it keeps your settings (1090): not where it was not reached, or has them not open
   * yet. Until it says, what was last known is shown and what is changed waits for it, as while an asking is on its way.
   */
  let said = false;
  const notSaid = () => !!asking && asking === hubApi.value && (onItsWay > 0 || !said);
  /** Components' settings set otherwise on this device (0669). */
  const featuresHere = ref<Record<string, Differences>>(loadFeaturesHere());
  /** Told, by feature, when its settings for you change (here, or on another computer of yours). */
  const featureListeners = new Set<(id: string) => void>();
  /** Until the hub answers: components' settings as it last kept them (KNOWN_KEY); null once it has, or where none were. */
  let known = loadKnown();
  const told = (ids: Iterable<string>) => {
    for (const id of ids) for (const fn of [...featureListeners]) fn(id);
  };

  function show() {
    const s = { ...yours, ...here.value };
    const text = JSON.stringify(s);
    if (text === last) return;
    last = text;
    o.apply(s);
  }

  function take(s: YouSettings) {
    // Each feature whose settings for you changed, told: from those last kept, where they were read until now.
    const before: Known = known ?? yours;
    known = null;
    browserStorage().local.set(KNOWN_KEY, JSON.stringify({ features: s.features ?? {}, featuresIn: s.featuresIn ?? {} }));
    const was = before.features ?? {};
    const now = s.features ?? {};
    const changed = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((id) => JSON.stringify(was[id] ?? null) !== JSON.stringify(now[id] ?? null));
    // And each whose settings set otherwise in a workspace changed (0669).
    const [wasIn, nowIn] = [inByFeature(before as YouSettings), inByFeature(s)];
    for (const id of new Set([...wasIn.keys(), ...nowIn.keys()])) if (wasIn.get(id) !== nowIn.get(id) && !changed.includes(id)) changed.push(id);
    yours = s;
    everywhere.value = s;
    show();
    told(changed);
  }

  /** `yours` with a change made here: a feature's settings merged with the others', null taking them away. */
  function withChange(s: YouSettings, c: YouSettings): YouSettings {
    const next = { ...s, ...c };
    if (c.features) {
      const features = { ...s.features, ...c.features };
      for (const [id, v] of Object.entries(features)) if (v === null) delete features[id];
      next.features = features;
    }
    // Set otherwise in a workspace (0669): by workspace, then by feature; null taking a feature's away there.
    if (c.featuresIn) {
      const all = { ...s.featuresIn };
      for (const [ws, m] of Object.entries(c.featuresIn)) {
        const one = { ...all[ws], ...m };
        for (const [id, v] of Object.entries(one)) if (v === null) delete one[id];
        if (Object.keys(one).length) all[ws] = one;
        else delete all[ws];
      }
      next.featuresIn = all;
    }
    return next;
  }

  /** `s` with the changes made here that the hub has not answered yet. */
  function withUnanswered(s: YouSettings): YouSettings {
    let next = s;
    for (const h of unanswered.values()) next = withChange(next, over(next, h));
    return next;
  }

  function saveHere() {
    browserStorage().local.set(HERE_KEY, JSON.stringify(here.value));
  }

  /** What the hub does not have yet, kept in this browser (1091): a page closed before then loses none of it. */
  const keep = () => keepHeld([...unanswered.values(), ...early]);

  /** A change made here, held until the hub says whether it keeps your settings. */
  function hold(made: Held) {
    const h = awaiting ? asAwaited(made) : made;
    if (holdsNothing(h)) return;
    early = [...early.map((was) => lessThan(was, h)).filter((was) => !holdsNothing(was)), h];
    keep();
  }

  /** The hub waits for your settings from another device of yours: until they are here, what was last known, and what is changed held. */
  function awaited() {
    kept.value = false;
    readOnly.value = false;
    said = false;
    awaiting = true;
    known ??= loadKnown();
    early = [...unanswered.values(), ...early].map(asAwaited).filter((h) => !holdsNothing(h));
    unanswered.clear();
    unsent.clear();
    keep();
  }

  /** Changed here before the hub said that it does not keep your settings: components' settings kept in this browser, as those are. */
  function keepEarly() {
    const changed = early;
    early = [];
    keep();
    for (const h of changed) for (const [id, d] of Object.entries(h.components)) keepInBrowser(id, layered(defaultSettings(id), d));
  }

  /** Not kept by the hub: components' settings as last kept there no longer read, but those of this browser (0205). */
  function forgetKnown() {
    if (!known) return;
    const ids = new Set([...Object.keys(known.features ?? {}), ...inByFeature(known as YouSettings).keys()]);
    known = null;
    browserStorage().local.remove(KNOWN_KEY);
    told(ids);
  }

  /** Ask the hub for your settings; `fill`: first sending what this browser kept (not what is this device's alone). */
  async function load(fill = false): Promise<void> {
    const hub = hubApi.value;
    if (!hub || !o.owner()) {
      kept.value = false;
      return;
    }
    if (asking !== hub) {
      // Another hub than the one asked: what was changed for that one is not for this. At first, what was kept is.
      if (asking) {
        early = [];
        unanswered.clear();
        unsent.clear();
        keep();
      }
      said = false;
      awaiting = false;
    }
    asking = hub;
    // Not answered yet by this hub: filled as at first, whoever asks.
    const filling = fill || !said;
    const n = ++sent;
    onItsWay++;
    try {
      const r = await hub.yourSettings.youAsKept(filling ? without(fillable(o.local()), Object.keys(here.value)) : undefined);
      if (asking !== hub) return;
      if (r === 'awaited') return awaited();
      said = true;
      awaiting = false;
      if (!r) {
        kept.value = false;
        readOnly.value = false;
        forgetKnown();
        keepEarly();
        return;
      }
      kept.value = true;
      readOnly.value = r.readOnly;
      if (JSON.stringify(r.setBy) !== JSON.stringify(setBy.value)) setBy.value = r.setBy;
      // Changed here before it was known to keep them: over its answer, and sent to it now.
      const meanwhile = early;
      early = [];
      // Asked before a change made here: older than it, so not shown (it would undo the change until the next).
      if (n >= newestChange) {
        let answer = r.readOnly ? withChange(r.settings, readHere) : withUnanswered(r.settings);
        for (const h of meanwhile) answer = withChange(answer, over(answer, h));
        take(answer);
      }
      // Changes that did not reach it, sent again.
      const again = r.readOnly ? [] : [...unsent].sort((a, b) => a - b).map((k) => unanswered.get(k)!);
      for (const k of unsent) unanswered.delete(k);
      unsent.clear();
      if (r.readOnly) for (const h of meanwhile) change(over(yours, h));
      else for (const h of [...again, ...meanwhile].sort((a, b) => a.at - b.at)) send(hub, h, true);
      keep();
    } catch (e) {
      if (asking !== hub) return;
      // Not kept there (an older host, or none for this hub): the page keeps them. Unreachable, or not open yet: as they are.
      if (e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 400)) {
        said = true;
        awaiting = false;
        kept.value = false;
        readOnly.value = false;
        forgetKnown();
        keepEarly();
      }
    } finally {
      onItsWay--;
    }
  }

  /** A change made here: kept on this device where it is overridden here, else sent to the hub, where it keeps them. */
  function change(c: YouSettings): void {
    const mine = Object.keys(here.value);
    const local = Object.entries(c).filter(([k]) => mine.includes(k));
    if (local.length) {
      here.value = { ...here.value, ...Object.fromEntries(local) };
      saveHere();
    }
    const out = without(c, mine);
    const hub = hubApi.value;
    if (!hub || !Object.keys(out).length) return;
    if (!kept.value) {
      // Whether the hub keeps them not yet known: kept until it says (load).
      if (notSaid()) hold(heldOf(out, defaultSettings));
      return;
    }
    if (readOnly.value) {
      // Only read there (0582): kept in this browser, over your settings as they are read.
      readHere = withChange(readHere, out);
      browserStorage().local.set(READ_ONLY_KEY, JSON.stringify(readHere));
      take(withChange(yours, out));
      return;
    }
    send(hub, heldOf(out, defaultSettings));
  }

  /**
   * A change sent to the hub, which keeps them: laid over what it says until it has answered. `late`: made before now, so
   * sent with when it was, and taken only over what was set before then (1091): another device's change since stays.
   */
  function send(hub: HubApi, made: Held, late = false): void {
    // Of those not answered yet, none sets again what a later one sets: an older one answered or sent again never undoes it.
    let h = made;
    for (const [k, was] of unanswered) {
      if (was.at <= h.at) unanswered.set(k, lessThan(was, h));
      else h = lessThan(h, was);
    }
    const c = over(yours, h);
    if (!Object.keys(c).length) return;
    yours = withChange(yours, c);
    everywhere.value = yours;
    last = JSON.stringify({ ...yours, ...here.value });
    const n = ++sent;
    newestChange = n;
    unanswered.set(n, h);
    keep();
    // The hub's answer, all your settings as it keeps them with this change and those before it, taken (and shown,
    // where it differs: another computer's change) only for the newest change: an older one's lacks those after it.
    void hub.yourSettings.changeYou(c, false, late ? h.at : undefined).then((s) => {
      if (hubApi.value !== hub) return;
      unanswered.delete(n);
      keep();
      if (n === newestChange) take(withUnanswered(s));
    }, (e: unknown) => {
      if (hubApi.value !== hub || !unanswered.has(n)) return;
      if (settingsAwaited(e)) return awaited();
      // Not reached: still changed here, laid over what the hub says, and sent again as it next answers (load).
      if (refusedFor(e)) unanswered.delete(n);
      else unsent.add(n);
      keep();
    });
  }

  /** The hub asked, not yet having said whether it keeps your settings: a change to a component's waits for it (`early`). */
  const waitsForHub = (id: string) => !kept.value && (notSaid() || (asking === hubApi.value && early.some((h) => id in h.components)));

  /** Whether a component's settings may be set otherwise here (0669): where your settings follow you. */
  const placed = () => kept.value && !readOnly.value;
  const openWorkspace = () => o.workspaceKey?.() ?? null;
  const inOf = (ws: string, id: string): Differences | undefined => (yours.featuresIn?.[ws]?.[id] ?? undefined) as Differences | undefined;
  const hereOf = (id: string): Differences | undefined => featuresHere.value[id];

  /** A feature's settings for you (ctx.you): your default, with what is set otherwise in the open workspace and here over it (0669). */
  function featureSettings(id: string): FeatureSettings {
    const dflt = defaultSettings(id);
    const ws = openWorkspace();
    // Before the hub answers: as it last kept them (0857).
    if (known && !kept.value) return layered(dflt, ws ? ((known.featuresIn?.[ws]?.[id] ?? undefined) as Differences | undefined) : undefined, hereOf(id));
    if (!placed()) return dflt;
    return layered(dflt, ws ? inOf(ws, id) : undefined, hereOf(id));
  }

  /** A feature's settings for you as a place has them (0669): your default, with what is set otherwise there. */
  function featureAt(id: string, place: YouPlace): FeatureSettings {
    const dflt = defaultSettings(id);
    if (place.kind === 'yours') return dflt;
    return layered(dflt, place.kind === 'in' ? inOf(place.workspace, id) : hereOf(id));
  }

  /** Where a feature's settings for you are set otherwise (0669); read as Settings draws it (`everywhere`, `featuresHere`). */
  function featureSet(id: string): FeatureSetOtherwise {
    return { here: !!featuresHere.value[id], in: Object.entries(everywhere.value.featuresIn ?? {}).filter(([, m]) => !!m[id]).map(([ws]) => ws) };
  }

  /**
   * A feature's settings set for a place (0669), whole as that place shows them (null: none, as `ctx.you.set` has it),
   * what differs from your default kept there; and it told.
   */
  function setFeatureAt(id: string, place: YouPlace, settings: FeatureSettings | null): void {
    if (place.kind === 'yours') return setFeatureSettingsAs(id, settings);
    const d = differences(defaultSettings(id), settings ?? {});
    if (place.kind === 'in') keepIn(place.workspace, id, d);
    else keepHere(id, d);
    told([id]);
  }

  /** What a place sets otherwise of a feature's settings given up (0669): your default there again. */
  function resetFeatureAt(id: string, place: YouPlace): void {
    if (place.kind === 'yours') return;
    if (place.kind === 'in') keepIn(place.workspace, id, null);
    else keepHere(id, null);
    told([id]);
  }

  /** A feature's settings for you as a place has them, as its panel is given them (`SettingsPanelFrame.you`, 0669). */
  function placeYou(id: string, place: YouPlace): PageYou {
    return {
      get: () => featureAt(id, place),
      set: (settings) => setFeatureAt(id, place, settings),
      onChanged: (fn) => onFeatureSettings((which) => {
        if (which === id) fn(featureAt(id, place));
      }),
    };
  }

  function keepIn(ws: string, id: string, d: Differences | null) {
    change({ featuresIn: { [ws]: { [id]: d } } });
  }
  function keepHere(id: string, d: Differences | null) {
    const next = { ...featuresHere.value };
    if (d) next[id] = d;
    else delete next[id];
    featuresHere.value = next;
    if (Object.keys(next).length) browserStorage().local.set(FEATURES_HERE_KEY, JSON.stringify(next));
    else browserStorage().local.remove(FEATURES_HERE_KEY);
  }

  /** Your default for a feature's settings: the store's where the hub keeps your settings, else this browser's. */
  function defaultSettings(id: string): FeatureSettings {
    if (kept.value) return (yours.features?.[id] ?? {}) as FeatureSettings;
    return layered(known ? ((known.features?.[id] ?? {}) as FeatureSettings) : inBrowser(id), ...early.map((h) => h.components[id]));
  }

  /** A feature's settings for you as this browser keeps them, where the hub keeps none of yours. */
  function inBrowser(id: string): FeatureSettings {
    try {
      const v = JSON.parse(browserStorage().local.get(featureKey(id)) ?? '{}') as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as FeatureSettings) : {};
    } catch {
      return {};
    }
  }

  /**
   * Set a feature's settings for you, whole (null: none), and tell it (ctx.you.set): each setting that changes kept
   * where it comes from, here, the open workspace or your default (0669).
   */
  function setFeatureSettings(id: string, settings: FeatureSettings | null): void {
    if (!placed()) return setFeatureSettingsAs(id, settings);
    const ws = openWorkspace();
    const r = routed({ dflt: defaultSettings(id), workspace: ws ? inOf(ws, id) : null, here: hereOf(id) }, settings);
    if (r.here !== undefined) keepHere(id, r.here);
    if (r.workspace !== undefined && ws) keepIn(ws, id, r.workspace);
    if (r.dflt) return setFeatureSettingsAs(id, Object.keys(r.dflt).length ? r.dflt : null);
    told([id]);
  }

  /** Your default for a feature's settings set, whole (null: none), and it told. */
  function setFeatureSettingsAs(id: string, settings: FeatureSettings | null): void {
    if (kept.value) change({ features: { [id]: settings } });
    else if (waitsForHub(id)) hold(heldOf({ features: { [id]: settings } }, defaultSettings));
    else keepInBrowser(id, settings);
    told([id]);
  }

  /** A feature's settings for you kept in this browser alone, where the hub keeps none of yours. */
  function keepInBrowser(id: string, settings: FeatureSettings | null): void {
    if (settings && Object.keys(settings).length) browserStorage().local.set(featureKey(id), JSON.stringify(settings));
    else browserStorage().local.remove(featureKey(id));
  }

  function onFeatureSettings(fn: (id: string) => void): () => void {
    featureListeners.add(fn);
    return () => featureListeners.delete(fn);
  }

  /**
   * Set differently on this device, or not, for a setting: on, its value now is kept here alone; off, yours applies again (or,
   * where you have none yet, the value here becomes yours).
   */
  function setHere(key: YouKey, on: boolean): void {
    const now = o.local()[key];
    if (on) {
      if (now === undefined) return;
      here.value = { ...here.value, [key]: now };
    } else {
      const next = { ...here.value };
      delete next[key];
      here.value = next;
      if (yours[key] === undefined && now !== undefined) change({ [key]: now });
    }
    saveHere();
    show();
  }

  watch(() => [hubApi.value, o.owner()] as const, () => void load(true), { immediate: true });
  // Another workspace opened (0669): each component with settings set otherwise in either told, as they now differ.
  watch(openWorkspace, (now, was) => {
    const ids = new Set<string>();
    for (const ws of [now, was]) if (ws) for (const id of Object.keys(yours.featuresIn?.[ws] ?? {})) ids.add(id);
    told(ids);
  });

  return { kept, readOnly, setBy, here, everywhere, load, change, setHere, featureSettings, setFeatureSettings, onFeatureSettings, featureAt, setFeatureAt, resetFeatureAt, featureSet, placeYou, featuresHere };
}

/** Changes made in this browser while the hub only reads your settings (0582), as kept. */
function loadReadHere(): YouSettings {
  try {
    const v = JSON.parse(browserStorage().local.get(READ_ONLY_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as YouSettings) : {};
  } catch {
    return {};
  }
}
