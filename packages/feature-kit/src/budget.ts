// The device's budget (0379): whether to save its battery, whether to save its data, and whether it is online, made
// once from what the system says (the platform's `device` facts) and what the person chose for this device (Save
// battery, Save data: *When the system asks*, *Always*, *Never*). Everything paced on its own reads this, never the
// facts, so the judgement is made here, the same on every device and on both sides (the page's, the host's).
//
// Saving battery is fewer wake-ups (longer between rounds); saving data is fewer bytes (no large downloads, no
// prefetching). Being on battery alone saves nothing: only Low Power Mode or battery saver, the system's word for
// every app (0379, *Decided* 2).
import type { DeviceFacts } from './platform.js';

/** Spend as usual, or save. */
export type Spend = 'spend' | 'save';

/** What the device may spend now (0379). @since 4.12 */
export interface Budget {
  battery: Spend;
  data: Spend;
  /** A network at all: where the device has not said, online. */
  online: boolean;
}

/** A person's choice for this device: follow the system (the default), or save always, or never. */
export type SaveChoice = 'system' | 'always' | 'never';

/** This device's two choices (Settings › This device). */
export interface SaveChoices {
  saveBattery: SaveChoice;
  saveData: SaveChoice;
}

export const SAVE_CHOICES: readonly SaveChoice[] = ['system', 'always', 'never'];
export const DEFAULT_SAVE_CHOICES: SaveChoices = Object.freeze({ saveBattery: 'system', saveData: 'system' });
/** Nothing saved: a device that says nothing, a server. */
export const SPEND: Budget = Object.freeze({ battery: 'spend', data: 'spend', online: true });

const choose = (choice: SaveChoice, asked: boolean): Spend => (choice === 'always' || (choice === 'system' && asked) ? 'save' : 'spend');

/** The budget from the facts and the person's choices. */
export function budgetOf(facts: DeviceFacts, choices: SaveChoices = DEFAULT_SAVE_CHOICES): Budget {
  return {
    battery: choose(choices.saveBattery, facts.lowPower === true),
    data: choose(choices.saveData, facts.expensive === true || facts.constrained === true),
    online: facts.online !== false,
  };
}

/** Whether two budgets are the same. */
export const sameBudget = (a: Budget, b: Budget): boolean => a.battery === b.battery && a.data === b.data && a.online === b.online;
