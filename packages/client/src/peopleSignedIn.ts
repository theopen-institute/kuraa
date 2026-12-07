// Several people signed in at once on one device (0479, step 5): who is, for the header's menu (everyone signed in, this
// window's person ticked, each other bringing their window forward; Sign in someone else…) and the window's colour band.
// Where the app has a window for each person (a computer's); elsewhere, the menu says nothing of them yet.
import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import type { HubApi, PeopleHere } from './hubApi.js';
import { S } from './strings.js';

/** The header menu's people: what `here` says, with what each item does. */
export function peopleItems(here: PeopleHere | null, act: { show(folder: string): void; signIn(): void }): MenuItem[] {
  if (!here?.windows) return [];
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
  const several = computed(() => !!here.value?.windows && here.value.people.filter((p) => p.signedIn).length > 1);
  const items = () => peopleItems(here.value, { show: (folder) => void hub.value.showPerson(folder).catch(() => undefined), signIn: () => (signingIn.value = true) });
  return { here, several, signingIn, items, load };
}
