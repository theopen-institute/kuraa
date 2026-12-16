// The device's budget as the page has it (0389, step 2): what the system says (the platform's `device`) and what the
// person chose for this device (Save battery, Save data, kept by its hub: GET and PUT /hub/api/saving), made one budget
// (`budgetOf`). App.vue makes it and provides it (`BUDGET`); the page's own pacing reads it (a workspace's link asked
// less often, no prefetching, panes' rules asked less often), features through `ctx.budget()`, Settings › This
// computer changes the choices through it. A page that is not its hub's owner's (a joined host's) follows the system.
import { computed, inject, shallowRef, watch, type InjectionKey } from 'vue';
import { budgetOf, DEFAULT_SAVE_CHOICES, sameBudget, SPEND, type Budget, type DeviceFacts, type SaveChoices } from '@kuraa-writer/page-kit';
import type { Platform } from '@kuraa-writer/platform-kit';
import type { HubApi } from './hubApi.js';

export interface DeviceBudget {
  /** What the device may spend now. */
  budget: () => Budget;
  /** Told when it changes. Returns how to stop. */
  onBudget: (fn: (budget: Budget) => void) => () => void;
  /** This device's choices, as its hub keeps them; null where the page may not change them. */
  choices: () => SaveChoices | null;
  /** Change them (kept by the hub at once). */
  choose: (change: Partial<SaveChoices>) => Promise<void>;
}

export const BUDGET: InjectionKey<DeviceBudget> = Symbol('budget');

/** The budget, in what the app draws; everything where none was provided (a test's). */
export function useBudget(): DeviceBudget {
  return inject(BUDGET, { budget: () => SPEND, onBudget: () => () => undefined, choices: () => null, choose: async () => undefined });
}

export function useDeviceBudget(o: { platform: () => Platform; hub: () => HubApi; owner: () => boolean }): DeviceBudget & { stop: () => void } {
  const facts = shallowRef<DeviceFacts>({});
  const kept = shallowRef<SaveChoices | null>(null);
  let stopFacts = () => {};
  const stopPlatform = watch(o.platform, (platform) => {
    stopFacts();
    const device = platform.get('device');
    facts.value = device?.facts() ?? {};
    stopFacts = device?.onChange((f) => (facts.value = f)) ?? (() => {});
  }, { immediate: true });
  const stopHub = watch([o.hub, o.owner], ([hub, owner]) => {
    kept.value = null;
    if (!owner) return;
    hub.thisDevice.saveChoices().then((c) => {
      if (o.hub() === hub) kept.value = c;
    }, () => undefined);
  }, { immediate: true });

  const budget = computed(() => budgetOf(facts.value, kept.value ?? DEFAULT_SAVE_CHOICES));
  const told = new Set<(budget: Budget) => void>();
  const stopTelling = watch(budget, (now, before) => {
    if (before && sameBudget(now, before)) return;
    for (const fn of told) fn(now);
  });
  return {
    budget: () => budget.value,
    onBudget: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    choices: () => kept.value,
    choose: async (change) => {
      kept.value = await o.hub().thisDevice.setSaveChoices(change);
    },
    stop: () => {
      stopFacts();
      stopPlatform();
      stopHub();
      stopTelling();
    },
  };
}
