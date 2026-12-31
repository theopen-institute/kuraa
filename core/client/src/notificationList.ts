// The device's notifications as the page has them (1113, 1114): the hub's list, asked as the window opens and again as
// a workspace's change feed says it changed (0622: `notifications`), every few seconds only where no feed says so (no
// workspace open, a host of an earlier release); and what the person makes of each, kept by the hub and so carried to
// their other windows and devices: seen, dismissed. One answer however many parts show it (0363), kept under the hub it
// is from; where the hub cannot be asked for a moment, the last answer stays.
import { onBeforeUnmount, ref, watch, type Ref } from 'vue';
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

/**
 * While you are looking (1114 §4), of the list as it is now: what is new about the document open in front of you is
 * seen, and nothing is said of it (`seen`); what else is new since the list was last looked at here is said, in the
 * window, only while it is in front (`say`, the newest first; not in front, the system says it); `had`, what was new
 * as of now, for the next look. `had` null: the first answer, of which nothing is said (it was new before the window
 * opened: the mark says it).
 */
export function lookedAt(
  listed: readonly NotificationListed[],
  o: { had: ReadonlySet<string> | null; inFront: boolean; workspace: string | null; path: string | null },
): { seen: string[]; say: NotificationListed[]; had: Set<string> } {
  const news = listed.filter((n) => n.nature === 'event' && n.unseen);
  // One that names no workspace is of the one open, as it opens there (App.vue's `elsewhereName`).
  const here = (n: NotificationListed) => o.inFront && !!o.path && n.about?.path === o.path && (!n.about.workspace || n.about.workspace === o.workspace);
  return {
    seen: news.filter(here).map((n) => n.key),
    say: o.had && o.inFront ? news.filter((n) => !o.had!.has(n.key) && !here(n)) : [],
    had: new Set(news.map((n) => n.key)),
  };
}

export interface WhileLookingOptions {
  listed: Readonly<Ref<readonly NotificationListed[]>>;
  /** Whether the hub has answered: nothing is made of a list not yet read. */
  known: Readonly<Ref<boolean>>;
  /** The workspace open in this window, by its id on the device, and the document open in it; null for none. */
  workspace: () => string | null;
  path: () => string | null;
  seen: (keys: readonly string[]) => Promise<void>;
  /** Said in the window: what is new since it last looked, the newest first. */
  say: (news: NotificationListed[]) => void;
}

/**
 * While you are looking (1114 §4): looked at again as the list changes, as another document or workspace is opened,
 * and as the window comes in front.
 */
export function useWhileLooking(o: WhileLookingOptions): void {
  let had: Set<string> | null = null;
  const look = () => {
    if (!o.known.value) return void (had = null);
    const now = lookedAt(o.listed.value, { had, inFront: document.visibilityState === 'visible' && document.hasFocus(), workspace: o.workspace(), path: o.path() });
    had = now.had;
    if (now.seen.length) void o.seen(now.seen);
    if (now.say.length) o.say(now.say);
  };
  watch([o.listed, o.known, o.workspace, o.path], look, { immediate: true });
  window.addEventListener('focus', look);
  onBeforeUnmount(() => window.removeEventListener('focus', look));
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
  /** Whether the hub has answered yet. */
  known: Readonly<Ref<boolean>>;
  /** Whether the device keeps a list at all: not where the address is no hub's (a host served alone), which answers with none. */
  kept: Readonly<Ref<boolean>>;
  /** Asked again now (the feed said it changed). */
  load: () => Promise<void>;
  /** These seen: no longer new, here and on the person's other devices. */
  seen: (keys: readonly string[]) => Promise<void>;
  /** One dismissed: an event gone, a condition out of the mark while it stays true. */
  dismiss: (key: string) => Promise<void>;
  /** A button of one pressed, answered by who raised it: why it did nothing, where it did not (as the hub says it), else null. */
  act: (key: string, action: string) => Promise<string | null>;
} {
  const kept = ref(false);
  const { value: listed, known, load, set } = useForApi<NotificationListed[], HubApi>('notifications', o.hub, async (h) => {
    const list = await h.notifications.list();
    kept.value = list !== null;
    return list ?? [];
  }, () => [], {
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
  /** Those being said seen now: not said again meanwhile (opened from a note, and looked at as its document opens). */
  const seeing = new Set<string>();
  return {
    listed,
    known,
    kept,
    load,
    seen: async (keys) => {
      const now = keys.filter((key) => !seeing.has(key));
      if (!now.length) return;
      for (const key of now) seeing.add(key);
      try {
        await made((h) => h.notifications.seen(now));
      } finally {
        for (const key of now) seeing.delete(key);
      }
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
