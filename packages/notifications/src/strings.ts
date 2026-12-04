// System notifications' words (0391).
import type { NoticeKind } from '@kuraa/feature-kit';

export const S = {
  label: 'System notifications',
  description: 'Tells you what happened while Kuraa was not in front, in the system’s notifications: comments on your documents, long renders done, sync trouble that lasts, an update ready.',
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
};
