// The page's budget (0389, step 2): the device's facts and this device's choices, kept by its hub, made one.
import { describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { makePlatform, type DeviceFacts, type DeviceService } from '@kuraa-writer/platform-kit';
import type { Budget, SaveChoices } from '@kuraa-writer/page-kit';
import { useDeviceBudget } from '../src/budget.js';
import type { HubApi } from '../src/hubApi.js';

/** A device whose facts the test changes. */
function device() {
  let facts: DeviceFacts = {};
  const told = new Set<(f: DeviceFacts) => void>();
  const service: DeviceService = { facts: () => facts, onChange: (fn) => (told.add(fn), () => void told.delete(fn)) };
  return { service, say: (f: DeviceFacts) => ((facts = f), told.forEach((fn) => fn(f))) };
}

/** A hub keeping this device's choices. */
function hub(kept: SaveChoices | null) {
  return {
    thisDevice: {
      saveChoices: async () => kept,
      setSaveChoices: async (c: Partial<SaveChoices>) => (kept = { ...kept!, ...c }),
    },
  } as unknown as HubApi;
}

describe("the page's budget (0389)", () => {
  it('saves as the system asks, tells of a change only when the budget changes, and takes the choices the hub keeps', async () => {
    const d = device();
    const owner = ref(true);
    const platform = makePlatform({}, undefined, { device: d.service });
    const kept = hub({ saveBattery: 'system', saveData: 'never' });
    const b = useDeviceBudget({ platform: () => platform, hub: () => kept, owner: () => owner.value });
    const told: Budget[] = [];
    b.onBudget((x) => void told.push(x));
    await nextTick();
    expect(b.budget()).toEqual({ battery: 'spend', data: 'spend', online: true });
    await vi.waitFor(() => expect(b.choices()).toEqual({ saveBattery: 'system', saveData: 'never' }));
    d.say({ lowPower: true, expensive: true });
    await nextTick();
    // Saving data never, as chosen; battery, as the system asks.
    expect(b.budget()).toEqual({ battery: 'save', data: 'spend', online: true });
    d.say({ lowPower: true, expensive: true, onBattery: true });
    await nextTick();
    expect(told).toEqual([{ battery: 'save', data: 'spend', online: true }]);
    await b.choose({ saveData: 'system' });
    await nextTick();
    expect(b.budget()).toEqual({ battery: 'save', data: 'save', online: true });
    // A page not its hub's owner's follows the system, and may not choose.
    owner.value = false;
    await nextTick();
    expect(b.choices()).toBeNull();
    b.stop();
  });
});
