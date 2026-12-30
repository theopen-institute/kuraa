// The device's notifications to a page part (1113, 1114 §2): the list as the page has it (the hub's, of every workspace
// open on this device, and what the window itself knows waits: an update, a recovery key not saved), what its person
// makes of each, and the frame the shell opens from its mark for one part to draw the list in. The mark and the bar
// over the page are the shell's own; a part draws the list, and no component draws a row of another's: each gives
// words and buttons (`ctx.notifications.raise`, host-kit), and the list draws them.
//
// Plain data: no Node, no DOM but the element a part is mounted in.
import { contributionPoint, type NoticeKindGroup, type NotificationListed } from '@kuraa-writer/feature-kit';
import { coreServicePoint } from './services.js';

/**
 * The service (`kuraa.page.notifications` 1.0): the device's list, and what is made of it. Every workspace's and every
 * component's, so only for a part whose manifest says it may (`"may": ["notifications.read"]`).
 * @since kuraa.page.notifications 1.0
 */
export interface PageNotificationsService {
  /**
   * The list as last read: what waits first (conditions, the most pressing first), then what happened (events, the
   * newest first). Empty before it is read.
   * @may notifications.read
   */
  now(): readonly NotificationListed[];
  /**
   * Told each time the list changes. Returns how to stop.
   * @may notifications.read
   */
  onChange(fn: (list: readonly NotificationListed[]) => void): () => void;
  /** These seen (by their keys in the list): no longer new, here and on the person's other devices. */
  seen(keys: readonly string[]): Promise<void>;
  /** One dismissed: an event gone, a condition out of the mark and the bar while it stays in the list. */
  dismiss(key: string): Promise<void>;
  /** A button of one pressed, answered by who raised it; what it refuses the page says, in its words. */
  act(key: string, action: string): Promise<void>;
  /**
   * One opened: seen, and what it is about shown (its document, in its workspace; what the window knows of, as the
   * window shows it). False where it is about nothing that opens.
   */
  open(key: string): boolean;
  /** The name of the workspace one is of, where that is not the one open in this window; null otherwise. */
  workspaceOf(key: string): string | null;
  /**
   * The kinds a person may turn off (1113 §4; 1114 §7), by the component that declares them, the core's first: for
   * who draws their switches. Empty where the device keeps no list. @since kuraa.page.notifications 1.1
   */
  kinds(): Promise<readonly NoticeKindGroup[]>;
  /**
   * Whether this device interrupts its person (1114 §7: *Notifications on this device*: the system's notifications);
   * the list stays either way. Null where it is not this page's to say (the device keeps no settings of its own, or
   * the page is not its owner's). @since kuraa.page.notifications 1.1
   */
  here(): Promise<boolean | null>;
  /** That turned on or off, for the device: kept at once. Rejects where it is not this page's to say. @since kuraa.page.notifications 1.1 */
  setHere(on: boolean): Promise<void>;
}

/** `kuraa.page.notifications` 1.x, a service point of the core's, always given: the device's notifications. @since kuraa.page.notifications 1.0 */
export const KURAA_PAGE_NOTIFICATIONS = coreServicePoint<PageNotificationsService>('kuraa.page.notifications', 1);

/** The frame the list is drawn in (a popover from the mark; a sheet at a phone's width). @since shell.notifications 1.0 */
export interface NotificationsFrame {
  /** Close it (something in it was opened). */
  close(): void;
}

/**
 * The list of the device's notifications, drawn by one part (1114 §2).
 * @since shell.notifications 1.0
 */
export interface NotificationsList {
  /**
   * Draw the list in the element, which the shell places and takes away (Escape, a press elsewhere, its mark pressed
   * again). Returns how to stop.
   */
  mount(element: HTMLElement, frame: NotificationsFrame): () => void;
}

/**
 * `shell.notifications` 1.x, a contribution point: the list of the device's notifications, opened from the mark, from
 * the menu and from the bar's "and more": `contribute(SHELL_NOTIFICATIONS, { mount })`. The first in use draws it;
 * with none, the mark opens what it names.
 * @since shell.notifications 1.0
 */
export const SHELL_NOTIFICATIONS = contributionPoint<NotificationsList>('shell.notifications', 1);
