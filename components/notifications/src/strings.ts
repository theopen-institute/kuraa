// System notifications' words (0391).
import type { NOTICE_KINDS } from '@kuraa-writer/feature-kit';

/** A notice's kind, as the kinds' list says them (`NoticeKind`, feature 4's, is the same). */
type NoticeKind = (typeof NOTICE_KINDS)[number];

export const S = {
  label: 'System notifications',
  kinds: {
    comments: ['Comments and replies', ''],
    done: ['Renders and runs done', 'Long ones only'],
    sync: ['Sync trouble that lasts', 'No sync for an hour'],
    update: ['An update ready', ''],
  } satisfies Record<NoticeKind, [string, string]>,
  allow: 'Allow notifications…',
  allowed: 'Notifications are allowed.',
  notAllowed: 'Turn notifications on for Kuraa in the system’s settings.',
  none: 'This device shows no notifications.',
  // The list (1114 §2).
  needsYou: 'Needs you',
  fresh: 'New',
  /** On a file, beside its name (1114 §5): something new is about it. */
  freshHere: 'Something new',
  earlier: 'Earlier',
  nothing: 'Nothing new',
  dismiss: 'Dismiss',
  // What the host half says (0628), of a render or a run that ended, and of sync trouble that lasted.
  rendered: (name: string, format: string) => `${name} (${format}) is ready`,
  renderFailed: (name: string, format: string) => `Rendering ${name} (${format}) failed`,
  ran: (name: string) => `The run in ${name} is done`,
  runFailed: (name: string) => `The run in ${name} failed`,
  after: (name: string, seconds: number) => `${name}, after ${seconds} s`,
  notSyncing: (name: string) => `${name || 'A workspace'} is not syncing`,
};
