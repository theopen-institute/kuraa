// A workspace's policy: who is in it, in which groups, as admins or members
// (docs/decisions/0066-permissions-without-a-centre.md; how it is worked out:
// docs/wiki/Policy-in-full.md; the code that does it: judging.ts; the operations as signed
// and as they travel: policyOps.ts).
//
// The policy is a history of signed operations, each naming the operations its
// maker had seen (its parents), so they form a graph that every device holds
// alike. Each is signed by the signing key of a person (the identity that
// vouched for that key is who made it), and checked against the policy as the
// operations before it in one order left it: what the chain of the owner's checkpoints places (0903), and after it
// what has come that is not placed yet, parents first, then by hash (policyOrder.ts). So every device holding the
// same records reaches the same policy, whatever order they arrived in.
//
// - genesis: the first, carrying the policy as its founder signs it (0915: its owner, groups, permissions, spaces,
//   servers, keys dropped, publications, sealed or not), from which every device judges what follows by one set of
//   rules (0712). A workspace is pinned to its genesis (`kuraa.genesis`, and every invite link carries it): nothing
//   else counts.
// - grant, revoke: a person put in a group (as admin or member) or taken out.
//   An admin of the group, or of the workspace, may. Taking someone out of the
//   workspace takes them out of every group. Anyone may leave a group.
// - join: whoever was let in by an invite link puts themselves in the group the
//   link names, as it says, signed by an admin of it (the link's grant). A link
//   for one person puts one in. A join counts only for whom a device in the
//   workspace let in by the link (`admit`, in the join's past): that device
//   checked, by its clock, that the link had not expired, so the policy needs
//   none.
// - unlink: an invite link lets no one in any more: no join by it counts after it in the order. An admin of the
//   workspace's shuts it for every group, whatever group the unlink names; an admin of one group's, for that group
//   (0931).
//
// - rule: who may change what (0066, step 3): a path (the whole workspace `''`,
//   a folder `dir/`, or a file) and who may write there: people, groups
//   (`group:<name>`), or the workspace's admins (`admins`). The most specific
//   rule for a file counts; with none, anyone may. Only the workspace's admins
//   make rules; a rule naming no one is taken away.
//
// - space: who may read a set of files (0066, step 5): a space's ID and its
//   audience (people, `group:<name>`, `admins`), like a rule's. Anyone in the
//   workspace may make one they are in themselves; its audience may be changed
//   by whoever made it, or by the owner (0110). The owner, and the workspace's
//   servers, read every space besides its audience. Files not in a space are
//   the workspace's: everyone in it reads them.
//
// - perm: a file's or folder's permission (0069): who may change it (`write`,
//   as a rule's), and, for a folder, who reads what is made in it (`read`, an
//   audience: its files' space). Either may be absent; with neither, the
//   permission is taken away. The nearest up the tree counts, for each. An
//   admin's to make. A private path (in a space, or under a folder others may
//   not read) is named by its hash (`h:<hex>`, hashedPath): those who know the
//   path match it; others learn only that a permission exists. `rule` is the
//   same as a perm's `write`, as made before perms.
//
// - owner (0070): one person above the admins. Only the owner makes someone an
//   admin, makes an admin a member, or takes an admin out (an invite link that
//   makes admins too); the owner cannot be made a member, taken out, or leave,
//   but gives the role to someone in the workspace (`owner`), staying an admin.
//   The genesis's admin is the first owner.
//
// - drop (0072): a person's signing key (one computer of theirs) no longer counts
//   here, with the commits the dropper had (`cutoff`; the spaces' apart, `inSpaces`): its devices stop syncing,
//   and what it signs from then on counts for nothing. Its own person's to make,
//   or an admin's (the owner's, for an admin's computer). For good.
//
// - cutoff (0959): a removal (a `revoke` of the workspace, a `drop`) says which spaces its cutoff leaves open, those
//   the person reads of which the remover held nothing (`open`); a reader of such a space says its cutoff, the space's
//   tips as their device held them (`cutoff`, naming the removal). Anyone in the workspace who reads the space may;
//   several count together.
//
// - servers (0099): a key no person vouched for, in the workspace as itself,
//   by its own `join` with an owner's invite link for a server (role `server`,
//   for one). Of a key that is no one's, only that counts, a server's `admit`
//   (it lets people in by their links), and its `drop` of its own key (0112). A
//   server reads everything in the workspace, every space too (0110), changes
//   nothing, and is in no group. The owner takes it out as a person
//   is taken out (`revoke`, of the workspace): it may be invited back, by a new
//   link. A `drop` of its key (lost or stolen) is for good, as a computer's.
//
// - publish, unpublish (0268): a page published from the workspace's servers, for anyone with its link: its ID
//   (the link's), the file (by its hash where it is in a space, with that space), and the commit it shows (its
//   snapshot). Publishing it again with the same ID is an update (the same file, another commit). The right to say
//   who reads the file: for the workspace's own files, an admin's; for a space's, its maker's or the owner's. An
//   unpublished ID is gone for good, whatever is said of it after. A publication outlives its
//   publisher's place: it was judged when it was made.
//
// - a signing key is a person's only by their identity's statement for it as a device (0702: a vouch naming its box
//   key); none is held by a server (0174's marks are gone with the old judging, 0712).
//
// An operation not allowed where it falls in the order is refused, on record
// (a clash, 0078); two made at the same time are ordered, by no merit (0504, 0616).
//
// Groups: `workspace` (everyone in it), and any an admin of the workspace makes
// by putting someone in it. A group may hold people (identity IDs) and, as
// members, other groups (`group:<name>`).
import { hashing } from '../base/crypto.js';
import { documentOfFiles, filesFolderOf, ownerOf } from '@kuraa-writer/kernel/references';
import { noCuts, type Cuts } from './cuts.js';
import type { PolicyOp, SpaceEntry } from './policyOps.js';

