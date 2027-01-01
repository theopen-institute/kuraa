// What a workspace's host raises itself, as the core (1113 §5; 1114 §3): what was a bar over the page for each is a
// condition in the device's list, keyed by its fact and withdrawn once it is over, so that it is said wherever the
// person is on the device, in the one bar where it is urgent, and its buttons answered here. Deletions made outside
// the app held for an answer (0821), and this device's history damaged and not mended (0826). And what happened, as
// an event: many files deleted on another device, put away here (0822), put back for everyone from its button
// (0824). A new one is a key and its words, raised where its fact changes.
import { BACKUP_WANTED_KEY } from '@kuraa-writer/core-routes';
import type { NotificationGiven } from '@kuraa-writer/feature-kit';
import type { HostNotifications } from './host-ports.js';
import type { BackupWanted } from './copyBackups.js';
import type { CopiesSaid } from './copies-said.js';
import type { DeletedElsewhere } from './incoming-deletions.js';

/** The core's kind for what asks the person something only they can answer, or says work of theirs is at risk. */
export const NEEDS_KIND = 'needs';
export const HELD_KEY = 'held';
export const HISTORY_KEY = 'history';
/** Your recovery key on this device only (0949): raised by the hub, of no workspace; its button is the window's. */
export const RECOVERY_KEY = 'recovery';
/** A server you run could take a newer release (0951): by its key in your list; See it… is the window's. */
export const SERVER_NEWER = 'server-newer/';
export function serverNewerCondition(server: { key: string; name: string }, newer: string): NotificationGiven {
  return {
    key: `${SERVER_NEWER}${server.key}`,
    kind: 'update',
    nature: 'condition',
    title: `${server.name} can be updated`,
    body: `Kuraa ${newer} is out. Update it from its view in Settings.`,
    actions: [{ id: 'see', label: 'See it…' }],
  };
}
/** A component added from a repository could be updated (1142): by its id in your list; See it… is the window's. */
export const COMPONENT_NEWER = 'component-newer/';
export function componentNewerCondition(c: { id: string; label: string; version?: string | null }, newer: string): NotificationGiven {
  return {
    key: `${COMPONENT_NEWER}${c.id}`,
    kind: 'update',
    nature: 'condition',
    title: `${c.label} can be updated`,
    // Its author may have changed it and left its version as it was.
    body: newer && newer !== c.version ? `Version ${newer} is out.` : 'A newer version is out.',
    actions: [{ id: 'see', label: 'See it…' }],
  };
}
/** Something said of the workspace's copies (1074): See People is the window's. */
export function copiesCondition(n: CopiesSaid): NotificationGiven {
  return { key: n.key, kind: NEEDS_KIND, nature: 'condition', title: n.claim ? 'Ownership claimed' : 'Separate copies', body: n.text, actions: [{ id: 'see', label: 'See People' }] };
}
/** A copy of a workspace that is backed up, itself with no backup, or with one fewer (1077): Add a backup… is the window's. */
export function backupCondition(w: BackupWanted): NotificationGiven {
  return {
    key: BACKUP_WANTED_KEY,
    kind: NEEDS_KIND,
    nature: 'condition',
    title: 'No backup',
    body: w.another
      ? `The workspace this copy came from is also backed up at ${w.url}, and this copy isn’t yet backed up in a second place.`
      : `This copy has no backup. The workspace it came from is backed up at ${w.url}.`,
    actions: [{ id: 'add', label: 'Add a backup…' }],
  };
}
/** The core's kind for files deleted on another device. */
export const DELETIONS_KIND = 'deletions';
/** The key of one deletion told, by its id; and its id again. */
const DELETED = 'deleted/';
export const deletedKey = (id: string) => `${DELETED}${id}`;
/** How long Kuraa keeps what it puts away where the device has no Trash (0809), in days. */
const KEPT_DAYS = 30;

