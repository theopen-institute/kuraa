// What this device saves (0389, step 3): the facts its app tells its host (the platform's `device`, as the page has
// it), and its person's choices, kept by its hub, made one budget, as the page makes its own (budgetOf). One for the
// hub, given to each of its workspaces' hosts; a host on its own (a server, a test) has one of its own, with nothing
// told it: spending, unless its choices say otherwise. Under a device's app every person's hub shares the one budget
// (deviceEntry.ts): each hub's choices are kept apart and made one, the most saving of them (0831), so that no person's
// is written over by another's hub as it starts or changes them.
//
// What saving does is the core's (the owner's lists, 0389): here are its paces, read where each thing is paced.
import { budgetOf, sameBudget, DEFAULT_SAVE_CHOICES, type Budget, type SaveChoice, type SaveChoices } from '@kuraa-writer/feature-kit';
import { deviceFacts, type DeviceFacts } from '@kuraa-writer/platform-kit';

export class DeviceBudget {
  private told: DeviceFacts = {};
  /** Each hub's choices, by the one who keeps them. */
  private readonly chosen = new Map<object, SaveChoices>();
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

  /** A person's choices for this device, as kept, by whose they are (`by`: their hub's; one alone where none is said). */
  setChoices(choices: SaveChoices, by: object = this): void {
    this.chosen.set(by, choices);
    this.made();
  }

  /** A person's choices let go of, their hub closing: the others' go on. */
  dropChoices(by: object): void {
    if (this.chosen.delete(by)) this.made();
  }

  /** The choices made one: per choice the most saving any person has (always, then as the system asks, then never). */
  choices(): SaveChoices {
    if (!this.chosen.size) return DEFAULT_SAVE_CHOICES;
    const all = [...this.chosen.values()];
    return { saveBattery: mostSaving(all.map((c) => c.saveBattery)), saveData: mostSaving(all.map((c) => c.saveData)) };
  }

  private made(): void {
    const next = budgetOf(this.told, this.choices());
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

const SAVING: readonly SaveChoice[] = ['never', 'system', 'always'];
const mostSaving = (cs: SaveChoice[]): SaveChoice => cs.reduce((a, b) => (SAVING.indexOf(b) > SAVING.indexOf(a) ? b : a));

/** The core's paces, and something done on a clock paced by them (paces.ts: what the sync core reads without the budget). */
export { paced, SAVING_BATTERY, type Paced } from './base/paces.js';
