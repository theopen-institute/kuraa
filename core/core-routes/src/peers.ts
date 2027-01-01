// The workspace's devices and people (0831 R10e): how syncing stands, invite links, devices, servers and people taken
// out, roles and who may change it, ownership given or claimed, what People proposes, and this device's name. The
// host's http.ts answers them (its peerRoutes), the page's hostApi.ts asks them.
import { coreRoute, wire } from './route.js';

/** A kind of work a device can do (0368: the host's run-work.ts, RunOffer, and render-work.ts, RenderOffer; peers/offers.ts). */
export type DeviceOffer =
  | { work: 'render'; extensions: string[]; formats: string[]; code: boolean; for: 'nobody' | 'own' | 'members' }
  | { work: 'run'; engines: { id: string; label: string; handles: string[] }[]; environment: { id: string; label: string }; for: 'nobody' | 'own' | 'members' }
  /** Keeping the workspace's whole history (0756), and having let past versions of large files go (0771): said for Health. */
  | { work: 'keep' }
  | { work: 'letGo' };

/** The workspace's devices, as the host reports them: every member has the same say. */
export type PeersInfo =
  | { enabled: false; canInvite: boolean }
  | {
      enabled: true;
      /** People here may make invite links, remove devices and rename this one (the operator allows it). */
      canInvite: boolean;
      /** This device, and whose it is (null if no identity says). */
      device: { name: string; key: string; person: string | null; /** The release it runs (0155); null: not a release. */ release?: string | null };
      /** What this computer's network is like for connecting (0053). */
      network?: { kind: 'starting' | 'open' | 'router' | 'hard' | 'unreachable'; tcp: string | null; lan: boolean };
      workspace: { id: string; forkedFrom: string | null };
      devices: { name: string; key: string; person: string | null; online: boolean; /** Not connected here, but to these devices (keys), which say so. */ through: string[]; /** Another copy of the workspace on this computer (0138): it signs with this computer's key, so it is not removed from here. */ thisComputer?: boolean; /** It merges differently (another version of kuraa, or other document types). */ otherVersion: boolean; /** It runs a kuraa that does not sync with this one until one of them is updated. */ kuraa?: 'newer' | 'older' | null; /** The release it said it runs, last it connected (0155). */ release?: string | null; /** How it is connected here (0053). */ via?: 'lan' | 'tcp' | 'tunnel' | 'internet' | null; /** When it was last connected here (ms since 1970). */ lastSeen?: number | null; /** When it was last found on, with no connection got through, where it has not been connected since (1157). */ notReached?: number | null; /** When it last held this device's latest work (0551), as far as this device knows. */ lastSynced?: number | null; /** A server's device (0099): in as itself, no person's. */ server?: boolean; /** A server's, connected (0112): whether it holds this device's latest work, and since when it has not. */ holdsMine?: boolean; behindSince?: number | null; /** A server's, connected (0121): how it says it stands. */ health?: { freeBytes: number | null; lastFetch: number | null; lowOnSpace: boolean } | null; /** What it offers to do (0368), as it says or last said. */ offers?: DeviceOffer[] }[];
      /** This device was removed from the workspace, and no longer syncs. */
      removed?: boolean;
      /** Out because its own join was refused after it was welcomed (1061): its link, for one person, `used` by another first; or `refused` otherwise. Joined again by a new link. */
      joinRefused?: 'used' | 'refused';
      /** Removed, with no way back in (0138): this copy may be founded again alone (0740), a workspace of its own. */
      mayFoundAlone?: boolean;
      /** Removed only because your identity revoked this device's key, from another device of yours (0433): signing in again brings it back. */
      mayComeBack?: boolean;
      /** Since when no other device has been connected here (ms since 1970); null while one is, or if there are none. */
      noContactSince?: number | null;
      /** Since when some work shared with this device's person has waited here for its key (0777); null where none waits. */
      keyAwaitedSince?: number | null;
      /** This device waits for your own key (1041), which another device of yours, or your recovery key, gives it. */
      ownKeyAwaited?: boolean;
      /** Your own key is still to be named by your identity (1041), kept `here` or `elsewhere`; null or absent where it is named. */
      ownKeyOwed?: 'here' | 'elsewhere' | 'server' | null;
      /**
       * Work held back for part of the workspace's policy this device lacks (0899, R2): whose, on what (a branch, or
       * `space`), and since when it has waited while some device was connected to ask; null, none asked yet.
       */
      policyWaits?: { what: string; from: string; since: number | null }[];
      /** Why the workspace's records are no longer taken on the host's device, if they are not (0136). */
      tooLarge?: string;
      /** The workspace's people, as its policy says (0066). */
      people?: PeopleInfo;
      /**
       * How far changes to who is in it and what they may do have settled here (0903): how many of how many the owner's
       * devices have placed in the order, since when (ms since 1970) some have waited (null: none wait), and a change a
       * checkpoint placed that has not come here yet (its key), if one. Null before the first reading.
       * `disagrees`: this device works out another state of the workspace than the chain's last checkpoint says, from
       * the same records (1013); it follows the chain all the same. `dispute`: another branch of
       * checkpoints held has as many writers and ends with another owner.
       * `begun` (1020): the log's last beginning, where changes made on this device were not kept (`mine`), since when; `missed`: this device cannot
       * follow a beginning it holds, and joins again by a link; `differs`: the owner's device began the log again
       * from a state this device works out otherwise, and this device does not follow.
       */
      settling?: { settled: number; of: number; unmovedSince: number | null; waitingFor: string | null; notBegun?: boolean; disagrees?: number; dispute?: boolean; writer?: 'here' | 'elsewhere' | 'server' | 'none'; writerName?: string; besideBegun?: number; copies?: { owner: string | null; handed?: true; before?: true }[]; begun?: { at: number; mine: number }; back?: string[]; missed?: true; differs?: true; disagreed?: true; ownersOther?: boolean; canMove?: boolean; moveTo?: { key: string; name: string }[]; stoodDown?: boolean; canTake?: boolean; writerGone?: string } | null;
      /**
       * What this computer made too much of by itself lately, and holds back (0745): of this workspace's shared records,
       * by kind, or of your settings (`settings`); how many in the hour before, and since when (ms since 1970).
       */
      writesHeld?: { kind: string; made: number; since: number; settings?: true }[];
    };

