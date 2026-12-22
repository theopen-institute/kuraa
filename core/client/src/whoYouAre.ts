// Who you are as the page starts (1000 S4, out of App.vue): someone kept on this device whose page kept no name in this
// browser known from the hub (0402); a name this browser kept alone held back until the host says whose it is (0637); an
// identity made from your name, the first time there is one (0038); someone whose keys were deleted here signing in
// again (0402, step 3); and whether your recovery key is on this device only (0577, 0949).
import { ref, watch, type Ref, type ShallowRef } from 'vue';
import { whoFromHub as askHubWho } from './elsewhere.js';
import { ensureIdentity, nameUnconfirmed, personShellFor } from './hostPerson.js';
import { defaultSettings, nameOnlyKept, saveSettings, type Settings } from './settings.js';
import { useShellState } from './shellState.js';

/** The window's shared state (0635) gives the rest: the hub, the open workspace's host, whether the welcome is shown. */
export interface WhoYouAreContext {
  /** Your settings as this browser keeps them, set here: a name taken from the hub, one let go of. */
  settings: ShallowRef<Settings>;
  /** What the page was opened with: a name given now, not one this browser kept alone. */
  given: { overrides?: Partial<Settings> | undefined; defaults?: Partial<Settings> | undefined };
  /** Whether the hub has answered. */
  hubKnown: Readonly<Ref<boolean>>;
  /** Your name, email and colour changed: sent with your settings (`you`). */
  changed: (who: Pick<Settings, 'name' | 'email' | 'color'>) => void;
}

export function useWhoYouAre(ctx: WhoYouAreContext) {
  const { hubApi, api, editingSettings } = useShellState();
  const { settings, hubKnown } = ctx;

  /** Your settings, as you or the hub said them: kept in this browser, and sent with `you`. */
  function useSettings(s: Settings) {
    saveSettings(s);
    settings.value = s;
    ctx.changed({ name: s.name, email: s.email, color: s.color });
  }

  // Someone kept on this device whose page kept no name in this browser (0402): chosen in Use an identity already on this computer, or the
  // app's hub at a new address (a browser keeps a page's storage by its address, and the desktop app's hub takes a new
  // port each run). The hub knows them: their name, email and colour from their settings it keeps (0205), else their
  // identity's name, so the welcome is not asked again, nor shown while the hub is asked.
  const askingWho = ref(editingSettings.value && !settings.value.name && !!settings.value.hostUrl && !!settings.value.token);
  if (askingWho.value) void whoFromHub().finally(() => (askingWho.value = false));

  async function whoFromHub() {
    const who = await askHubWho(hubApi.value);
    if (!who || !editingSettings.value || settings.value.name) return;
    useSettings({ ...settings.value, ...who });
    editingSettings.value = false;
  }

  /** A name kept here that the host has no identity for (0637): let go of, with what was kept with it, and the welcome shown. */
  function askWhoAgain() {
    const s = { ...settings.value, name: '', email: '', color: defaultSettings().color };
    saveSettings(s);
    settings.value = s;
    editingSettings.value = true;
  }

  /**
   * Signed in as someone whose keys were deleted from this device as they signed out (0402, step 3): their name, while
   * they sign in again, before anything else; null otherwise (or where the hub keeps no people).
   */
  const awayName = ref<string | null>(null);
  watch(hubApi, (h) => {
    void h.peopleHere.people().then((p) => {
      // An answer from the hub asked before another was: not this one's.
      if (h !== hubApi.value) return;
      // The window's person, not another signed in beside them (0479).
      const me = p?.people.find((x) => x.folder === p.signedIn);
      awayName.value = me?.name && !me.keys ? me.name : null;
    }, () => undefined);
  }, { immediate: true });

  // You on this computer: an identity made for you from your name, the first time there is one (0038). Once the hub is
  // known, a workspace open or not (0637): someone new has none, and their welcome made no identity until Settings › You
  // was opened, or a workspace joined made one named as git names whoever runs the computer (0066).
  // Made from the name as it is once the host answers, not as it was when asked: a kept name let go of meanwhile (below,
  // askWhoAgain, which then lets go of its hold too) made an identity of it all the same, someone else's name, unasked.
  watch(() => [settings.value.name, hubKnown.value] as const, ([name, isKnown]) => {
    if (!isKnown || !name.trim()) return;
    void personShellFor(api.value).then((p) => (p && settings.value.name === name ? ensureIdentity(p, name) : undefined)).catch(() => undefined).then(askRecovery);
  }, { immediate: true });

  // Your recovery key on this device only (0577, 0949): said in the window's row, with what else waits for you, until it is
  // saved elsewhere. Asked once there is an identity, and again as Settings closes (App.vue), where it is saved.
  const recoveryHere = ref(false);
  function askRecovery() {
    if (!hubKnown.value) return;
    void personShellFor(api.value)
      .then((p) => p?.get())
      .then((i) => (recoveryHere.value = i?.identity?.recovery === 'here'), () => undefined);
  }

  // Never from a name this browser kept alone, where the host has no identity (0637): it may be someone else's, kept by a
  // folder or an address that is now another person's (someone new who left before saying who they are). Held back from
  // the start (no identity made from it here or in Settings › You), the host asked, with a workspace open or not; and
  // where it has none, asked again: the welcome, with nothing of theirs in it.
  if (nameOnlyKept(settings.value, ctx.given.overrides, ctx.given.defaults)) {
    nameUnconfirmed(settings.value.name);
    void personShellFor(api.value).then(async (p) => {
      if (p && !(await p.get()).identity) askWhoAgain();
      nameUnconfirmed(null);
    }).catch(() => undefined);
  }

  return { askingWho, awayName, recoveryHere, askRecovery, useSettings };
}
