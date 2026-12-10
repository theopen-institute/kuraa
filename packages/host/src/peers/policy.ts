// A workspace's policy: who is in it, in which groups, as admins or members
// (docs/decisions/0066-permissions-without-a-centre.md; how it is worked out:
// docs/policy.md; the code that does it: judging.ts).
//
// The policy is a history of signed operations, each naming the operations its
// maker had seen (its parents), so they form a graph that every device holds
// alike. Each is signed by the signing key of a person (the identity that
// vouched for that key is who made it), and checked against the policy as the
// operations before it in one order left it: the workspace's base's (0504), and
// after it what has come that is not in it yet, or where there is no base all of
// them, parents first, then by hash (linearOrder). So every device holding the
// same order reaches the same policy, whatever order the operations arrived in.
//
// - genesis: the first, naming the workspace's first admin, its owner. A
//   workspace is pinned to its genesis (`kuraa.genesis`, and every invite link
//   carries it): no other counts.
// - grant, revoke: a person put in a group (as admin or member) or taken out.
//   An admin of the group, or of the workspace, may. Taking someone out of the
//   workspace takes them out of every group. Anyone may leave a group.
// - join: whoever was let in by an invite link puts themselves in the group the
//   link names, as it says, signed by an admin of it (the link's grant). A link
//   for one person puts one in. A join counts only for whom a device in the
//   workspace let in by the link (`admit`, in the join's past): that device
//   checked, by its clock, that the link had not expired, so the policy needs
//   none.
// - unlink: an invite link lets no one in any more: no join by it counts but
//   those in the unlink's past. An admin of the link's group's to make.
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
//   here, with the commits the dropper had (`cutoff`): its devices stop syncing,
//   and what it signs from then on counts for nothing. Its own person's to make,
//   or an admin's (the owner's, for an admin's computer). For good.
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
//   publisher's place: it was judged when it was made. Under rules 16 only.
//
// An operation not allowed where it falls in the order is refused, on record
// (a clash, 0078); two made at the same time are ordered, by no merit (0504, 0616).
//
// Groups: `workspace` (everyone in it), and any an admin of the workspace makes
// by putting someone in it. A group may hold people (identity IDs) and, as
// members, other groups (`group:<name>`).
import { hashing } from '../crypto.js';
import crypto from 'hypercore-crypto';
import * as z from 'zod';
import type { KeyPair } from '../keys.js';
import { commit, hexKey, parsed, signature, sortedUnique } from './shapes.js';
import { documentOfFiles, filesFolderOf, ownerOf } from '@kuraa-writer/kernel/references';
import { signedList, signedText } from '@kuraa-writer/kernel/signed';

export type Role = 'admin' | 'member';

/** What an invite link may make its holder (0099): a person in a group, as admin or member; or a server. */
export type JoinRole = Role | 'server';

export type PolicyOp =
  /** `legacy`: always false, as every genesis has said since 0066 (0163: workspaces from before are no longer read). */
  | { t: 'genesis'; admins: string[]; legacy: false }
  | { t: 'grant'; group: string; who: string; role: Role }
  | { t: 'revoke'; group: string; who: string; cutoff?: string[] }
  | {
      t: 'join'; group: string; role: JoinRole; link: string; once: boolean; granter: string; grant: string;
      /** The link's expiry and maker (0071: signed in the grant). */
      expires: number; issuer: string;
      /**
       * The link's own key (0121), signed in its grant (boundGrantMessage), and its
       * signature of the signing key the join is made with (linkProofMessage): only
       * whoever holds the link, not whoever has seen it, joins by it.
       */
      linkKey?: string; linkProof?: string;
      /** What a server joined by it reads (0121): everything, as 0110 has it (the only reading there is yet). */
      reads?: 'all';
    }
  | { t: 'rule'; path: string; by: string[] }
  /** `nonce` (0121): the space's ID is its maker's (spaceIdFor), so no one else makes it again. */
  | { t: 'space'; id: string; audience: string[]; nonce?: string }
  /**
   * The rules a workspace is judged by from now on (0121), the owner's to say: a
   * device that knows them no older judges its whole history by them; one that
   * does not know them says it is to be updated.
   */
  | { t: 'rules'; v: number }
  | { t: 'perm'; path: string; write?: string[]; read?: string[]; space?: string }
  | { t: 'owner'; who: string }
  | { t: 'drop'; key: string; cutoff?: string[] }
  | { t: 'unlink'; link: string; group: string }
  | { t: 'admit'; link: string; key: string }
  /**
   * A page published (0268): `path` in the clear for the workspace's own files, by its hash (hashedPath) for a file in
   * a space, which `space` names; `version`, the commit of the file's history it shows.
   */
  | { t: 'publish'; id: string; path: string; space?: string; version: string; kind: 'document' }
  | { t: 'unpublish'; id: string };