export type Role = 'admin' | 'member';

/** A page published (0268), as the policy has it: what it shows, and who last said so, by which operation. */
export interface Publication { id: string; path: string; space: string | null; version: string; kind: 'document'; by: string; op: string }

/**
 * A file's or folder's permission (0069): who may change it, and (a folder's)
 * who reads what is in it; with the space that holds what is in it (0072: the
 * folder's own, whose audience is who reads it).
 */
export interface Perm { write?: string[]; read?: string[]; space?: string }

/**
 * Why an operation did not count (0078, judged in one order since 0504; where there is no base too since 0616):
 * refused, its maker could not make it where it fell in the order (`refused` says why). (A join by a link for one
 * person used before it is refused too, `linkUsed`.)
 */
export type ClashWhy = 'refused';

/** A clash (0078): the operation that did not count, the one it lost to, and why. */
export interface Clash {
  lost: string;
  /** None: nothing wins over a refused operation, it was not allowed where it fell (kept for the clash's shape). */
  won: string | null;
  why: ClashWhy;
  /** Where it was refused in the one order (0504): why its maker could not make it there. */
  refused?: Refusal;
}

/**
 * Why an operation was refused where it fell in the one order (0504), for the app to say:
 * - droppedKey: the computer it was signed on had been removed, or, for a join, the one its link was made on (0702, M12);
 * - notIn / notAdmin: its maker was not in the workspace, or not an admin (of the group), by then;
 * - ownersOnly: only the owner makes it (admins made and unmade, the owner's role handed on, a server out);
 * - theOwner: the owner is not taken out, nor made a member only;
 * - alreadyOut: whom it takes out was no longer in;
 * - notMember: whom it puts in a group, or gives the owner's role, was not in the workspace;
 * - aServer: a server is in no group;
 * - unlinked / linkUsed / notLetIn / badLink / linkMaker: a join by a link revoked, for one person and used already,
 *   by which no device in the workspace let them in, not signed as it should be, or whose maker could not give it;
 * - takenOut: a join by a link for anyone, by someone taken out by another and not put back since (0702, M13);
 * - groupLink: a join by a group admin's link, for a group, by someone not in the workspace (0702, M14);
 * - noGroup: a join by a link to a group not made yet where it falls in the order (0923);
 * - alreadyDone: a computer removed, or a file unpublished, already;
 * - notTheirs: a space or a publication not its maker's to change;
 * - other: none of these (a malformed operation, say).
 */
