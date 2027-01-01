// Notifications (1113 §2): what the core keeps of what the person should hear of, on each device, for any component to
// raise and withdraw. Two natures: an event happened once ("Ana replied to your comment"); a condition is true until
// it is not ("Not syncing"), and is withdrawn when its fact ends. Each has a key that comes from its fact, and a time
// that is the fact's (`at`), so that two devices working out the same notification give it the same key and time, and
// what is dismissed on one is dismissed on all.
import type { Anchor } from './index.js';
import { NOTICE_KIND_ID } from './notices.js';

/** An event happened once; a condition is true until it is withdrawn. */
export const NOTIFICATION_NATURES = ['event', 'condition'] as const;
export type NotificationNature = (typeof NOTIFICATION_NATURES)[number];

/**
 * How much it asks of the person: `passing`, said once and not kept; `normal`, kept in the list; `urgent`, what asks
 * something only they can answer, or work of theirs at risk (1114 §3: the one bar over the page).
 */
export const NOTIFICATION_IMPORTANCE = ['passing', 'normal', 'urgent'] as const;
export type NotificationImportance = (typeof NOTIFICATION_IMPORTANCE)[number];

/** A key within its source: letters, digits and `. _ : @ / -`, 200 characters at most ("c_81f2", "sync", "reply/c_81f2"). */
export const NOTIFICATION_KEY = /^[A-Za-z0-9][A-Za-z0-9._:@/-]{0,199}$/;

/** A button of a notification's, answered by the component that raised it. */
export interface NotificationAction {
  id: string;
  label: string;
}

/**
 * What a notification is about, which a click opens: a document of the workspace, and a place in it. A place the
 * window opens at is one as a search match says it (`{ line, at, query, caseSensitive }`: its line from 1, where it
 * starts there, the words): found again in the document as it is when opened, so edits meanwhile do not move it.
 */
export interface NotificationAbout {
  path?: string;
  anchor?: Anchor;
}

/** An event said together with others (`NotificationGiven.together`). */
export interface NotificationTogether {
  who: string;
  said: string;
}

/** A notification as a component gives it (`raise`). */
export interface NotificationGiven {
  /**
   * Stable, from the fact, within the component and the workspace it is raised in: raised again with the same key, it
   * takes the earlier one's place.
   */
  key: string;
  /** Its kind, one the component's manifest declares (`notices.kinds`), or the core's for the core's own. */
  kind: string;
  /** `event` where unsaid. */
  nature?: NotificationNature;
  /**
   * When its fact happened (an event), or since when it is true (a condition), in milliseconds: as the data says it
   * (a comment's time, a commit's), so that every device working the notification out gives it the same, and never
   * the moment it was worked out. The key and this time together are the fact: what the person saw or dismissed is
   * that fact, and the same key with a later time is news again. An event that is kept must say it; one older than
   * thirty days is not kept. A condition that cannot say it is true since this device first raised it, until it is
   * withdrawn: so one dismissed here stays dismissed across restarts, but on another device only where that device
   * raised it before the dismissal.
   */
  at?: number;
  /** `normal` where unsaid. */
  importance?: NotificationImportance;
  /** The persons it is for, by identity ID, where it is not this device's person's alone (1113 §8). */
  for?: string[];
  about?: NotificationAbout;
  /** The person whose act it was, by identity ID: for grouping, and so that none is said of your own. */
  by?: string;
  /** What happened, in a line of plain words: "Ana replied to your comment". */
  title: string;
  /**
   * How it is said together with others about the same document, in one line over them: who did it, and what, `{who}`
   * standing for everyone who did the same ("{who} commented": "Mateo and Ana commented"). @since kuraa.host 6.17
   */
  together?: NotificationTogether;
  /** A line or two more. */
  body?: string;
  actions?: NotificationAction[];
}

/** A notification as the list keeps it (not `Notification`, the browser's own): whose it is and since when, beside what was given. */
export interface NotificationKept extends Omit<NotificationGiven, 'nature' | 'importance' | 'about'> {
  /**
   * Its key in the device's list (`notificationKey`): its source, the workspace it was raised in and the key given
   * ("comments:field-notes:c_81f2"; of no workspace, "core::update"), so that the same key in two workspaces is two.
   */
  key: string;
  /** Its key as its source gave it: with `source` and `about.workspace`, what `key` is made of, so that nobody takes `key` apart. */
  id: string;
  /** The component that raised it, by its feature's id; `core` for the core's own. */
  source: string;
  nature: NotificationNature;
  importance: NotificationImportance;
  /** What it is about: the workspace it was raised in, by its id, and what was given. */
  about?: NotificationAbout & { workspace?: string };
  /** When its fact happened; a condition's, since when it is true (as given, else when this device first raised it). */
  at: number;
}

