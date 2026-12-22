// Features for you and for this device (0417 §10), as each scope keeps which are on. A person's feature
// (`"scope": "person"`) is switched in Settings › Components and kept with your settings (0205), so it follows
// you between your computers where the hub keeps them, in this browser where it does not; a device's
// (`"scope": "device"`) is switched in Settings › Host and kept on this device: by its hub, beside its name and
// what it saves (0332, 0389), where the page is its owner's and the hub keeps settings, as the hub's notices read it
// (0391); in this browser elsewhere (a server's page, a joined host's), the browser being the device there. One not
// switched is as its manifest's `onByDefault` says (chosenOn, features.ts). What the device chose for its slots (0417
// §7: which navigation, which pop-up menus) is kept beside them, the same way.
import { shallowRef, watch } from 'vue';
import { isDeviceSlot, slotChoicesOf, type SlotChoices } from '@kuraa-writer/feature-kit';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { useShellState } from './shellState.js';
import { exceptionsOf, type PersonExceptions } from './features.js';

const PERSON_KEY = 'kuraa:features-person';
const PERSON_IN_KEY = 'kuraa:features-person-in';
const PERSON_HERE_KEY = 'kuraa:features-person-here';
const DEVICE_KEY = 'kuraa:features-device';
const SLOTS_KEY = 'kuraa:slots-device';

/** Switches as kept: each a feature's id and true or false, the rest passed over. */
export function switchesOf(v: unknown): Record<string, boolean> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([, on]) => typeof on === 'boolean')) as Record<string, boolean>;
}

function loadSwitches(key: string): Record<string, boolean> {
  try {
    return switchesOf(JSON.parse(browserStorage().local.get(key) ?? '{}'));
  } catch {
    return {};
  }
}

/** The features for you switched on or off, as this browser keeps them (yours, where the hub keeps your settings, applied over it). */
export const loadPersonFeatures = (): Record<string, boolean> => loadSwitches(PERSON_KEY);
export function savePersonFeatures(switches: Record<string, boolean>): void {
  browserStorage().local.set(PERSON_KEY, JSON.stringify(switches));
}

/**
 * A person's features set otherwise for a workspace (0657), as this browser keeps them: yours, as the default is, kept
 * with your settings where the hub keeps them.
 */
export const loadPersonExceptions = (): PersonExceptions => {
  try {
    return exceptionsOf(JSON.parse(browserStorage().local.get(PERSON_IN_KEY) ?? '{}'));
  } catch {
    return {};
  }
};
export function savePersonExceptions(all: PersonExceptions): void {
  browserStorage().local.set(PERSON_IN_KEY, JSON.stringify(all));
}
/**
 * A person's features set otherwise on this device (0657): this device's alone, never sent with your settings. Kept by
 * its hub where the page is its owner's (1000 R7: `DeviceFeatures.here`), so that what runs for you there keeps to them;
 * in this browser elsewhere.
 */
export const loadPersonHere = (): Record<string, boolean> => loadSwitches(PERSON_HERE_KEY);
export function savePersonHere(switches: Record<string, boolean>): void {
  browserStorage().local.set(PERSON_HERE_KEY, JSON.stringify(switches));
}

/** This device's features as switched, and switching one; what it chose for its slots, and choosing. */
export interface DeviceFeatures {
  /** Each switched here, by id. */
  choices(): Record<string, boolean>;
  /** Kept by the device's hub (true), or by this browser. */
  keptByHub(): boolean;
  /** Switch one on or off here: kept at once. */
  set(id: string, on: boolean): Promise<void>;
  /** What is chosen for each of its slots (0417 §7), by slot: a surface's id for navigation, else a feature's. */
  slots(): SlotChoices;
  /** Choose what one of its slots takes, or (null) Kuraa's own: kept at once. */
  setSlot(slot: string, chosen: string | null): Promise<void>;
  /** A person's features set otherwise on this device (0657), by id, as its hub keeps them (1000 R7); null where it keeps none for this page. */
  here(): Record<string, boolean> | null;
  /** One set otherwise here, or (null) as elsewhere, where its hub keeps them: kept at once. */
  setHere(id: string, on: boolean | null): Promise<void>;
  stop(): void;
}