/** The workspace's people, by its policy (0066). */
export interface PeopleInfo {
  /** Whether some files in it may be for others alone: not on your devices to read, so in no copy you make of it (1074). */
  othersFiles?: true;
  /** Whether the workspace has a policy yet (no: every member has the same say). */
  founded: boolean;
  /** Whether you may invite people, remove devices and change who is in it. */
  admin: boolean;
  /** The workspace's owner (0070); null: one from before with none. */
  owner?: string | null;
  /** Whether you make, unmake and take out admins: the owner. */
  assignsAdmins?: boolean;
  /** Founded again (0689) by someone who has left, in the place of its owner who lost their identity: ask them for a link. */
  /** The claims of ownership made in it (0753), the newest first, each with who joined it. */
  claims?: ClaimShown[];
  /** In a claim (0753): those offered a place who have not joined yet, still in the workspace before. */
  stillBefore?: Named[];
  /** Yours to decide (0702, H5): spaces to carry over to someone's new identity (0689), places to give back (0688). */
  proposed?: { spaces: number; places: number };
  /**
   * A claim of ownership you made in the place of an owner who is not you (0753), and own still: handed back to their new
   * identity by a link for one person (0862); `invited`, when one of this device's, not used yet, was made.
   */
  handBack?: { owner: Named; invited?: number };
  /**
   * Sealed (0073): each file read by its readers alone, servers keeping it unread; `ownerReads`, the owner reads
   * everything too, by the workspace's rule (step 5). Absent: the owner and the servers read everything (0110).
   */
  sealed?: { ownerReads: boolean };
  /** Unsealed (0914): its owner and its servers read everything; it stays so until the owner seals it. */
  unsealed?: true;
  /**
   * Not sealed, but its private files are (0938), kept from its servers: `on`, each one made from now on; `files`, how
   * many sealed ones this device holds (still some after the setting is off). Absent: none is, and the setting is off.
   */
  privateSealed?: { on: boolean; files: number };
  /**
   * `formerly`: the name they went by before, for a while after they changed it (0292), never of you; `tag`: the start of their
   * identity ID, where someone else here goes by the same name; `continues` (0686): someone who lost their identity,
   * whose place an admin gave this one; `invitedBack` (0740): when a link of this device's, not used yet, was made to invite
   * their new identity back in their place (0738).
   */
  people: { id: string; role: 'owner' | 'admin' | 'member'; name: string | null; devices: string[]; you: boolean; formerly?: string; tag?: string; changes?: boolean; continues?: { id: string; name: string | null }; invitedBack?: number }[];
  /**
   * Who can change the workspace as a whole (0508): everyone in it; the people chosen (each person's `changes` says
   * whether they are; an admin always), the rest reading only; or as its permission for everything says otherwise.
   * Absent from a host before it.
   */
  changers?: 'everyone' | 'chosen' | 'set';
  /**
   * The group of the people who may change it, where they are chosen, or where everyone may and links have put people
   * in it already (0729): named in words (S.rules.changersWords), never by its name, and not listed among the groups.
   */
  changersGroup?: string;
  /** The servers in the workspace (0099): each by its key, what its devices call themselves, its devices, and whether this is one. */
  servers?: { key: string; name: string; devices: string[]; you: boolean }[];
  /** Whether you invite and remove servers: the owner (0099). */
  managesServers?: boolean;
  /** Servers taken out before, not blocked (0121): the owner may block one still. */
  formerServers?: { key: string; name: string }[];
  /** The latest removals (0072): people taken out, computers dropped, servers removed (0099); who has confirmed each so far. */
  removals?: { op: string; kind: 'person' | 'computer' | 'server' | 'server-out'; who: string; by: string | null; confirmedBy: string[] }[];
}

