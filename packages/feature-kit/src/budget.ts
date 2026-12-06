// The device's budget (0389): whether to save its battery, whether to save its data, and whether it is online, made
// once from what the system says (the platform's `device` facts) and what the person chose for this device (Save
// battery, Save data: *When the system asks*, *Always*, *Never*). Everything paced on its own reads this, never the
// facts, so the judgement is made here, the same on every device and on both sides (the page's, the host's).
//
// Saving battery is fewer wake-ups (longer between rounds); saving data is fewer bytes (no large downloads, no
// prefetching). Being on battery alone saves nothing: only Low Power Mode or battery saver, the system's word for
// every app (0389, *Decided* 2).

/**
 * What the budget is made from of the device's facts (platform-kit's `DeviceFacts`, which satisfies it), so that this
 * kit, which both halves share, names no other kit (0434 §1).
 */
export interface BudgetFacts {
  /** The system asked every app to save battery. */
  lowPower?: boolean;
  /** Running on its battery: said, never counted (0389, *Decided* 2). */
  onBattery?: boolean;
  /** The network costs. */
  expensive?: boolean;
  /** The person asked every app to save data. */
  constrained?: boolean;
  /** A network at all. */
  online?: boolean;
}

/** Spend as usual, or save. */
export type Spend = 'spend' | 'save';

/** What the device may spend now (0389). */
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
export function budgetOf(facts: BudgetFacts, choices: SaveChoices = DEFAULT_SAVE_CHOICES): Budget {
  return {
    battery: choose(choices.saveBattery, facts.lowPower === true),
    data: choose(choices.saveData, facts.expensive === true || facts.constrained === true),
    online: facts.online !== false,
  };
}

/** Whether two budgets are the same. */
export const sameBudget = (a: Budget, b: Budget): boolean => a.battery === b.battery && a.data === b.data && a.online === b.online;

/** A round on a clock's resting pace while the device saves its battery (0389): a quarter of an hour. */
export const RESTING_MS = 15 * 60_000;

/**
 * Whether a round on a clock (looking at a device, a library) is due now, `lastMs` after the last one began (ms since
 * the epoch, 0 for none): never offline; while saving battery, only once RESTING_MS has passed; else whenever the
 * clock says. News of a change, or a commit, starts a round whatever this says: only the clock's rounds are paced.
 */
export function roundDue(budget: Budget, lastMs: number, now = Date.now()): boolean {
  if (!budget.online) return false;
  return budget.battery !== 'save' || now - lastMs >= RESTING_MS;
}
