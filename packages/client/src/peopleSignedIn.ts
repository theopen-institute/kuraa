// Several people signed in at once on one device (0479, step 5): who is, for the header's menu (everyone signed in, this
// window's person ticked, each other bringing their window forward; Sign in someone else…) and the window's colour band.
// Where the app has a window for each person (a computer's), or shows everyone's page in its one window, switching to
// theirs (a phone's, step 6); elsewhere (a browser), the menu says nothing of them.
import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import { personPageAddress, type HubApi, type PeopleHere, type PersonPage } from './hubApi.js';
import { S } from './strings.js';

/** The header menu's people: what `here` says, with what each item does. */
export function peopleItems(here: PeopleHere | null, act: { show(folder: string): void; signIn(): void }): MenuItem[] {
  if (!here?.windows && !here?.switches) return [];
  const signed = here.people.filter((p) => p.signedIn);
  const items: MenuItem[] = [];
  if (signed.length > 1) {
    signed.forEach((p, i) => {
      const name = p.name ?? S.onDevice.someone;
      const mine = p.folder === here.signedIn;
      items.push({ label: name, checked: mine, run: () => (mine ? undefined : act.show(p.folder)), testid: `person:${name}`, divided: i === 0, ...(mine ? {} : { title: S.onDevice.showTitle(name) }) });
    });
  }
  items.push({ label: S.onDevice.signInSomeone, run: () => act.signIn(), testid: 'people-sign-in', title: S.onDevice.signInSomeoneTitle, divided: signed.length <= 1 });
  return items;
}

/** Those kept here who may sign in beside the others: their keys here, a name, not signed in now. */
export function mayJoin(here: PeopleHere | null): { folder: string; name: string }[] {
  return (here?.people ?? []).filter((p) => !p.signedIn && p.keys && p.name).map((p) => ({ folder: p.folder, name: p.name! }));
}

/** This window to someone's page (a phone's one window). */
function go(page: PersonPage): void {
  location.assign(personPageAddress(page));
}

export function usePeopleSignedIn(hub: Readonly<Ref<HubApi>>) {
  const here = shallowRef<PeopleHere | null>(null);
  /** Sign in someone else…'s dialog, open. */
  const signingIn = ref(false);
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
  const several = computed(() => !!(here.value?.windows || here.value?.switches) && here.value.people.filter((p) => p.signedIn).length > 1);
  /** Someone's page, in this window where the app has one (a phone's); their window brought forward where each has one. */
  const show = async (folder: string) => {
    if (here.value?.switches) go(await hub.value.personPage(folder));
    else await hub.value.showPerson(folder);
  };
  const items = () => peopleItems(here.value, { show: (folder) => void show(folder).catch(() => undefined), signIn: () => (signingIn.value = true) });
  /** Someone signed in beside the others (Sign in someone else…): their page in this window, where the app has one. */
  const started = (page: PersonPage) => {
    signingIn.value = false;
    if (here.value?.switches) go(page);
    else void load();
  };
  return { here, several, signingIn, items, load, started };
}