/**
 * A notification as the device's list gives it to who shows it (1114): with what its person has made of it. `unseen`:
 * an event they have not seen (the list not opened since, the thing itself not looked at): what is new. `dismissed`:
 * a condition they dismissed while it was true: out of the mark and the bar, in the list while it is true. An event
 * dismissed is not listed.
 */
export interface NotificationListed extends NotificationKept {
  unseen?: true;
  dismissed?: true;
}

/** The most actions a notification has, and the most persons it names. */
export const NOTIFICATION_ACTIONS_MOST = 4;
export const NOTIFICATION_FOR_MOST = 200;

const words = (v: unknown, most: number): string | undefined => (typeof v === 'string' && v.trim() ? v.slice(0, most) : undefined);

/** An anchor as given, where it is JSON of no great length; undefined otherwise, and where none was given. */
function anchorOf(v: unknown): Anchor | undefined {
  if (v === undefined || v === null) return undefined;
  try {
    const text = JSON.stringify(v);
    return typeof text === 'string' && text.length <= ANCHOR_MOST ? (JSON.parse(text) as Anchor) : undefined;
  } catch {
    return undefined;
  }
}

/** The most an anchor is, as JSON. */
const ANCHOR_MOST = 2000;

/**
 * A notification as given, or null where it is none: a key, a kind's id and a title; a nature and an importance the
 * contract has, where said (one misspelt is no event by default); for an event that is kept, when it happened. The
 * rest only where it is what the contract says, its words cut to their length (a title 200 characters, a body 1000).
 */
export function notificationGivenOf(given: unknown): NotificationGiven | null {
  const o = (given ?? {}) as { [k: string]: unknown };
  if (typeof o.key !== 'string' || !NOTIFICATION_KEY.test(o.key)) return null;
  if (typeof o.kind !== 'string' || !NOTICE_KIND_ID.test(o.kind)) return null;
  const title = words(o.title, 200);
  if (!title) return null;
  if (o.nature !== undefined && !(NOTIFICATION_NATURES as readonly unknown[]).includes(o.nature)) return null;
  if (o.importance !== undefined && !(NOTIFICATION_IMPORTANCE as readonly unknown[]).includes(o.importance)) return null;
  const nature = o.nature as NotificationNature | undefined;
  const importance = o.importance as NotificationImportance | undefined;
  const at = typeof o.at === 'number' && Number.isFinite(o.at) && o.at > 0 ? Math.floor(o.at) : undefined;
  if (o.at !== undefined && at === undefined) return null;
  if (at === undefined && nature !== 'condition' && importance !== 'passing') return null;
  const body = words(o.body, 1000);
  const t = (o.together ?? {}) as { [k: string]: unknown };
  const who = words(t.who, 100);
  const said = words(t.said, 100);
  const by = words(o.by, 200);
  const a = (o.about ?? {}) as { [k: string]: unknown };
  const path = words(a.path, 4096);
  const anchor = anchorOf(a.anchor);
  const persons = Array.isArray(o.for) ? [...new Set(o.for.filter((p): p is string => typeof p === 'string' && !!p.trim() && p.length <= 200))].slice(0, NOTIFICATION_FOR_MOST) : [];
  const actions = Array.isArray(o.actions)
    ? o.actions
        .flatMap((x): NotificationAction[] => {
          const id = words((x as { id?: unknown } | null)?.id, 80);
          const label = words((x as { label?: unknown } | null)?.label, 60);
          return id && label ? [{ id, label }] : [];
        })
        .slice(0, NOTIFICATION_ACTIONS_MOST)
    : [];
  return {
    key: o.key,
    kind: o.kind,
    ...(nature ? { nature } : {}),
    ...(importance ? { importance } : {}),
    ...(persons.length ? { for: persons } : {}),
    ...(at !== undefined ? { at } : {}),
    ...(path || anchor !== undefined ? { about: { ...(path ? { path } : {}), ...(anchor !== undefined ? { anchor } : {}) } } : {}),
    ...(by ? { by } : {}),
    title,
    ...(who && said?.includes('{who}') ? { together: { who, said } } : {}),
    ...(body ? { body } : {}),
    ...(actions.length ? { actions } : {}),
  };
}

/**
 * A notification's key in the device's list: its source, the workspace it was raised in (as the device names it; none:
 * empty) and the key given, with colons between. A source's id and a workspace's have no colon, so it reads one way.
 */
export const notificationKey = (source: string, workspace: string | null, key: string): string => `${source}:${workspace ?? ''}:${key}`;
