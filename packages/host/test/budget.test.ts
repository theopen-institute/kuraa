// The host's budget (0389, step 3): the app's facts and the device's choices made one, and what is paced by it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Budget } from '@kuraa-writer/feature-kit';
import { DeviceBudget, paced } from '../src/budget.js';

afterEach(() => void vi.useRealTimers());

describe("the host's budget (0389)", () => {
  it('takes only the facts the contract names, puts the choices in, and tells of a change only when the budget changes', () => {
    const b = new DeviceBudget();
    const told: Budget[] = [];
    b.onBudget((x) => void told.push(x));
    expect(b.budget()).toEqual({ battery: 'spend', data: 'spend', online: true });
    b.setFacts({ lowPower: true, onBattery: true, made: 'up' });
    expect(b.facts()).toEqual({ lowPower: true, onBattery: true });
    b.setFacts({ lowPower: true });
    b.setFacts('nonsense');
    b.setChoices({ saveBattery: 'never', saveData: 'always' });
    expect(told).toEqual([
      { battery: 'save', data: 'spend', online: true },
      { battery: 'spend', data: 'spend', online: true },
      { battery: 'spend', data: 'save', online: true },
    ]);
  });

  it('makes the choices of everyone who shares it one, the most saving of each, and lets go of one as asked (0831)', () => {
    const b = new DeviceBudget();
    const ada = {};
    const bea = {};
    expect(b.choices()).toEqual({ saveBattery: 'system', saveData: 'system' });
    b.setChoices({ saveBattery: 'never', saveData: 'never' }, ada);
    b.setChoices({ saveBattery: 'system', saveData: 'never' }, bea);
    expect(b.choices()).toEqual({ saveBattery: 'system', saveData: 'never' });
    b.setChoices({ saveBattery: 'never', saveData: 'always' }, ada);
    expect(b.choices()).toEqual({ saveBattery: 'system', saveData: 'always' });
    b.setFacts({ lowPower: true });
    expect(b.budget()).toEqual({ battery: 'save', data: 'save', online: true });
    b.dropChoices(ada);
    expect(b.choices()).toEqual({ saveBattery: 'system', saveData: 'never' });
    expect(b.budget()).toEqual({ battery: 'save', data: 'spend', online: true });
  });

  it('paces what it does at the pace it reads each time, not at all while it says none, and anew when asked', () => {
    vi.useFakeTimers();
    let ms: number | null = 1000;
    let runs = 0;
    const clock = paced(() => runs++, () => ms, 500);
    vi.advanceTimersByTime(3000);
    expect(runs).toBe(3);
    // None for now: asked again every 500 ms, and nothing run.
    ms = null;
    vi.advanceTimersByTime(1000);
    expect(runs).toBe(4);
    vi.advanceTimersByTime(2000);
    expect(runs).toBe(4);
    // Back, at a slower pace; `again` starts its wait at once.
    ms = 10_000;
    clock.again();
    vi.advanceTimersByTime(9999);
    expect(runs).toBe(4);
    vi.advanceTimersByTime(1);
    expect(runs).toBe(5);
    clock.stop();
    vi.advanceTimersByTime(60_000);
    expect(runs).toBe(5);
  });
});
