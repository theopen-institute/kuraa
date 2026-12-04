import { describe, expect, it } from 'vitest';
import { budgetOf } from '../src/budget.js';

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
});
