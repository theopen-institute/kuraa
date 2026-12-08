// Several people signed in at once on one device (0479, step 5): who is, for Settings › You (everyone signed in, this
// window's person said, each other shown when chosen; Sign in to another account…) and the window's colour band. Not in the
// header's menu, which picks workspaces alone: the app's People menu, on a computer, and Settings have them.
// Where the app has a window for each person (a computer's), or shows everyone's page in its one window, switching to
// theirs (a phone's, step 6); elsewhere (a browser), nothing is said of them.
import { computed, onBeforeUnmount, shallowRef, watch, type Ref } from 'vue';
import { personPageAddress, type HubApi, type PeopleHere, type PersonPage } from './hubApi.js';

/** Several may be signed in here at once: the app has a window for each, or switches its one between them. */
export function peopleBeside(here: PeopleHere | null): boolean {
  return !!(here?.windows || here?.switches);
}

/** Those kept here who may sign in beside the others: their keys here, a name, not signed in now. */
export function mayJoin(here: PeopleHere | null): { folder: string; name: string }[] {
  return (here?.people ?? []).filter((p) => !p.signedIn && p.keys && p.name).map((p) => ({ folder: p.folder, name: p.name! }));
}

/** This window to someone's page (a phone's one window). */
function go(page: PersonPage): void {
  location.assign(personPageAddress(page));
}

/** Someone's page, in this window where the app has one (a phone's); their window brought forward where each has one. */
export async function showPerson(hub: HubApi, here: PeopleHere | null, folder: string): Promise<void> {
  if (here?.switches) go(await hub.personPage(folder));
  else await hub.showPerson(folder);
}

/**
 * Someone signed in beside the others (Sign in to another account…): their page in this window where the app has one, and
 * true; else (their window opened by the app) false, for who is signed in to be asked again.
 */
export function signedInBeside(here: PeopleHere | null, page: PersonPage): boolean {
  if (!here?.switches) return false;
  go(page);
  return true;
}

export function usePeopleSignedIn(hub: Readonly<Ref<HubApi>>) {
  const here = shallowRef<PeopleHere | null>(null);
  async function load() {
    const asked = hub.value;
    const now = await asked.people().catch(() => null);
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
