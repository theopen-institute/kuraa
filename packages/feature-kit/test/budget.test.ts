import { describe, expect, it } from 'vitest';
import { budgetOf, RESTING_MS, roundDue, SPEND } from '../src/budget.js';

describe("the device's budget (0379)", () => {
  it('saves battery in Low Power Mode, data on a costly network or in Low Data Mode, and nothing for being on battery', () => {
    expect(budgetOf({})).toEqual({ battery: 'spend', data: 'spend', online: true });
    expect(budgetOf({ onBattery: true })).toEqual({ battery: 'spend', data: 'spend', online: true });
    expect(budgetOf({ lowPower: true })).toMatchObject({ battery: 'save', data: 'spend' });
    expect(budgetOf({ expensive: true })).toMatchObject({ battery: 'spend', data: 'save' });
    expect(budgetOf({ constrained: true })).toMatchObject({ data: 'save' });
    expect(budgetOf({ online: false }).online).toBe(false);
  });

  it("follows the person's choices for this device over the system's word", () => {
    expect(budgetOf({}, { saveBattery: 'always', saveData: 'system' })).toMatchObject({ battery: 'save', data: 'spend' });
    expect(budgetOf({ lowPower: true, expensive: true }, { saveBattery: 'never', saveData: 'never' })).toMatchObject({ battery: 'spend', data: 'spend' });
    expect(budgetOf({ expensive: true }, { saveBattery: 'never', saveData: 'always' })).toMatchObject({ battery: 'spend', data: 'save' });
  });

  it("paces a clock's rounds: whenever it says while spending, at the resting pace while saving battery, none offline", () => {
    const now = 1_000_000_000;
    expect(roundDue(SPEND, now - 1000, now)).toBe(true);
    const saving = budgetOf({ lowPower: true });
    expect(roundDue(saving, now - 60_000, now)).toBe(false);
    expect(roundDue(saving, now - RESTING_MS, now)).toBe(true);
    expect(roundDue(saving, 0, now)).toBe(true);
    expect(roundDue(budgetOf({ online: false }), 0, now)).toBe(false);
  });
});
