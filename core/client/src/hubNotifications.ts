// The device's notifications, as its hub's API asks of them (1113, 1114): the list, and what its person makes of each
// (seen, dismissed). One area of HubApi (hubApi.ts), as `hub.notifications` (0792 R8). Each route asked as its
// definition says (core-routes' HUB_NOTIFICATIONS: 0831 L8).
import type { NoticeKindGroup, NotificationListed } from '@kuraa-writer/feature-kit';
import { HUB_NOTIFICATIONS } from '@kuraa-writer/core-routes';
import { ApiError, type HubAsk } from './hostApi.js';
export type { NotificationsView } from '@kuraa-writer/core-routes';

/** A hub's device's notifications (`hub.notifications`). */
export class HubNotifications {
  constructor(private readonly hub: HubAsk) {}

  /**
   * The list as it stands; null where the hub has none to give: one of an earlier release, or the page is not its
   * person's.
   */
  async list(): Promise<NotificationListed[] | null> {
    try {
      return (await this.hub.call(HUB_NOTIFICATIONS.list)).notifications;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** The kinds its person may turn off (1114 §7), by the component that declares them; none where the hub has none to give. */
  async kinds(): Promise<NoticeKindGroup[]> {
    try {
      return (await this.hub.call(HUB_NOTIFICATIONS.kinds)).groups;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return [];
      throw e;
    }
  }

  /** Whether this device interrupts its person (1114 §7); null where the hub does not say (it keeps no settings, or the page is not its owner's). */
  async here(): Promise<boolean | null> {
    try {
      return (await this.hub.call(HUB_NOTIFICATIONS.here)).on;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** *Notifications on this device* turned on or off: kept at once. */
  async setHere(on: boolean): Promise<boolean> {
    return (await this.hub.call(HUB_NOTIFICATIONS.setHere, { body: { on } })).on;
  }

  /** These seen, by their keys (the list opened, the thing itself looked at): the list as it then stands. */
  async seen(keys: readonly string[]): Promise<NotificationListed[]> {
    return (await this.hub.call(HUB_NOTIFICATIONS.seen, { body: { keys: [...keys] } })).notifications;
  }

  /** One dismissed, by its key: the list as it then stands. */
  async dismiss(key: string): Promise<NotificationListed[]> {
    return (await this.hub.call(HUB_NOTIFICATIONS.dismiss, { body: { key } })).notifications;
  }

  /** A button of one pressed, by its key and the button's id, answered by the component that raised it: the list as it then stands. */
  async act(key: string, action: string): Promise<NotificationListed[]> {
    return (await this.hub.call(HUB_NOTIFICATIONS.act, { body: { key, action } })).notifications;
  }
}
