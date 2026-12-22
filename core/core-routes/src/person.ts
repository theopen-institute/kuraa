// Your identity on this device (0831 R10e; 0035, 0454, 0702): who you are here, what this device signed, your keys and
// devices, a device asking to be yours or to keep your identity, moving and recovering it, your recovery key, and the
// server devices you make. The host's person-routes.ts answers them (a workspace's host, and a hub with no workspace
// open), the page's hostApi.ts asks them. Your account on a server is account.ts's.
import { coreRoute, wire } from './route.js';

/** You on this computer (the host's peers/person.ts, 0035). */
export interface PersonInfo {
  /** This computer's signing key for you: it signs the commits made here. */
  signing: string;
  /** Your identity, if it is on this computer: it vouches for your signing keys. Its ID never changes; its key may (0066). */
  identity: {
    name: string;
    id: string;
    key: string;
    /**
     * Whether its recovery key is still on this computer, to copy somewhere safe ('here'), saved elsewhere as the person
     * said ('saved'), or neither (0453, M4: 'missing').
     */
    recovery: 'here' | 'saved' | 'missing';
    /**
     * Where this device keeps the identity's key (0454): the system's key store, its file (development), memory until
     * Kuraa closes (no key store: copy the line now), or null: nowhere here (asked for when needed). Absent: an older host.
     */
    keyHere?: 'store' | 'file' | 'memory' | null;
    /**
     * Renamed while its key is in the system's key store (0578): the new name is not yet said by it in your workspaces,
     * until you confirm it is you (`sayName`), or do anything else with your identity here.
     */
    nameToSay?: boolean;
    /**
     * When a move of your identity from this device's key, which this device never made, was seen (0702, M6): its key
     * is kept here and the move not followed, until you stop it (`stopMove`) or recover your identity.
     */
    movedWithout?: number;
    /**
     * Your backup key has no X-Wing half named yet (0806, step 4), from before it was: asked for your recovery key once,
     * so that a new device opens your sealed spaces from what your servers keep.
     */
    backupXwing?: 'asked';
  } | null;
  /**
   * Your signing keys the workspaces know of (this computer's among them), each a device of yours (0433): the names
   * your workspaces give the devices signing with it, whether it is a server device's (held, 0174), and when one was last
   * seen (ms since 1970). A browser's, which no device signs with, named as your identity said, and `within`: the
   * server device it signs in through (its key), where said (0550). `stated`: stated as a device of yours (0702);
   */
  keys: { key: string; thisComputer: boolean; names?: string[]; held?: boolean; stated?: boolean; seen?: number | null; within?: string | null }[];
  /** This device's key was revoked by your identity, from another device of yours (0433): it signs in again to come back. */
  removed?: boolean;
  /** Under the app with no key store (0576): this device's own keys, and its credentials, kept in files. */
  keysInFiles?: boolean;
  /**
   * Signed in with your account before the server named this device's X-Wing key (0871): sealed spaces' new keys and your
   * settings' key do not reach it until it signs in again (`again`), which names it.
   */
  xwingUnnamed?: boolean;
}

/**
 * What this device signed (0743, step 5: GET /api/person/signed): its signer's log since it started, of this device's
 * key and your identity's: counted by role, kind and key, and the last few hundred asks.
 */
export interface SignedLogInfo {
  since: number;
  counts: { role: 'identity' | 'device'; kind: string; key: string; signed: number; refused: number }[];
  recent: { at: number; role: 'identity' | 'device'; kind: string; key: string; refused?: string }[];
}

/**
 * The lost identity this one took the place of on this device (0752): what was carried over from it, and its workspaces
 * here, each with its place there (owner: to found again; in: to be invited back; yours: done; out, or null: nothing).
 */
export interface SucceedsInfo {
  name: string;
  carried: { at: number; settings: number; themes: number; credentials: number } | null;
  /** `admins`, where it was in one otherwise (0753): whom to ask to invite you back in your place. */
  workspaces: { id: string; name: string; dir: string; place: 'owner' | 'in' | 'out' | 'yours' | null; admins?: string[] }[];
}

