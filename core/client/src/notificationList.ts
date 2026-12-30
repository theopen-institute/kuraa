// The device's notifications as the page has them (1113, 1114): the hub's list, asked as the window opens and again as
// a workspace's change feed says it changed (0622: `notifications`), every few seconds only where no feed says so (no
// workspace open, a host of an earlier release); and what the person makes of each, kept by the hub and so carried to
// their other windows and devices: seen, dismissed. One answer however many parts show it (0363), kept under the hub it
// is from; where the hub cannot be asked for a moment, the last answer stays.
import type { Ref } from 'vue';
import type { NotificationListed } from '@kuraa-writer/feature-kit';
import { pollUnlessFed } from './feedSays.js';
import { useForApi } from './forApi.js';
import type { HubApi } from './hubApi.js';

/** How often the list is asked for again where no feed says its changes. */
export const NOTIFICATIONS_POLL_MS = 15_000;

/**
 * What of the list waits for its person, and what is new (1114 §1, §3): the conditions true and not dismissed, as the
 * hub lists them, those urgent apart, which take the bar over the page and so are not said in the mark too; and the
 * events not yet seen, the newest first.
 */
export function waitingOf(listed: readonly NotificationListed[]): { urgent: NotificationListed[]; waits: NotificationListed[]; news: NotificationListed[] } {
  const conditions = listed.filter((n) => n.nature === 'condition' && !n.dismissed);
  return { urgent: conditions.filter((n) => n.importance === 'urgent'), waits: conditions.filter((n) => n.importance !== 'urgent'), news: listed.filter((n) => n.nature === 'event' && n.unseen) };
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
  /** A button of one pressed, answered by who raised it: why it did nothing, where it did not (as the hub says it), else null. */
  act: (key: string, action: string) => Promise<string | null>;
} {
  const { value: listed, load, set } = useForApi<NotificationListed[], HubApi>('notifications', o.hub, async (h) => (await h.notifications.list()) ?? [], () => [], {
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
    act: async (key, action) => {
      const h = o.hub();
      if (!h) return null;
      try {
        const now = await h.notifications.act(key, action);
        if (o.hub() === h) set(now);
        return null;
      } catch (e) {
        // What it was about may be over meanwhile: the list as it is now, and why nothing was done.
        await load().catch(() => undefined);
        return e instanceof Error ? e.message : String(e);
      }
    },
  };
}