function loadSlots(): SlotChoices {
  try {
    return slotChoicesOf(JSON.parse(browserStorage().local.get(SLOTS_KEY) ?? '{}'), isDeviceSlot);
  } catch {
    return {};
  }
}

/**
 * This device's features (0417 §10): asked of the hub where the page is its owner's (it keeps them, and its notices read
 * them); where it keeps none, or the page is not its owner's, this browser's. Takes the window's shared state (0635): the
 * hub.
 */
export function useDeviceFeatures(o: { owner: () => boolean }): DeviceFeatures {
  const { hubApi } = useShellState();
  const hubNow = () => hubApi.value;
  const kept = shallowRef<Record<string, boolean> | null>(null);
  const local = shallowRef(loadSwitches(DEVICE_KEY));
  const keptSlots = shallowRef<SlotChoices | null>(null);
  const localSlots = shallowRef(loadSlots());
  const keptHere = shallowRef<Record<string, boolean> | null>(null);
  const stop = watch([hubNow, o.owner], ([hub, owner]) => {
    kept.value = null;
    keptSlots.value = null;
    keptHere.value = null;
    if (!owner) return;
    hub.thisDevice.personHere().then(async (c) => {
      if (hubNow() !== hub || !c) return;
      // TRANSITION(1000, until 0.39): this device's exceptions kept in the browser before the hub kept them (1000 R7),
      // given to it once where it keeps none, and the browser's let go of.
      const before = loadPersonHere();
      if (!Object.keys(c).length && Object.keys(before).length) {
        for (const [id, on] of Object.entries(before)) c = await hub.thisDevice.setPersonHere(id, on).catch(() => c!);
        savePersonHere({});
      }
      if (hubNow() === hub) keptHere.value = c;
    }, () => undefined);
    hub.thisDevice.deviceFeatures().then((c) => {
      if (hubNow() === hub && c) kept.value = c;
    }, () => undefined);
    hub.thisDevice.deviceSlots().then((c) => {
      if (hubNow() === hub && c) keptSlots.value = c;
    }, () => undefined);
  }, { immediate: true });
  /** The switches asked for last: a reply that a later one overtook is not taken, so a switch never flips back. */
  let asked = 0;
  let askedHere = 0;
  return {
    choices: () => kept.value ?? local.value,
    keptByHub: () => kept.value !== null,
    set: async (id, on) => {
      if (kept.value) {
        // Shown switched at once: the hub answers only once every workspace has taken it, which may be seconds.
        const before = kept.value;
        const n = ++asked;
        kept.value = { ...before, [id]: on };
        try {
          const now = await hubNow().thisDevice.setDeviceFeature(id, on);
          if (n === asked) kept.value = now;
        } catch (e) {
          if (n === asked) kept.value = before;
          throw e;
        }
        return;
      }
      local.value = { ...local.value, [id]: on };
      browserStorage().local.set(DEVICE_KEY, JSON.stringify(local.value));
    },
    slots: () => keptSlots.value ?? localSlots.value,
    here: () => keptHere.value,
    setHere: async (id, on) => {
      const before = keptHere.value;
      if (!before) return;
      // Shown at once, as a device's switch is; the hub's answer taken unless a later one overtook it.
      const next = { ...before };
      if (on === null) delete next[id];
      else next[id] = on;
      keptHere.value = next;
      const n = ++askedHere;
      try {
        const now = await hubNow().thisDevice.setPersonHere(id, on);
        if (n === askedHere) keptHere.value = now;
      } catch (e) {
        if (n === askedHere) keptHere.value = before;
        throw e;
      }
    },
    setSlot: async (slot, chosen) => {
      if (keptSlots.value) {
        keptSlots.value = await hubNow().thisDevice.setDeviceSlot(slot, chosen);
        return;
      }
      const next = { ...localSlots.value };
      if (chosen === null) delete next[slot];
      else next[slot] = chosen;
      localSlots.value = next;
      browserStorage().local.set(SLOTS_KEY, JSON.stringify(next));
    },
    stop,
  };
}