/**
 * A credential kept here, as a recovery's list says it (0454): its name as kept (`features.references-zotero/key`,
 * `online/github.com`), whose account it reaches, the component that keeps it by its name for people, the site for one
 * kept by site, and what that component says to do where it was made (0474).
 */
export interface LostCredential {
  name: string;
  account: string | null;
  label?: string;
  site?: string;
  revoke?: string;
}

/** A device asking, by the words it shows, to be yours or to keep your identity (0473 W4), until you answer it. */
export interface DeviceAsking {
  /** Names the request, for the answer. */
  asking: string;
  /** What the device is called, as its person named it. */
  name: string;
  /** Its signing key. */
  key: string;
}

/** Whose a recovery key is, and the keys to choose from to stay theirs (0702, H3; 0708). */
export interface RecoveryPreview {
  id: string;
  name: string;
  keys: string[];
  suggested?: string[];
  vouched?: { key: string; by: string; at: number }[];
  revoked?: { key: string; names: string[] }[];
}

/**
 * What retiring your identity into another would do (1010), said before any of it: your place in each workspace here,
 * whether they are in it already (`there`), whether an admin is asked to give them your place (`asks`; else it passes
 * now), and, where it cannot pass on, why it stays (`stays`: not shared, and so only in its folder here; not open now; or
 * you are out of it). The workspaces of yours on other devices alone (`elsewhere`), your servers (`stays`: not reached
 * now), and how many devices of yours it signs out.
 */
export interface RetirePlan {
  to: { id: string; name: string };
  workspaces: { id: string; name: string; place: 'owner' | 'admin' | 'member' | null; there: boolean; asks?: true; stays?: 'only-here' | 'closed' | 'out' }[];
  elsewhere: { id: string; name: string; on: string[] }[];
  servers: { key: string; name: string; role: 'owner' | 'admin'; stays?: 'unreached' }[];
  devices: number;
}

/**
 * What a workspace or server waits for as your identity is retired (1010): `admin`, an admin to give the other identity
 * your place; `way`, its work to reach the other; `closed`, to be open on this device; `again`, you, to try it again.
 */
export type RetireWait = 'admin' | 'way' | 'closed' | 'again';

/** Your identity being retired into another (1010), and what is still to be passed on before this device signs out of it. */
export interface RetiringShown {
  to: { id: string; name: string };
  waiting: { id: string; name: string; why: RetireWait }[];
}

/** An identity retired into yours (1010): what was carried over, and the workspaces still on their way here. */
export interface TakenOverShown {
  name: string;
  at: number;
  carried: { settings: number; themes: number; credentials: number } | null;
  waiting: string[];
}

/** You on this computer, as you stand after. */
const AFTER = wire<{ person: PersonInfo }>();
/** A line of words, or of keys (an identity's, or its recovery key). */
const LINE = wire<{ line: string }>();