export type Refusal = 'droppedKey' | 'notIn' | 'notAdmin' | 'ownersOnly' | 'theOwner' | 'alreadyOut' | 'notMember' | 'aServer'
  | 'unlinked' | 'linkUsed' | 'notLetIn' | 'badLink' | 'linkMaker' | 'takenOut' | 'groupLink' | 'noGroup' | 'alreadyDone' | 'notTheirs' | 'other';

export const WORKSPACE = 'workspace';
const sha256 = (s: string) => hashing('sha256').update(s).digest('hex');

/**
 * What a kind of member does (0121; Policy.can):
 * - `change`: changes files, as the rules let it (people; a server changes none: 0099)
 * - `readAll`: reads every space (the owner, and servers: 0110; in a sealed workspace no server, a carrier: 0073, step 4)
 * - `merge`: makes the merges, brings together work made apart (servers: 0099)
 * - `relay`: passes members' work on to each other; its word that it lacks operations not taken (servers: 0121)
 * - `exposed`: always on and open to all: lets in only by bound one-person links, waits less for hellos (servers: 0112)
 * - `wholeCopy`: keeps the whole history, every version, and gives past versions to the devices that let them go
 *   (servers, where they read the workspace: 0756; in a sealed workspace a carrier, step 8)
 */
export type Capability = 'change' | 'readAll' | 'merge' | 'relay' | 'exposed' | 'wholeCopy';

/** Whether a path is in a folder named as one beside a document is (`<document>.<suffix>/`): its last part has a dot past its start. */
export function companionShaped(path: string): boolean {
  const folder = path.slice(0, Math.max(0, path.lastIndexOf('/')));
  const name = folder.slice(folder.lastIndexOf('/') + 1);
  return name.indexOf('.', 1) > 0;
}

/** The documents a companion folder could be beside: its name with each of its dotted endings taken off (`a.md.notes` → `a.md`, `a`). */
export function documentsBeside(path: string): string[] {
  const folder = path.slice(0, Math.max(0, path.lastIndexOf('/')));
  const start = folder.lastIndexOf('/') + 1;
  const out: string[] = [];
  for (let i = folder.indexOf('.', start + 1); i > 0; i = folder.indexOf('.', i + 1)) out.push(folder.slice(0, i));
  return out;
}

/**
 * The workspace's own history as a space (0757, 0073 step 8): in a sealed workspace, its branches are sealed as a
 * space whose audience is everyone in it, under this ID, made from the workspace's so that every device knows it
 * without a record. No space operation may name it (judging.ts).
 */
export const everyoneSpace = (workspace: string): string => sha256(`kuraa-everyone-space\0${workspace}`).slice(0, 32);

/** A private path, as a permission names it: its hash, in this workspace (0069). */
export const hashedPath = (workspace: string, path: string) => `h:${sha256(`kuraa-path\0${workspace}\0${path}`)}`;

/** The paths whose permissions count for a file or folder, nearest first: itself, each folder it is in, and everything (''). */
export function pathsAbove(path: string): string[] {
  const out = [path];
  const parts = path.replace(/\/$/, '').split('/');
  for (let i = parts.length - 1; i > 0; i--) out.push(`${parts.slice(0, i).join('/')}/`);
  if (path !== '') out.push('');
  return [...new Set(out)];
}

/**
 * The paths whose permissions count for a path, nearest first (0109): those
 * above it (pathsAbove), with a document's own files (`report.md.files/…`)
 * under their document: after their folder, before the folder the two are in.
 * So whoever may change a document may change its files, and a document's own
 * permission is theirs. Known by name alone, so every device works it out the same.
 */
export function permissionPaths(path: string): string[] {
  const above = pathsAbove(path);
  const doc = documentOfFiles(path);
  if (!doc) return above;
  const at = above.indexOf(`${filesFolderOf(doc)}/`);
  return at < 0 ? above : [...above.slice(0, at + 1), doc, ...above.slice(at + 1)];
}

/**
 * Why an operation in the order was passed over without being judged (judging.ts, evaluateInOrder): its parents not all
 * before it (`parents`); signed by a key that is no one's, as the statement it names says (`maker`); by a key whose word
 * had ended where it fell (`cut`); past its maker's share (`share`, 0702, H6). Unlike a clash, nothing a person did
 * wrong: what a reading of the rules makes of the records, so a change in it after an update is what Health asks about
 * (0.34.0 passed over App Testing's first admits as `cut`, silently).
 */
