// The people on a device (0402): switching to someone kept there, or signing out. The hub answers first, then closes and
// starts the next person's on this address; the page asks until it answers as theirs, then loads again, its storage
// then theirs (the hub says whose in the page).
// A page of someone signed in beside the window's person in a phone's one window (0479, step 6): their hub closes, and
// nothing takes its place, so the window goes to the window's person's page.
import type { RetiringShown } from '@kuraa-writer/core-routes';
import type { HostApi } from './api.js';
import { S } from './strings.js';
import { personPageAddress, type HubApi, type OnlyHere } from './hubApi.js';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Switch to someone kept on this device, or sign out (null), and load the page again as theirs. Returns the workspaces
 * with work no other device holds where removing them was asked and refused (nothing switched then).
 */
export async function switchPerson(hub: HubApi, folder: string | null, o: { remove?: boolean; force?: boolean; deleteKeys?: boolean; succeed?: boolean } = {}, reload: () => void = () => location.reload()): Promise<{ onlyHere: OnlyHere[] } | null> {
  const here = await hub.peopleHere.people();
  const before = here?.signedIn;
  // Beside the window's person, in a phone's one window: to theirs once this hub has answered.
  const home = here?.alongside && here.switches ? await hub.peopleHere.personPage().catch(() => null) : null;
  const refused = await hub.peopleHere.switchPerson(folder, o);
  if (refused) return refused;
  if (home) {
    location.assign(personPageAddress(home));
    return null;
  }
  // Saving everything, then starting the next: as long as quitting takes, at most a couple of minutes.
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    await pause(400);
    const now = await hub.peopleHere.people().catch(() => null);
    if (now && (folder === null ? now.signedIn !== before : now.signedIn === folder)) break;
  }
  reload();
  return null;
}

let following = false;
/**
 * Your identity being retired (1010), its device signing out by itself once all has passed on: asked until someone else
 * is signed in at this page's address, and loaded again then, as theirs; or until it is stopped. Whatever is open
 * meanwhile; `told` is told how it stands.
 */
export function followRetirement(api: HostApi, hub: HubApi, told: (r: RetiringShown | null) => void = () => undefined, reload: () => void = () => location.reload()): void {
  tell.add(told);
  if (following) return;
  following = true;
  void (async () => {
    const before = await hub.peopleHere.people().catch(() => null);
    const home = before?.alongside && before.switches ? await hub.peopleHere.personPage().catch(() => null) : null;
    // Each second at first; an admin may take days, so more seldom after a minute.
    for (let n = 0; ; n++) {
      await pause(n < 60 ? 1000 : 15_000);
      const now = await hub.peopleHere.people().catch(() => null);
      // Beside the window's person, in a phone's one window: nothing takes this hub's place, so to the window's.
      if (!now && home) return void location.assign(personPageAddress(home));
      if (now && before && now.signedIn !== before.signedIn) return void reload();
      const r = now && (await api.retiring().catch(() => null));
      if (!r) continue;
      for (const t of tell) t(r.retiring);
      if (!r.retiring) break;
    }
    following = false;
    tell.clear();
  })();
}
const tell = new Set<(r: RetiringShown | null) => void>();

/** What a retirement waits for, a line for each reason (1010). */
export function retireWaits(r: RetiringShown): string[] {
  const say = { admin: S.retire.waitAdmin, way: S.retire.waitWay, closed: S.retire.waitClosed, again: S.retire.waitAgain };
  return (['again', 'admin', 'closed', 'way'] as const).flatMap((why) => {
    const names = r.waiting.filter((w) => w.why === why).map((w) => w.name);
    return names.length ? [say[why](names)] : [];
  });
}
