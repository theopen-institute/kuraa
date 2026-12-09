// Your settings, kept by the hub where it keeps them (decision 0205): in a workspace of your own, kept in step among
// your computers. The page asks for them as the hub becomes known, filling in the store with what this browser kept
// before (only where the store has nothing yet: a computer joining takes your settings), applies what another
// computer of yours changed as it is told (0204's feed), and sends each change made here. Where the hub does not
// keep them (a host that is not yours, or one not given a store), the page keeps them, as before.
//
// **Set differently on this device** (0201, step 2; shown as 0239 has it): a setting of yours may be overridden here.
// Its value is then kept in this browser alone (`kuraa:you-here`, through the feature kit's storage, so each person
// signed in has their own: 0173), applied over yours, and never sent; given up again, yours applies.
//
// **Only read** (0582): where the hub reads your settings as another process on its computer keeps them (`pnpm dev`,
// as the desktop app keeps them), they are shown, and a change made here is kept in this browser alone
// (`kuraa:you-read-only`), laid over them, never sent.
import { ref, shallowRef, watch } from 'vue';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { ApiError, type HubApi, type YouSettings } from './api.js';

export interface YouOptions {
  /** The hub the page uses, and whether its person is the page's (its owner, 0047). */
  hub: () => HubApi | null;
  owner: () => boolean;
  /** Your settings as this page has them now (kept in this browser). */
  local: () => YouSettings;
  /** Apply your settings: the hub's, with this device's overrides over them. */
  apply: (s: YouSettings) => void;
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
const featureKey = (id: string) => `kuraa:you-feature:${id}`;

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

/** `s` without the settings named. */
const without = (s: YouSettings, keys: string[]): YouSettings => Object.fromEntries(Object.entries(s).filter(([k]) => !keys.includes(k))) as YouSettings;

export function useYou(o: YouOptions) {
  /** The hub keeps your settings: changes go to it. */
  const kept = ref(false);
  /** The hub only reads them (0582): changes stay in this browser (`readHere`). */
  const readOnly = ref(false);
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
  const unanswered = new Map<number, YouSettings>();
  /** Told, by feature, when its settings for you change (here, or on another computer of yours). */
  const featureListeners = new Set<(id: string) => void>();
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
    // Each feature whose settings for you changed, told.
    const was = yours.features ?? {};
    const now = s.features ?? {};
    const changed = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((id) => JSON.stringify(was[id] ?? null) !== JSON.stringify(now[id] ?? null));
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
    return next;
  }

  /** `s` with the changes made here that the hub has not answered yet. */
  function withUnanswered(s: YouSettings): YouSettings {
    let next = s;
    for (const c of unanswered.values()) next = withChange(next, c);
    return next;
  }

  function saveHere() {
    browserStorage().local.set(HERE_KEY, JSON.stringify(here.value));
  }

  /** Ask the hub for your settings; `fill`: first sending what this browser kept (not what is this device's alone). */
  async function load(fill = false): Promise<void> {
    const hub = o.hub();
    if (!hub || !o.owner()) {
      kept.value = false;
      return;
    }
    asking = hub;
    const n = ++sent;
    try {
      const r = await hub.youAsKept(fill ? without(fillable(o.local()), Object.keys(here.value)) : undefined);
      if (asking !== hub) return;
      if (!r) {
        kept.value = false;
        readOnly.value = false;
        return;
      }
      kept.value = true;
      readOnly.value = r.readOnly;
      // Asked before a change made here: older than it, so not shown (it would undo the change until the next).
      if (n < newestChange) return;
      take(r.readOnly ? withChange(r.settings, readHere) : withUnanswered(r.settings));
    } catch (e) {
      // Not kept there (an older host, or none for this hub): the page keeps them. Unreachable: as they are.
      if (e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 400)) {
        kept.value = false;
        readOnly.value = false;
      }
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
    const send = without(c, mine);
    const hub = o.hub();
    if (!kept.value || !hub || !Object.keys(send).length) return;
    if (readOnly.value) {
      // Only read there (0582): kept in this browser, over your settings as they are read.
      readHere = withChange(readHere, send);
      browserStorage().local.set(READ_ONLY_KEY, JSON.stringify(readHere));
      take(withChange(yours, send));
      return;
    }
    yours = withChange(yours, send);
    everywhere.value = yours;
    last = JSON.stringify({ ...yours, ...here.value });
    const n = ++sent;
    newestChange = n;
    unanswered.set(n, send);
    // The hub's answer, all your settings as it keeps them with this change and those before it, taken (and shown,
    // where it differs: another computer's change) only for the newest change: an older one's lacks those after it.
    void hub.changeYou(send).then((s) => {
      unanswered.delete(n);
      if (n === newestChange) take(s);
    }, () => void unanswered.delete(n));
  }

  /** A feature's settings for you (ctx.you): the store's where the hub keeps your settings, else this browser's. */
  function featureSettings(id: string): FeatureSettings {
    if (kept.value) return (yours.features?.[id] ?? {}) as FeatureSettings;
    try {
      const v = JSON.parse(browserStorage().local.get(featureKey(id)) ?? '{}') as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as FeatureSettings) : {};
    } catch {
      return {};
    }
  }

  /** Set a feature's settings for you, whole (null: none), and tell it. */
  function setFeatureSettings(id: string, settings: FeatureSettings | null): void {
    if (kept.value) change({ features: { [id]: settings } });
    else if (settings && Object.keys(settings).length) browserStorage().local.set(featureKey(id), JSON.stringify(settings));
    else browserStorage().local.remove(featureKey(id));
    told([id]);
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

  watch(() => [o.hub(), o.owner()] as const, () => void load(true), { immediate: true });

  return { kept, readOnly, here, everywhere, load, change, setHere, featureSettings, setFeatureSettings, onFeatureSettings };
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