/** An invite link this device made. */
export interface InviteLinkInfo {
  id: string;
  created: number;
  /** When it stops working (ms since 1970); 0: never. */
  expires: number;
  /** For one person: the first device it lets in uses it up. */
  once: boolean;
  state: 'active' | 'expired' | 'revoked' | 'used';
  /** used: the name of whom it let in, where known. */
  by?: string;
}

/** Someone, by their identity and name where known. */
export interface Named { id: string; name: string | null }

/** A claim of ownership made in a workspace (0753): by whom, whose ownership, reclaimed or contested, who joined it. */
export interface ClaimShown { claimant: Named; owner: Named; reclaims: boolean; /** The fork's own ID (1069); of one made before forks had one, its genesis. */ fork: string; at: number; joined: Named[]; /** Handed back to the owner it was made in the place of (1152). */ handed?: true; /** Sealed: your spaces that wait for you to come along. */ waitsForYou?: (string | null)[] }

/**
 * Where a workspace can be taken back to (1020), latest first: `from`, what to ask for (how many confirmations of
 * the changes are kept, or an earlier beginning this device kept); `at`, when it stood so (ms); `undone`, how many
 * changes made since count for nothing then, where known; `out`, who is in now and would not be, `back`, who would be
 * again, by name. `under`, what the list was made under, sent back with the choice; `here`, whether this device can
 * do it (it confirms the changes to who is in, or may).
 */

/** What claiming ownership of a workspace here would do (0753), for the Claim ownership dialog (the host's ClaimPlan). */
export interface ClaimPlan {
  you: string;
  owner: Named | null;
  inIt: boolean;
  people: (Named & { role: 'owner' | 'admin' | 'member' })[];
  places: { reclaiming: number; contesting: number };
  claims: ClaimShown[];
  sealed: { path: string | null; readers: Named[] }[];
  links: number;
  servers: { key: string; name: string }[];
}

/** A device's or a person's key, as a path takes it. */
const KEY = '[0-9a-f]{64}';

