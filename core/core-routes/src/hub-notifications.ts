// The device's notifications as its pages ask for them (1113 §1, 1114): the list the hub keeps of what its person
// should hear of, each with what they have made of it; seen, and dismissed. The host's hub-routes.ts answers them (to
// its person's pages), the page's hubNotifications.ts asks them. The hub's workspaces' change feeds say when the list
// changed (`notifications`): asked again then.
import type { NoticeKindGroup, NotificationListed } from '@kuraa-writer/feature-kit';
import { coreRoute, wire } from './route.js';

/** The device's list as it stands (the host's `NotificationList.listed`): conditions first, then events, the newest first. */
export interface NotificationsView {
  notifications: NotificationListed[];
}

export const HUB_NOTIFICATIONS = {
  /** The list as it stands; empty where the hub keeps none (a server's). */
  list: coreRoute({ method: 'GET', path: '/hub/api/notifications', reply: wire<NotificationsView>() }),
  /** Whether this device interrupts its person (1114 §7: *Notifications on this device*); 404 where the hub keeps no settings of its own. */
  here: coreRoute({ method: 'GET', path: '/hub/api/notifications/here', reply: wire<{ on: boolean }>() }),
  /** Turned on or off, by the device's owner: kept at once. */
  setHere: coreRoute({ method: 'PUT', path: '/hub/api/notifications/here', body: wire<{ on: boolean }>(), reply: wire<{ on: boolean }>() }),
  /** The kinds its person may turn off (1114 §7), by the component that declares them, the core's first. */
  kinds: coreRoute({ method: 'GET', path: '/hub/api/notifications/kinds', reply: wire<{ groups: NoticeKindGroup[] }>() }),
  /** These seen (1114 §2, §4: the list opened, the thing itself looked at), by their keys in the list: no longer new. The list as it then stands. */
  seen: coreRoute({ method: 'POST', path: '/hub/api/notifications/seen', body: wire<{ keys: string[] }>(), reply: wire<NotificationsView>() }),
  /** One dismissed (1114 §6), by its key in the list: an event gone, a condition out of the mark while it stays true. The list as it then stands. */
  dismiss: coreRoute({ method: 'POST', path: '/hub/api/notifications/dismiss', body: wire<{ key: string }>(), reply: wire<NotificationsView>() }),
  /**
   * A button of one pressed (1114 §2, §3), by its key in the list and the button's id: answered by the component that
   * raised it. 404 where the notification or the button is no longer there, 409 where nothing here answers it now;
   * 422 with what the component says where it refuses. The list as it then stands.
   */
  act: coreRoute({ method: 'POST', path: '/hub/api/notifications/act', body: wire<{ key: string; action: string }>(), reply: wire<NotificationsView>() }),
};

/**
 * The keys of what a workspace's host says of its copies in the device's list (1074; 1114 §3), as the core's: that it
 * goes on as two, and each claim of ownership by its fork. One making, for the host that raises them and the page
 * that asks whether one was dismissed: a fork's letters where they are a key's, else each as its number.
 */
export const COPIES_KEY = 'copies/';
export const TWO_COPIES_KEY = `${COPIES_KEY}two`;
export const BACKUP_WANTED_KEY = 'backup';
export function claimKey(fork: string): string {
  const safe = /^[A-Za-z0-9._@-]{1,120}$/.test(fork) ? fork : [...fork].map((c) => c.codePointAt(0)!.toString(16)).join('-').slice(0, 150);
  return `${COPIES_KEY}claim.${safe}`;
}