export type PassedOver = 'parents' | 'maker' | 'cut' | 'share';

/** What a Policy is made of. */
export interface PolicyParts {
  /** Each group's people and groups, by role. */
  groups: Map<string, Map<string, Role>>;
  /** The genesis that counts (the pin), if any. */
  geneses: string[];
  /** The genesis pinned and not held here (1012): a policy there is, but not to be read yet, unlike no policy at all. */
  awaits?: string | null;
  /** The operations that counted and changed something, in the order they were applied. */
  applied: string[];
  /** The operations no other names as a parent: what a new one names. */
  heads: string[];
  /** How many handovers have counted (0979): the next one's identity signs the number after. */
  handovers?: number;
  /** Links for one person that let someone in. */
  usedLinks?: Set<string>;
  /** Of those, whom each let in: a person, or a server (0099). */
  usedBy?: Map<string, string>;
  /** Files' and folders' permissions (0069): path (or its hash) → who may change it, and who reads what is made in it. */
  perms?: Map<string, Perm>;
  /** Clashes (0078): operations that did not count where they fell in the order, and why. */
  clashes?: Clash[];
  /**
   * What is out (0712, 4.2: cuts.ts): signing keys dropped here (0072), with the commits they signed that still count;
   * and people out of the workspace, with the commits of theirs that still count (their removals' cutoffs), each taken
   * out by someone else (0702, M13) or gone by themselves. Keys revoked by their person are who is who's (who.ts).
   */
  out?: Cuts;
  /**
   * The spaces removals left to their readers (0959) that no reader has said a cutoff of yet: by the removal (`of`, the
   * operation's ID). A device of a reader holding one says it (spaceCutoffs.ts).
   */
  cutoffsOwed?: { of: string; space: string }[];
  /**
   * Spaces (step 5): ID → who may read it, and who made it; in a sealed workspace, `agreed`, the audience its readers
   * last agreed to, where it is not the audience itself (0073, step 2b).
   */
  spaces?: Map<string, SpaceEntry>;
  /** The workspace's owner (0070); null where there is no policy. */
  owner?: string | null;
  /** Operations judged (their key counting where they fell), whether or not they counted, in the one order. */
  judged?: string[];
  /** Operations that counted (changing something or not). */
  counted?: Set<string>;
  /** Operations passed over before they were judged, and why (PassedOver). */
  passedOver?: Map<string, PassedOver>;
  /** Invite links unlinked: they let no one in. */
  unlinked?: Set<string>;
  /** Invite links unlinked for one group by an admin of it alone, as `<link> <group>` (0931). */
  unlinkedIn?: Set<string>;
  /** The workspace it is of: what private paths are hashed with. */
  workspace?: string;
  /** Servers in the workspace (0099): their signing keys. */
  servers?: Set<string>;
  /** Sealed by its owner's word (0073, *Decided* 15): judged by sealing's rules. */
  sealed?: boolean;
  /** Founded unsealed by its owner's choice (0914), and not sealed since. */
  unsealed?: boolean;
  /** The owner reads everything, as the sealed workspace's rule (0073, step 5). */
  ownerReads?: boolean;
  /** Its sealed work carried on refs of its own (0868), as its genesis says. */
  sealedRefs?: boolean;
  /** In a workspace not sealed, each space made sealed (0938): the owner's setting. */
  privateSealed?: boolean;
  /** Pages published (0268), by ID. */
  publications?: Map<string, Publication>;
  /** Their IDs unpublished, gone for good (0268): said again by a genesis founded again (0915). */
  unpublished?: Set<string>;
  /** Why `by`, signing with `signer`, may not make `op` as the policy stands now: the rules themselves (judging.ts, refusal). */
  refuses?: (op: PolicyOp, by: string, signer: string) => Refusal | null;
  /** All the entries after are judged by, said in full, one way (judging.ts, stateSaid). */
  said?: () => string;
}

