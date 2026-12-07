// Your workspaces on your other devices and not on this one (0376), as a list that is shown asks for them (0461): again
// every few seconds while it is shown, so one that arrives (your settings brought from another device, or another
// device listing a workspace it holds) shows without anything else to do. With the list, how far this device has
// heard from your others, so a list that lacks a workspace says why it may: not yet heard from where it is.
import { onBeforeUnmount, onMounted, shallowRef, type Ref } from 'vue';
import type { HubApi, YoursNow } from './hubApi.js';
import { ago } from './labels.js';
import { S } from './strings.js';

/** How often a shown list asks again. */
export const YOURS_POLL_MS = 10_000;

/** Your workspaces as the hub has them now, asked as the component mounts and every few seconds until it unmounts; null where it keeps no settings of yours. */
export function useYoursNow(hub: () => HubApi | null): { now: Ref<YoursNow | null>; load: () => Promise<void> } {
  const now = shallowRef<YoursNow | null>(null);
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  async function load() {
    const h = hub();
    const r = h ? await h.yoursNow().catch(() => null) : null;
    if (!stopped) now.value = r;
  }
  onMounted(() => {
    void load();
    timer = setInterval(() => void load(), YOURS_POLL_MS);
  });
  onBeforeUnmount(() => {
    stopped = true;
    clearInterval(timer);
  });
  return { now, load };
}

/**
 * How far this device has heard from your other devices, said under the list: your settings still on their way; the
 * devices connected now; else those not, and when one last was. Null where there is nothing to say (no other device).
 */
export function yoursSyncLine(now: YoursNow, at = Date.now()): string | null {
  if (now.arriving) return S.settings.yoursArriving;
  if (!now.computers.length) return null;
  const online = now.computers.filter((c) => c.online).map((c) => c.name);
  if (online.length) return S.settings.yoursConnected(online);
  const last = Math.max(0, ...now.computers.map((c) => c.lastSeen ?? 0));
  return S.settings.yoursNotConnected(now.computers.map((c) => c.name), last ? ago(last, at) : null);
}

/** Whether the list has anything to show: a workspace offered, or something said of how far this device has heard. */
export const yoursShown = (now: YoursNow | null): now is YoursNow => !!now && (!!now.workspaces.length || yoursSyncLine(now) !== null);
