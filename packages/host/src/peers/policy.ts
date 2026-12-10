// A workspace's policy: who is in it, in which groups, as admins or members
// (docs/decisions/0066-permissions-without-a-centre.md; how it is worked out:
// docs/policy.md).
//
// The policy is a history of signed operations, each naming the operations its
// maker had seen (its parents), so they form a graph that every device holds
// alike. Each is signed by the signing key of a person (the identity that
// vouched for that key is who made it), and checked against the policy as the
// operations before it left it. Every device puts the same operations in the
// same order (parents first, then by hash) and so reaches the same policy, from
// whatever order they arrived in.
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
//   unpublished ID is gone for good, whatever was said of it at the same time. A publication outlives its
//   publisher's place: it was judged when it was made. Under rules 16 only.
//
// Two operations made at the same time that cannot both count: the one that
// gives less counts (0078, clash). Each time that decides, it is on record.
//
// Groups: `workspace` (everyone in it), and any an admin of the workspace makes
// by putting someone in it. A group may hold people (identity IDs) and, as
// members, other groups (`group:<name>`).
import { hashing } from '../crypto.js';
import crypto from 'hypercore-crypto';
import TinyQueue from 'tinyqueue';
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
 * Why an operation made at the same time as another did not count, or counted
 * narrowed (0078):
 * - removed: its maker was taken out of the group it acts in (the workspace:
 *   anything), or left it;
 * - demoted: its maker stopped being an admin there;
 * - dropped: the key it was signed with was dropped;
 * - less: it gave someone more than the other did (out, then member, then admin);
 * - unlinked: a join by a link unlinked;
 * - once: a join by a link for one person, which the other used;
 * - owner: two handovers of the owner's role (the lower ID counts);
 * - narrower: a rule, permission or audience: what both name counts;
 * - unfounded: its maker's say came from an operation that did not count.
 */
export type ClashWhy = 'removed' | 'demoted' | 'dropped' | 'less' | 'unlinked' | 'once' | 'owner' | 'narrower' | 'unfounded' | 'refused';

