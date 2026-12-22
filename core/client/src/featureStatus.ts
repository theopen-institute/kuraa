// How the features stand (0082, 0189; 0417 §7, §10; 0592), out of featureHost.ts: for the open workspace as its host
// says, asked when it opens and again when told something changed, and asked again a little later each time the host
// does not answer; until it has, and with none open, those for you and for this device as the hub says; what the
// workspace chose for its slots; and the switches for you and this device.
// Browser specs: features.spec.ts, feature-hooks.spec.ts, feature-contexts.spec.ts
import { computed, ref, shallowRef, watch, type Ref } from 'vue';
import type { FeatureStatus, Person } from '@kuraa-writer/page-kit';
import type { SlotChoices } from '@kuraa-writer/feature-kit';
import type { HostApi } from './api.js';
import type { HubApi } from './hubApi.js';
import type { FeatureChoices, PersonExceptions } from './features.js';
import { loadPersonExceptions, loadPersonFeatures, loadPersonHere, savePersonExceptions, savePersonFeatures, savePersonHere, type DeviceFeatures } from './featureScopes.js';
import { S } from './strings.js';

/** Who is asked how features stand, and who is told of a feature turned on or off. */
export interface FeatureStatusOptions {
  /** The open workspace's host, and whether it is ready to be asked. */
  api: Readonly<Ref<HostApi>>;
  ready: Readonly<Ref<boolean>>;
  /** The hub, which says how the features for you and for this device stand with no workspace open (0417 §10). */
  hub?: () => HubApi | null;
  /** This device's features as switched here (0417 §10, featureScopes.ts). */
  device?: DeviceFeatures;
  /** The open workspace, as a person's exceptions name it (0657): its id where it syncs, else its id on the hub's list. */
  workspaceKey?: () => string | null;
  /** What the server keeping your identity sets for you (0699): its components, on or off, at first or always. */
  serverSets?: () => { name: string; components: NonNullable<FeatureChoices['server']> } | undefined;
  person(): Person;
  notify(text: string, kind?: 'info' | 'warn', options?: { document?: boolean }): void;
}

