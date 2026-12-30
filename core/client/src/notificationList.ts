// The device's notifications as the page has them (1113, 1114): the hub's list, asked as the window opens and again as
// a workspace's change feed says it changed (0622: `notifications`), every few seconds only where no feed says so (no
// workspace open, a host of an earlier release); and what the person makes of each, kept by the hub and so carried to
// their other windows and devices: seen, dismissed. One answer however many parts show it (0363), kept under the hub it
// is from.
import type { Ref } from 'vue';
import type { NotificationListed } from '@kuraa-writer/feature-kit';
import { pollUnlessFed } from './feedSays.js';
import { useForApi } from './forApi.js';
import type { HubApi } from './hubApi.js';

/** How often the list is asked for again where no feed says its changes. */
export const NOTIFICATIONS_POLL_MS = 15_000;

/**
 * What of the list waits for its person, and what is new (1114 §1): the conditions true and not dismissed, the most
 * pressing first, as the hub lists them; and the events not yet seen, the newest first.
 */
export function waitingOf(listed: readonly NotificationListed[]): { waits: NotificationListed[]; news: NotificationListed[] } {
  return { waits: listed.filter((n) => n.nature === 'condition' && !n.dismissed), news: listed.filter((n) => n.nature === 'event' && n.unseen) };
}

export interface NotificationListOptions {
  /** The hub's API; null where the address is no hub's. */
  hub: () => HubApi | null;
  /** The open workspace's host, whose feed says the list's changes; null with none open. */
  host: () => object | null;
}

/** The device's list, and what is made of it. */
export function useNotificationList(o: NotificationListOptions): {
  listed: Readonly<Ref<NotificationListed[]>>;
  /** Asked again now (the feed said it changed). */
  load: () => Promise<void>;
  /** These seen: no longer new, here and on the person's other devices. */
  seen: (keys: readonly string[]) => Promise<void>;
  /** One dismissed: an event gone, a condition out of the mark while it stays true. */
  dismiss: (key: string) => Promise<void>;
} {
  const { value: listed, load, set } = useForApi<NotificationListed[], HubApi>('notifications', o.hub, async (h) => (await h.notifications.list().catch(() => null)) ?? [], () => [], {
    pollMs: pollUnlessFed(o.host, 'notifications', NOTIFICATIONS_POLL_MS),
  });
  /** What the hub answered put in place; where it refused (one gone meanwhile, the hub away), the list asked again. */
  async function made(ask: (h: HubApi) => Promise<NotificationListed[]>): Promise<void> {
    const h = o.hub();
    if (!h) return;
    try {
      const now = await ask(h);
      if (o.hub() === h) set(now);
    } catch {
      await load().catch(() => undefined);
    }
  }
  return {
    listed,
    load,
    seen: async (keys) => {
      if (keys.length) await made((h) => h.notifications.seen(keys));
    },
    dismiss: (key) => made((h) => h.notifications.dismiss(key)),
  };
}
