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
import { getCurrentScope, onScopeDispose, ref, shallowRef, watch } from 'vue';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import type { PageYou } from '@kuraa-writer/page-kit';
import { heldHere, heldNow, heldWith, hostKey, overHeld, stepsOver, without, type Held } from './youHeld.js';
import { differences, layered, routed, type Differences, type YouPlace } from './youLayers.js';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { ApiError, type HubApi, type YouSettings } from './api.js';
import type { SetBy } from './hubApi.js';
import { settingsAwaited } from './hubYourSettings.js';
import { changeOf, stepsOf, withSteps, type YouStep } from '@kuraa-writer/core-routes';
import { useShellState } from './shellState.js';

export interface YouOptions {
  /** Whether the hub's person is the page's (its owner, 0047); null until it has said. */
  owner: () => boolean | null;
  /** Your settings as this page has them now (kept in this browser). */
  local: () => YouSettings;
  /** Apply your settings: the hub's, with this device's overrides over them. */
  apply: (s: YouSettings) => void;
  /** The open workspace, as `featuresIn` names it (0669: as 0657's exceptions do); null with none open. */
  workspaceKey?: () => string | null;
  /** A change the hub will not keep, however often it is asked: why. */
  refused?: (why: string) => void;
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

/** Those of the host `host`; kept with no host named, by a version before 1093, whichever it is. */
function loadKnown(host: string): Known | null {
  try {
    const v = JSON.parse(browserStorage().local.get(KNOWN_KEY) ?? 'null') as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const { host: of, ...known } = v as Known & { host?: string };
    return of === undefined || of === host ? known : null;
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

/** Whether the hub will not have a change, however often it is asked: not one it cannot take now (not reached, shut, only read, an old code). */
const never = (e: unknown): boolean => e instanceof ApiError && [400, 413, 422].includes(e.status);
/** The first wait before a hub that has not said, or not taken a change, is asked again unasked; doubled each time. */
const AGAIN_FIRST_MS = 1000;
const AGAIN_MOST_MS = 30_000;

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
  /** Your settings as the hub keeps them, as last heard, with what is held here; `everywhere`, the same for the page to show. */
  let yours: YouSettings = {};
  /** The same without what is held here. */
  let theirs: YouSettings = {};
  const everywhere = shallowRef<YouSettings>({});
  /** What was applied last, so that asking again applies only a change. */
  let last = '';
  /** The host all of this is of (hostKey): the same under a new access code. */
  let at: string | null = null;
  /** Requests to the hub, numbered as sent, and the newest one whose answer was taken: an answer to one before it is older, and dropped. */
  let sent = 0;
  let taken = 0;
  /**
   * What was changed here that the hub does not have yet, the oldest first: made before it said that it keeps your
   * settings (1000 C3), not answered yet, not reached (1000 S8), or an earlier page's (1092). Laid over what the hub
   * says, and sent again until it has it; `flying`, those on their way now.
   */
  const store = heldHere();
  let held: Held[] = [];
  const flying = new Set<string>();
  /** Your settings are awaited from another device of yours (1018), as the hub last said: it has none of them yet. */
  let awaiting = false;
  /** Askings of the hub on their way. */
  let onItsWay = 0;
  /**
   * Whether the hub has said if it keeps your settings (1090): not where it was not reached, or has them not open yet.
   * Until it says, what was last known is shown and what is changed is held, as while an asking is on its way.
   */
  let said = false;
  const notSaid = () => !kept.value && (o.owner() === null || (o.owner() === true && (onItsWay > 0 || !said)));
  /** Asked again unasked, where nothing else may come to say it: while the hub has not said, or has not taken a change. */
  let again: ReturnType<typeof setTimeout> | undefined;
  let pause = AGAIN_FIRST_MS;
  /** Your settings as this page had them before the change being made: what a step says was there. */
  let shown: YouSettings = {};
  /** Components' settings set otherwise on this device (0669). */
  const featuresHere = ref<Record<string, Differences>>(loadFeaturesHere());
  /** Told, by feature, when its settings for you change (here, or on another computer of yours). */
  const featureListeners = new Set<(id: string) => void>();
  /** Until the hub answers: components' settings as it last kept them (KNOWN_KEY); null once it has, or where none were. */
  let known: Known | null = null;
  const told = (ids: Iterable<string>) => {
    for (const id of ids) for (const fn of [...featureListeners]) fn(id);
  };

  function show() {
    const s = { ...yours, ...here.value };
    const text = JSON.stringify(s);
    if (text === last) return;
    last = text;
    o.apply(s);
    shown = o.local();
  }

  /** The hub's word taken, with what is held here over it. */
  function hear(s: YouSettings) {
    theirs = s;
    take(overHeld(s, held));
  }

  function take(s: YouSettings) {
    // Each feature whose settings for you changed, told: from those last kept, where they were read until now.
    const before: Known = known ?? yours;
    known = null;
    browserStorage().local.set(KNOWN_KEY, JSON.stringify({ host: at, features: s.features ?? {}, featuresIn: s.featuresIn ?? {} }));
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

  function saveHere() {
    browserStorage().local.set(HERE_KEY, JSON.stringify(here.value));
  }

  /** What the hub does not have yet, kept in this browser too (1092): a page closed before then loses none of it. */
  function holding(now: Held[]) {
    held = now;
    store.keep(at!, held);
  }

  function later() {
    if (again) return;
    // Not all at once, every page of a host that restarted.
    again = setTimeout(() => void load(), pause * (0.75 + Math.random() * 0.5));
    pause = Math.min(pause * 2, AGAIN_MOST_MS);
  }

  /** The page's host, where it is another than before: nothing known of it yet but what this browser kept of it. */
  function turn(hub: HubApi) {
    const host = hostKey(hub);
    if (host === at) return;
    const before = [...Object.keys(yours.features ?? {}), ...inByFeature(yours).keys()];
    at = host;
    kept.value = false;
    readOnly.value = false;
    said = false;
    awaiting = false;
    theirs = yours = {};
    known = loadKnown(host);
    held = store.of(host);
    flying.clear();
    told(new Set(before));
  }

  /** The hub waits for your settings from another device of yours: until they are here, what was last known, and what is changed held. */
  function awaited() {
    kept.value = false;
    readOnly.value = false;
    said = false;
    awaiting = true;
    known ??= loadKnown(at!);
    later();
  }

  /** The hub keeps none of your settings: components' as this browser keeps them, with what was changed before it said so. */
  function none() {
    const first = !said;
    said = true;
    awaiting = false;
    kept.value = false;
    readOnly.value = false;
    const ids = new Set(held.flatMap((h) => h.steps).filter((s) => s.path[0] === 'features').map((s) => s.path[1]!));
    const changed = held;
    forgetKnown();
    if (changed.length) holding([]);
    for (const id of ids) keepInBrowser(id, (withSteps({ features: { [id]: inBrowser(id) } }, changed.flatMap((h) => h.steps)).features?.[id] ?? null) as FeatureSettings | null);
    // Set otherwise on this device, drawn so until it said.
    if (first) told(Object.keys(featuresHere.value));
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
    if (!hub) return;
    turn(hub);
    if (!o.owner()) {
      kept.value = false;
      if (o.owner() === false) none();
      return;
    }
    clearTimeout(again);
    again = undefined;
    const host = at;
    // Not answered yet by this hub: filled as at first, whoever asks.
    const filling = fill || !said;
    const n = ++sent;
    onItsWay++;
    try {
      const r = await hub.yourSettings.youAsKept(filling ? without(fillable(o.local()), Object.keys(here.value)) : undefined);
      if (at !== host) return;
      if (r === 'awaited') return awaited();
      if (!r) return none();
      said = true;
      awaiting = false;
      kept.value = true;
      readOnly.value = r.readOnly;
      if (JSON.stringify(r.setBy) !== JSON.stringify(setBy.value)) setBy.value = r.setBy;
      if (n > taken) {
        taken = n;
        hear(r.readOnly ? withChange(r.settings, readHere) : r.settings);
      }
      if (!held.length) pause = AGAIN_FIRST_MS;
      // What it does not have yet, sent (again). Where it only reads them now, held until it keeps them.
      if (!r.readOnly) for (const h of held) if (!flying.has(h.id)) send(hub, h, true);
    } catch (e) {
      if (at !== host) return;
      // Not kept there (an older host, or none for this hub): the page keeps them. Unreachable, or not open yet: as they are.
      if (e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 400)) none();
      else later();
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
    turn(hub);
    const before = kept.value ? yours : { ...shown, featuresIn: componentsNow().featuresIn, ...(out.features ? { features: Object.fromEntries(Object.keys(out.features).map((id) => [id, defaultSettings(id)])) } : {}) };
    shown = o.local();
    if (kept.value && readOnly.value) {
      // Only read there (0582): kept in this browser, over your settings as they are read.
      readHere = withChange(readHere, out);
      browserStorage().local.set(READ_ONLY_KEY, JSON.stringify(readHere));
      theirs = withChange(theirs, out);
      take(withChange(yours, out));
      return;
    }
    if (!kept.value && !notSaid()) return;
    const steps = stepsOf(before as YouSettings, out);
    if (steps.length) made(hub, steps);
  }

  /** What was changed, held until the hub has it; sent now, where it keeps your settings. */
  function made(hub: HubApi, steps: YouStep[]): void {
    const h = heldNow(at!, steps, awaiting && !known);
    holding(heldWith(held, h, (id) => flying.has(id)));
    if (!kept.value) return;
    yours = withSteps(yours, steps);
    everywhere.value = yours;
    last = JSON.stringify({ ...yours, ...here.value });
    send(hub, held.at(-1)!);
  }

  /** A held change sent to the hub, which keeps your settings; `late`: made before now, so taken only over what was set before then. */
  function send(hub: HubApi, h: Held, late = false): void {
    const steps = stepsOver(theirs, h);
    if (!steps.length) return holding(held.filter((x) => x.id !== h.id));
    const n = ++sent;
    const host = at;
    flying.add(h.id);
    void hub.yourSettings.changeYou(changeOf(yours, steps), false, { steps, ...(late ? { ago: Math.max(0, Date.now() - h.at) } : {}) }).then((s) => {
      if (at !== host) return;
      flying.delete(h.id);
      pause = AGAIN_FIRST_MS;
      const now = held.find((x) => x.id === h.id);
      holding(held.filter((x) => x !== now));
      if (n > taken) {
        taken = n;
        hear(s);
        // Older than an answer taken since, which may have been given before it: that one, with this change.
      } else if (now) theirs = withSteps(theirs, now.steps);
    }, (e: unknown) => {
      if (at !== host) return;
      flying.delete(h.id);
      if (never(e)) {
        holding(held.filter((x) => x.id !== h.id));
        hear(theirs);
        o.refused?.((e as Error).message);
      } else if (settingsAwaited(e)) awaited();
      // Not reached, or not able to take it now: still changed here, and sent again as it next answers (load).
      else later();
    });
  }

  const openWorkspace = () => o.workspaceKey?.() ?? null;
  /** Whether what is set otherwise is laid over your default here: not where the hub keeps none of yours, or only reads them. Read and set alike (1093). */
  const layeredHere = () => (kept.value ? !readOnly.value : !!known || notSaid());
  /** Components' settings as they stand: the hub's, or until it says, as it last kept them, with what was changed since; `id`: this one's in this browser, where nothing is known. */
  function componentsNow(id?: string): Known {
    if (kept.value) return yours;
    const mine = held.flatMap((h) => h.steps).filter((s) => s.path[0] === 'features' || s.path[0] === 'featuresIn');
    const features = known ? known.features : id === undefined ? undefined : { [id]: inBrowser(id) };
    return withSteps({ ...(features ? { features } : {}), ...(known?.featuresIn ? { featuresIn: known.featuresIn } : {}) }, mine);
  }
  const inOf = (ws: string, id: string): Differences | undefined => (componentsNow().featuresIn?.[ws]?.[id] ?? undefined) as Differences | undefined;
  const hereOf = (id: string): Differences | undefined => featuresHere.value[id];

  /** A feature's settings for you (ctx.you): your default, with what is set otherwise in the open workspace and here over it (0669). */
  function featureSettings(id: string): FeatureSettings {
    const dflt = defaultSettings(id);
    const ws = openWorkspace();
    if (!layeredHere()) return dflt;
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
    return (componentsNow(id).features?.[id] ?? {}) as FeatureSettings;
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
    if (!layeredHere()) return setFeatureSettingsAs(id, settings);
    const ws = openWorkspace();
    const r = routed({ dflt: defaultSettings(id), workspace: ws ? inOf(ws, id) : null, here: hereOf(id) }, settings);
    if (r.here !== undefined) keepHere(id, r.here);
    if (r.workspace !== undefined && ws) keepIn(ws, id, r.workspace);
    if (r.dflt) return setFeatureSettingsAs(id, Object.keys(r.dflt).length ? r.dflt : null);
    told([id]);
  }

  /** Your default for a feature's settings set, whole (null: none), and it told. */
  function setFeatureSettingsAs(id: string, settings: FeatureSettings | null): void {
    if (kept.value || notSaid()) change({ features: { [id]: settings } });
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

  shown = o.local();
  watch(() => [hubApi.value, o.owner()] as const, () => void load(true), { immediate: true });
  if (getCurrentScope()) onScopeDispose(() => clearTimeout(again));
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
