// Your workspaces on your other devices and not on this one (0376), as a list that is shown asks for them (0461): again
// every few seconds while it is shown, so one that arrives (your settings brought from another device, or another
// device listing a workspace it holds) shows without anything else to do. With the list, how far this device has
// heard from your others, so a list that lacks a workspace says why it may: not yet heard from where it is.
//
// In a browser signed in to a server (0467), the server cannot read the list: your computers are asked for it, as you
// confirm with your passkey (ask), and it lists what they answered.
import { onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue';
import type { HubApi, YoursNow } from './hubApi.js';
import { ago } from './labels.js';
import { S } from './strings.js';

/** How often a shown list asks again. */
export const YOURS_POLL_MS = 10_000;

/** Asking your computers for the list (0467): under way, and why it failed, where it did. */
export interface YoursAsking {
  asking: Ref<boolean>;
  error: Ref<unknown>;
  ask: () => Promise<void>;
}

/** Your workspaces as the hub has them now, asked as the component mounts and every few seconds until it unmounts; null where it keeps no settings of yours. */
export function useYoursNow(hub: () => HubApi | null): { now: Ref<YoursNow | null>; load: () => Promise<void> } & YoursAsking {
  const now = shallowRef<YoursNow | null>(null);
  const asking = ref(false);
  const error = shallowRef<unknown>(null);
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  async function load() {
    const h = hub();
    const r = h ? await h.yoursNow().catch(() => null) : null;
    if (!stopped && !asking.value) now.value = r;
  }
  async function ask() {
    const h = hub();
    if (!h || asking.value) return;
    asking.value = true;
    error.value = null;
    try {
      const r = await h.askYours();
      if (!stopped) now.value = r;
    } catch (e) {
      if (!stopped) error.value = e;
    } finally {
      asking.value = false;
    }
  }
  onMounted(() => {
    void load();
    timer = setInterval(() => void load(), YOURS_POLL_MS);
  });
  onBeforeUnmount(() => {
    stopped = true;
    clearInterval(timer);
  });
  return { now, load, asking, error, ask };
}

/**
 * How far this device has heard from your other devices, said under the list: your settings still on their way; the
 * devices connected now; else those not, and when one last was. Null where there is nothing to say (no other device).
 */
export function yoursSyncLine(now: YoursNow, at = Date.now()): string | null {
  if (now.arriving) return S.settings.yoursArriving;
  if (!now.computers.length) return null;
  const online = now.computers.filter((c) => c.online).map((c) => c.name);
  // Asked rather than synced (0467): connected is all there is to say; not connected, that one must be on to be asked.
  if (now.ask) {
    if (online.length) return S.settings.yoursAskConnected(online);
    const last = Math.max(0, ...now.computers.map((c) => c.lastSeen ?? 0));
    return S.settings.yoursAskNotConnected(now.computers.map((c) => c.name), last ? ago(last, at) : null);
  }
  if (online.length) return S.settings.yoursConnected(online);
  const last = Math.max(0, ...now.computers.map((c) => c.lastSeen ?? 0));
  return S.settings.yoursNotConnected(now.computers.map((c) => c.name), last ? ago(last, at) : null);
}

/**
 * In a browser signed in to a server (0467): what to say of asking your computers, and whether it can be asked; null
 * where there is nothing to ask (not such a browser, or no computer of yours known to it).
 */
export function yoursAskLine(now: YoursNow): { text: string; button: string | null } | null {
  if (!now.ask || !now.computers.length) return null;
  if (now.ask === 'no-key') return { text: S.settings.yoursAskNoKey, button: null };
  if (now.ask === 'ask') return { text: S.settings.yoursAskAbout, button: S.settings.yoursAsk };
  return { text: now.workspaces.length ? S.settings.yoursAsked : S.settings.yoursAskedNone, button: S.settings.yoursAskAgain };
}

/** Whether the list has anything to show: a workspace offered, something said of how far this device has heard, or your computers to ask. */
export const yoursShown = (now: YoursNow | null): now is YoursNow => !!now && (!!now.workspaces.length || yoursSyncLine(now) !== null || yoursAskLine(now) !== null);
