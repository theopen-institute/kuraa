// The people on a device (0402): switching to someone kept there, or signing out. The hub answers first, then closes and
// starts the next person's on this address; the page asks until it answers as theirs, then loads again, its storage
// then theirs (the hub says whose in the page).
import type { HubApi, OnlyHere } from './hubApi.js';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Switch to someone kept on this device, or sign out (null), and load the page again as theirs. Returns the workspaces
 * with work no other device holds where removing them was asked and refused (nothing switched then).
 */
export async function switchPerson(hub: HubApi, folder: string | null, o: { remove?: boolean; force?: boolean; deleteKeys?: boolean } = {}, reload: () => void = () => location.reload()): Promise<{ onlyHere: OnlyHere[] } | null> {
  const before = (await hub.people())?.signedIn;
  const refused = await hub.switchPerson(folder, o);
  if (refused) return refused;
  // Saving everything, then starting the next: as long as quitting takes, at most a couple of minutes.
  const until = Date.now() + 120_000;
  while (Date.now() < until) {
    await pause(400);
    const now = await hub.people().catch(() => null);
    if (now && (folder === null ? now.signedIn !== before : now.signedIn === folder)) break;
  }
  reload();
  return null;
}