/** A page published (0268), as the policy has it: what it shows, and who last said so, by which operation. */
export interface Publication { id: string; path: string; space: string | null; version: string; kind: 'document'; by: string; op: string }

/**
 * A file's or folder's permission (0069): who may change it, and (a folder's)
 * who reads what is in it; with the space that holds what is in it (0072: the
 * folder's own, whose audience is who reads it).
 */
export interface Perm { write?: string[]; read?: string[]; space?: string }

/** A policy operation as a record carries it (records.ts, kind `policy`). */
export interface PolicyEntry {
  /** Its hash (opHash): what operations after it name as parents. */
  id: string;
  op: PolicyOp;
  parents: string[];
  /** The signing key that signed it: the person's who made it. */
  signer: string;
  proof: string;
}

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
 * - droppedKey: the computer it was signed on had been removed;
 * - notIn / notAdmin: its maker was not in the workspace, or not an admin (of the group), by then;
 * - ownersOnly: only the owner makes it (admins made and unmade, the owner's role handed on, the rules, a server out);
 * - wasAdmin: it is about someone who has been an admin, whom only the owner (or they themselves) changes;
 * - theOwner: the owner is not taken out, nor made a member only;
 * - alreadyOut: whom it takes out was no longer in;
 * - notMember: whom it puts in a group, or gives the owner's role, was not in the workspace;
 * - aServer: a server is in no group;
 * - unlinked / linkUsed / notLetIn / badLink / linkMaker: a join by a link revoked, for one person and used already,
 *   by which no device in the workspace let them in, not signed as it should be, or whose maker could not give it;
 * - alreadyDone: a computer removed, or a file unpublished, already;
 * - notTheirs: a space or a publication not its maker's to change;
 * - other: none of these (a malformed operation, say).
 */
export type Refusal = 'droppedKey' | 'notIn' | 'notAdmin' | 'ownersOnly' | 'wasAdmin' | 'theOwner' | 'alreadyOut' | 'notMember' | 'aServer'
  | 'unlinked' | 'linkUsed' | 'notLetIn' | 'badLink' | 'linkMaker' | 'alreadyDone' | 'notTheirs' | 'other';

export const WORKSPACE = 'workspace';
const groupName = /^[a-z0-9][a-z0-9-]{0,39}$/;
const sha256 = (s: string) => hashing('sha256').update(s).digest('hex');

/** Whether a name is one a group can have. */
export const isGroupName = (name: string) => groupName.test(name);

function encodeOp(op: PolicyOp): string {
  switch (op.t) {
    case 'genesis': return signedText('genesis', signedList(op.admins), '');
    case 'grant': return signedText('grant', op.group, op.who, op.role);
    case 'revoke': return signedText('revoke', op.group, op.who, ...(op.cutoff ? [signedList(op.cutoff)] : []));
    case 'join': return signedText('join', op.group, op.role, op.link, op.once ? 'once' : 'anyone', op.granter, op.grant, String(op.expires), op.issuer, ...(op.linkKey ? [`k:${op.linkKey}`, `p:${op.linkProof ?? ''}`] : []), ...(op.reads ? [`r:${op.reads}`] : []));
    case 'rule': return signedText('rule', op.path, signedList(op.by));
    case 'space': return signedText('space', op.id, signedList(op.audience), ...(op.nonce ? [`n:${op.nonce}`] : []));
    case 'rules': return signedText('rules', String(op.v));
    case 'perm': return signedText('perm', op.path, op.write ? signedList(op.write) : '-', op.read ? signedList(op.read) : '-', ...(op.space ? [op.space] : []));
    case 'owner': return signedText('owner', op.who);
    case 'drop': return signedText('drop', op.key, ...(op.cutoff ? [signedList(op.cutoff)] : []));
    case 'unlink': return signedText('unlink', op.link, op.group);
    case 'admit': return signedText('admit', op.link, op.key);
    case 'publish': return signedText('publish', op.id, op.path, op.space ?? '-', op.version, op.kind);
    case 'unpublish': return signedText('unpublish', op.id);
  }
}

/**
 * What a person's signing key signs to make an operation, in one workspace. The operation's own fields in the middle
 * (0361): how many there are is told by its kind, and an optional one at its end (a cutoff, a space) by its form,
 * none of them the form of the parents' hashes or the signer's key that follow.
 */
export const policyMessage = (workspace: string, op: PolicyOp, parents: string[], signer: string) =>
  Buffer.from([signedText('kuraa-policy', workspace), encodeOp(op), signedText(signedList([...parents].sort()), signer)].join('\0'));

/** An operation's hash. */
export const opHash = (workspace: string, op: PolicyOp, parents: string[], signer: string) => sha256(policyMessage(workspace, op, parents, signer).toString('latin1'));

/**
 * What an admin's signing key signed, from links let in by (`admit`, 0075) until
 * links had keys of their own (0121), to let an invite link's holder into a group:
 * with when the link stops letting people in and the device that made it (0071),
 * so no member can sign the same grant into a link that never expires, and
 * saying that a join by it counts only for whom a device in the workspace let in
 * by the link. Whether the link had expired is that device's to say, as it lets
 * them in. (The two grants before it, `kuraa-grant` and `kuraa-grant/2`, are no
 * longer read: 0163.)
 */
export const admittedGrantMessage = (workspace: string, genesis: string | null, link: string, group: string, role: JoinRole, once: boolean, expires: number, issuer: string) =>
  Buffer.from(signedText('kuraa-grant/3', workspace, genesis ?? '', link, group, role, once ? 'once' : 'anyone', String(expires), issuer));

/**
 * What an admin's signing key signs, since 0121, to let an invite link's holder
 * in: as admittedGrantMessage, with the link's own key, whose holder alone can
 * join by it (linkProofMessage), and what a server joined by it reads.
 */
export const boundGrantMessage = (workspace: string, genesis: string | null, link: string, group: string, role: JoinRole, once: boolean, expires: number, issuer: string, linkKey: string, reads: string) =>
  Buffer.from(signedText('kuraa-grant/4', workspace, genesis ?? '', link, group, role, once ? 'once' : 'anyone', String(expires), issuer, linkKey, reads));

/** What a link's own key signs (0121): that the holder of this signing key joins by the link. */
export const linkProofMessage = (workspace: string, link: string, signer: string) => Buffer.from(signedText('kuraa-link-proof', workspace, link, signer));

/** A space's ID, its maker's (0121): no one else can make a space of the same ID. */
export const spaceIdFor = (workspace: string, maker: string, nonce: string) => sha256(signedText('kuraa-space', workspace, maker, nonce)).slice(0, 32);

/**
 * What a kind of member does (0121; Policy.can):
 * - `change`: changes files, as the rules let it (people; a server changes none: 0099)
 * - `readAll`: reads every space (the owner, and servers: 0110)
 * - `merge`: makes the merges, brings together work made apart (servers: 0099)
 * - `relay`: passes members' work on to each other; its word that it lacks operations not taken (servers: 0121)
 * - `exposed`: always on and open to all: lets in only by bound one-person links, waits less for hellos (servers: 0112)
 */
export type Capability = 'change' | 'readAll' | 'merge' | 'relay' | 'exposed';

/** The rules this build judges by (0121): `rules` operations up to this version. */
export const KNOWN_RULES = 16;

/** The rules a workspace is judged by for its pages to be published (0268): devices that know none of it are kept out (PROTOCOL 16). */
export const PUBLISHING_RULES = 16;

/**
 * The operations that change the workspace itself (0174): who is in it and their roles, who may change and who
 * reads what, its links, its owner, its computers. Under rules 14, signed by a key a server holds, they count only
 * where its own word allowed them (`heldKey`), as does a join by a link such a key granted.
 */
export const CHANGES_WORKSPACE: ReadonlySet<PolicyOp['t']> = new Set(['grant', 'revoke', 'unlink', 'owner', 'rule', 'perm', 'space', 'drop', 'publish', 'unpublish']);

/** Make an operation, signed with a person's signing key. */
export function makeOp(workspace: string, op: PolicyOp, parents: string[], key: KeyPair): PolicyEntry {
  const signer = key.publicKey.toString('hex');
  const sorted = [...new Set(parents)].sort();
  return { id: opHash(workspace, op, sorted, signer), op, parents: sorted, signer, proof: crypto.sign(policyMessage(workspace, op, sorted, signer), key.secretKey).toString('hex') };
}

const whoTest = /^(?:[0-9a-f]{64}|group:[a-z0-9][a-z0-9-]{0,39})$/;
const writerTest = /^(?:[0-9a-f]{64}|group:[a-z0-9][a-z0-9-]{0,39}|admins)$/;

/** Whether a string names someone in a group, rule or audience: an identity, a group, or the admins. */
export const isWriter = (w: string) => writerTest.test(w);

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

/** Whether a path is one a rule can name: `''` (everything), `dir/` (a folder), or a file; relative, with no `.` or `..` parts. */
export function isRulePath(path: string): boolean {
  if (path === '') return true;
  if (path.length > 500 || path.startsWith('/') || path.includes('\0') || path.includes('\\')) return false;
  const parts = (path.endsWith('/') ? path.slice(0, -1) : path).split('/');
  return parts.every((p) => p !== '' && p !== '.' && p !== '..');
}

const group = z.string().regex(groupName);
const role = z.enum(['admin', 'member']);
const linkId = z.string().regex(/^[0-9a-f]{16}$/);
const spaceId = z.string().regex(/^[0-9a-f]{32}$/);
const publicationId = z.string().regex(/^[0-9a-f]{32}$/);
const cutoff = sortedUnique(commit).optional();
const who = z.string().regex(whoTest);
const writers = (o: { min?: number } = {}) => sortedUnique(z.string().regex(writerTest), o);

/** A policy operation as it travels (0163), checked for shape (not for who may make it). */
export const policyOp = z.discriminatedUnion('t', [
  z.object({ t: z.literal('genesis'), admins: sortedUnique(hexKey), legacy: z.literal(false) }),
  z.object({ t: z.literal('grant'), group, who, role }),
  z.object({ t: z.literal('revoke'), group, who, cutoff }),
  z.object({
    t: z.literal('join'), group, role: z.enum(['admin', 'member', 'server']), link: linkId, once: z.boolean(), granter: hexKey, grant: signature,
    expires: z.int().nonnegative(), issuer: hexKey, linkKey: hexKey.optional(), linkProof: signature.optional(), reads: z.literal('all').optional(),
  })
    // A link's key and its proof (0121): both, or neither. A server's join (0099): for the workspace alone; what it reads, only a server's.
    .refine((o) => (o.linkKey === undefined) === (o.linkProof === undefined))
    .refine((o) => o.role !== 'server' || o.group === WORKSPACE)
    .refine((o) => o.reads === undefined || o.role === 'server'),
  z.object({ t: z.literal('rules'), v: z.int().min(13).max(10_000) }),
  z.object({ t: z.literal('rule'), path: z.string().refine(isRulePath), by: writers() }),
  z.object({ t: z.literal('space'), id: spaceId, audience: writers({ min: 1 }), nonce: spaceId.optional() }),
  z.object({ t: z.literal('owner'), who: hexKey }),
  z.object({ t: z.literal('drop'), key: hexKey, cutoff }),
  z.object({ t: z.literal('unlink'), link: linkId, group }),
  z.object({ t: z.literal('admit'), link: linkId, key: hexKey }),
  z.object({
    t: z.literal('perm'), path: z.string().refine((p) => isRulePath(p) || /^h:[0-9a-f]{64}$/.test(p)),
    write: writers({ min: 1 }).optional(), read: writers({ min: 1 }).optional(), space: spaceId.optional(),
  })
    // A folder's own space (0072): only with who reads it.
    .refine((o) => o.space === undefined || o.read !== undefined),
  z.object({ t: z.literal('publish'), id: publicationId, path: z.string().refine((p) => (p !== '' && !p.endsWith('/') && isRulePath(p)) || /^h:[0-9a-f]{64}$/.test(p)), space: spaceId.optional(), version: commit, kind: z.literal('document') })
    // A file in a space is named by its hash, and only it (0268): who does not read it learns nothing of its name.
    .refine((o) => (o.space !== undefined) === o.path.startsWith('h:')),
  z.object({ t: z.literal('unpublish'), id: publicationId }),
]);

/** An operation from elsewhere, checked for shape (not for who may make it); null if it is not one. */
export const readOp = (v: unknown): PolicyOp | null => parsed(policyOp, v);

/** Whether an entry is as its signer made it, for this workspace: shape, hash and signature. */
export function entrySigned(workspace: string, e: PolicyEntry): boolean {
  if (!hexKey.safeParse(e.signer).success || !signature.safeParse(e.proof).success || !e.parents.every((p) => hexKey.safeParse(p).success)) return false;
  if ([...new Set(e.parents)].sort().join() !== e.parents.join()) return false;
  if (e.id !== opHash(workspace, e.op, e.parents, e.signer)) return false;
  return crypto.verify(policyMessage(workspace, e.op, e.parents, e.signer), Buffer.from(e.proof, 'hex'), Buffer.from(e.signer, 'hex'));
}

/** What a Policy is made of. */
export interface PolicyParts {
  /** Each group's people and groups, by role. */
  groups: Map<string, Map<string, Role>>;
  /** The genesis that counts (the pin), if any. */
  geneses: string[];
  /** The operations that counted and changed something, in the order they were applied. */
  applied: string[];
  /** The operations no other names as a parent: what a new one names. */
  heads: string[];
  /** Links for one person that let someone in. */
  usedLinks?: Set<string>;
  /** Of those, whom each let in: a person, or a server (0099). */
  usedBy?: Map<string, string>;
  /** Files' and folders' permissions (0069): path (or its hash) → who may change it, and who reads what is made in it. */
  perms?: Map<string, Perm>;
  /** Clashes (0078): operations that did not count where they fell in the order, and why. */
  clashes?: Clash[];
  /** People out of the workspace, and the commits they had made that still count (their removals' cutoffs, gate.ts). */
  cutoffs?: Map<string, string[]>;
  /** Spaces (step 5): ID → who may read it, and who made it. */
  spaces?: Map<string, { audience: string[]; by: string }>;
  /** The workspace's owner (0070); null where there is no policy. */
  owner?: string | null;
  /** Signing keys dropped here (0072): key → the commits they signed that still count (their cutoff, gate.ts). */
  dropped?: Map<string, string[]>;
  /** Operations judged (their key counting where they fell), whether or not they counted, in the one order. */
  judged?: string[];
  /** Operations that counted (changing something or not). */
  counted?: Set<string>;
  /** Invite links unlinked: they let no one in. */
  unlinked?: Set<string>;
  /** The workspace it is of: what private paths are hashed with. */
  workspace?: string;
  /** Servers in the workspace (0099): their signing keys. */
  servers?: Set<string>;
  /** The rules the owner said it is judged by (0121); 12 where they said none. */
  rulesVersion?: number;
  /** Pages published (0268), by ID. */
  publications?: Map<string, Publication>;
}

export class Policy {
  readonly groups: Map<string, Map<string, Role>>;
  readonly geneses: string[];
  readonly applied: string[];
  readonly heads: string[];
  readonly usedLinks: Set<string>;
  /** Whom each link for one person let in. */
  readonly usedBy: Map<string, string>;
  readonly perms: Map<string, Perm>;
  readonly clashes: Clash[];
  readonly cutoffs: Map<string, string[]>;
  readonly spaces: Map<string, { audience: string[]; by: string }>;
  readonly owner: string | null;
  readonly dropped: Map<string, string[]>;
  readonly judged: string[];
  readonly counted: Set<string>;
  readonly unlinked: Set<string>;
  readonly workspace: string;
  readonly servers: Set<string>;
  /** The rules the owner said the workspace is judged by (0121): 12 where they said none. */
  readonly rulesVersion: number;
  /** Pages published (0268), by ID: those not unpublished. */
  readonly publications: Map<string, Publication>;

  constructor(p: PolicyParts) {
    this.groups = p.groups;
    this.geneses = p.geneses;
    this.applied = p.applied;
    this.heads = p.heads;
    this.usedLinks = p.usedLinks ?? new Set();
    this.usedBy = p.usedBy ?? new Map();
    this.perms = p.perms ?? new Map();
    this.clashes = p.clashes ?? [];
    this.cutoffs = p.cutoffs ?? new Map();
    this.spaces = p.spaces ?? new Map();
    this.owner = p.owner ?? null;
    this.dropped = p.dropped ?? new Map();
    this.judged = p.judged ?? [];
    this.counted = p.counted ?? new Set(p.applied);
    this.unlinked = p.unlinked ?? new Set();
    this.workspace = p.workspace ?? '';
    this.servers = p.servers ?? new Set();
    this.rulesVersion = p.rulesVersion ?? 12;
    this.publications = p.publications ?? new Map();
  }

  /** Whether the owner said the workspace is judged by rules this build does not know (0121): it is to be updated. */
  get rulesUnknown(): boolean {
    return this.rulesVersion > KNOWN_RULES;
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
      case 'readAll': return server || this.isOwner(id);
      case 'merge': case 'relay': case 'exposed': return server;
    }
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

  /** Whether an audience entry (a person, `group:<name>`, `admins`) holds a person. */
  private holds(entry: string, id: string): boolean {
    return entry === id || (entry === 'admins' && this.isAdmin(id)) || (entry.startsWith('group:') && this.role(id, entry.slice(6)) !== null);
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
    if (this.isServer(id)) return space === null || this.spaces.has(space);
    if (!id || !this.role(id)) return false;
    if (space === null) return true;
    const s = this.spaces.get(space);
    return !!s && (this.isOwner(id) || s.audience.some((e) => this.holds(e, id)));
  }

  /** Whether a person may change who reads a space (0110): whoever made it, or the owner. */
  mayChangeSpace(id: string | null, space: string): boolean {
    const s = this.spaces.get(space);
    return !!s && !!id && !!this.role(id) && (s.by === id || this.isOwner(id));
  }

  /**
   * Whether a person may publish a file, update or unpublish its page (0268): whoever may say who reads it. A file in a
   * space (`space`): its maker or the owner (mayChangeSpace); the workspace's own (null): an admin, who says who reads a
   * folder. Only where the workspace is judged by rules that know publishing.
   */
  mayPublish(id: string | null, space: string | null): boolean {
    if (!this.founded || !id || !this.role(id) || this.rulesVersion < PUBLISHING_RULES) return false;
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

  /** Whether there is a policy at all (a genesis that counts). */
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