export class Policy {
  readonly groups: Map<string, Map<string, Role>>;
  readonly geneses: string[];
  /** The genesis this device is pinned to and does not hold (its records damaged, or not come yet: 1012); null otherwise. */
  readonly awaits: string | null;
  readonly applied: string[];
  readonly heads: string[];
  readonly usedLinks: Set<string>;
  /** Whom each link for one person let in. */
  readonly usedBy: Map<string, string>;
  readonly perms: Map<string, Perm>;
  readonly clashes: Clash[];
  readonly out: Cuts;
  /** The spaces removals left to their readers that no reader has said a cutoff of yet (0959): PolicyParts.cutoffsOwed. */
  readonly cutoffsOwed: { of: string; space: string }[];
  readonly spaces: Map<string, SpaceEntry>;
  readonly owner: string | null;
  readonly judged: string[];
  readonly counted: Set<string>;
  readonly passedOver: Map<string, PassedOver>;
  /**
   * Invite links an admin of the workspace unlinked: they let no one in, into any group (0931). One unlinked by an
   * admin of a group alone lets no one into that group: `unlinks`.
   */
  readonly unlinked: Set<string>;
  private readonly unlinkedIn: Set<string>;
  readonly workspace: string;
  readonly servers: Set<string>;
  /** Sealed by its owner's word (0073, *Decided* 15): judged by sealing's rules. */
  readonly sealed: boolean;
  /**
   * Founded unsealed by its owner's choice (0914: its start says `sealed: false`), and not sealed since: judged as a
   * workspace not sealed is, and left so by the carry that seals those whose start says nothing (0778). Sealed by its
   * owner's word alone (Seal…).
   */
  readonly unsealed: boolean;
  /**
   * The owner reads everything, as the sealed workspace's rule (0073, step 5): said to everyone, and to whoever joins
   * first; by the audience entry `owner` in each space whose readers agreed, or made after it. Unsealed: the owner reads
   * everything anyway (0110).
   */
  readonly ownerReads: boolean;
  /** Its sealed work carried on refs of its own, not in pack logs (0868, *Tried first*): as its genesis says, sealed alone. */
  readonly sealedRefs: boolean;
  /**
   * Private files sealed (0938): in a workspace not sealed, each space sealed from its making, so that its servers read
   * none; the owner's setting. Whether one space is sealed is spaceSealed's.
   */
  readonly privateSealed: boolean;
  /** Pages published (0268), by ID: those not unpublished. */
  readonly publications: Map<string, Publication>;
  readonly unpublished: Set<string>;
  /** How many handovers have counted (0979): the next one's identity signs the number after. */
  readonly handovers: number;

  /**
   * Why `by` (a person, or a server's key), signing with `signer`, may not make `op` now, by the rules every device
   * judges the log by (1013: said once, in judging.ts; what the app asks before making a change, and before offering to
   * make one again). Null: they may, as far as the log has come here. With no policy, nothing is refused.
   */
  readonly refuses: (op: PolicyOp, by: string, signer?: string) => Refusal | null;
  /** All the entries after are judged by, said in full, one way (judging.ts, stateSaid); '' with no policy. */
  readonly said: () => string;

  constructor(p: PolicyParts) {
    this.refuses = (op, by, signer = '') => p.refuses?.(op, by, signer) ?? null;
    this.said = () => p.said?.() ?? '';
    this.groups = p.groups;
    this.geneses = p.geneses;
    this.awaits = p.awaits ?? null;
    this.applied = p.applied;
    this.heads = p.heads;
    this.usedLinks = p.usedLinks ?? new Set();
    this.usedBy = p.usedBy ?? new Map();
    this.perms = p.perms ?? new Map();
    this.clashes = p.clashes ?? [];
    this.out = p.out ?? noCuts();
    this.cutoffsOwed = p.cutoffsOwed ?? [];
    this.spaces = p.spaces ?? new Map();
    this.owner = p.owner ?? null;
    this.judged = p.judged ?? [];
    this.passedOver = p.passedOver ?? new Map();
    this.counted = p.counted ?? new Set(p.applied);
    this.unlinked = p.unlinked ?? new Set();
    this.unlinkedIn = p.unlinkedIn ?? new Set();
    this.workspace = p.workspace ?? '';
    this.servers = p.servers ?? new Set();
    this.sealed = p.sealed === true;
    this.unsealed = !this.sealed && p.unsealed === true;
    this.ownerReads = this.sealed && p.ownerReads === true;
    this.sealedRefs = this.sealed && p.sealedRefs === true;
    this.privateSealed = !this.sealed && p.privateSealed === true;
    this.publications = p.publications ?? new Map();
    this.unpublished = p.unpublished ?? new Set();
    this.handovers = p.handovers ?? 0;
  }

