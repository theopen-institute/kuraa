// System notifications' words (0391).
import type { NOTICE_KINDS } from '@kuraa-writer/feature-kit';

/** A notice's kind, as the kinds' list says them (`NoticeKind`, feature 4's, is the same). */
type NoticeKind = (typeof NOTICE_KINDS)[number];

export const S = {
  label: 'System notifications',
  kinds: {
    comments: ['Comments and replies', 'On your documents, and replies to your comments'],
    done: ['Renders and runs done', 'Those you asked for that took a while, done or failed'],
    sync: ['Sync trouble that lasts', 'When a workspace has not synced for an hour'],
    update: ['An update ready', 'When a new version of Kuraa is ready to install'],
  } satisfies Record<NoticeKind, [string, string]>,
  allow: 'Allow notifications…',
  allowed: 'Notifications are allowed.',
  notAllowed: 'Notifications are not allowed: turn them on for Kuraa in the system’s settings.',
  none: 'This device shows no notifications.',
  // What the host half says (0628), of a render or a run that ended, and of sync trouble that lasted.
  rendered: (name: string, format: string) => `${name} (${format}) is ready`,
  renderFailed: (name: string, format: string) => `Rendering ${name} (${format}) failed`,
  ran: (name: string) => `The run in ${name} is done`,
  runFailed: (name: string) => `The run in ${name} failed`,
  after: (name: string, seconds: number) => `${name}, after ${seconds} s`,
  notSyncing: (name: string) => `${name || 'A workspace'} is not syncing`,
};
