// The people signed in on a device, as its hub's API asks of them (0402, 0479, 0753): who is kept here and whose a
// link is, someone's own page, the keys and recovery key kept here, signing in again, switching and forgetting. One
// area of HubApi (hubApi.ts), as `hub.peopleHere` (0792 R8).
import type { RecoveryChoiceShown } from './RecoveryPanel.vue';
import { ApiError, type HubAsk } from './hostApi.js';

/** What your servers keep of yours, found with your recovery key (0806, step 3), beside the keys a recovery would keep. */
export interface FoundShown extends RecoveryChoiceShown {
  servers: string[];
  /** Whose devices answered at a workspace's meeting place (0819), by their names. */
  members?: string[];
  workspaces: { id: string; name: string }[];
  settings: boolean;
}

/** Someone kept on this device (0402): their folder there, their name and identity's id (none while signed out). */
export interface PersonHere {
  folder: string;
  name: string | null;
  id: string | null;
  signedIn: boolean;
  /** Whether their keys are on this device; false where they deleted them signing out: they sign in again (0386). */
  keys: boolean;
}

/** What deleting your keys from this device would cost (0402, step 3), for its warning to say. */
export interface KeysHere {
  /** Whether an identity is kept here at all. */
  identity: boolean;
  /** Your recovery key: still here only ('here', deleted with the rest), saved elsewhere, or none here to tell. */
  recovery: 'here' | 'saved' | 'missing' | null;
  /** Other devices or server devices known to hold your keys. */
  others: number;
  /** Credentials kept on this device alone (not from your other devices), lost with your keys. */
  credentials: { name: string; account: string | null }[];
}

/** The people kept on this device (0402), and whose folder is signed in. */
export interface PeopleHere {
  signedIn: string;
  people: PersonHere[];
  /** Whether a signed-out person's workspaces are kept out of sight (a phone's Files app); else anyone using the device may open them. */
  outOfSight: boolean;
  /** This page's person is signed in beside the window's (0479): signing out closes their hub alone. */
  alongside?: boolean;
  /** The app has a window for each person signed in (0479, step 5: a computer's), each brought forward from the People menu. */
  windows?: boolean;
  /** The app shows everyone's page in its one window (0479, step 6: a phone's), each at their hub's (`personPage`). */
  switches?: boolean;
}

/** Someone's hub's page (0479): its address and access code. */
export interface PersonPage {
  url: string;
  token: string;
}

/** A workspace with work no other device is known to hold (0402: asked before it is removed from the device). */
export interface OnlyHere {
  id: string;
  name: string;
}

/** Where a person's page is loaded, at their hub's address with its code (as the app loads the first). */
export function personPageAddress(p: PersonPage): string {
  return `${p.url.replace(/\/$/, '')}/?token=${encodeURIComponent(p.token)}`;
}

/** The people of a hub's device (`hub.peopleHere`). */
export class HubPeople {
  constructor(private readonly hub: HubAsk) {}

  /** The people kept on this device (0402); null where it keeps one person alone, or the page is not its owner's. */
  async people(): Promise<PeopleHere | null> {
    try {
      return await this.hub.json<PeopleHere | null>('/hub/api/people');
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
    const q = new URLSearchParams({ ...(o.workspace ? { workspace: o.workspace } : {}), ...(o.person ? { person: o.person } : {}) });
    try {
      const r = await this.hub.json<{ mine?: boolean; name?: string | null }>(`/hub/api/people/whose?${q}`);
      return r.mine ? 'mine' : { name: r.name ?? null };
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return (e.body as { error?: string } | undefined)?.error?.startsWith('No one signed in') ? null : 'mine';
      if (e instanceof ApiError && e.status === 403) return 'mine';
      throw e;
    }
  }

  /** The page of someone signed in here (0479, step 6), for a phone's one window: the window's person's, none given. */
  personPage(folder?: string): Promise<PersonPage> {
    return this.hub.json<PersonPage>(`/hub/api/people/page${folder === undefined ? '' : `?${new URLSearchParams({ folder })}`}`);
  }

  /** What deleting your keys here would cost (0402, step 3). */
  keysHere(): Promise<KeysHere> {
    return this.hub.json<KeysHere>('/hub/api/people/keys');
  }

  /** Your recovery key, while it is on this device only. */
  recoveryHere(): Promise<string> {
    return this.hub.json<{ line: string }>('/hub/api/people/recovery').then((r) => r.line);
  }

  /** You saved your recovery key elsewhere: removed from this device. */
  recoverySavedHere(): Promise<KeysHere> {
    return this.hub.json<KeysHere>('/hub/api/people/recovery/saved', { method: 'POST' });
  }

  /** Signing in again where you deleted your keys (0753): what your recovery key would keep as yours, shown first. */
  signInPreview(line: string): Promise<RecoveryChoiceShown> {
    return this.hub.json<RecoveryChoiceShown>('/hub/api/people/sign-in/preview', { method: 'POST', body: JSON.stringify({ line }) });
  }

  /** Signing in again where you deleted your keys: your recovery key, yours alone, keeping the keys chosen. */
  signInAgain(line: string, keep?: string[], undo?: string[]): Promise<{ name: string }> {
    return this.hub.json<{ name: string }>('/hub/api/people/sign-in', { method: 'POST', body: JSON.stringify({ line, ...(keep ? { keep } : {}), ...(undo ? { undo } : {}) }) });
  }

  /**
   * "I have my recovery key" (0806, step 3): your servers found with it (or the one at `address`), what they keep of
   * yours, and the keys to keep, as every recovery shows them first.
   */
  findByRecoveryKey(line: string, address?: string): Promise<FoundShown> {
    return this.hub.json<FoundShown>('/hub/api/recover/find', { method: 'POST', body: JSON.stringify({ line, ...(address ? { address } : {}) }) });
  }

  /** Recovered from what your servers keep (0806, step 3), keeping the keys chosen; your workspaces then offered. */
  recoverFound(line: string, keep?: string[], undo?: string[]): Promise<{ name: string }> {
    return this.hub.json<{ name: string }>('/hub/api/recover', { method: 'POST', body: JSON.stringify({ line, ...(keep ? { keep } : {}), ...(undo ? { undo } : {}) }) });
  }

  /** Forget someone whose keys were deleted, with the workspaces kept for them; refused where one has work only here. */
  async forgetPerson(folder: string, force = false): Promise<{ onlyHere: OnlyHere[] } | null> {
    try {
      await this.hub.json('/hub/api/people/forget', { method: 'POST', body: JSON.stringify({ folder, force }) });
      return null;
    } catch (e) {
      const onlyHere = e instanceof ApiError && e.status === 409 ? (e.body as { onlyHere?: OnlyHere[] } | undefined)?.onlyHere : undefined;
      if (onlyHere) return { onlyHere };
      throw e;
    }
  }

  async switchPerson(folder: string | null, o: { remove?: boolean; force?: boolean; deleteKeys?: boolean; succeed?: boolean } = {}): Promise<{ onlyHere: OnlyHere[] } | null> {
    try {
      await this.hub.json('/hub/api/people/switch', { method: 'POST', body: JSON.stringify({ folder, ...o }) });
      return null;
    } catch (e) {
      const onlyHere = e instanceof ApiError && e.status === 409 ? (e.body as { onlyHere?: OnlyHere[] } | undefined)?.onlyHere : undefined;
      if (onlyHere) return { onlyHere };
      throw e;
    }
  }
}
