// What a workspace's host raises itself, as the core (1113 §5; 1114 §3): what was a bar over the page for each is a
// condition in the device's list, keyed by its fact and withdrawn once it is over, so that it is said wherever the
// person is on the device, in the one bar where it is urgent, and its buttons answered here. Deletions made outside
// the app held for an answer (0821), and this device's history damaged and not mended (0826). A new one is a key and
// its words, raised where its fact changes.
import type { NotificationGiven } from '@kuraa-writer/feature-kit';
import type { HostNotifications } from './host-ports.js';

/** The core's kind for what asks the person something only they can answer, or says work of theirs is at risk. */
export const NEEDS_KIND = 'needs';
export const HELD_KEY = 'held';
export const HISTORY_KEY = 'history';

const files = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`;
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Which they are, in a line: the first three by name, and how many more. */
function which(paths: readonly string[]): string {
  const first = paths.slice(0, 3).map(nameOf).join(', ');
  return paths.length > 3 ? `${first} and ${paths.length - 3} more` : first;
}

/** Files deleted outside the app, many at once, held until the person says (0821). `at`: when the last of them went. */
export function heldCondition(paths: readonly string[], at: number): NotificationGiven {
  return {
    key: HELD_KEY,
    kind: NEEDS_KIND,
    nature: 'condition',
    importance: 'urgent',
    at,
    title: `${files(paths.length)} deleted outside Kuraa`,
    body: `${which(paths)}. Others still have them, in case it was a mistake.`,
    actions: [
      { id: 'delete', label: 'Delete for everyone' },
      { id: 'restore', label: 'Put them back' },
    ],
  };
}

/** This device's history damaged, and not mended (0826). */
export function historyCondition(): NotificationGiven {
  return {
    key: HISTORY_KEY,
    kind: NEEDS_KIND,
    nature: 'condition',
    importance: 'urgent',
    title: 'This device’s copy of the history is damaged',
    body: 'Your files are fine, and your other devices have the whole history. Kuraa tries to mend it each day.',
  };
}

export interface HostConditionsOptions {
  notifications: HostNotifications;
  /** The person's answer to the deletions held: they go for everyone, or are put back. */
  answerHeld(answer: 'delete' | 'restore'): Promise<unknown>;
  now?: () => number;
}

export class HostConditions {
  /** Those held as last said, and when the last of them went. */
  private held = new Set<string>();
  private heldAt = 0;

  constructor(private readonly o: HostConditionsOptions) {}

  /** The buttons of what is raised here answered, until what it returns is called. */
  listen(): () => void {
    return this.o.notifications.onAction('core', async (key, action) => {
      if (key === HELD_KEY && (action === 'delete' || action === 'restore')) await this.o.answerHeld(action);
    });
  }

  /**
   * The deletions held now: none, and the question is over. More gone since it was last said is a later fact, so that
   * one dismissed asks again; some back, the same question about fewer.
   */
  heldNow(paths: readonly string[]): void {
    const more = paths.some((p) => !this.held.has(p));
    this.held = new Set(paths);
    if (!paths.length) return void this.o.notifications.withdraw('core', HELD_KEY);
    if (more) this.heldAt = (this.o.now ?? Date.now)();
    this.o.notifications.raise('core', heldCondition(paths, this.heldAt));
  }

  /** What the last check of this device's history could not mend, or null. */
  historyNow(problem: string | null): void {
    if (problem) this.o.notifications.raise('core', historyCondition());
    else this.o.notifications.withdraw('core', HISTORY_KEY);
  }
}
