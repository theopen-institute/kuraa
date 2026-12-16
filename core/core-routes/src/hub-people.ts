// The people signed in on a device (0831 R10e, L8; 0402, 0479, 0753, 0806): who is kept here and whose a link is,
// someone's own page, someone signed in beside the others, the keys and recovery key kept here, signing in again,
// recovering from your servers, switching and forgetting. The host's hub-routes.ts answers them (the owner's), the
// page's hubPeople.ts asks them.
import { coreRoute, wire } from './route.js';
import type { RecoveryPreview } from './person.js';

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

/** What your servers keep of yours, found with your recovery key (0806, step 3), beside the keys a recovery would keep. */
export interface FoundShown extends RecoveryPreview {
  servers: string[];
  /** Whose devices answered at a workspace's meeting place (0828), by their names. */
  members?: string[];
  workspaces: { id: string; name: string }[];
  settings: boolean;
}

/** A recovery key, and the keys to keep as yours (`keep`; `undo`: revoked ones kept again), none given: those suggested. */
const RECOVERING = wire<{ line: string; keep?: string[]; undo?: string[] }>();
/** Whose folder. */
const FOLDER = wire<{ folder: string }>();

export const HUB_PEOPLE = {
  /** The people kept on this device (0402); null where it keeps one person alone, or the page is not its owner's. */
  list: coreRoute({ method: 'GET', path: '/hub/api/people', reply: wire<PeopleHere | null>() }),
  /** The page of someone signed in here (0479, step 6), for a phone's one window: the window's person's, no folder given. */
  page: coreRoute({ method: 'GET', path: '/hub/api/people/page', query: wire<{ folder?: string }>(), reply: wire<PersonPage>() }),
  /** Someone new signed in beside the others (0479, step 5, 201): their folder, and their hub's page. */
  signInNew: coreRoute({ method: 'POST', path: '/hub/api/people/new', reply: wire<PersonPage & { folder: string }>() }),
  /** The window of someone signed in here brought forward (0479, step 5), where the app has a window for each. */
  show: coreRoute({ method: 'POST', path: '/hub/api/people/show', body: FOLDER, reply: wire<{ ok: true }>() }),
  /** Someone kept here signed in beside the others (0479, 201): their hub's page. */
  signInAlso: coreRoute({ method: 'POST', path: '/hub/api/people/also', body: FOLDER, reply: wire<PersonPage>() }),
  /**
   * Whose a link, a search result or a notification is (0479), by whose it says it is (`person`), else by the workspace
   * it names: this window's person's (`mine`), or someone else's signed in here (their name); 404 where no one's here.
   */
  whose: coreRoute({ method: 'GET', path: '/hub/api/people/whose', query: wire<{ workspace?: string; person?: string }>(), reply: wire<{ mine: true } | { name: string | null }>() }),
  /** What deleting your keys here would cost (0402, step 3). */
  keys: coreRoute({ method: 'GET', path: '/hub/api/people/keys', reply: wire<KeysHere>() }),
  /** Your recovery key, while it is on this device only. */
  recovery: coreRoute({ method: 'GET', path: '/hub/api/people/recovery', reply: wire<{ line: string }>() }),
  /** You saved your recovery key elsewhere: removed from this device. */
  recoverySaved: coreRoute({ method: 'POST', path: '/hub/api/people/recovery/saved', reply: wire<KeysHere>() }),
  /** Signing in again where you deleted your keys (0753): what your recovery key would keep as yours, shown first. */
  signInPreview: coreRoute({ method: 'POST', path: '/hub/api/people/sign-in/preview', body: wire<{ line: string }>(), reply: wire<RecoveryPreview>() }),
  /** Signing in again where you deleted your keys: your recovery key, yours alone, keeping the keys chosen. */
  signIn: coreRoute({ method: 'POST', path: '/hub/api/people/sign-in', body: RECOVERING, reply: wire<{ name: string }>() }),
  /** "I have my recovery key" (0806, step 3): your servers found with it (or the one at `address`), what they keep of yours, and the keys to keep. */
  find: coreRoute({ method: 'POST', path: '/hub/api/recover/find', body: wire<{ line: string; address?: string }>(), reply: wire<FoundShown>() }),
  /** Recovered from what your servers keep (0806, step 3), keeping the keys chosen; your workspaces then offered. */
  recover: coreRoute({ method: 'POST', path: '/hub/api/recover', body: RECOVERING, reply: wire<{ name: string }>() }),
  /** Someone whose keys were deleted forgotten, with the workspaces kept for them; refused (409, `onlyHere`) where one has work only here. */
  forget: coreRoute({ method: 'POST', path: '/hub/api/people/forget', body: wire<{ folder: string; force?: boolean }>(), reply: wire<{ people: PersonHere[] }>() }),
  /**
   * Switched to someone kept on this device, or signed out (null) (0402, 202): answered before the hub closes. `remove`:
   * your workspaces taken off this device as you go, refused (409, `onlyHere`) while some have work no other device
   * holds, unless `force`; `deleteKeys`, your keys too; `succeed`, a new identity made in your place (0738).
   */
  switch: coreRoute({ method: 'POST', path: '/hub/api/people/switch', body: wire<{ folder: string | null; remove?: boolean; force?: boolean; deleteKeys?: boolean; succeed?: boolean }>(), reply: wire<{ ok: true }>() }),
} as const;