export const PERSON = {
  /** You on this computer; null where it is not the host's to manage (one open to the network). Asked by every page as it opens. */
  info: coreRoute({ method: 'GET', path: '/api/person', reply: wire<{ person: PersonInfo | null }>() }),
  /** What this device signed (0743, step 5); null where its signer keeps no list. */
  signed: coreRoute({ method: 'GET', path: '/api/person/signed', reply: wire<{ signed: SignedLogInfo | null }>() }),
  /** Your identity made here (201). */
  create: coreRoute({ method: 'POST', path: '/api/person', body: wire<{ name: string }>(), reply: AFTER }),
  /** The device showing these words, asking to be yours (202): what it is called and its key, for you to answer. */
  addDevice: coreRoute({ method: 'POST', path: '/api/person/devices/add', body: LINE, reply: wire<DeviceAsking>() }),
  /** The device showing these words, asking to keep your identity (202): what it is called, for you to answer. */
  move: coreRoute({ method: 'POST', path: '/api/person/move', body: LINE, reply: wire<DeviceAsking>() }),
  /** A device's request answered: yes, what it is called and its signing key once added (or moved to); no, `declined`. */
  answer: coreRoute({ method: 'POST', path: '/api/person/asking', body: wire<{ asking: string; yes: boolean; /** What you said stays behind, where the answer retires your identity (1010). */ leave?: string[] }>(), reply: wire<{ key: string; name: string; person?: PersonInfo } | { declined: true }>() }),
  /** Your identity being retired (1010), and those retired into yours. */
  retiring: coreRoute({ method: 'GET', path: '/api/person/retire', reply: wire<{ retiring: RetiringShown | null; taken: TakenOverShown[] }>() }),
  /** The device showing these words, whose identity yours is to be retired into (202): its name and key, for the plan and your answer. */
  retireWords: coreRoute({ method: 'POST', path: '/api/person/retire/words', body: LINE, reply: wire<DeviceAsking>() }),
  /** What retiring into someone signed in here (`folder`), or whose device's words were typed here (`key`), would do. */
  retirePlan: coreRoute({ method: 'POST', path: '/api/person/retire/plan', body: wire<{ folder?: string; key?: string }>(), reply: wire<{ plan: RetirePlan }>() }),
  /** Your identity retired into someone signed in on this device; `leave`: the workspaces and servers you said stay behind. */
  retire: coreRoute({ method: 'POST', path: '/api/person/retire', body: wire<{ folder: string; leave: string[] }>(), reply: wire<{ retiring: RetiringShown | null }>() }),
  /** No longer retiring it: no admin is asked any more, and what has passed on stays so. */
  retireStop: coreRoute({ method: 'DELETE', path: '/api/person/retire', reply: wire<{ retiring: null }>() }),
  /** The credentials kept here, by component and account (0454): never the credential itself. */
  credentials: coreRoute({ method: 'GET', path: '/api/person/credentials', reply: wire<{ credentials: LostCredential[] }>() }),
  /** A move of your identity this device never made, stopped by a move of its own at the same place (0702, M6). */
  stopMove: coreRoute({ method: 'POST', path: '/api/person/stop-move', reply: AFTER }),
  /** A device of yours removed; `elsewhere`, it may be in someone else's hands (0433). */
  revoke: coreRoute({ method: 'POST', path: '/api/person/revoke', body: wire<{ key: string; elsewhere?: boolean }>(), reply: AFTER }),
  /** What one of your keys is among your devices (0550), named by your identity here: in how many workspaces it was said. */
  nameKey: coreRoute({ method: 'POST', path: '/api/person/keys/name', body: wire<{ key: string; name: string; server: string | null }>(), reply: wire<{ said: number }>() }),
  /** Your recovery key, while it is on this computer (0066). */
  recovery: coreRoute({ method: 'GET', path: '/api/person/recovery', reply: LINE }),
  /** The lost identity this one took the place of here (0752), or null. */
  succeeds: coreRoute({ method: 'GET', path: '/api/person/succeeds', reply: wire<{ succeeds: SucceedsInfo | null }>() }),
  /** Your backup key's X-Wing half named once (0806): with the recovery key pasted, or the one on this device. */
  backupXwing: coreRoute({ method: 'POST', path: '/api/person/backup-xwing', body: wire<{ line?: string }>(), reply: AFTER }),
  /** Your recovery key saved elsewhere, as you say: removed from this computer. */
  recoverySaved: coreRoute({ method: 'POST', path: '/api/person/recovery/saved', reply: AFTER }),
  /** Whose a recovery key is, and the keys to choose from to stay theirs (0702, H3). */
  recoverPreview: coreRoute({ method: 'POST', path: '/api/person/recover/preview', body: LINE, reply: wire<RecoveryPreview>() }),
  /** Your identity recovered with its recovery key (0753): `keep`, the keys to keep as yours; `undo`, revoked ones kept again. */
  recover: coreRoute({ method: 'POST', path: '/api/person/recover', body: wire<{ line: string; keep: string[]; undo: string[] }>(), reply: AFTER }),
  /** A server made one of your devices by its address (0702, 201): its link for a passkey there, and its name. */
  serverDevice: coreRoute({ method: 'POST', path: '/api/person/server/device', body: wire<{ address: string }>(), reply: wire<{ link: string; expires: number; name: string }>() }),
  /** Your new name said by your identity (0578), asking that it is you. */
  sayName: coreRoute({ method: 'POST', path: '/api/person/name', reply: AFTER }),
} as const;