export const PEERS = {
  /** How syncing stands: this device, the workspace's devices and people. */
  status: coreRoute({ method: 'GET', path: '/api/peers', reply: wire<PeersInfo>() }),
  /** The invite links this device made. */
  links: coreRoute({ method: 'GET', path: '/api/peers/links', reply: wire<{ links: InviteLinkInfo[] }>() }),
  /**
   * An invite link (201): for one person (`once`) or anyone, lasting `hours` (null: no expiry); `place` (0738), whose
   * place its holder is given. `throughServer` (0850): it names a server of the workspace that takes TCP, which a
   * device joining by it reaches whatever its network.
   */
  createLink: coreRoute({
    method: 'POST',
    path: '/api/peers/links',
    body: wire<{ hours: number | null; once: boolean; role?: 'admin' | 'member' | 'server'; changes?: boolean; place?: string; owner?: boolean }>(),
    reply: wire<InviteLinkInfo & { link: string; throughServer?: boolean }>(),
  }),
  /** An invite link revoked. */
  revokeLink: coreRoute({ method: 'DELETE', path: '/api/peers/links/:id', params: { id: '[0-9a-f]{16}' }, reply: wire<{ ok: boolean }>() }),
  /** A device removed, for good (it keeps its copy); `secret` (0433), `closeLinks` (0676), where said. */
  removeDevice: coreRoute({
    method: 'DELETE',
    path: '/api/peers/devices/:key',
    params: { key: KEY },
    body: wire<{ secret?: boolean; closeLinks?: boolean } | undefined>(),
    reply: wire<{ ok: boolean; revoked?: boolean }>(),
  }),
  /** What claiming ownership here would do (0753), for its dialog. */
  claim: coreRoute({ method: 'GET', path: '/api/peers/claim', reply: wire<ClaimPlan>() }),
  /** Which of the owner's devices puts the changes to who is in in order (1013): this one no longer (`here` false: another of theirs goes on), or this one again, after it stopped. */
  order: coreRoute({ method: 'POST', path: '/api/peers/order', body: wire<{ here: boolean; to?: string }>(), reply: wire<{ ok: boolean }>() }),
  /** Where the workspace can be taken back to (1020), for the owner's dialog; and taken back there: every change made since counts for nothing. */
  beginAgain: coreRoute({ method: 'POST', path: '/api/peers/begin-again', reply: wire<{ ok: true }>() }),
  /** Ownership claimed (0753): a fork of this copy, you its owner; `reclaims`, you say you are its owner under a new identity. */
  fork: coreRoute({ method: 'POST', path: '/api/peers/fork', body: wire<{ reclaims?: boolean; offer?: boolean }>(), reply: wire<{ ok: boolean }>() }),
  /** A server taken out (0099); `for-good`, never with that key again. The owner's. */
  removeServer: coreRoute({ method: 'DELETE', path: '/api/peers/servers/:key', params: { key: KEY }, query: wire<{ 'for-good'?: '1' }>(), reply: wire<PeopleInfo>() }),
  /** Someone made an admin or a member (an admin's to do, 0066). */
  setRole: coreRoute({ method: 'POST', path: '/api/peers/people/:id', params: { id: KEY }, body: wire<{ role: 'admin' | 'member' }>(), reply: wire<PeopleInfo>() }),
  /** Who can change the workspace as a whole (0508): everyone in it, or the people chosen. */
  changers: coreRoute({ method: 'POST', path: '/api/peers/changers', body: wire<{ to: 'everyone' | 'chosen' }>(), reply: wire<PeopleInfo>() }),
  /** Whether someone may change the workspace, or only read it (0508). */
  changes: coreRoute({ method: 'POST', path: '/api/peers/people/:id/changes', params: { id: KEY }, body: wire<{ may: boolean }>(), reply: wire<PeopleInfo>() }),
  /** The owner's role given to someone in the workspace (0070). */
  owner: coreRoute({ method: 'POST', path: '/api/peers/owner/:id', params: { id: KEY }, reply: wire<PeopleInfo>() }),
  /** Someone who lost their identity (`lost`) recognised in a new one already in (`id`), taking their place (0686). */
  continues: coreRoute({ method: 'POST', path: '/api/peers/people/:id/continues', params: { id: KEY }, body: wire<{ lost: string }>(), reply: wire<PeopleInfo & { spacesLeft: number }>() }),
  /** What People proposes (0702, H5) done: spaces carried over, places given back. */
  proposals: coreRoute({ method: 'POST', path: '/api/peers/proposals', reply: wire<PeopleInfo>() }),
  /** Someone taken out, with their devices (an admin's to do; or yourself); `closeLinks` (0676), where said. */
  removePerson: coreRoute({ method: 'DELETE', path: '/api/peers/people/:id', params: { id: KEY }, body: wire<{ closeLinks?: boolean } | undefined>(), reply: wire<PeopleInfo>() }),
  /** This device renamed. */
  rename: coreRoute({ method: 'POST', path: '/api/peers/name', body: wire<{ name: string }>(), reply: wire<{ name: string }>() }),
} as const;
