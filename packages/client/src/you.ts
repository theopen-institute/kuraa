// Your settings, kept by the hub where it keeps them (decision 0205): in a workspace of your own, kept in step among
// your computers. The page asks for them as the hub becomes known, filling in the store with what this browser kept
// before (only where the store has nothing yet: a computer joining takes your settings), applies what another
// computer of yours changed as it is told (0204's feed), and sends each change made here. Where the hub does not
// keep them (a host that is not yours, or one not given a store), the page keeps them, as before.
//
// **Only on this device** (0201, step 2): a setting of yours may be overridden here. Its value is then kept in this
// browser alone (`kuraa:you-here`, through the feature kit's storage, so each person signed in has their own: 0173),
// applied over yours, and never sent; turned off again, yours applies.
import { ref, watch } from 'vue';
import { browserStorage } from '@kuraa/feature-kit/storage';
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

const HERE_KEY = 'kuraa:you-here';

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
  /** This device's overrides (Only on this device). */
  const here = ref<YouSettings>(loadHere());
  /** Your settings as the hub keeps them, as last heard. */
  let yours: YouSettings = {};
  /** What was applied last, so that asking again applies only a change. */
  let last = '';
  let asking: HubApi | null = null;

  function show() {
    const s = { ...yours, ...here.value };
    const text = JSON.stringify(s);
    if (text === last) return;
    last = text;
    o.apply(s);
  }

  function take(s: YouSettings) {
    yours = s;
    show();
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
    try {
      const s = fill ? await hub.changeYou(without(fillable(o.local()), Object.keys(here.value)), true) : await hub.you();
      if (asking !== hub) return;
      if (!s) {
        kept.value = false;
        return;
      }
      kept.value = true;
      take(s);
    } catch (e) {
      // Not kept there (an older host, or none for this hub): the page keeps them. Unreachable: as they are.
      if (e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 400)) kept.value = false;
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
    yours = { ...yours, ...send };
    last = JSON.stringify({ ...yours, ...here.value });
    void hub.changeYou(send).then((s) => {
      yours = s;
      last = JSON.stringify({ ...yours, ...here.value });
    }, () => undefined);
  }

  /**
   * Only on this device, on or off for a setting: on, its value now is kept here alone; off, yours applies again (or,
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

  return { kept, here, load, change, setHere };
}