/** A clash settled (0078): the operation that did not count (or counted narrowed), the one it lost to, and why. */
export interface Clash {
  lost: string;
  /** Null where none counted whole (two rules, narrowed to what both name), or its maker's say did not count. */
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

/**
 * What several lists of whom made at the same time (who may change a path, who
 * reads it) say together (0078): the entries all of them name. Of two where one
 * names some of what the other does, that one: the narrower. Where they name
 * none in common, the admins (who could say either). A list absent (no rule:
 * everyone) names everyone; all absent, absent.
 */
export function narrower(lists: (string[] | undefined)[]): string[] | undefined {
  const said = lists.filter((l): l is string[] => !!l);
  if (!said.length) return undefined;
  const all = said[0]!.filter((w) => said.every((l) => l.includes(w)));
  return all.length ? [...new Set(all)].sort() : ['admins'];
}

/** What several audiences of one space said at the same time name together (0112): those all of them name, if any. */
function together(lists: string[][]): string[] {
  return [...new Set(lists[0]!.filter((w) => lists.every((l) => l.includes(w))))].sort();
}

export interface PolicyContext {
  workspace: string;
  /** The genesis this workspace is pinned to; null: none (no policy yet). */
  pin: string | null;
  /** The person (identity ID) a signing key is, as the records show; null if no one's (a server's key is no one's: 0099). */
  personOf(signingKey: string): string | null;
  /**
   * A signing key its person revoked (0072): the policy operations its revoker
   * had seen, of which those it signed still count, and nothing else it signs;
   * null where no revocation said (one from before: all it signed counts);
   * undefined, not revoked.
   */
  cutKey?: (signingKey: string) => string[] | null | undefined;
  /**
   * A signing key held by a server (0174): the policy operations each of its own marks had (`held` records), of
   * which an operation changing the workspace that it signed counts only if in the past of every one; [[]] where
   * only a vouch marks it (nothing it signs changes the workspace); undefined, not held. Under rules 14.
   */
  heldKey?: (signingKey: string) => string[][] | undefined;
  /** Work every operation's past out whole, never along the line (tests: the two must agree). */
  whole?: boolean;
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
  /** Clashes settled (0078): operations made at the same time of which one counted, the other not (or narrowed). */
  clashes?: Clash[];
  /** People out of the workspace, and the commits they had made that still count (their removals' cutoffs, gate.ts). */
  cutoffs?: Map<string, string[]>;
  /** Spaces (step 5): ID → who may read it, and who made it ('' where two made it at once: only admins change it). */
  spaces?: Map<string, { audience: string[]; by: string }>;
  /** The workspace's owner (0070); null where there is no policy. */
  owner?: string | null;
  /** Signing keys dropped here (0072): key → the commits they signed that still count (their cutoff, gate.ts). */
  dropped?: Map<string, string[]>;
  /** Operations allowed in their own past, whether or not they counted (in the one order). */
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

/** The policy the operations make, in this workspace (see the top of this file, and docs/policy.md). */
export function evaluate(entries: PolicyEntry[], ctx: PolicyContext): Policy {
  const byId = new Map<string, PolicyEntry>();
  for (const e of entries) if (!byId.has(e.id)) byId.set(e.id, e);
  const order = linearize(byId);
  const genesis = ctx.pin ? order.find((e) => e.id === ctx.pin && e.op.t === 'genesis') : undefined;
  if (!genesis) return new Policy({ groups: new Map([[WORKSPACE, new Map()]]), geneses: [], applied: [], heads: [], workspace: ctx.workspace });
  const first = apply(order, genesis, ctx);
  // The owner said the workspace is judged by later rules (0121): its whole history judged again by them, as far as
  // this build knows them (where it knows them no further, the policy says so: rulesUnknown).
  if (first.rulesVersion > 12) {
    const again = apply(order, genesis, ctx, Math.min(first.rulesVersion, KNOWN_RULES));
    return again.rulesVersion > 12 ? again : first;
  }
  return first;
}

/**
 * The policy in one order (0504, its spike): each operation judged by everything before it in `order` (Autobase's, the
 * same on every device), not by its own past; none made at the same time as another, so no restrictive wins (0078) and
 * nothing narrowed together: one not allowed where it falls is refused (a clash, `refused`, won by no one). What anyone
 * ever made an admin, the spaces made with a nonce and the rules' version are as far as the order has come, never what
 * comes after: so nothing later changes how one before it was judged, which is what settling needs. `order` must put
 * each operation after its parents (Autobase's does); one whose parents are not all before it is left out. `at`: who
 * is who for each operation, as the records before it in the order say (who.ts, policyInOrder); else `ctx` for all.
 */
export function evaluateInOrder(order: PolicyEntry[], ctx: PolicyContext, at?: (e: PolicyEntry) => PolicyContext): Policy {
  const genesis = ctx.pin ? order.find((e) => e.id === ctx.pin && e.op.t === 'genesis') : undefined;
  if (!genesis) return new Policy({ groups: new Map([[WORKSPACE, new Map()]]), geneses: [], applied: [], heads: [], workspace: ctx.workspace });
  // Each one's past, as apply() has it: what a revoked key's revoker, or a held key's marks, had seen is asked of it.
  const place = new Map<string, number>([[genesis.id, 0]]);
  const anc = new Map<string, Past>([[genesis.id, new Past(place, new Uint32Array(1))]]);
  const ops: PolicyEntry[] = [];
  const seen = new Set<string>();
  for (const e of order) {
    if (e.op.t === 'genesis' || seen.has(e.id) || !e.parents.length || !e.parents.every((p) => anc.has(p))) continue;
    seen.add(e.id);
    const at = ops.length + 1;
    const bits = new Uint32Array((at >>> 5) + 1);
    for (const p of e.parents) {
      const i = place.get(p)!;
      bits[i >>> 5]! |= 1 << (i & 31);
      const theirs = anc.get(p)!;
      for (let w = 0; w < theirs.bits.length; w++) bits[w]! |= theirs.bits[w]!;
    }
    place.set(e.id, at);
    anc.set(e.id, new Past(place, bits));
    ops.push(e);
  }
  if (ops.length > OPERATIONS_MOST) throw new PolicyTooLarge(ops.length);
  // For effect(): each one's past is everything before it in the order (permissions and audiences are never narrowed
  // together, as nothing is at the same time).
  const before = new Map<string, Past>();
  const all = new Uint32Array((ops.length + 1 >>> 5) + 1);
  all[0]! |= 1;
  for (const e of ops) {
    before.set(e.id, new Past(place, all.slice()));
    const i = place.get(e.id)!;
    all[i >>> 5]! |= 1 << (i & 31);
  }
  const everAdmins = new Set<string>(genesis.op.t === 'genesis' ? genesis.op.admins : []);
  const nonceSpaces = new Set<string>();
  const env: Env = { genesis, order: [genesis, ...ops], anc: before, by: new Map(), before: new Map(), work: { done: 0 }, removal: new Map(), ctx, grants: new Map(), rules: 12, everAdmins, nonceSpaces };
  const s = freshState(genesis);
  const judged: PolicyEntry[] = [];
  const counted = new Set<string>();
  const clashes: Clash[] = [];
  for (const e of ops) {
    const op = e.op;
    const c = (env.ctx = at?.(e) ?? ctx);
    const who = c.personOf(e.signer) ?? ((op.t === 'join' && op.role === 'server') || op.t === 'admit' || (op.t === 'drop' && op.key === e.signer) ? e.signer : null);
    if (!who) continue;
    const cut = c.cutKey?.(e.signer);
    if (cut && !cut.some((h) => h === e.id || anc.get(h)?.has(e.id))) continue;
    if (env.rules >= 14) {
      const held = CHANGES_WORKSPACE.has(op.t) ? c.heldKey?.(e.signer) : op.t === 'join' ? c.heldKey?.(op.granter) : undefined;
      if (held && !held.every((heads) => heads.some((h) => h === e.id || anc.get(h)?.has(e.id)))) continue;
    }
    judged.push(e);
    const refused = refusal(e, who, s, env);
    if (refused) {
      clashes.push({ lost: e.id, won: null, why: 'refused', refused });
      continue;
    }
    env.by.set(e.id, who);
    env.before.set(e.id, { owner: s.owner, ...(op.t === 'rule' ? { perm: s.perms.get(op.path) } : {}), ...(op.t === 'space' ? { space: s.spaces.has(op.id) } : {}) });
    counted.add(e.id);
    if (effect(e, who, s, env)) s.applied.push(e.id);
    // As far as the order has come (0121's whole history, which a maker's choice of parents could reach into, is no
    // longer needed: the order is no one's choice).
    if (op.t === 'grant' && op.group === WORKSPACE && op.role === 'admin') everAdmins.add(op.who);
    else if (op.t === 'owner') everAdmins.add(op.who);
    else if (op.t === 'join' && op.group === WORKSPACE && op.role === 'admin') everAdmins.add(who);
    else if (op.t === 'space' && op.nonce) nonceSpaces.add(op.id);
    env.rules = Math.min(s.rules, KNOWN_RULES);
  }
  clashes.push(...s.once);
  clashes.sort((a, b) => (a.lost < b.lost ? -1 : a.lost > b.lost ? 1 : 0));
  const parents = new Set(ops.flatMap((e) => e.parents));
  const heads = [genesis, ...ops].filter((e) => !parents.has(e.id)).map((e) => e.id).sort();
  const cutoffs = new Map<string, string[]>();
  const appliedSet = new Set(s.applied);
  for (const e of judged) {
    const op = e.op;
    if (op.t !== 'revoke' || op.group !== WORKSPACE || s.groups.get(WORKSPACE)!.has(op.who) || s.servers.has(op.who) || !appliedSet.has(e.id)) continue;
    cutoffs.set(op.who, [...new Set([...(cutoffs.get(op.who) ?? []), ...(op.cutoff ?? [])])].sort());
  }
  return new Policy({
    groups: s.groups, geneses: [genesis.id], applied: s.applied, heads, usedLinks: new Set(s.usedLinks.keys()), usedBy: new Map([...s.usedLinks].map(([l, u]) => [l, u.by])), perms: s.perms, clashes, cutoffs,
    spaces: s.spaces, owner: s.owner, dropped: s.dropped, judged: judged.map((e) => e.id), counted: new Set([genesis.id, ...counted]),
    unlinked: new Set([...s.unlinked].map((u) => u.split(' ')[0]!)), workspace: ctx.workspace, servers: s.servers,
    rulesVersion: s.rules, publications: s.publications,
  });
}

/** The operations in the one order evaluate() judges them in (0504: a workspace from before moves to its base in it). */
export const linearOrder = (entries: PolicyEntry[]): PolicyEntry[] => linearize(new Map(entries.map((e) => [e.id, e])));

/** Parents first, then by hash; operations whose parents are not all known wait (left out). */
function linearize(byId: Map<string, PolicyEntry>): PolicyEntry[] {
  // How many of each one's parents are not in the order yet, and which name each as a parent.
  const missing = new Map<PolicyEntry, number>();
  const children = new Map<string, PolicyEntry[]>();
  // The least ID on top: so the one order takes time growing with its length, not its square. IDs are each one's
  // own (byId), so which is least never depends on how the queue holds them.
  const ready = new TinyQueue<PolicyEntry>([], (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const e of byId.values()) {
    if ((e.op.t === 'genesis') !== (e.parents.length === 0)) continue;
    const parents = [...new Set(e.parents)];
    missing.set(e, parents.length);
    if (!parents.length) ready.push(e);
    for (const p of parents) {
      const list = children.get(p);
      if (list) list.push(e);
      else children.set(p, [e]);
    }
  }
  const out: PolicyEntry[] = [];
  // One at a time, the lowest of those ready first: an operation that becomes ready meanwhile is sorted with the rest.
  for (let next = ready.pop(); next; next = ready.pop()) {
    out.push(next);
    for (const c of children.get(next.id) ?? []) {
      const left = missing.get(c)! - 1;
      missing.set(c, left);
      if (left === 0) ready.push(c);
    }
  }
  return out;
}

/** What a policy is made of, as operations are applied to it. */
interface State {
  groups: Map<string, Map<string, Role>>;
  perms: Map<string, Perm>;
  spaces: Map<string, { audience: string[]; by: string }>;
  owner: string;
  /** Links for one person used: by which join, and whom it let in. */
  usedLinks: Map<string, { op: string; by: string }>;
  applied: string[];
  /** Signing keys dropped (0072), and their cutoffs. */
  dropped: Map<string, string[]>;
  /** Invite links unlinked, as `<link> <group>`. */
  unlinked: Set<string>;
  /** Whom a device in the workspace let in by a link, as `<link> <signing key>`. */
  admitted: Set<string>;
  /** Of those, the ones a person let in (0112): a server's admit counts only for a link for one person. */
  admittedByPerson: Set<string>;
  /** A path's permissions made at the same time, none after another, that count together (narrower): each with its operation. */
  permFront: Map<string, { id: string; perm: Perm }[]>;
  /** Likewise a space's audiences; and who made it, by which operation. */
  spaceFront: Map<string, { id: string; audience: string[] }[]>;
  spaceMade: Map<string, { by: string; op: string }>;
  /** Joins by a link for one person that another used at the same time. */
  once: Clash[];
  /** Servers' signing keys (0099); and every key that has been one. */
  servers: Set<string>;
  wasServer: Set<string>;
  /** The rules the owner said the workspace is judged by (0121): 12 until they say. */
  rules: number;
  /** Pages published (0268), and the IDs unpublished, gone for good. */
  publications: Map<string, Publication>;
  unpublished: Set<string>;
}

/** A state copied, so applying an operation to the copy leaves the original as it was. */
function cloneState(s: State): State {
  return {
    groups: new Map([...s.groups].map(([g, m]) => [g, new Map(m)])),
    perms: new Map(s.perms),
    spaces: new Map(s.spaces),
    owner: s.owner,
    usedLinks: new Map(s.usedLinks),
    applied: [...s.applied],
    dropped: new Map(s.dropped),
    unlinked: new Set(s.unlinked),
    admitted: new Set(s.admitted),
    admittedByPerson: new Set(s.admittedByPerson),
    permFront: new Map(s.permFront),
    spaceFront: new Map(s.spaceFront),
    spaceMade: new Map(s.spaceMade),
    once: [...s.once],
    servers: new Set(s.servers),
    wasServer: new Set(s.wasServer),
    rules: s.rules,
    publications: new Map(s.publications),
    unpublished: new Set(s.unpublished),
  };
}

/** A view of a state to judge by. */
const view = (s: State, workspace: string) => new Policy({ groups: s.groups, geneses: ['-'], applied: s.applied, heads: [], perms: s.perms, spaces: s.spaces, owner: s.owner, workspace, servers: s.servers });

function freshState(genesis: PolicyEntry): State {
  const groups = new Map<string, Map<string, Role>>([[WORKSPACE, new Map()]]);
  const admins = genesis.op.t === 'genesis' ? genesis.op.admins : [];
  for (const id of admins) groups.get(WORKSPACE)!.set(id, 'admin');
  // The genesis names its first admin, the owner (0070).
  return {
    groups, perms: new Map(), spaces: new Map(), owner: admins[0] ?? '', usedLinks: new Map(), applied: [genesis.id], dropped: new Map(),
    unlinked: new Set(), admitted: new Set(), admittedByPerson: new Set(), permFront: new Map(), spaceFront: new Map(), spaceMade: new Map(), once: [], servers: new Set(), wasServer: new Set(), rules: 12,
    publications: new Map(), unpublished: new Set(),
  };
}

/**
 * Which operations are in one's past: a bit for each, by its place in the order (0136). A set of
 * their names for each grew as the square of their number: gigabytes, for some thousands.
 */
class Past {
  constructor(private readonly place: Map<string, number>, readonly bits: Uint32Array) {}
  has(id: string): boolean {
    const i = this.place.get(id);
    return i !== undefined && ((this.bits[i >>> 5] ?? 0) & (1 << (i & 31))) !== 0;
  }
  /** Whether every place set in `these` is in it. */
  hasAll(these: Uint32Array): boolean {
    for (let w = 0; w < these.length; w++) if ((these[w]! & ~(this.bits[w] ?? 0)) !== 0) return false;
    return true;
  }
}

/**
 * What is asked later of the policy an operation was judged by (0136: the whole of it was kept
 * for each, the square of their number again): who the owner was, and, for a rule, what the path's
 * permission said, and for a space, whether there was one.
 */
interface Before { owner: string; perm?: Perm; space?: boolean }

/**
 * The most working out a workspace's operations may take (0136): every operation looked at, each
 * time the policy is put together from some of them. Operations each made after all before it (as
 * people make them) cost one look each; operations made side by side, as many as the cube of
 * their number, which someone in the workspace can make by design. Past this the working out
 * stops, saying so (PolicyTooLarge), where it would have held the program for minutes or ended it:
 * a count every device comes to alike, for the same operations, whatever its speed.
 */
export const WORK_MOST = 40_000_000;
/** The most operations a workspace's policy is worked out from (0136): far more than people make. */
export const OPERATIONS_MOST = 10_000;
/** How much working out the last policy took (tests, and whoever measures). */
export const worked = { last: 0 };

/** A workspace's permission history is more than is worked out (0136): OPERATIONS_MOST, WORK_MOST. */
export class PolicyTooLarge extends Error {
  constructor(readonly operations: number) {
    super(`This workspace's history of permissions is too large to work out (${operations} operations): someone in it made far more than people do. Changes to who is in it and what they may do are no longer taken on this device.`);
    this.name = 'PolicyTooLarge';
  }
}

/** What judging operations needs: their order, their pasts, who made each, the policy each was made under. */
interface Env {
  genesis: PolicyEntry;
  order: PolicyEntry[];
  anc: Map<string, Past>;
  by: Map<string, string>;
  /** What is asked of the policy as each operation's past made it (what it was judged by): see Before. */
  before: Map<string, Before>;
  /** How much working out has been done (see WORK_MOST). */
  work: { done: number };
  /** Removals (0078): whom each takes out of a group (or unmakes an admin of it), and where. */
  removal: Map<string, { person: string; group: string; kind: 'out' | 'demote' }>;
  ctx: PolicyContext;
  /** Grants in joins, checked once each: whether signed. */
  grants: Map<string, boolean>;
  /** The rules judged by (0121): 12, or the owner's `rules` once one counts (evaluate: a second pass). */
  rules: number;
  /** Everyone ever made an admin, or the owner, anywhere in the history (0121): only the owner overrides what they are. */
  everAdmins: Set<string>;
  /** Spaces made with a nonce (0121): their IDs their makers'. */
  nonceSpaces: Set<string>;
}

/** What allowed() needs of the environment. */
type Judging = Pick<Env, 'grants' | 'ctx' | 'rules' | 'everAdmins' | 'nonceSpaces'>;

/** Whether a join's grant is signed, checked once: as a link of its own key (0121), or one from before it (`/3`). */
function grantOf(e: PolicyEntry, env: Pick<Env, 'grants' | 'ctx'>): boolean {
  const had = env.grants.get(e.id);
  if (had !== undefined) return had;
  const op = e.op;
  if (op.t !== 'join') return false;
  const ctx = env.ctx;
  const signed = (m: Buffer) => crypto.verify(m, Buffer.from(op.grant, 'hex'), Buffer.from(op.granter, 'hex'));
  // A link of its own key (0121): its grant names the key, and the key signed this join's signing key; else nothing.
  const ok = op.linkKey
    ? signed(boundGrantMessage(ctx.workspace, ctx.pin, op.link, op.group, op.role, op.once, op.expires, op.issuer, op.linkKey, op.reads ?? ''))
      && crypto.verify(linkProofMessage(ctx.workspace, op.link, e.signer), Buffer.from(op.linkProof!, 'hex'), Buffer.from(op.linkKey, 'hex'))
    : signed(admittedGrantMessage(ctx.workspace, ctx.pin, op.link, op.group, op.role, op.once, op.expires, op.issuer));
  env.grants.set(e.id, ok);
  return ok;
}

/** Whether `by` may make operation `e`, with the policy as `s` (its past) has it. */
function allowed(e: PolicyEntry, by: string, s: State, env: Judging): boolean {
  return refusal(e, by, s, env) === null;
}

/**
 * Why `by` may not make operation `e`, with the policy as `s` (its past) has it; null where they may. Where several
 * reasons hold, the one most telling to whoever made it (a removal of someone already out says so, before whether
 * its maker could have made it).
 */
function refusal(e: PolicyEntry, by: string, s: State, env: Judging): Refusal | null {
  const now = view(s, env.ctx.workspace);
  const ws = s.groups.get(WORKSPACE)!;
  const op = e.op;
  // By the rules of 0121: what anyone ever made an admin, or the owner, is, only the owner undoes (or they themselves):
  // judged by who they ever were, not who they were in the operation's past, which its maker chooses (its parents).
  const guarded = (who: string | null) => env.rules >= 13 && !!who && env.everAdmins.has(who) && who !== by && !now.isOwner(by);
  /** Not an admin where it needed one: not one, or not in the workspace at all. */
  const notAdmin = (): Refusal => (now.role(by) ? 'notAdmin' : 'notIn');
  // Signed by a key dropped in its past: no one's word (0072).
  if (s.dropped.has(e.signer)) return 'droppedKey';
  switch (op.t) {
    case 'grant': {
      const nested = op.who.startsWith('group:');
      // A server is no person: in no group (0099).
      if (s.servers.has(op.who)) return 'aServer';
      if (nested && (op.group === WORKSPACE || op.role !== 'member' || op.who.slice(6) === op.group)) return 'other';
      // A new group is the workspace's admins' to make.
      const may = s.groups.has(op.group) ? now.isAdmin(by, op.group) : now.isAdmin(by);
      // Admins are the owner's to make and unmake; the owner is not made a member (0070).
      if (op.group === WORKSPACE && (op.role === 'admin' || ws.get(op.who) === 'admin') && !now.mayAssignAdmins(by)) return 'ownersOnly';
      if (op.group === WORKSPACE && op.who === s.owner && op.role !== 'admin') return 'theOwner';
      if (op.group === WORKSPACE && guarded(op.who)) return 'wasAdmin';
      if (!may) return notAdmin();
      // Into another group, only someone in the workspace.
      return op.group === WORKSPACE || nested || ws.has(op.who) ? null : 'notMember';
    }
    case 'revoke': {
      // A server (0099): taken out of the workspace by the owner, to be invited back if they choose.
      if (s.servers.has(op.who)) return op.group !== WORKSPACE ? 'aServer' : now.isOwner(by) ? null : 'ownersOnly';
      const may = now.isAdmin(by, op.group) || op.who === by;
      // The owner does not leave, nor is taken out (they give the role first); an admin is taken out by the owner, or leaves (0070).
      if (op.group === WORKSPACE && op.who === s.owner) return 'theOwner';
      if (op.group === WORKSPACE && ws.get(op.who) === 'admin' && op.who !== by && !now.mayAssignAdmins(by)) return 'ownersOnly';
      if (op.group === WORKSPACE && guarded(op.who)) return 'wasAdmin';
      if (!s.groups.get(op.group)?.has(op.who)) return 'alreadyOut';
      return may ? null : notAdmin();
    }
    case 'join': {
      // Not by a link unlinked in its past.
      if (s.unlinked.has(`${op.link} ${op.group}`)) return 'unlinked';
      if (!grantOf(e, env)) return 'badLink';
      // Only for whom a device in the workspace let in by the link, in its past.
      if (!s.admitted.has(`${op.link} ${e.signer}`)) return 'notLetIn';
      // By a link for anyone (0112), only where a person let them in: a server lets in by a link for one person alone,
      // as its admit would otherwise let anyone in by any such link's grant, which every join by it carries, expired or not.
      if (!op.once && op.role !== 'server' && !s.admittedByPerson.has(`${op.link} ${e.signer}`)) return 'notLetIn';
      const granter = env.ctx.personOf(op.granter);
      const used = op.once && s.usedLinks.has(op.link);
      // A server (0099): by the owner's link for one server, let in by a device in the workspace, signed by a key no
      // one's (made by the key itself: by), not one already.
      if (op.role === 'server') {
        if (op.group === WORKSPACE && op.once && by === e.signer && now.isOwner(granter) && !s.servers.has(e.signer) && !used && (op.reads ?? 'all') === 'all') return null;
        return used ? 'linkUsed' : now.isOwner(granter) ? 'other' : 'linkMaker';
      }
      // A link that makes admins of the workspace, only the owner's (0070).
      if (op.group === WORKSPACE && op.role === 'admin' && !now.mayAssignAdmins(granter)) return 'linkMaker';
      if (!granter || !now.isAdmin(granter, op.group)) return 'linkMaker';
      if (!s.groups.has(op.group)) return 'other';
      return used ? 'linkUsed' : null;
    }
    case 'owner':
      // The owner gives the role to someone in the workspace.
      if (by !== s.owner) return 'ownersOnly';
      if (op.who === by) return 'other';
      return ws.has(op.who) ? null : 'notMember';
    case 'drop': {
      // A server blocking its own key (0112: given a new one, kuraa-host server new-key), in every workspace at once.
      if (op.key === by && by === e.signer && (s.servers.has(by) || s.wasServer.has(by))) return s.dropped.has(op.key) ? 'alreadyDone' : null;
      // One's own computer; or an admin, a member's (the owner, anyone's: 0070).
      if (s.dropped.has(op.key)) return 'alreadyDone';
      if (!now.role(by)) return 'notIn';
      // A server's key, now or once (0099): the owner's to drop, taken out or not.
      if (s.servers.has(op.key) || s.wasServer.has(op.key)) return now.isOwner(by) ? null : 'ownersOnly';
      const whose = env.ctx.personOf(op.key);
      if (whose === by) return null;
      if (guarded(whose)) return 'wasAdmin';
      const ofAdmin = !!whose && (ws.get(whose) === 'admin' || whose === s.owner);
      if (!now.isAdmin(by)) return 'notAdmin';
      return !ofAdmin || now.mayAssignAdmins(by) ? null : 'ownersOnly';
    }
    case 'unlink':
      return now.isAdmin(by, op.group) ? null : notAdmin();
    case 'admit':
      // Anyone in the workspace lets someone in by a link, as a device of theirs checks it; or a server (0099), always
      // there to: the link's grant, an admin's, is what lets them in, the admit only that the link held when it did.
      return now.role(by) || s.servers.has(by) ? null : 'notIn';
    case 'rule':
    case 'perm':
      return now.isAdmin(by) ? null : notAdmin();
    case 'space': {
      // Made by anyone in the workspace who is in it themselves; changed by whoever made it, or the owner (0110: before,
      // or any admin, who could so read any space by adding themselves).
      const had = s.spaces.get(op.id);
      if (!now.role(by)) return 'notIn';
      const holdsMaker = op.audience.some((w) => w === by || (w === 'admins' && now.isAdmin(by)) || (w.startsWith('group:') && now.role(by, w.slice(6)) !== null));
      if (had) return had.by === by || now.isOwner(by) ? null : 'notTheirs';
      // Made with a nonce (0121): its ID must be its maker's. A space some made so, no one makes again without one.
      if (op.nonce) return holdsMaker && op.id === spaceIdFor(env.ctx.workspace, by, op.nonce) ? null : 'other';
      return holdsMaker && !env.nonceSpaces.has(op.id) ? null : 'other';
    }
    case 'rules':
      // The owner's to say (0121).
      return now.isOwner(by) ? null : 'ownersOnly';
    case 'publish':
    case 'unpublish': {
      // Under the rules that know it (0268); whoever may say who reads the file, as its past has it.
      if (env.rules < PUBLISHING_RULES) return 'other';
      if (!now.role(by)) return 'notIn';
      const had = s.publications.get(op.id);
      const may = (space: string | null) => (space ? now.mayChangeSpace(by, space) : now.isAdmin(by));
      if (op.t === 'unpublish') return !had ? 'alreadyDone' : may(had.space) ? null : 'notTheirs';
      // An update names the same file, in the same space; an ID unpublished is not published again.
      if (s.unpublished.has(op.id)) return 'alreadyDone';
      if (had && (had.path !== op.path || had.space !== (op.space ?? null))) return 'other';
      return may(op.space ?? null) ? null : 'notTheirs';
    }
    case 'genesis':
      return 'other';
  }
}

const sameList = (a: string[] | undefined, b: string[] | undefined) => (a ?? null)?.join() === (b ?? null)?.join();

/** A path's permission from those counting together (narrower): who may change it and who reads it, each narrowed; a folder's space, of the one whose readers it is. */
function combinePerms(front: { id: string; perm: Perm }[]): Perm | null {
  if (front.length === 1) {
    const p = front[0]!.perm;
    return p.write || p.read ? p : null;
  }
  const write = narrower(front.map((f) => f.perm.write));
  const read = narrower(front.map((f) => f.perm.read));
  const whose = read ? [...front].sort((a, b) => (a.id < b.id ? -1 : 1)).find((f) => sameList(f.perm.read, read)) : undefined;
  const space = whose?.perm.space;
  if (!write && !read) return null;
  return { ...(write ? { write } : {}), ...(read ? { read } : {}), ...(read && space ? { space } : {}) };
}

/** Apply an operation that counts to a policy, at its place in the one order; whether it changed anything it could. */
function effect(e: PolicyEntry, by: string, s: State, env: Env): boolean {
  const op = e.op;
  const group = (name: string) => {
    let g = s.groups.get(name);
    if (!g) s.groups.set(name, (g = new Map()));
    return g;
  };
  const ws = group(WORKSPACE);
  const past = env.anc.get(e.id)!;
  switch (op.t) {
    case 'grant':
      // Into another group, only someone (still) in the workspace; never a server (0099: one made at the same time).
      if (op.group !== WORKSPACE && !op.who.startsWith('group:') && !ws.has(op.who)) return false;
      if (s.servers.has(op.who)) return false;
      group(op.group).set(op.who, op.role);
      return true;
    case 'revoke':
      // A server taken out (0099): no longer one of the servers; a join by a new link puts it back.
      if (op.group === WORKSPACE && s.servers.has(op.who)) {
        s.servers.delete(op.who);
        return true;
      }
      if (!s.groups.get(op.group)?.has(op.who)) return false;
      s.groups.get(op.group)!.delete(op.who);
      // Out of the workspace: out of every group.
      if (op.group === WORKSPACE) for (const g of s.groups.values()) g.delete(op.who);
      return true;
    case 'join': {
      // A link for one person puts one in: the first, in the order every device puts them in (one made at the same time, not).
      const used = op.once ? s.usedLinks.get(op.link) : undefined;
      if (used) {
        s.once.push({ lost: e.id, won: used.op, why: 'once' });
        return false;
      }
      if (op.once) s.usedLinks.set(op.link, { op: e.id, by });
      // A server (0099): one of the servers, in no group; not a key dropped before.
      if (op.role === 'server') {
        if (s.dropped.has(by)) return false;
        s.servers.add(by);
        s.wasServer.add(by);
        // Named in a group by a grant made at the same time as this join: in none, as a server.
        for (const g of s.groups.values()) g.delete(by);
        return true;
      }
      if (op.group !== WORKSPACE && !ws.has(by)) ws.set(by, 'member');
      // Never less than they are already.
      if (group(op.group).get(by) !== 'admin') group(op.group).set(by, op.role);
      return true;
    }
    case 'owner':
      s.owner = op.who;
      ws.set(op.who, 'admin');
      return true;
    case 'rule':
    case 'perm': {
      // As a rule: its writers, and what the path's permission said of reading in its own past.
      const had = op.t === 'rule' ? env.before.get(e.id)?.perm : undefined;
      const perm: Perm = op.t === 'perm'
        ? { ...(op.write ? { write: op.write } : {}), ...(op.read ? { read: op.read } : {}), ...(op.space ? { space: op.space } : {}) }
        : { ...(op.by.length ? { write: op.by } : {}), ...(had?.read ? { read: had.read } : {}), ...(had?.space ? { space: had.space } : {}) };
      // What it comes after, it says instead of; what was made at the same time counts with it, narrowed (0078).
      const front = [...(s.permFront.get(op.path) ?? []).filter((f) => !past.has(f.id)), { id: e.id, perm }];
      s.permFront.set(op.path, front);
      const now = combinePerms(front);
      if (now) s.perms.set(op.path, now);
      else s.perms.delete(op.path);
      return true;
    }
    case 'space': {
      const made = s.spaceMade.get(op.id);
      // Made by two at once (only by someone's design, IDs being random): by no one, its audience the owner's to change (0110).
      if (!made) s.spaceMade.set(op.id, { by, op: e.id });
      else if (made.by !== by && !past.has(made.op) && !env.before.get(e.id)?.space) s.spaceMade.set(op.id, { by: '', op: made.op });
      const front = [...(s.spaceFront.get(op.id) ?? []).filter((f) => !past.has(f.id)), { id: e.id, audience: op.audience }];
      s.spaceFront.set(op.id, front);
      // Readers said at the same time count together: those all name (0078). Where they name none in common, no one but
      // the owner (and servers) reads it (0112), not the admins: else anyone could make a space again at the same time as
      // its maker, naming only themselves, and so give it to the admins (an admin, to themselves).
      s.spaces.set(op.id, { audience: together(front.map((f) => f.audience)), by: s.spaceMade.get(op.id)!.by });
      return true;
    }
    case 'drop':
      s.dropped.set(op.key, op.cutoff ?? []);
      s.servers.delete(op.key);
      return true;
    case 'unlink':
      s.unlinked.add(`${op.link} ${op.group}`);
      return true;
    case 'admit':
      s.admitted.add(`${op.link} ${op.key}`);
      if (!s.servers.has(by)) s.admittedByPerson.add(`${op.link} ${op.key}`);
      return true;
    case 'rules':
      s.rules = Math.max(s.rules, op.v);
      return true;
    case 'publish': {
      // Unpublished at the same time, or another file under the same ID at the same time: what was there stays (0268).
      const had = s.publications.get(op.id);
      if (s.unpublished.has(op.id) || (had && (had.path !== op.path || had.space !== (op.space ?? null)))) return false;
      s.publications.set(op.id, { id: op.id, path: op.path, space: op.space ?? null, version: op.version, kind: op.kind, by, op: e.id });
      return true;
    }
    case 'unpublish':
      s.unpublished.add(op.id);
      s.publications.delete(op.id);
      return true;
    case 'genesis':
      return false;
  }
}

/** The group an operation acts in, for a removal's cutoff: what it changes there. */
const groupOf = (e: PolicyEntry): string | null => {
  const op = e.op;
  return op.t === 'grant' || op.t === 'join' || op.t === 'revoke' ? op.group : null;
};

/**
 * What an operation says of someone's place in a group: taken out, a member,
 * an admin, or in (as they are, or more: a join). Two made at the same time
 * that say different things of the same place clash: the one giving less counts.
 */
type Place = 'out' | 'member' | 'admin' | 'in';
interface Claim { group: string; who: string; place: Place }

function claimsOf(e: PolicyEntry, by: string): Claim[] {
  const op = e.op;
  switch (op.t) {
    case 'grant': return [{ group: op.group, who: op.who, place: op.role }];
    case 'revoke': return [{ group: op.group, who: op.who, place: 'out' }];
    case 'owner': return [{ group: WORKSPACE, who: op.who, place: 'admin' }];
    // A server's says nothing of a place in a group (0099).
    case 'join': return op.role === 'server' ? [] : op.group === WORKSPACE
      ? [{ group: WORKSPACE, who: by, place: op.role }]
      : [{ group: op.group, who: by, place: op.role }, { group: WORKSPACE, who: by, place: 'in' }];
    default: return [];
  }
}

const differ = (a: Place, b: Place) => a !== b && !((a === 'in' && b !== 'out') || (b === 'in' && a !== 'out'));
/** Less first: of two at once that say different things of one place, the one that gives less counts. */
const PLACE_ORDER: Record<Place, number> = { out: 0, member: 1, in: 2, admin: 3 };

/**
 * Which of the operations, each allowed in its own past, count together (0078).
 * Two made at the same time (neither in the other's past) beat one another:
 * - a removal (taking someone out of a group, unmaking an admin of it, or
 *   their leaving it) beats what the one it takes out does there at the same
 *   time (in the workspace: anything), but their leaving; a drop of a key,
 *   what that key signs;
 * - of two that say different things of one person's place in one group (out,
 *   member, admin), the one that gives less;
 * - an unlink, a join by its link;
 * - of two handovers of the owner's role, the one with the lower ID.
 * One that nothing counting beats counts; one that something counting beats
 * does not. Removals that beat one another in a ring (two group admins taking
 * each other out at once) all count: everyone in it is out.
 */
function settle(live: PolicyEntry[], env: Env): { counted: Set<string>; lost: Map<string, { won: string; why: ClashWhy }> } {
  const concurrent = (a: string, b: string) => a !== b && !env.anc.get(a)!.has(b) && !env.anc.get(b)!.has(a);
  const beaters = new Map<string, { from: string; why: ClashWhy }[]>();
  const beats = new Map<string, Set<string>>();
  const edge = (from: string, to: string, why: ClashWhy) => {
    if (!concurrent(from, to)) return;
    let list = beaters.get(to);
    if (!list) beaters.set(to, (list = []));
    if (list.some((x) => x.from === from)) return;
    list.push({ from, why });
    let out = beats.get(from);
    if (!out) beats.set(from, (out = new Set()));
    out.add(to);
  };
  // By the rules of 0121: one overrides what anyone ever made an admin (or the owner) is, or an admin's or a server's
  // join, only as the owner in its own past, or as that very person; else the one at the same time does not beat it.
  // At the same time is the maker's to say (it chooses its parents), so who may override is who they were then.
  const mayOverride = (a: PolicyEntry, subject: string | null, adminLevel: boolean): boolean => {
    if (env.rules < 13) return true;
    const maker = env.by.get(a.id);
    if (subject && subject === maker) return true;
    if (!adminLevel && !(subject && env.everAdmins.has(subject))) return true;
    return !!maker && env.before.get(a.id)?.owner === maker;
  };
  const byMaker = new Map<string, PolicyEntry[]>();
  const bySigner = new Map<string, PolicyEntry[]>();
  const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => {
    const list = m.get(k);
    if (list) list.push(v);
    else m.set(k, [v]);
  };
  for (const e of live) {
    push(byMaker, env.by.get(e.id)!, e);
    push(bySigner, e.signer, e);
  }
  // Removals first: what the one taken out did there at the same time (a drop: what its key signed).
  for (const r of live) {
    if (r.op.t === 'drop') {
      if (!mayOverride(r, env.ctx.personOf(r.op.key), false)) continue;
      for (const e of bySigner.get(r.op.key) ?? []) if (e !== r) edge(r.id, e.id, 'dropped');
      continue;
    }
    const m = env.removal.get(r.id);
    if (!m || !mayOverride(r, m.person, false)) continue;
    for (const e of byMaker.get(m.person) ?? []) {
      if (e === r) continue;
      // Their leaving a group stands.
      if (e.op.t === 'revoke' && e.op.who === m.person) continue;
      if (m.group === WORKSPACE || groupOf(e) === m.group) edge(r.id, e.id, m.kind === 'out' ? 'removed' : 'demoted');
    }
  }
  // Then places: of two at once saying different things of one person in one group, the one giving less.
  const places = new Map<string, { e: PolicyEntry; place: Place; who: string; group: string }[]>();
  for (const e of live) for (const c of claimsOf(e, env.by.get(e.id)!)) {
    push(places, `${c.group}\0${c.who}`, { e, place: c.place, who: c.who, group: c.group });
  }
  for (const list of places.values()) for (const a of list) for (const b of list) {
    if (!differ(a.place, b.place) || PLACE_ORDER[a.place] >= PLACE_ORDER[b.place]) continue;
    // What makes someone an admin of the workspace, or its owner, or anything said of one ever an admin: the owner's.
    const adminLevel = b.group === WORKSPACE && (b.place === 'admin' || b.e.op.t === 'owner');
    if (mayOverride(a.e, b.group === WORKSPACE ? b.who : null, adminLevel)) edge(a.e.id, b.e.id, 'less');
  }
  // An unlink, a join by its link; of two handovers, the lower ID.
  const unlinks = live.filter((u) => u.op.t === 'unlink');
  for (const j of live) {
    const op = j.op;
    // A join that makes an admin, or a server, the owner's alone to undo so (0121).
    const adminLevel = op.t === 'join' && (op.role === 'server' || (op.group === WORKSPACE && op.role === 'admin'));
    if (op.t === 'join') for (const u of unlinks) if (u.op.t === 'unlink' && u.op.link === op.link && u.op.group === op.group && mayOverride(u, null, adminLevel)) edge(u.id, j.id, 'unlinked');
  }
  const owners = live.filter((o) => o.op.t === 'owner');
  for (const a of owners) for (const b of owners) if (a.id < b.id) edge(a.id, b.id, 'owner');

  const counted = new Set<string>();
  const out = new Set<string>();
  const undecided = new Set(live.map((e) => e.id));
  const ground = () => {
    for (let changed = true; changed;) {
      changed = false;
      for (const id of undecided) {
        const bs = beaters.get(id) ?? [];
        if (bs.some((b) => counted.has(b.from))) out.add(id);
        else if (bs.every((b) => out.has(b.from))) counted.add(id);
        else continue;
        undecided.delete(id);
        changed = true;
      }
    }
  };
  ground();
  // What is left beats one another in rings (removals of each other): the rings nothing outside them beats all count.
  while (undecided.size) {
    for (const ring of rings(undecided, beats)) {
      const inside = new Set(ring);
      if (ring.every((id) => (beaters.get(id) ?? []).every((b) => inside.has(b.from) || out.has(b.from)))) for (const id of ring) {
        counted.add(id);
        undecided.delete(id);
      }
    }
    ground();
  }
  // Each that did not count, with the one it lost to (the lowest ID of those counting that beat it).
  const lost = new Map<string, { won: string; why: ClashWhy }>();
  for (const id of out) {
    const winner = (beaters.get(id) ?? []).filter((b) => counted.has(b.from)).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))[0]!;
    lost.set(id, { won: winner.from, why: winner.why });
  }
  return { counted, lost };
}

/** The strongly connected parts (Tarjan's) of the graph of what beats what, among `nodes`: rings, and single ones. */
function rings(nodes: Set<string>, beats: Map<string, Set<string>>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const on = new Set<string>();
  const out: string[][] = [];
  let next = 0;
  const visit = (v: string) => {
    index.set(v, next);
    low.set(v, next++);
    stack.push(v);
    on.add(v);
    for (const w of beats.get(v) ?? []) {
      if (!nodes.has(w)) continue;
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const ring: string[] = [];
      for (let w = ''; w !== v;) {
        w = stack.pop()!;
        on.delete(w);
        ring.push(w);
      }
      out.push(ring.sort());
    }
  };
  for (const v of [...nodes].sort()) if (!index.has(v)) visit(v);
  return out;
}

/** The policy the operations that count make, applied in the one order. */
function build(counting: Set<string>, env: Env): State {
  env.work.done += env.order.length;
  if (env.work.done > WORK_MOST) throw new PolicyTooLarge(env.order.length);
  const s = freshState(env.genesis);
  for (const e of env.order) {
    if (!counting.has(e.id)) continue;
    if (effect(e, env.by.get(e.id)!, s, env)) s.applied.push(e.id);
  }
  return s;
}

interface Folded { state: State; counted: Set<string>; clashes: Clash[] }

/**
 * Apply operations, each allowed in its own past, together (0078): which count
 * (settle), then what counts must be allowed by what counts of its past: an
 * operation whose maker's say came from one that does not count does not count
 * either, and the rest are settled again without it.
 */
function fold(ops: PolicyEntry[], env: Env): Folded {
  const unfounded = new Set<string>();
  for (;;) {
    const live = ops.filter((e) => !unfounded.has(e.id));
    const { counted, lost } = settle(live, env);
    let again = false;
    for (const e of live) {
      if (!counted.has(e.id)) continue;
      const past = env.anc.get(e.id)!;
      const then = build(new Set([...counted].filter((x) => past.has(x))), env);
      if (!allowed(e, env.by.get(e.id)!, then, env)) {
        unfounded.add(e.id);
        again = true;
      }
    }
    if (again) continue;
    const state = build(counted, env);
    const clashes: Clash[] = [...lost].map(([id, l]) => ({ lost: id, won: l.won, why: l.why }));
    for (const id of unfounded) clashes.push({ lost: id, won: null, why: 'unfounded' });
    clashes.push(...state.once);
    // Rules, permissions and audiences made at the same time: those narrowed (0078).
    const narrowed = (front: { id: string; same: boolean }[]) => {
      if (front.length < 2) return;
      const whole = front.filter((f) => f.same).map((f) => f.id).sort();
      for (const f of front) if (!f.same) clashes.push({ lost: f.id, won: whole[0] ?? null, why: 'narrower' });
    };
    for (const [path, front] of state.permFront) {
      const now = state.perms.get(path);
      narrowed(front.map((f) => ({ id: f.id, same: sameList(f.perm.write, now?.write) && sameList(f.perm.read, now?.read) })));
    }
    for (const [id, front] of state.spaceFront) narrowed(front.map((f) => ({ id: f.id, same: sameList(f.audience, state.spaces.get(id)?.audience) })));
    clashes.sort((a, b) => (a.lost < b.lost ? -1 : a.lost > b.lost ? 1 : 0));
    return { state, counted, clashes };
  }
}

function apply(order: PolicyEntry[], genesis: PolicyEntry, ctx: PolicyContext, rules = 12): Policy {
  // Operations that descend from the genesis; each one's past (all it descends from).
  const rooted = new Set([genesis.id]);
  // Each one's place in the order (the genesis first), and its past as bits by place: its parents', and its parents.
  const place = new Map<string, number>([[genesis.id, 0]]);
  const anc = new Map<string, Past>([[genesis.id, new Past(place, new Uint32Array(1))]]);
  const ops: PolicyEntry[] = [];
  for (const e of order) {
    if (e.op.t === 'genesis' || !e.parents.some((p) => rooted.has(p))) continue;
    rooted.add(e.id);
    const at = ops.length + 1;
    const bits = new Uint32Array((at >>> 5) + 1);
    for (const p of e.parents) {
      // A parent not of this history (its own parents never came, or another genesis's) is in no one's past here.
      const theirs = anc.get(p);
      const i = place.get(p);
      if (!theirs || i === undefined) continue;
      bits[i >>> 5]! |= 1 << (i & 31);
      for (let w = 0; w < theirs.bits.length; w++) bits[w]! |= theirs.bits[w]!;
    }
    place.set(e.id, at);
    anc.set(e.id, new Past(place, bits));
    ops.push(e);
  }
  if (ops.length > OPERATIONS_MOST) throw new PolicyTooLarge(ops.length);
  // Everyone ever made an admin, or the owner, anywhere in it; spaces made with a nonce (0121).
  const everAdmins = new Set<string>(genesis.op.t === 'genesis' ? genesis.op.admins : []);
  const nonceSpaces = new Set<string>();
  for (const e of ops) {
    const op = e.op;
    if (op.t === 'grant' && op.group === WORKSPACE && op.role === 'admin') everAdmins.add(op.who);
    else if (op.t === 'owner') everAdmins.add(op.who);
    else if (op.t === 'join' && op.group === WORKSPACE && op.role === 'admin') {
      const p = ctx.personOf(e.signer);
      if (p) everAdmins.add(p);
    } else if (op.t === 'space' && op.nonce) nonceSpaces.add(op.id);
  }
  const env: Env = { genesis, order: [genesis, ...ops], anc, by: new Map(), before: new Map(), work: { done: 0 }, removal: new Map(), ctx, grants: new Map(), rules, everAdmins, nonceSpaces };
  // Each operation, judged by the policy its own past makes (the same wherever it is judged); operations with the same past, by one fold.
  const ok: PolicyEntry[] = [];
  const folds = new Map<string, Folded>();
  // While every operation taken comes after all taken before it (a history with nothing made at the same time, as
  // most are), the policy so far is the last one's with it applied: kept, rather than worked out again from the
  // start for each (0099: that made the cost grow as the cube of the history's length). Null once two are at once.
  let line: State | null = ctx.whole ? null : freshState(genesis);
  // Where the line last began: the operations worked out whole then (which counted, the clashes), and those applied
  // along it since. A line begun after operations at once starts from what settling them made.
  let lineFrom: Folded = { state: freshState(genesis), counted: new Set(), clashes: [] };
  let lineIds: string[] = [];
  // Whether the line's policy is this loop's own to change (0136): one that settling made is kept as it is (it is
  // where the line began, and is asked for again by the same past), so the first applied to it is applied to a copy.
  let own = true;
  // Those taken so far, as bits by place: whether an operation comes after them all is asked of each (0136: by
  // looking each of them up in its past, the square of their number).
  const taken = new Uint32Array((ops.length >>> 5) + 1);
  for (const e of ops) {
    // A key that is no one's: its word counts for nothing, but a server's own join, made by the key itself, and a
    // server's word that it let someone in by a link (0099: allowed() asks that it is one).
    // Of a key no one's, only a server's own join, its admits, and (0112) its drop of its own key count, as its own.
    const who = ctx.personOf(e.signer) ?? ((e.op.t === 'join' && e.op.role === 'server') || e.op.t === 'admit' || (e.op.t === 'drop' && e.op.key === e.signer) ? e.signer : null);
    if (!who) continue;
    // A key its person revoked: only what its revoker had seen of what it signed (0072).
    const cut = ctx.cutKey?.(e.signer);
    if (cut && !cut.some((h) => h === e.id || anc.get(h)?.has(e.id))) continue;
    // Under rules 14 (0174): a change to the workspace signed by a key a server holds, or a join by a link one granted,
    // only where every mark of that key's own had it in its past (none: nothing). Old parents do not get round it: an
    // operation made after a mark is in no mark's past, whatever its parents.
    if (rules >= 14) {
      const held = CHANGES_WORKSPACE.has(e.op.t) ? ctx.heldKey?.(e.signer) : e.op.t === 'join' ? ctx.heldKey?.(e.op.granter) : undefined;
      if (held && !held.every((heads) => heads.some((h) => h === e.id || anc.get(h)?.has(e.id)))) continue;
    }
    const past = anc.get(e.id)!;
    const after = past.hasAll(taken);
    let before: State | undefined;
    if (after && line) before = line;
    else {
      const mine = after ? ok : ok.filter((x) => past.has(x.id));
      const key = mine.map((x) => x.id).join();
      let folded = folds.get(key);
      if (!folded) folds.set(key, (folded = fold(mine, env)));
      before = folded.state;
      // After all taken so far, worked out whole: the line begins again from here.
      if (after && !ctx.whole) {
        line = before;
        lineFrom = folded;
        lineIds = [];
        own = false;
      }
    }
    if (!allowed(e, who, before, env)) continue;
    env.by.set(e.id, who);
    const op = e.op;
    env.before.set(e.id, { owner: before.owner, ...(op.t === 'rule' ? { perm: before.perms.get(op.path) } : {}), ...(op.t === 'space' ? { space: before.spaces.has(op.id) } : {}) });
    if (op.t === 'revoke') env.removal.set(e.id, { person: op.who, group: op.group, kind: 'out' });
    else if (op.t === 'grant' && op.role === 'member' && before.groups.get(op.group)?.get(op.who) === 'admin') env.removal.set(e.id, { person: op.who, group: op.group, kind: 'demote' });
    ok.push(e);
    const at = place.get(e.id)!;
    taken[at >>> 5]! |= 1 << (at & 31);
    // On the line: the next one's past is this one's, with it applied (as build applies it). Else, off it.
    if (after && line && !ctx.whole) {
      const next: State = own ? line : cloneState(line);
      own = true;
      if (effect(e, who, next, env)) next.applied.push(e.id);
      line = next;
      lineIds.push(e.id);
    } else line = null;
  }
  // Still on the line: what settling made where it began, and each since applied in turn (each after all before it,
  // none at once with another, each allowed by its own past), so the line is the policy.
  const { state, counted, clashes } = line
    ? {
      state: line,
      counted: new Set([...lineFrom.counted, ...lineIds]),
      clashes: [...lineFrom.clashes, ...line.once.slice(lineFrom.state.once.length)].sort((a, b) => (a.lost < b.lost ? -1 : a.lost > b.lost ? 1 : 0)),
    }
    : fold(ok, env);
  worked.last = env.work.done;
  const parents = new Set(order.flatMap((e) => e.parents));
  const heads = order.filter((e) => rooted.has(e.id) && !parents.has(e.id)).map((e) => e.id).sort();
  // Who is out of the workspace, and the content they had seen when taken out (their cutoff: gate.ts).
  const cutoffs = new Map<string, string[]>();
  const appliedSet = new Set(state.applied);
  for (const e of ok) {
    const op = e.op;
    if (op.t !== 'revoke' || op.group !== WORKSPACE || state.groups.get(WORKSPACE)!.has(op.who) || state.servers.has(op.who) || !appliedSet.has(e.id)) continue;
    cutoffs.set(op.who, [...new Set([...(cutoffs.get(op.who) ?? []), ...(op.cutoff ?? [])])].sort());
  }
  return new Policy({
    groups: state.groups, geneses: [genesis.id], applied: state.applied, heads, usedLinks: new Set(state.usedLinks.keys()), usedBy: new Map([...state.usedLinks].map(([l, u]) => [l, u.by])), perms: state.perms, clashes, cutoffs,
    spaces: state.spaces, owner: state.owner, dropped: state.dropped, judged: ok.map((e) => e.id), counted: new Set([genesis.id, ...counted]),
    unlinked: new Set([...state.unlinked].map((u) => u.split(' ')[0]!)), workspace: ctx.workspace, servers: state.servers,
    rulesVersion: state.rules, publications: state.publications,
  });
}