export function useFeatureStatus(o: FeatureStatusOptions) {
  const { api, ready } = o;

  // How each feature stands for the open workspace: asked when it opens, and again when told something changed.
  const status = shallowRef<FeatureStatus[]>([]);
  /** The host has said how features stand for this workspace. */
  const known = ref(false);
  /** The features for you switched on or off (0417 §10), as this page has them: yours, kept as your settings are. */
  const personChosen = shallowRef<Record<string, boolean>>(loadPersonFeatures());
  /** A person's features set otherwise for a workspace (0657), yours as the default is; and on this device, its own. */
  const personIn = shallowRef<PersonExceptions>(loadPersonExceptions());
  const localHere = shallowRef<Record<string, boolean>>(loadPersonHere());
  /** This device's, as its hub keeps them where the page is its owner's (1000 R7: the host keeps to them); else this browser's. */
  const personHere = computed(() => o.device?.here() ?? localHere.value);
  /** Which features for you and for this device are switched on or off: your default, and its exceptions where you are now. */
  const choices = computed((): FeatureChoices => {
    const key = o.workspaceKey?.() ?? null;
    const set = o.serverSets?.();
    return { person: personChosen.value, device: o.device?.choices() ?? {}, workspace: (key && personIn.value[key]) || {}, here: personHere.value, ...(set ? { server: set.components, serverName: set.name } : {}) };
  });
  /** How the features for you and for this device stand with no workspace open, as the hub says (0417 §10). */
  const scopedStatus = shallowRef<FeatureStatus[]>([]);
  /** What the open workspace chose for its slots (0417 §7), as its host says: asked with how features stand. */
  const workspaceSlots = shallowRef<SlotChoices>({});
  watch(() => o.hub?.() ?? null, (hub) => {
    if (!hub) return;
    hub.thisDevice.scopedFeatures().then((list) => {
      if ((o.hub?.() ?? null) === hub && list && JSON.stringify(list) !== JSON.stringify(scopedStatus.value)) scopedStatus.value = list;
    }, () => undefined);
  }, { immediate: true });
  let asked = 0;
  /** Asking again after the host did not answer (0189): how long until then, and the timer. */
  let retryMs = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  async function load() {
    const at = api.value;
    const n = ++asked;
    clearTimeout(retry);
    let list: FeatureStatus[];
    let slots: SlotChoices;
    try {
      [list, slots] = await Promise.all([at.features(), at.slots()]);
    } catch (e) {
      // No answer is not "no features": what is drawn stays as it is (or as assumed, until the host has said), and the
      // host is asked again, a little later each time. Taken as none, every feature stopped, navigation went and every
      // open document was opened again, until something else happened to ask.
      if (at !== api.value || n !== asked) return;
      retryMs = Math.min(retryMs ? retryMs * 2 : 1000, 30_000);
      console.warn(`[kuraa] the host did not say how features stand; asking again in ${retryMs / 1000}s`, e);
      retry = setTimeout(() => {
        if (at === api.value && n === asked) void load();
      }, retryMs);
      return;
    }
    if (at !== api.value || n !== asked) return;
    retryMs = 0;
    // Only a change is taken: the same answer keeps what is drawn from it.
    if (JSON.stringify(list) !== JSON.stringify(status.value)) status.value = list;
    if (JSON.stringify(slots) !== JSON.stringify(workspaceSlots.value)) workspaceSlots.value = slots;
    known.value = true;
  }

  watch([api, ready], () => {
    clearTimeout(retry);
    retryMs = 0;
    status.value = [];
    workspaceSlots.value = {};
    known.value = false;
    if (ready.value) void load();
  }, { immediate: true });
  /** The host has said how features stand for the open workspace. */
  const settled = computed(() => known.value && ready.value);
  /**
   * How features stand now: as the open workspace's host says, once it has; until then, and with none open, the features
   * for you and for this device as the hub says (0417 §10), so that those on run there too, and run on across a change of
   * workspace, as both list them.
   */
  const statusNow = computed(() => (settled.value ? status.value : scopedStatus.value));
  /** The features for you and for this device (0417 §10), as they stand now: for Settings › Components and Settings › Host. */
  const scoped = computed(() => statusNow.value.filter((s) => (s.scope ?? 'workspace') !== 'workspace'));
  /** Turn a feature on or off for the workspace (Settings › Components), and follow it once it is. */
  async function turn(id: string, on: boolean) {
    const at = api.value;
    const s = await at.setFeature(id, { on }, o.person());
    if (at !== api.value) return;
    o.notify(on ? S.features.turnedOn(s.label) : S.features.turnedOff(s.label));
    await load();
  }
  /** The features for you switched on or off, whole (yours from another computer, or changed here): kept in this browser too. */
  function setPersonChoices(switches: Record<string, boolean>) {
    personChosen.value = switches;
    savePersonFeatures(switches);
  }
  /** A person's features set otherwise for workspaces, whole (yours from another computer, or changed here): kept in this browser too. */
  function setPersonExceptions(all: PersonExceptions) {
    personIn.value = all;
    savePersonExceptions(all);
  }
  /** A person's feature set otherwise on this device, or (null) as elsewhere: kept on it alone, by its hub where it keeps them. */
  function setPersonHere(id: string, on: boolean | null) {
    if (o.device?.here()) {
      void o.device.setHere(id, on).catch((e: Error) => o.notify(e.message, 'warn'));
      return;
    }
    const next = { ...localHere.value };
    if (on === null) delete next[id];
    else next[id] = on;
    localHere.value = next;
    savePersonHere(next);
  }
  /** No more asking again (the page closed). */
  function stop() {
    clearTimeout(retry);
  }
  return { status, known, personChosen, personIn, personHere, choices, workspaceSlots, load, settled, statusNow, scoped, turn, setPersonChoices, setPersonExceptions, setPersonHere, stop };
}