  /**
   * What a key in the workspace does by its kind (0121): the one place that says
   * what a server does that others do not, so the code asks what may be done,
   * not who is a server, and a kind to come says its own. Who may read a space
   * or change a file is still mayRead's and mayWrite's.
   */
  can(id: string | null, cap: Capability): boolean {
    if (!id) return false;
    const server = this.isServer(id);
    switch (cap) {
      case 'change': return !server;
      // A server reads every space only where none is sealed (0073, step 4; 0938); the owner, in a workspace not sealed.
      case 'readAll': return server ? !this.someSealed : !this.sealed && this.isOwner(id);
      case 'merge': case 'relay': case 'exposed': return server;
      case 'wholeCopy': return server && !this.sealed;
    }
  }

  /**
   * Whether an invite link lets no one into a group any more (0931): unlinked by an admin of the workspace, whatever
   * group the unlink named, or by an admin of that group for it. What judging refuses a join by.
   */
  unlinks(link: string, group: string): boolean {
    return this.unlinked.has(link) || this.unlinkedIn.has(`${link} ${group}`);
  }

  /** Whether a key is a server's in the workspace (0099): in as itself, no person's. */
  isServer(id: string | null): boolean {
    return !!id && this.servers.has(id);
  }

  /** Whether a person is the workspace's owner. */
  isOwner(id: string | null): boolean {
    return !!id && id === this.owner;
  }

  /** Whether a person may make or unmake admins (0070): the owner. */
  mayAssignAdmins(id: string | null): boolean {
    return this.isOwner(id);
  }

  /** Whether an audience (people, `group:<name>`, `admins`) holds a person. */
  audienceHolds(audience: string[], id: string): boolean {
    return audience.some((e) => this.holds(e, id));
  }

  /** Whether an audience entry (a person, `group:<name>`, `admins`, `owner`) holds a person. */
  private holds(entry: string, id: string): boolean {
    return entry === id || (entry === 'admins' && this.isAdmin(id)) || (entry === 'owner' && this.isOwner(id)) || (entry.startsWith('group:') && this.role(id, entry.slice(6)) !== null);
  }

  /**
   * Whether a person may read a space (null: the workspace's own files, which
   * everyone in it reads; anyone, where there is no policy). A space unknown
   * here (its operation not yet come) is read by no one.
   */
  mayRead(id: string | null, space: string | null): boolean {
    if (!this.founded) return space === null;
    // The owner, and the workspace's servers, read every space (0110): the owner is in control of the workspace, and
    // its servers are the owner's computers that are always on.
    // In a sealed workspace a server reads no space (0073, step 4): it carries their readers' sealed packs; nor the
    // workspace's own history (0757), which it carries as the everyone-space's. And the owner reads only where an
    // audience holds them (0073, step 5: readers only), by name or, as its rule, as the owner.
    // Nor, in a workspace not sealed, a space sealed on its own (0938).
    if (this.isServer(id)) return !this.sealed && (space === null || (this.spaces.has(space) && !this.spaceSealed(space)));
    if (!id || !this.role(id)) return false;
    if (space === null) return true;
    // The workspace's own history, sealed as a space (0757): everyone in it reads it.
    if (this.sealed && space === this.everyone) return true;
    return this.spaces.has(space) && ((!this.sealed && this.isOwner(id)) || this.spaceHolds(space, id));
  }

  /**
   * Whether a space's audience holds a person (0073, step 2b): in a sealed workspace, only where the audience its
   * readers last agreed to holds them too. Whom an audience changed by someone else adds waits for a reader's word;
   * whom it takes away goes at once.
   */
  spaceHolds(space: string, id: string): boolean {
    const s = this.spaces.get(space);
    return !!s && this.audienceHolds(s.audience, id) && (!this.sealed || !s.agreed || this.audienceHolds(s.agreed, id));
  }

