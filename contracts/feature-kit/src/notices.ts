// Notices (0391): what the system's notifications tell the person while Kuraa is not in front, each of a kind they may
// turn off (in the settings of the component that shows them, theirs). Features and the core say one (`ctx.notice`);
// the hub tells it to the features listening (host-kit's `NOTICES`, 0628), which show it through the device's app (the
// platform's `notify`), or tell the workspace's pages, which show it through their own, where the host has no app (a
// browser's). A kind is the core's or one the saying feature's manifest declares (1113 §4).

/**
 * A kind of notice as its component declares it (1113 §4: its manifest's `notices.kinds`), the person's to turn off:
 * its id, the feature's own or that, a dot and words of its own (`comments`, `acme.cloud.synced`); what its switch is
 * called; and `off`, where it is off until the person turns it on.
 */
export interface NoticeKindDeclared {
  id: string;
  label: string;
  off?: boolean;
}

/** A kind's id: words of lower-case letters, digits and dashes, with dots between; 80 characters at most. */
export const NOTICE_KIND_ID = /^(?=.{1,80}$)[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;

/**
 * The core's own kinds (1113 §4), which no component declares: a render or run you asked for, done or failed, after
 * long enough to leave (`done`); sync trouble that lasts (`sync`); an update ready to install (`update`).
 */
export const CORE_NOTICE_KINDS: readonly NoticeKindDeclared[] = Object.freeze([
  Object.freeze({ id: 'done', label: 'Long renders and runs done' }),
  Object.freeze({ id: 'sync', label: 'Sync trouble that lasts' }),
  Object.freeze({ id: 'update', label: 'An update ready' }),
  // What asks you something only you can answer, or says work of yours is at risk (1114 §3): the bar's.
  Object.freeze({ id: 'needs', label: 'What needs you' }),
  Object.freeze({ id: 'deletions', label: 'Files deleted on another device' }),
]);

/**
 * Whether a kind is never the person's to turn off (1113 §1: some must be seen whatever is on): what needs you, which
 * asks something only they can answer or says work of theirs is at risk.
 */
export const noticeKindAlways = (kind: string): boolean => kind === 'needs';

/** A component's kinds, as their switches are shown together under its name (1113 §4; 1114 §7): the core's under the app's. */
export interface NoticeKindGroup {
  /** Its component's id; null: the core's. */
  component: string | null;
  name: string;
  kinds: NoticeKindDeclared[];
}

/** Whether a kind is one of the core's own. */
export const coreNoticeKind = (kind: string): boolean => CORE_NOTICE_KINDS.some((k) => k.id === kind);

/**
 * Whether a kind is a feature's to declare and to say: the feature's id, or that, a dot and words of its own. Never one
 * of the core's.
 */
export function noticeKindOf(feature: string, kind: string): boolean {
  if (!NOTICE_KIND_ID.test(kind) || coreNoticeKind(kind)) return false;
  return kind === feature || kind.startsWith(`${feature}.`);
}

/**
 * The kinds of before 1113, the core's three and the comments': what a feature whose manifest declares none may say
 * (`kuraa.host` before 6.11).
 */
export const NOTICE_KINDS = ['comments', 'done', 'sync', 'update'] as const;

/**
 * A notice's kind, by its id: one of the core's (`CORE_NOTICE_KINDS`), or one the manifest of the feature that says it
 * declares (`notices.kinds`): a comment or reply on a document of yours, or replying to yours, is the comments'
 * (`comments`).
 */
export type NoticeKind = string;

/** What a notice says. */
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

/**
 * Whether the person's settings of the component that shows them leave a kind on: each is, unless turned off; one its
 * declaration has off (`declared.off`), only once turned on.
 */
export function noticeKindOn(settings: { readonly [key: string]: unknown } | null | undefined, kind: NoticeKind, declared?: Pick<NoticeKindDeclared, 'off'>): boolean {
  const said = settings?.[kind];
  return typeof said === 'boolean' ? said : !declared?.off;
}

/** A notice as given, or null: a kind's id (whose it is, the host checks) and a title; the rest only where it is words. */
export function noticeOf(said: unknown): Notice | null {
  const o = (said ?? {}) as { [k: string]: unknown };
  if (typeof o.kind !== 'string' || !NOTICE_KIND_ID.test(o.kind) || typeof o.title !== 'string' || !o.title.trim()) return null;
  const words = (v: unknown, most: number) => (typeof v === 'string' && v.trim() ? v.slice(0, most) : undefined);
  const body = words(o.body, 1000);
  const path = words(o.path, 4096);
  const tag = words(o.tag, 200);
  return { kind: o.kind, title: o.title.slice(0, 200), ...(body ? { body } : {}), ...(path ? { path } : {}), ...(tag ? { tag } : {}) };
}
