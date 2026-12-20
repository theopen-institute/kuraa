// The people signed in on a device, as its hub's API asks of them (0402, 0479, 0753): who is kept here and whose a
// link is, someone's own page, the keys and recovery key kept here, signing in again, switching and forgetting. One
// area of HubApi (hubApi.ts), as `hub.peopleHere` (0792 R8). Each route asked as its definition says (core-routes'
// HUB_PEOPLE: 0831 L8).
import { HUB_PEOPLE, type FoundShown, type KeysHere, type OnlyHere, type PeopleHere, type PersonPage, type RecoveryPreview } from '@kuraa-writer/core-routes';
import { ApiError, type HubAsk } from './hostApi.js';
export type { FoundShown, KeysHere, OnlyHere, PeopleHere, PersonHere, PersonPage } from '@kuraa-writer/core-routes';

/**
 * Where a person's page is loaded, at their hub's address with its code (as the app loads the first): the code in the
 * address's fragment, which is never sent to the hub nor kept in a browser's history with the page's address (0972).
 */
export function personPageAddress(p: PersonPage): string {
  return `${p.url.replace(/\/$/, '')}/#token=${encodeURIComponent(p.token)}`;
}

/** The people of a hub's device (`hub.peopleHere`). */
export class HubPeople {
  constructor(private readonly hub: HubAsk) {}

  /** The people kept on this device (0402); null where it keeps one person alone, or the page is not its owner's. */
  async people(): Promise<PeopleHere | null> {
    try {
      return await this.hub.call(HUB_PEOPLE.list);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /**
   * Switch to someone kept on this device, or sign out (null) (0402): answered before the hub closes, which then starts
   * theirs on this address. `remove`: your workspaces taken off this device as you go; refused while some have work no
   * other device holds (those returned), unless `force`.
   */
  /**
   * Whose a link, a search result or a notification is (0479), by whose it says it is (`person`), else by the workspace
   * it names: `mine` (this window's person's, or the device keeps one person), someone else's signed in here (their
   * name), or null: no one's signed in here.
   */
  async whose(o: { workspace?: string; person?: string }): Promise<'mine' | { name: string | null } | null> {
    try {
      const r = await this.hub.call(HUB_PEOPLE.whose, { query: { ...(o.workspace ? { workspace: o.workspace } : {}), ...(o.person ? { person: o.person } : {}) } });
      return 'mine' in r && r.mine ? 'mine' : { name: 'name' in r ? (r.name ?? null) : null };
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return (e.body as { error?: string } | undefined)?.error?.startsWith('No one signed in') ? null : 'mine';
      if (e instanceof ApiError && e.status === 403) return 'mine';
      throw e;
    }
  }

  /** The page of someone signed in here (0479, step 6), for a phone's one window: the window's person's, none given. */
  personPage(folder?: string): Promise<PersonPage> {
    return this.hub.call(HUB_PEOPLE.page, { query: folder === undefined ? {} : { folder } });
  }

  /** What deleting your keys here would cost (0402, step 3). */
  keysHere(): Promise<KeysHere> {
    return this.hub.call(HUB_PEOPLE.keys);
  }

  /** Your recovery key, while it is on this device only. */
  recoveryHere(): Promise<string> {
    return this.hub.call(HUB_PEOPLE.recovery).then((r) => r.line);
  }

  /** You saved your recovery key elsewhere: removed from this device. */
  recoverySavedHere(): Promise<KeysHere> {
    return this.hub.call(HUB_PEOPLE.recoverySaved);
  }

  /** Signing in again where you deleted your keys (0753): what your recovery key would keep as yours, shown first. */
  signInPreview(line: string): Promise<RecoveryPreview> {
    return this.hub.call(HUB_PEOPLE.signInPreview, { body: { line } });
  }

  /** Signing in again where you deleted your keys: your recovery key, yours alone, keeping the keys chosen. */
  signInAgain(line: string, keep?: string[], undo?: string[]): Promise<{ name: string }> {
    return this.hub.call(HUB_PEOPLE.signIn, { body: { line, ...(keep ? { keep } : {}), ...(undo ? { undo } : {}) } });
  }

  /**
   * "I have my recovery key" (0806, step 3): your servers found with it (or the one at `address`), what they keep of
   * yours, and the keys to keep, as every recovery shows them first.
   */
  findByRecoveryKey(line: string, address?: string): Promise<FoundShown> {
    return this.hub.call(HUB_PEOPLE.find, { body: { line, ...(address ? { address } : {}) } });
  }

  /** Recovered from what your servers keep (0806, step 3), keeping the keys chosen; your workspaces then offered. */
  recoverFound(line: string, keep?: string[], undo?: string[]): Promise<{ name: string }> {
    return this.hub.call(HUB_PEOPLE.recover, { body: { line, ...(keep ? { keep } : {}), ...(undo ? { undo } : {}) } });
  }

  /** Forget someone whose keys were deleted, with the workspaces kept for them; refused where one has work only here. */
  async forgetPerson(folder: string, force = false): Promise<{ onlyHere: OnlyHere[] } | null> {
    try {
      await this.hub.call(HUB_PEOPLE.forget, { body: { folder, force } });
      return null;
    } catch (e) {
      const onlyHere = e instanceof ApiError && e.status === 409 ? (e.body as { onlyHere?: OnlyHere[] } | undefined)?.onlyHere : undefined;
      if (onlyHere) return { onlyHere };
      throw e;
    }
  }

  async switchPerson(folder: string | null, o: { remove?: boolean; force?: boolean; deleteKeys?: boolean; succeed?: boolean } = {}): Promise<{ onlyHere: OnlyHere[] } | null> {
    try {
      await this.hub.call(HUB_PEOPLE.switch, { body: { folder, ...o } });
      return null;
    } catch (e) {
      const onlyHere = e instanceof ApiError && e.status === 409 ? (e.body as { onlyHere?: OnlyHere[] } | undefined)?.onlyHere : undefined;
      if (onlyHere) return { onlyHere };
      throw e;
    }
  }
}