  /**
   * Whom a space's audience names and its readers have not agreed to yet (0073, step 2b): people in the workspace its
   * latest audience holds and the agreed one does not. None but in a sealed workspace.
   */
  proposed(space: string): Set<string> {
    const s = this.spaces.get(space);
    if (!this.founded || !this.sealed || !s?.agreed) return new Set();
    return new Set(this.persons().filter((id) => this.audienceHolds(s.audience, id) && !this.audienceHolds(s.agreed!, id)));
  }

  /** The ID of the workspace's own history as a space (0757: everyoneSpace), whose readers are everyone in it once it is sealed. */
  get everyone(): string {
    return everyoneSpace(this.workspace);
  }

  /**
   * Whether a space is sealed for its readers: every space in a sealed workspace, its own history among them (0073,
   * 0757); in one not sealed, a space sealed on its own (0938). Null, the workspace's own history.
   */
  spaceSealed(space: string | null): boolean {
    if (this.sealed) return true;
    return space !== null && this.spaces.get(space)?.sealed === true;
  }

  /**
   * Whether anything in the workspace is sealed: sealed itself, or, not, the owner's setting or a space sealed on its
   * own (0938). Where so, a device syncs in it only in a protocol that knows it, and seals for carriers.
   */
  get someSealed(): boolean {
    return this.sealed || this.privateSealed || [...this.spaces.values()].some((s) => s.sealed === true);
  }

  /** The spaces sealed for their readers (0073): each the policy names, and, sealed, the workspace's own history (0757). */
  sealedSpaces(): string[] {
    return this.sealed ? [...this.spaces.keys(), this.everyone] : [...this.spaces.keys()];
  }

  /** The people in the workspace: no server. */
  private persons(): string[] {
    return [...(this.groups.get(WORKSPACE)?.keys() ?? [])].filter((id) => /^[0-9a-f]{64}$/.test(id) && !this.isServer(id) && !!this.role(id));
  }

  /**
   * Who reads a space by its audience alone (0073, *Decided* 1: readers only): each person in the workspace its audience
   * holds; no server (a carrier), and the owner only where the audience names them. Whom its key is sealed for.
   */
  audienceReaders(space: string): Set<string> {
    if (!this.founded) return new Set();
    // The workspace's own history, sealed as a space (0757): every person in the workspace.
    if (this.sealed && space === this.everyone) return new Set(this.persons());
    if (!this.spaces.has(space)) return new Set();
    // A space sealed on its own in a workspace not sealed (0938): its owner reads it still (0110), and is sealed for.
    const owner = !this.sealed && this.spaceSealed(space);
    return new Set(this.persons().filter((id) => this.spaceHolds(space, id) || (owner && this.isOwner(id))));
  }

  /** Whether a person may change who reads a space (0110): whoever made it, or the owner. */
  mayChangeSpace(id: string | null, space: string): boolean {
    const s = this.spaces.get(space);
    return !!s && !!id && !!this.role(id) && (s.by === id || this.isOwner(id));
  }

  /**
   * Whether a person may publish a file, update or unpublish its page (0268): whoever may say who reads it. A file in a
   * space (`space`): its maker or the owner (mayChangeSpace); the workspace's own (null): an admin, who says who reads a
   * folder.
   */
  mayPublish(id: string | null, space: string | null): boolean {
    if (!this.founded || !id || !this.role(id)) return false;
    return space ? this.mayChangeSpace(id, space) : this.isAdmin(id);
  }

  /** Everyone in the workspace who may read a space now: for whether one audience holds another (what code may read). */
  readers(space: string | null): Set<string> {
    return new Set([...(this.groups.get(WORKSPACE)?.keys() ?? [])].filter((id) => /^[0-9a-f]{64}$/.test(id) && this.mayRead(id, space)));
  }

  /** Who may change where, as rules: path (or its hash) → who; the permissions that say who may change. */
  get rules(): Map<string, string[]> {
    return new Map([...this.perms].filter(([, p]) => p.write).map(([k, p]) => [k, p.write!]));
  }

  /** A path's own permission, named in the clear or by its hash; with which. */
  permAt(path: string): { key: string; perm: Perm } | null {
    const plain = this.perms.get(path);
    if (plain) return { key: path, perm: plain };
    const key = hashedPath(this.workspace, path);
    const hashed = this.perms.get(key);
    return hashed ? { key, perm: hashed } : null;
  }

