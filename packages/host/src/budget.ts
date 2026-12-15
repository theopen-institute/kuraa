// What this device saves (0389, step 3): the facts its app tells its host (the platform's `device`, as the page has
// it), and its person's choices, kept by its hub, made one budget, as the page makes its own (budgetOf). One for the
// hub, given to each of its workspaces' hosts; a host on its own (a server, a test) has one of its own, with nothing
// told it: spending, unless its choices say otherwise.
//
// What saving does is the core's (the owner's lists, 0389): here are its paces, read where each thing is paced.
import { budgetOf, sameBudget, DEFAULT_SAVE_CHOICES, type Budget, type SaveChoices } from '@kuraa-writer/feature-kit';
import { deviceFacts, type DeviceFacts } from '@kuraa-writer/platform-kit';

export class DeviceBudget {
  private told: DeviceFacts = {};
  private choices: SaveChoices = DEFAULT_SAVE_CHOICES;
  private now: Budget = budgetOf({});
  private readonly listeners = new Set<(b: Budget) => void>();

  /** The budget now. */
  budget(): Budget {
    return this.now;
  }

  /** The facts as last told. */
  facts(): DeviceFacts {
    return this.told;
  }

  /** Told when the budget changes (not when a fact changes that changes nothing). */
  onBudget(fn: (b: Budget) => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  /** What the app says of the device: only the contract's facts are taken (deviceFacts). */
  setFacts(said: unknown): void {
    this.told = deviceFacts(said);
    this.made();
  }

  /** Its person's choices for this device, as kept. */
  setChoices(choices: SaveChoices): void {
    this.choices = choices;
    this.made();
  }

  private made(): void {
    const next = budgetOf(this.told, this.choices);
    if (sameBudget(next, this.now)) return;
    this.now = next;
    for (const fn of this.listeners) {
      try {
        fn(next);
      } catch {
        // One listener failing is no reason for the others not to hear.
      }
    }
  }
}

/** The core's paces, and something done on a clock paced by them (paces.ts: what the sync core reads without the budget). */
export { paced, SAVING_BATTERY, type Paced } from './base/paces.js';
