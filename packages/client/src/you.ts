// Your settings, kept by the hub where it keeps them (decision 0205): in a workspace of your own, kept in step among
// your computers. The page asks for them as the hub becomes known, filling in the store with what this browser kept
// before (only where the store has nothing yet: a computer joining takes your settings), applies what another
// computer of yours changed as it next asks, and sends each change made here. Where the hub does not keep them (a
// host that is not yours, or one not given a store), the page keeps them, as before.
import { ref, watch } from 'vue';
import { ApiError, type HubApi, type YouSettings } from './api.js';

export interface YouOptions {
  /** The hub the page uses, and whether its person is the page's (its owner, 0047). */
  hub: () => HubApi | null;
  owner: () => boolean;
  /** Your settings as this page has them now (kept in this browser). */
  local: () => YouSettings;
  /** Apply your settings as the hub keeps them. */
  apply: (s: YouSettings) => void;
}

/** What to fill the store with from this browser: what was set here (an empty name or email is none). */
export function fillable(s: YouSettings): YouSettings {
  return Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined && v !== '')) as YouSettings;
}

export function useYou(o: YouOptions) {
  /** The hub keeps your settings: changes go to it. */
  const kept = ref(false);
  /** What was applied last, so that asking again applies only a change. */
  let last = '';
  let asking: HubApi | null = null;

  function take(s: YouSettings) {
    const text = JSON.stringify(s);
    if (text === last) return;
    last = text;
    o.apply(s);
  }

  /** Ask the hub for your settings; `fill`: first sending what this browser kept, for the store to fill in. */
  async function load(fill = false): Promise<void> {
    const hub = o.hub();
    if (!hub || !o.owner()) {
      kept.value = false;
      return;
    }
    asking = hub;
    try {
      const s = fill ? await hub.changeYou(fillable(o.local()), true) : await hub.you();
      if (asking !== hub) return;
      if (!s) {
        kept.value = false;
        return;
      }
      kept.value = true;
      take(s);
    } catch (e) {
      // Not kept there (an older host, or none for this hub): the page keeps them. Unreachable: as they are.
      if (e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 400)) kept.value = false;
    }
  }

  /** A change made here: to the hub, where it keeps your settings. */
  function change(c: YouSettings): void {
    const hub = o.hub();
    if (!kept.value || !hub) return;
    void hub.changeYou(c).then((s) => {
      last = JSON.stringify(s);
    }, () => undefined);
  }

  watch(() => [o.hub(), o.owner()] as const, () => void load(true), { immediate: true });

  return { kept, load, change };
}
