// Notices (0391): what the system's notifications tell the person while Kuraa is not in front, each of a kind they may
// turn off (the System notifications component's settings, theirs). Features and the core say one (`ctx.notice`); the
// hub shows it through the device's app (the platform's `notify`), or tells the workspace's pages, which show it
// through their own, where the host has no app (a server, a browser's).

/** The kinds, each the person's to turn off. */
export const NOTICE_KINDS = ['comments', 'done', 'sync', 'update'] as const;

/**
 * A notice's kind: a comment or reply on a document of yours, or replying to yours (`comments`); a render or run you
 * asked for, done or failed, after long enough to leave (`done`); sync trouble that lasts (`sync`); an update ready to
 * install (`update`). @since 4.14
 */
export type NoticeKind = (typeof NOTICE_KINDS)[number];

/** What a notice says. @since 4.14 */
export interface Notice {
  kind: NoticeKind;
  /** What happened, in a line: "Ana replied to your comment". */
  title: string;
  /** A line or two more: the reply's words, the document's name. */
  body?: string;
  /** The document of the workspace a click opens; else the workspace. */
  path?: string;
  /** One of a kind at a time: another with the same tag takes its place. */
  tag?: string;
}

/** The component whose settings say which kinds are shown, and whose client half shows them in a page. */
export const NOTIFICATIONS_FEATURE = 'notifications';

/** Whether the person's settings of the component (`features.notifications`) leave a kind on: each is, unless turned off. */
export function noticeKindOn(settings: { readonly [key: string]: unknown } | null | undefined, kind: NoticeKind): boolean {
  return settings?.[kind] !== false;
}

/** A notice as given, or null: a kind the contract names and a title; the rest only where it is words. */
export function noticeOf(said: unknown): Notice | null {
  const o = (said ?? {}) as { [k: string]: unknown };
  if (!(NOTICE_KINDS as readonly unknown[]).includes(o.kind) || typeof o.title !== 'string' || !o.title.trim()) return null;
  const words = (v: unknown, most: number) => (typeof v === 'string' && v.trim() ? v.slice(0, most) : undefined);
  const body = words(o.body, 1000);
  const path = words(o.path, 4096);
  const tag = words(o.tag, 200);
  return { kind: o.kind as NoticeKind, title: o.title.slice(0, 200), ...(body ? { body } : {}), ...(path ? { path } : {}), ...(tag ? { tag } : {}) };
}
