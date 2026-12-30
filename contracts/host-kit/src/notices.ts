// What the core tells of for the person to hear while Kuraa is not in front (0391, 0628: `kuraa.notices`): a hub's
// events, given to the features that contribute a listener. The core decides nothing of what becomes a notification:
// the listener does (the System notifications component: which kinds the person turned off, how long a render must take,
// when sync trouble has lasted, the words), and shows it through the device's app (`notify`) or tells its own page
// parts (`tellPages`) where the host has no app. A hub tells nothing on a server: whose a notice is there is its
// people's, each told on their own devices.
import { contributionPoint, type FeatureSettings, type Json, type Notice, type NoticeKindDeclared, type NotificationGiven } from '@kuraa-writer/feature-kit';

/**
 * The device's notifications as a feature's part raises them (1113 §2; `BaseContext.notifications`): kept in the
 * device's list for its person, of the workspace a workspace part is for, of none a person part's. Where the device
 * keeps no list (a server), nothing is kept.
 */
export interface FeatureNotifications {
  /**
   * Raise one. It stays in the list under its key until it is withdrawn, or (an event) the person dismisses it or it
   * is thirty days old. Raised again with the same key it takes the earlier one's place, and the same again changes
   * nothing: a part may raise what it works out each time it looks. A condition (`nature`) is true until withdrawn,
   * and over as the part closes; a passing one (`importance`) is told once and not kept. Its kind is one its manifest
   * declares (`notices.kinds`): one it does not declare is refused. What is no notification (a key, a kind, a title)
   * is logged and not kept.
   */
  raise(notification: NotificationGiven): void;
  /** Take away the one raised with this key, its fact over: nothing where there is none. */
  withdraw(key: string): void;
  /**
   * Told as the person presses a button of one this part raised (its `actions`): the key it was raised with and the
   * button's id. What it throws is said to the person in place of the button's doing anything. A notification stays
   * until the part withdraws it (or, an event, the person dismisses it): pressing a button takes nothing away. Until
   * the part closes; returns how to stop.
   */
  onAction(fn: (key: string, action: string) => void | Promise<void>): () => void;
}

/** What keeps a workspace from syncing, as the hub sees it (0377's light, on the hub's own clock): a line, and since when where that is known. */
export interface SyncTrouble {
  line: string;
  since: number | null;
}

/** One of the hub's events (`kuraa.notices` 1.x). */
export type NoticeEvent =
  /**
   * A notice said: by a feature (`ctx.notice`, of the workspace its part is for, or of none), or by the device's app (an
   * update ready, of none). `declared` (since 1.1): its kind as the core or its feature's manifest declares it (1113 §4),
   * for its label and whether it is off until the person turns it on (`noticeKindOn`'s third); absent where no manifest
   * this hub has declares it.
   */
  | { kind: 'said'; workspace: string | null; notice: Notice; declared?: NoticeKindDeclared }
  /** A render or a run of this device's ended (`ok`: done; else failed), after `ms`; `format`, a render's ('PDF'). */
  | { kind: 'done'; workspace: string; what: 'render' | 'run'; path: string; ok: boolean; ms: number; format?: string }
  /**
   * The open workspaces' sync as the hub looked at it on its clock (every ten minutes, half-hourly while saving battery,
   * not while offline): each by its id and name, with what keeps it from syncing now (null: nothing). One not listed is
   * not open.
   */
  | { kind: 'sync'; workspaces: { id: string; name: string; trouble: SyncTrouble | null }[] };

/**
 * A notification as the device's app shows it: platform-kit's `SystemNotification`, said again here, as host-kit takes
 * nothing of the platform's (0434).
 */
export interface ShownNotification {
  title: string;
  body?: string;
  /** One of a kind at a time: another with the same tag takes its place. */
  tag?: string;
  /** What a click opens: a document of a workspace, else the workspace; `person`, whose (0479). */
  open?: { workspace: string; path?: string; person?: string };
  person?: string;
}

/** What a listener may do with what it is told, and whose it is. */
export interface NoticeWays {
  /** Whose the hub is, on a device several people are signed in on (0479): `SystemNotification.person`. */
  person?: string;
  /** Its feature's settings for the person (its page part's `ctx.you`), as their settings keep them now, read as asked; none where none are kept. */
  settings(): Promise<FeatureSettings>;
  /**
   * The device's notifications (platform-kit's `notify`, the host's side: whether one was shown), where its app offers
   * them; null where it has none (a browser's host).
   * @may notify
   */
  notify: {
    show(notification: ShownNotification): Promise<boolean>;
    /** The one shown with this tag taken away, if it is still there (0651); `person`, as it was shown. Absent in an app from before. */
    withdraw?(tag: string, person?: string): Promise<void>;
  } | null;
  /** Tell its feature's page parts open on a workspace (`PageContext.onMessage`): false where none is open. */
  tellPages(workspace: string, message: Json): boolean;
  log(message: string): void;
}

/** A listener to the hub's events, contributed from its feature's definition (`defineHost({ contributes })`). */
export interface NoticeListener {
  /** Told of one, in the order they happen; a promise is waited on before the next of that hub's sync rounds. Throwing is logged. */
  heard(event: NoticeEvent, ways: NoticeWays): void | Promise<void>;
  /**
   * Whether the person wants a kind at all (1114 §7), as declared: one that any listener in use says is not wanted is
   * none at all on the device, not in its list, not kept (an event) and not told. Not asked of what needs the person
   * (`noticeKindAlways`). Absent: wanted. @since kuraa.notices 1.2
   */
  wanted?(kind: NoticeKindDeclared, ways: NoticeWays): boolean | Promise<boolean>;
}

/**
 * `kuraa.notices` 1.x, a contribution point: the hub's events (0628), read from the definitions of the features in use
 * on the device (a device's as switched there, 0417 §10) whose manifest names the point and says they may tell the
 * person (`"may": ["notify"]`).
 */
export const NOTICES = contributionPoint<NoticeListener>('kuraa.notices', 1);