  /** The nearest permission up the tree that says something of a kind: its path (in the clear, as the caller knows it), its key, and what it says. */
  private nearest(path: string, kind: 'write' | 'read', from = 0): { path: string; key: string; who: string[] } | null {
    for (const p of permissionPaths(path).slice(from)) {
      const at = this.permAt(p);
      if (at?.perm[kind]) return { path: p, key: at.key, who: at.perm[kind]! };
    }
    return null;
  }

  /** The rule that counts for a file or folder: the nearest permission up the tree that says who may change it; null if none. */
  ruleFor(path: string): { path: string; by: string[]; key: string } | null {
    const n = this.nearest(path, 'write');
    return n && { path: n.path, by: n.who, key: n.key };
  }

  /**
   * Who reads what is made at a path, as the folders above it say (0069): the
   * nearest folder's read audience, and its space (0072: whose audience it is,
   * where the folder has one); null if none (everyone in the workspace). For a
   * folder, its own counts.
   */
  readFor(path: string): { path: string; audience: string[]; key: string; space?: string } | null {
    const n = this.nearest(path, 'read', path.endsWith('/') ? 0 : 1);
    if (!n) return null;
    const space = this.permAt(n.path)?.perm.space;
    const own = space ? this.spaces.get(space) : undefined;
    return { path: n.path, audience: own?.audience ?? n.who, key: n.key, ...(space ? { space } : {}) };
  }

  /** Whether a space is a folder's own (0072): named by a folder's permission. */
  isFolderSpace(space: string): boolean {
    return [...this.perms.values()].some((p) => p.space === space);
  }

  /**
   * Whether a person (null: no one's, as an unsigned commit) may change a file:
   * by its rule, or anyone if it has none. A person's own file (0082: named
   * `@<identity ID>`, in a folder beside a document, `p01.md.annotations/`) is
   * theirs alone, wherever they read it (`space`: the history it is in; null,
   * the workspace's own), whatever the rules say. `beside`: whether it is beside
   * a document that is there (the gate looks); by its name alone if not given.
   * A file so named anywhere else is judged by the rules, as any other.
   */
  mayWrite(id: string | null, path: string, space: string | null = null, beside?: boolean): boolean {
    // A server changes nothing (0099), whatever the rules say, or where they say nothing.
    if (id && !this.can(id, 'change')) return false;
    const owner = ownerOf(path);
    if (owner && (beside ?? companionShaped(path))) return !this.founded || (id === owner && this.mayRead(id, space));
    const rule = this.ruleFor(path);
    if (!rule) return true;
    if (!id) return false;
    return rule.by.some((w) => this.holds(w, id));
  }

  /** Whether there is a policy at all (a genesis that counts). Where not, `awaits` says whether one is to come. */
  get founded(): boolean {
    return this.geneses.length > 0;
  }

  /** A person's role in a group: by their own entry, or (as a member) through a group in it. Outside the workspace, in none. */
  role(id: string, group: string = WORKSPACE): Role | null {
    if (group !== WORKSPACE && !this.roleIn(id, WORKSPACE, new Set())) return null;
    return this.roleIn(id, group, new Set());
  }

  private roleIn(id: string, group: string, seen: Set<string>): Role | null {
    if (seen.has(group)) return null;
    seen.add(group);
    const g = this.groups.get(group);
    if (!g) return null;
    const own = g.get(id);
    if (own) return own;
    for (const who of g.keys()) if (who.startsWith('group:') && this.roleIn(id, who.slice(6), seen)) return 'member';
    return null;
  }

  isAdmin(id: string | null, group: string = WORKSPACE): boolean {
    return !!id && (this.role(id, WORKSPACE) === 'admin' || (group !== WORKSPACE && this.role(id, group) === 'admin'));
  }

  /** The people (not groups) with an entry in a group, and their roles. */
  people(group: string = WORKSPACE): { id: string; role: Role }[] {
    return [...(this.groups.get(group) ?? new Map<string, Role>())].filter(([who]) => /^[0-9a-f]{64}$/.test(who)).map(([id, role]) => ({ id, role }));
  }

  /** A short name for the policy as it is: the hash of its heads (what a commit made under it names, later). */
  get version(): string {
    return sha256(`kuraa-policy-version\0${this.heads.join(',')}`);
  }
}