const files = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`;
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

const people = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? ''));

/** Which they are, in a line: the first three by name, and how many more. */
function which(paths: readonly string[]): string {
  const first = paths.slice(0, 3).map(nameOf).join(', ');
  return paths.length > 3 ? `${first} and ${paths.length - 3} more` : first;
}

/** Files deleted outside the app, many at once, held until the person says (0821): true since it was first said here, as the list remembers. */
export function heldCondition(paths: readonly string[]): NotificationGiven {
  return {
    key: HELD_KEY,
    kind: NEEDS_KIND,
    nature: 'condition',
    importance: 'urgent',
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

/**
 * Your recovery key is on this device only (0577, 0949): until it is saved elsewhere. Save it… is done by the window
 * (it opens Settings › You), so nobody answers it here.
 */
export function recoveryCondition(): NotificationGiven {
  return {
    key: RECOVERY_KEY,
    kind: NEEDS_KIND,
    nature: 'condition',
    title: 'Save recovery key',
    body: 'Your recovery key is only on this device. Lose the device and you lose both.',
    actions: [{ id: 'save', label: 'Save it…' }],
  };
}

/** How long a render or a run must take for its end to be said: long enough to have gone to something else. */
export const LONG_DONE_MS = 30_000;

/**
 * A render or a run of this device's that ended (0391), said once where it took long: a passing notification of the
 * core's (`done`), a click opening its document. Null where it was over soon.
 */
export function doneSaid(e: { what: 'render' | 'run'; path: string; ok: boolean; ms: number; format?: string }): NotificationGiven | null {
  if (!(e.ms >= LONG_DONE_MS)) return null;
  const name = e.path.slice(e.path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '') || e.path;
  const of = e.format ? `${name} (${e.format})` : name;
  const title = e.what === 'render' ? (e.ok ? `${of} is ready` : `Rendering ${of} failed`) : e.ok ? `The run in ${name} is done` : `The run in ${name} failed`;
  return { key: `done/${e.what}`, kind: 'done', importance: 'passing', title, body: `${name}, after ${Math.round(e.ms / 1000)} s`, about: { path: e.path } };
}

/** Many files deleted on another device, put away here (0822): who deleted them, how many, where they went. */
export function deletedElsewhereEvent(d: DeletedElsewhere): NotificationGiven {
  const at = Date.parse(d.at);
  return {
    key: deletedKey(d.id),
    kind: DELETIONS_KIND,
    ...(Number.isFinite(at) ? { at } : { at: Date.now() }),
    title: d.by.length ? `${people(d.by)} deleted ${files(d.count)}` : `${d.count === 1 ? '1 file was' : `${d.count} files were`} deleted on another device`,
    body: `${which(d.paths)}. ${'trash' in d.where ? 'They are in the Trash on this computer.' : `Kuraa keeps them here for ${KEPT_DAYS} days.`}`,
    actions: [{ id: 'putback', label: 'Put them back for everyone' }],
  };
}

export interface HostConditionsOptions {
  notifications: HostNotifications;
  /** The person's answer to the deletions held: they go for everyone, or are put back. */
  answerHeld(answer: 'delete' | 'restore'): Promise<unknown>;
  /** A deletion told, by its id, put back for everyone (0824); refused with a `status` of 404 where it is told of no more. */
  putBack(id: string): Promise<unknown>;
}

export class HostConditions {
  /** Those held as last said here; null: not said yet since the host started. */
  private held: Set<string> | null = null;
  /** What is said of its copies, by key: the fact each is said of. */
  private copies = new Map<string, string>();

  constructor(private readonly o: HostConditionsOptions) {}

  /** The buttons of what is raised here answered, until what it returns is called. */
  listen(): () => void {
    return this.o.notifications.onAction('core', async (key, action) => {
      if (key === HELD_KEY && (action === 'delete' || action === 'restore')) await this.o.answerHeld(action);
      else if (key.startsWith(DELETED) && action === 'putback') await this.putBack(key);
    });
  }

  /** One told put back, and its event over; over too where the host tells of it no more, which it says. */
  private async putBack(key: string): Promise<void> {
    try {
      await this.o.putBack(key.slice(DELETED.length));
    } catch (e) {
      if ((e as { status?: number }).status === 404) this.o.notifications.withdraw('core', key);
      throw e;
    }
    this.o.notifications.withdraw('core', key);
  }

  /** Many files deleted on another device, put away here: what happened, once. */
  deletedElsewhere(d: DeletedElsewhere): void {
    this.o.notifications.raise('core', deletedElsewhereEvent(d));
  }

  /**
   * The deletions held now: none, and the question is over. More gone since it was last said is a later fact, so that
   * one dismissed asks again; some back, the same question about fewer.
   */
  heldNow(paths: readonly string[]): void {
    // More gone than were said before, in this run: the question withdrawn and asked anew. Said the first time since
    // the host started, it is the one the list remembers (since when, and that it was dismissed), not a new one.
    const more = !!this.held && paths.some((p) => !this.held!.has(p));
    this.held = new Set(paths);
    if (!paths.length || more) this.o.notifications.withdraw('core', HELD_KEY);
    if (paths.length) this.o.notifications.raise('core', heldCondition(paths));
  }

  /** What is said of the workspace's copies now: each raised, and those said before and no longer so withdrawn. */
  copiesNow(said: readonly CopiesSaid[]): void {
    const now = new Map(said.map((n) => [n.key, n.fact]));
    // No longer so, or said of another fact (the other copy another's): withdrawn, the second to be asked anew.
    for (const [key, fact] of this.copies) if (now.get(key) !== fact) this.o.notifications.withdraw('core', key);
    this.copies = now;
    for (const n of said) this.o.notifications.raise('core', copiesCondition(n));
  }

  /** The backup this copy is still to be given an address for, or null. */
  backupNow(wanted: BackupWanted | null): void {
    if (wanted) this.o.notifications.raise('core', backupCondition(wanted));
    else this.o.notifications.withdraw('core', BACKUP_WANTED_KEY);
  }

  /** What the last check of this device's history could not mend, or null. */
  historyNow(problem: string | null): void {
    if (problem) this.o.notifications.raise('core', historyCondition());
    else this.o.notifications.withdraw('core', HISTORY_KEY);
  }
}
