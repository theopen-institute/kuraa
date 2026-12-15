// Several people signed in at once on one device (0479, step 5): who is, for the window's colour band. Not in the
// header's menu, which picks workspaces alone (0500), nor in Settings › You (0690): the app's People menu has them.
// Where the app has a window for each person (a computer's), or shows everyone's page in its one window, switching to
// theirs (a phone's, step 6); elsewhere (a browser), nothing is said of them.
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import type { PeopleHere } from './hubApi.js';
import { useShellState } from './shellState.js';

/** Several may be signed in here at once: the app has a window for each, or switches its one between them. */
export function peopleBeside(here: PeopleHere | null): boolean {
  return !!(here?.windows || here?.switches);
}

/** Takes the window's shared state (0635): the hub, asked who is signed in. */
export function usePeopleSignedIn() {
  const { hubApi: hub } = useShellState();
  const here = shallowRef<PeopleHere | null>(null);
  async function load() {
    const asked = hub.value;
    const now = await asked.peopleHere.people().catch(() => null);
    if (asked === hub.value) here.value = now;
  }
  watch(hub, () => void load(), { immediate: true });
  // Someone signed in or out from another window, or the app's menus, meanwhile.
  const toFront = () => {
    if (!document.hidden) void load();
  };
  window.addEventListener('focus', toFront);
  onBeforeUnmount(() => window.removeEventListener('focus', toFront));

  /** Several signed in, each in a window of their own: each window says whose it is by its person's colour. */
  const several = computed(() => peopleBeside(here.value) && here.value!.people.filter((p) => p.signedIn).length > 1);
  return { here, several, load };
}
