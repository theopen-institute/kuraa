// A policy operation (0066; what each kind says and who may make it: the top of policy.ts): its kinds, what its maker's
// signing key signs and its hash, what an invite link's grant and its own key sign (0071, 0121), and its shape as it
// travels (0163). How the operations are judged is judging.ts's; the policy they make, policy.ts's.
import { hashing } from '../base/crypto.js';
import crypto from 'hypercore-crypto';
import * as z from 'zod';
import type { KeyPair } from '../base/keys.js';
import { commit, hexKey, parsed, signature, sortedUnique } from './shapes.js';
import { identityKey } from './keyKinds.js';
import { handoverText, signedList, signedText } from '@kuraa-writer/kernel/signed';
import { WORKSPACE, type Perm, type Publication, type Role } from './policy.js';
import { signHex } from '../signer.js';

const sha256 = (s: string) => hashing('sha256').update(s).digest('hex');

/** What an invite link may make its holder (0099): a person in a group, as admin or member; or a server. */
export type JoinRole = Role | 'server';

/**
 * The workspace's secret made anew as someone is taken out (0916), carried by the removal itself: 32 random bytes the
 * remover drew, sealed `xwing-2` for `kuraa-workspace-secret` (0802) to the X-Wing key each remaining device's identity
 * named (0755), each lockbox named by its key's hash (spaceKeys.ts, lockboxFor), sorted by it; and the secret's hash
 * (invite.ts, secretHashOf), by which a device sealed nothing takes it handed over, and a device joining checks what its
 * welcome hands it. Which secret counts is which removal counts (workspaceSecret.ts, currentSecret).
 */
export interface SealedSecret {
  hash: string;
  to: [string, string][];
}

export type PolicyOp =
  /**
   * The first operation (0066), and what the policy is judged from (0915): the workspace's policy as its founder signs
   * it, its owner the state's, from which every device judges what follows by one set of rules (0712). A device pins
   * it (`genesis` in workspace.json, 1066), and every invite link names it: nothing else counts.
   */
  /** `secret` (1020): where it goes on from another (`state.after`), the workspace's secret as it is, sealed to every device in. */
  | { t: 'genesis'; state: GenesisState; secret?: SealedSecret; handed?: HandedWord }
  /**
   * `cutoff`, `inSpaces` (1055), here, on a `perm` and on a `revoke` of a group: the commits its maker's device held,
   * the spaces' apart, as a removal's are. Where its maker is an admin of the workspace, what is in their history
   * stands as that device had it, on every device: a change the rules now refuse, taken before them, is not undone.
   */
  | { t: 'grant'; group: string; who: string; role: Role; cutoff?: string[]; inSpaces?: string[] }
  /**
   * `secret` (0916): the workspace's secret made anew, where the revoke takes someone out of the workspace. `open`
   * (0959): the spaces its cutoff leaves to their readers to say, those the person reads of which the remover held nothing.
   * `inSpaces` (1000 A1, since protocol 34): the tips of the spaces the remover held, together, which is whose not said;
   * `cutoff` is then of the workspace's own branches alone. Without it, as made before, `cutoff` is both in one list.
   */
  | { t: 'revoke'; group: string; who: string; cutoff?: string[]; inSpaces?: string[]; secret?: SealedSecret; open?: string[] }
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
      /**
       * The word of the device that let its maker in (1054): its signing key, when by its clock, and that key's
       * signature that it let the holder of the join's signing key in by the link then (letInMessage), having checked
       * the link. The join counts where whoever signs with `by` could have made the link, as the join falls (0711),
       * and uses the word up: made again, it needs one anew. Without it, as made before 1054, by an `admit` operation
       * before it.
       */
      letIn?: LetIn;
    }
  /** `nonce` (0121): the space's ID is its maker's (spaceIdFor), so no one else makes it again. */
  | { t: 'space'; id: string; audience: string[]; nonce?: string }
  | { t: 'perm'; path: string; write?: string[]; read?: string[]; space?: string; cutoff?: string[]; inSpaces?: string[] }
  /**
   * The owner's role handed on to `who` (0070). Since 0979 the giver's identity's own act: `n`, which handover of the
   * workspace's it is (1 the first), and `given`, their identity's signature (by `personKey`, its key) of handoverText,
   * over the workspace, its genesis, `who` (or, with `link`, the link for one person whose join names `who`), `n` and the
   * operation's signing key. Without them, as made before 0979, by a device's key alone (judging.ts reads those as
   * before, until 0.37).
   */
  | { t: 'owner'; who: string; n?: number; link?: string; personKey?: string; given?: string }
  /** `cutoff`, `inSpaces`, `secret`, `open`: as a revoke's. */
  | { t: 'drop'; key: string; cutoff?: string[]; inSpaces?: string[]; secret?: SealedSecret; open?: string[] }
  /**
   * A space's cutoff, said by one of its readers (0959) for a removal (`of`, a `revoke` or `drop`) that left it open: the
   * tips of the space as the reader's device held them as it took the removal in. Several count together.
   */
  | { t: 'cutoff'; of: string; space: string; heads: string[] }
  | { t: 'unlink'; link: string; group: string }
  // TRANSITION(1054, until 0.41): the word that let someone in as an operation of its own, read for the joins made before; never made.
  | { t: 'admit'; link: string; key: string }
  /**
   * A page published (0268): `path` in the clear for the workspace's own files, by its hash (hashedPath) for a file in
   * a space, which `space` names; `version`, the commit of the file's history it shows.
   */
  | { t: 'publish'; id: string; path: string; space?: string; version: string; kind: 'document' }
  | { t: 'unpublish'; id: string }
  /**
   * The workspace sealed (0073, *Decided* 15): the owner's word that, from it on, every device judges it by sealing's
   * rules (an audience widened only on a reader's word: `agreed`). Once said, said for good.
   */
  | { t: 'sealed' }
  /**
   * The owner reads everything, as a sealed workspace's rule (0073, step 5): on, every space made after it names the
   * owner (the audience entry `owner`) at once, and each space already there has the owner proposed to its readers, who
   * say yes or no; off, `owner` taken from every space, which seals each anew without them.
   */
  | { t: 'owner-reads'; on: boolean }
  /**
   * Its sealed work carried on refs of its own from now on (0868, *Tried first* 6): the owner's word, in a sealed
   * workspace, that switches it as a start that chose it is; once said, said for good.
   */
  | { t: 'sealed-refs' }
  /**
   * Private files sealed (0938): the owner's setting, in a workspace not sealed. On, every space there is sealed for its
   * readers from then on, and each made after it from its making, so that its servers read none; off, those sealed
   * stay so, and a space made after it is not.
   */
  | { t: 'private-sealed'; on: boolean };

// TRANSITION(0915, until 0.39): the two operations a workspace from before began with, read as the one genesis.
/**
 * The forms a workspace from before was signed in (0712): a genesis naming its first admin, its owner, and after it a
 * fresh start from that genesis saying the policy as it stood, which every device pinned. Still read, as the records
 * hold them signed; judged as one genesis (readEntry): the start as a genesis with its state and no parents, its ID its
 * own; a genesis of the old form as one whose state is its owner alone (firstState).
 */
export type OldOp =
  | { t: 'genesis'; admins: string[]; legacy: false }
  | { t: 'start'; from: string; state: GenesisState };

/** An operation as a record holds it, signed: today's, or a form from before (OldOp). What judging reads is a PolicyOp (readEntry). */
export type SignedOp = PolicyOp | OldOp;

/**
 * A workspace's policy as its genesis says it (0915; 0712's start): each list sorted, so that it is said one way. Links
 * are not in it: every link names the genesis it was made under.
 */
export interface GenesisState {
  owner: string;
  /** Each group, and its people and groups by role. */
  groups: [string, [string, Role][]][];
  perms: [string, Perm][];
  spaces: [string, SpaceEntry][];
  /** Servers' signing keys (0099). */
  servers: string[];
  /** Signing keys dropped (0072), with the commits they signed that still count. */
  dropped: [string, string[]][];
  /** People out of the workspace, with the commits of theirs that still count (gate.ts). */
  cutoffs: [string, string[]][];
  /** Of those, the people taken out by someone else (0702, M13). */
  takenOut: string[];
  publications: Publication[];
  /** Publications' IDs unpublished, gone for good (0268). */
  unpublished: string[];
  /** TRANSITION(0915, until 0.39): the base a start from before named its order to go on in (0504, gone with 0903); read, never made. */
  base?: string;
  /**
   * Sealed (0073, *Decided* 15): `true`, sealed as it was founded; `false`, founded unsealed by its owner's choice (0914),
   * judged as one not sealed and left so by the carry; absent, not said (a genesis carried from a start of before), so the owner's
   * device seals it as it opens (0778).
   */
  sealed?: boolean;
  /** The owner reads everything, as the sealed workspace's rule (0073, step 5). */
  ownerReads?: true;
  /**
   * Its sealed work carried on refs of its own, not in pack logs (0868, *Tried first*): chosen when it is founded, and
   * only then, while the way is experimental. Only in a sealed workspace.
   */
  sealedRefs?: true;
  /** In a workspace not sealed, each space made sealed (0938): the owner's setting. */
  privateSealed?: true;
  /**
   * The workspaces it came from (1069), where it is a fork: each it was forked from in turn, the first of them first,
   * the one it was made of last. Said again by every beginning after, so a fork always says where it came from.
   */
  forks?: ForkedFrom[];
  /**
   * The log begun again (1020): the genesis this one goes on from, in the same workspace. With it, what else a policy
   * is judged from that outlives its links, as the log of before had left it (judging.ts, stateOf; none where empty).
   */
  after?: string;
  /** Of the keys dropped, the tips of the spaces their dropper held (1000 A1). */
  droppedIn?: [string, string[]][];
  /** What the makers of restrictions held (1055), all together: the commits, and the spaces' tips, whose histories stand. */
  stands?: string[];
  standsIn?: string[];
  /** The removals from the workspace that counted, in their order: whom, by which operation, what it said still counts. */
  removals?: { who: string; id: string; cutoff?: string[]; inSpaces?: string[] }[];
  /** The drops of keys that counted, in their order. */
  drops?: { key: string; id: string }[];
  /** The removals that left spaces to their readers (0959), and what the readers have said of each. */
  opens?: [string, string[]][];
  spaceCuts?: [string, [string, string[]][]][];
  /** How many handovers have counted (0979). */
  handed?: number;
  /** Keys that have been a server's and are none now. */
  wasServer?: string[];
  /**
   * The entries of who is who (changes of identities, claims on keys, revocations of keys) in the order the log of
   * before had settled them, by their keys in the log (log.ts, logKey): read as placed, before the chain's places, as
   * of several claims on one key the first in the log stands (0939).
   */
  who?: string[];
  /**
   * Where in the log of before its state stood so (1020): the checkpoint after which, or the genesis whose own state it
   * is (the one it goes on from, with no checkpoint yet): the end of the chain its maker held. A device that holds that works the state out itself, and
   * follows only where it is the state said (Identity.checked): the writer's word orders the log, and is taken for
   * the policy only by a device that cannot check.
   */
  at?: string;
}

/** A workspace that one was forked from (1069): its ID, its beginning as the fork was made (none where it had no policy), who made the fork, and when, by their device's clock; `beside`, made beside it, no one gone from it (1070). */
export interface ForkedFrom {
  workspace: string;
  genesis?: string;
  by: string;
  at: number;
  beside?: true;
}

/** A workspace's ID: 16 random bytes, as hex. */
export const WORKSPACE_ID = /^[0-9a-f]{32}$/;

/**
 * A space as the policy says it: who reads it, and who made it; `agreed`, in a sealed workspace, the audience its
 * readers last agreed to, where it is not the audience itself (0073, step 2b); `sealed`, in a workspace not sealed, a
 * space sealed for its readers all the same (0938), never read by the servers.
 */
export interface SpaceEntry {
  audience: string[];
  by: string;
  agreed?: string[];
  sealed?: true;
}

/** A workspace's first state (0712, step 5; 0915): its owner its one admin, nothing else said yet. */
/**
 * A state as a handover leaves it (1050, 1052): the workspace `who`'s, who is an admin of it, one more handover
 * counted. Its giver stays what they were. What the handover's beginning carries, and what each device that follows it
 * works out from the state it held.
 */
export function handedOn(state: GenesisState, who: string): GenesisState {
  const groups = state.groups.map(([g, people]): [string, [string, Role][]] =>
    g === WORKSPACE ? [g, [...people.filter(([p]) => p !== who), [who, 'admin'] as [string, Role]].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))] : [g, people]);
  return { ...state, owner: who, groups, handed: (state.handed ?? 0) + 1 };
}

export const firstState = (owner: string): GenesisState => ({
  owner, groups: [[WORKSPACE, [[owner, 'admin']]]], perms: [], spaces: [], servers: [], dropped: [], cutoffs: [], takenOut: [], publications: [], unpublished: [],
});

/** A genesis's state as it is signed: its fields in one order, so that every device reads the same text. */
export function stateText(s: GenesisState): string {
  const perm = (p: Perm) => ({ ...(p.write ? { write: p.write } : {}), ...(p.read ? { read: p.read } : {}), ...(p.space ? { space: p.space } : {}) });
  const publication = (p: Publication) => ({ id: p.id, path: p.path, space: p.space, version: p.version, kind: p.kind, by: p.by, op: p.op });
  return JSON.stringify({
    owner: s.owner, groups: s.groups, perms: s.perms.map(([path, p]) => [path, perm(p)]), spaces: s.spaces.map(([id, x]) => [id, { audience: x.audience, by: x.by, ...(x.agreed ? { agreed: x.agreed } : {}), ...(x.sealed ? { sealed: true } : {}) }]),
    servers: s.servers, dropped: s.dropped, cutoffs: s.cutoffs, takenOut: s.takenOut, publications: s.publications.map(publication), unpublished: s.unpublished,
    ...(s.base ? { base: s.base } : {}),
    ...(s.sealed !== undefined ? { sealed: s.sealed } : {}),
    ...(s.ownerReads ? { ownerReads: true } : {}),
    ...(s.sealedRefs ? { sealedRefs: true } : {}),
    ...(s.privateSealed ? { privateSealed: true } : {}),
    ...(s.forks?.length ? { forks: s.forks.map((f) => ({ workspace: f.workspace, ...(f.genesis ? { genesis: f.genesis } : {}), by: f.by, at: f.at, ...(f.beside ? { beside: true } : {}) })) } : {}),
    // A log begun again (1020): said only where there is any, so a genesis of before is signed as it was.
    ...(s.after ? { after: s.after } : {}),
    ...(s.droppedIn?.length ? { droppedIn: s.droppedIn } : {}),
    ...(s.stands?.length ? { stands: s.stands } : {}),
    ...(s.standsIn?.length ? { standsIn: s.standsIn } : {}),
    ...(s.removals?.length ? { removals: s.removals.map((r) => ({ who: r.who, id: r.id, ...(r.cutoff ? { cutoff: r.cutoff } : {}), ...(r.inSpaces ? { inSpaces: r.inSpaces } : {}) })) } : {}),
    ...(s.drops?.length ? { drops: s.drops.map((d) => ({ key: d.key, id: d.id })) } : {}),
    ...(s.opens?.length ? { opens: s.opens } : {}),
    ...(s.spaceCuts?.length ? { spaceCuts: s.spaceCuts } : {}),
    ...(s.handed ? { handed: s.handed } : {}),
    ...(s.wasServer?.length ? { wasServer: s.wasServer } : {}),
    ...(s.who?.length ? { who: s.who } : {}),
    ...(s.at ? { at: s.at } : {}),
  });
}

/** A policy operation as judging reads it (records.ts, kind `policy`: readEntry). */
export interface PolicyEntry {
  /** Its hash (opHash): what operations after it name as parents. */
  id: string;
  op: PolicyOp;
  parents: string[];
  /** The signing key that signed it: the person's who made it. */
  signer: string;
  proof: string;
  /**
   * Its maker (0918): the person's identity ID, signed in the operation; theirs where their identity ever stated its key
   * (1052). One naming none (from before 0918) is read as log.ts says (policyByLog).
   */
  person?: string;
  /**
   * The number of their statement for the key (0713), signed in too: in one made before 1067 alone, and read by no one
   * since 1052. Kept as its signature covers it.
   */
  n?: number;
}

/** What names an operation's maker (0918): the person; and, in one made before 1067, the number of their statement for the signing key. */
export interface Maker {
  person: string;
  n?: number;
}

/** An operation as its signer made it and a record holds it (SignedOp): what its hash and signature are checked on. */
export interface SignedEntry extends Omit<PolicyEntry, 'op'> {
  op: SignedOp;
}

/**
 * The operation judging reads (0915): as signed, but for the forms from before (OldOp), read as the one genesis: a
 * start as a genesis with its state and no parents (its ID its own, so what names it still does), a genesis of the old
 * form as one whose state is its owner alone. TRANSITION(0915, until 0.39): the conversion.
 */
export function readEntry(e: SignedEntry): PolicyEntry {
  const op = e.op;
  if (op.t === 'start') return { ...e, op: { t: 'genesis', state: op.state }, parents: [] };
  if (op.t === 'genesis' && 'admins' in op) return { ...e, op: { t: 'genesis', state: firstState(op.admins[0] ?? '') } };
  return { ...e, op };
}

const groupName = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** Whether a name is one a group can have. */
export const isGroupName = (name: string) => groupName.test(name);

/** A sealed secret in a signed text (0916): its hash, then each lockbox as `for:sealed`; nothing where there is none. */
export const sealedSecretText = (s: SealedSecret | undefined): string[] => (s ? [`s:${s.hash}`, signedList(s.to.map(([f, x]) => `${f}:${x}`))] : []);

/** The spaces a removal's cutoff leaves open, in a signed text (0959): `o:` and the list; nothing where it leaves none, as before. */
const openText = (spaces: string[] | undefined): string[] => (spaces?.length ? [`o:${signedList(spaces)}`] : []);

/** The spaces' tips of a removal's cutoff, in a signed text (1000 A1): `c:` and the list, said even where it holds none; nothing in one from before. */
const inSpacesText = (tips: string[] | undefined): string[] => (tips ? [`c:${signedList(tips)}`] : []);

/** What a restriction's maker held (1055), in a signed text: `l:` and the list, then the spaces' (inSpacesText); nothing where it says none. */
const standsText = (op: { cutoff?: string[]; inSpaces?: string[] }): string[] => (op.cutoff ? [`l:${signedList(op.cutoff)}`, ...inSpacesText(op.inSpaces)] : []);

function encodeOp(op: SignedOp): string {
  switch (op.t) {
    // TRANSITION(0915, until 0.39): a genesis of the old form, by its admins.
    case 'genesis': return 'state' in op ? signedText('genesis', stateText(op.state), ...sealedSecretText(op.secret), ...handedText(op.handed)) : signedText('genesis', signedList(op.admins), '');
    case 'grant': return signedText('grant', op.group, op.who, op.role, ...standsText(op));
    case 'revoke': return signedText('revoke', op.group, op.who, ...(op.cutoff ? [signedList(op.cutoff)] : []), ...inSpacesText(op.inSpaces), ...sealedSecretText(op.secret), ...openText(op.open));
    case 'join': return signedText('join', op.group, op.role, op.link, op.once ? 'once' : 'anyone', op.granter, op.grant, String(op.expires), op.issuer, ...(op.linkKey ? [`k:${op.linkKey}`, `p:${op.linkProof ?? ''}`] : []), ...(op.reads ? [`r:${op.reads}`] : []), ...(op.letIn ? [`a:${op.letIn.by}`, `t:${op.letIn.at}`, `s:${op.letIn.sig}`] : []));
    case 'space': return signedText('space', op.id, signedList(op.audience), ...(op.nonce ? [`n:${op.nonce}`] : []));
    case 'perm': return signedText('perm', op.path, op.write ? signedList(op.write) : '-', op.read ? signedList(op.read) : '-', ...(op.space ? [op.space] : []), ...standsText(op));
    case 'owner': return signedText('owner', op.who, ...(op.given !== undefined ? [`n:${op.n}`, ...(op.link ? [`l:${op.link}`] : []), `k:${op.personKey}`, `g:${op.given}`] : []));
    case 'drop': return signedText('drop', op.key, ...(op.cutoff ? [signedList(op.cutoff)] : []), ...inSpacesText(op.inSpaces), ...sealedSecretText(op.secret), ...openText(op.open));
    case 'cutoff': return signedText('cutoff', op.of, op.space, signedList(op.heads));
    case 'unlink': return signedText('unlink', op.link, op.group);
    case 'admit': return signedText('admit', op.link, op.key);
    case 'publish': return signedText('publish', op.id, op.path, op.space ?? '-', op.version, op.kind);
    case 'unpublish': return signedText('unpublish', op.id);
    case 'sealed': return signedText('sealed');
    case 'owner-reads': return signedText('owner-reads', op.on ? 'on' : 'off');
    case 'sealed-refs': return signedText('sealed-refs');
    case 'private-sealed': return signedText('private-sealed', op.on ? 'on' : 'off');
    // TRANSITION(0915, until 0.39): a start from before.
    case 'start': return signedText('start', op.from, stateText(op.state));
  }
}

/**
 * What a person's signing key signs to make an operation, in one workspace. The operation's own fields in the middle
 * (0361): how many there are is told by its kind, and an optional one at its end (a cutoff, a space) by its form,
 * none of them the form of the parents' hashes or the signer's key that follow.
 */
export const policyMessage = (workspace: string, op: SignedOp, parents: string[], signer: string, by?: Maker) =>
  Buffer.from([signedText('kuraa-policy', workspace), encodeOp(op), signedText(signedList([...parents].sort()), signer, ...(by ? [`i:${by.person}`, ...(by.n !== undefined ? [`n:${by.n}`] : [])] : []))].join('\0'));

/** An operation's hash. */
export const opHash = (workspace: string, op: SignedOp, parents: string[], signer: string, by?: Maker) => sha256(policyMessage(workspace, op, parents, signer, by).toString('latin1'));

/**
 * What an admin's signing key signs, since 0121, to let an invite link's holder in: with when the link stops letting
 * people in and the device that made it (0071), the link's own key, whose holder alone can join by it
 * (linkProofMessage), and what a server joined by it reads; saying that a join by it counts only for whom a device in
 * the workspace let in by the link (`admit`, 0075). Links of no key of their own (`kuraa-grant/3`) let no one in since
 * 0712, and those from before them (0163) none since long before.
 */
export const boundGrantMessage = (workspace: string, genesis: string | null, link: string, group: string, role: JoinRole, once: boolean, expires: number, issuer: string, linkKey: string, reads: string) =>
  Buffer.from(signedText('kuraa-grant/4', workspace, genesis ?? '', link, group, role, once ? 'once' : 'anyone', String(expires), issuer, linkKey, reads));

/** A handover by its giver's identity's own act (0979), as against one by a device's key alone, made before. */
export type HandoverByIdentity = Extract<PolicyOp, { t: 'owner' }> & { n: number; personKey: string; given: string };
export const byIdentity = (op: PolicyOp | SignedOp): op is HandoverByIdentity => op.t === 'owner' && op.given !== undefined && op.personKey !== undefined && op.n !== undefined;

/**
 * The owner's identity's word for a handover, carried by the beginning that hands the workspace on (1050): to whom,
 * which handover, the identity's key and its signature (handoverMessage, over the genesis the beginning goes on from),
 * and the signing key the handover was made with. So a device that holds that genesis checks whose the workspace
 * became with no chain, and whoever reads the beginnings later sees who gave it to whom.
 */
export interface HandedWord { who: string; n: number; link?: string; personKey: string; given: string; signer: string }
const handedText = (h: HandedWord | undefined): string[] => (h ? [`h:${h.who}`, `n:${h.n}`, ...(h.link ? [`l:${h.link}`] : []), `k:${h.personKey}`, `g:${h.given}`, `w:${h.signer}`] : []);

/** What the giver's identity signs to hand the workspace on (0979: handoverText): to `who`, or by a link for one person. */
export const handoverMessage = (workspace: string, genesis: string, to: { who: string; link?: string }, n: number, signer: string) =>
  Buffer.from(handoverText(workspace, genesis, to.link ? `l:${to.link}` : to.who, n, signer));

/** The word of a device that let someone in by a link (1054), as their join carries it. */
export interface LetIn { by: string; at: number; sig: string }

/**
 * What a device's signing key signs to let the holder of `signer` in by a link (1054): for this workspace and its
 * beginning, as the link's grant is, and when (`at`, its clock: each time it lets them in is a word of its own).
 * Carried in their join, which counts by it.
 */
export const letInMessage = (workspace: string, genesis: string | null, link: string, signer: string, at: number) => Buffer.from(signedText('kuraa-let-in', workspace, genesis ?? '', link, signer, String(at)));

/** What a link's own key signs (0121): that the holder of this signing key joins by the link. */
export const linkProofMessage = (workspace: string, link: string, signer: string) => Buffer.from(signedText('kuraa-link-proof', workspace, link, signer));

/**
 * What the signing key a device joins with signs (0654): that it shows the link from this device (its key, as every
 * connection proves it). The link's key's word (linkProofMessage) names only the signing key, and a device joining
 * shows it to whomever it reaches on the link's topic, a device removed or a stranger announcing there too: with this,
 * none of them can show it again from a key of its own and be let in.
 */
export const linkHolderMessage = (workspace: string, link: string, signer: string, device: string) => Buffer.from(signedText('kuraa-link-holder', workspace, link, signer, device));

/** A space's ID, its maker's (0121): no one else can make a space of the same ID. */
export const spaceIdFor = (workspace: string, maker: string, nonce: string) => sha256(signedText('kuraa-space', workspace, maker, nonce)).slice(0, 32);

/**
 * Make an operation, signed with a person's signing key (a form from before too, for the tests: readEntry reads it),
 * naming its maker where given (0918, `by`).
 */
export function makeOp<O extends SignedOp>(workspace: string, op: O, parents: string[], key: KeyPair, by?: Maker): O extends PolicyOp ? PolicyEntry : SignedEntry {
  const signer = key.publicKey.toString('hex');
  const sorted = [...new Set(parents)].sort();
  return { id: opHash(workspace, op, sorted, signer, by), op, parents: sorted, signer, proof: signHex('device', key, policyMessage(workspace, op, sorted, signer, by)), ...by } as O extends PolicyOp ? PolicyEntry : SignedEntry;
}

/** The maker an entry names (0918), where it names one. */
export const makerOf = (e: Pick<PolicyEntry, 'person' | 'n'>): Maker | undefined => (e.person !== undefined ? { person: e.person, ...(e.n !== undefined ? { n: e.n } : {}) } : undefined);

const whoTest = /^(?:[0-9a-f]{64}|group:[a-z0-9][a-z0-9-]{0,39})$/;
const writerTest = /^(?:[0-9a-f]{64}|group:[a-z0-9][a-z0-9-]{0,39}|admins|owner)$/;

/**
 * Whether a string names someone in a group, rule or audience: an identity, a group, the admins, or the owner (`owner`,
 * whoever has the role: only in a sealed workspace, 0073 step 5).
 */
export const isWriter = (w: string) => writerTest.test(w);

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
/** The spaces' tips apart (1000 A1): only beside a cutoff, which is then the workspace's own alone. */
const inSpaces = sortedUnique(commit).optional();
const spacesBesideCutoff = (o: { cutoff?: string[]; inSpaces?: string[] }) => o.inSpaces === undefined || o.cutoff !== undefined;
const who = z.string().regex(whoTest);
/** The most devices a removal seals the secret to (0916): a workspace's devices, with room. */
export const MOST_SEALED_TO = 5000;
/** A sealed secret (0916): its hash, and a lockbox for each device, by its key's hash, sorted and each said once. */
export const sealedSecret = z.object({
  hash: hexKey,
  to: z.array(z.tuple([hexKey, z.string().regex(/^[A-Za-z0-9_-]{1,4096}$/)])).max(MOST_SEALED_TO).refine((l) => l.every((v, i) => i === 0 || l[i - 1]![0] < v[0])),
});
const writers = (o: { min?: number } = {}) => sortedUnique(z.string().regex(writerTest), o);
/** The spaces a removal's cutoff leaves open (0959): sorted, each once, some. */
const open = sortedUnique(spaceId, { min: 1 }).optional();

/** Whether a list of pairs is sorted by their first part, each said once. */
const firstsAscending = (list: readonly (readonly [string, unknown])[]) => list.every((v, i) => i === 0 || list[i - 1]![0] < v[0]);
/** Whether a list is sorted by ID, each said once. */
const idsAscending = (list: readonly { id: string }[]) => list.every((v, i) => i === 0 || list[i - 1]!.id < v.id);
const heads = sortedUnique(commit);
const permShape = z.object({ write: writers({ min: 1 }).optional(), read: writers({ min: 1 }).optional(), space: spaceId.optional() });
/** A genesis's state (0915; 0712's start's), each list sorted and said once. */
const genesisState = z.object({
  owner: hexKey,
  groups: z.array(z.tuple([group, z.array(z.tuple([who, role])).refine(firstsAscending)])).refine(firstsAscending),
  perms: z.array(z.tuple([z.string().refine((p) => isRulePath(p) || /^h:[0-9a-f]{64}$/.test(p)), permShape])).refine(firstsAscending),
  spaces: z.array(z.tuple([spaceId, z.object({ audience: writers({ min: 1 }), by: hexKey, agreed: writers().optional(), sealed: z.literal(true).optional() })])).refine(firstsAscending),
  servers: sortedUnique(hexKey),
  dropped: z.array(z.tuple([hexKey, heads])).refine(firstsAscending),
  cutoffs: z.array(z.tuple([hexKey, heads])).refine(firstsAscending),
  takenOut: sortedUnique(hexKey),
  publications: z.array(z.object({ id: publicationId, path: z.string().min(1), space: spaceId.nullable(), version: commit, kind: z.literal('document'), by: hexKey, op: hexKey })).refine(idsAscending),
  unpublished: sortedUnique(publicationId),
  base: hexKey.optional(),
  sealed: z.boolean().optional(),
  ownerReads: z.literal(true).optional(),
  sealedRefs: z.literal(true).optional(),
  privateSealed: z.literal(true).optional(),
  forks: z.array(z.object({ workspace: z.string().regex(WORKSPACE_ID), genesis: hexKey.optional(), by: hexKey, at: z.int().nonnegative(), beside: z.literal(true).optional() })).min(1)
    .refine((list) => new Set(list.map((f) => f.workspace)).size === list.length).optional(),
  after: hexKey.optional(),
  droppedIn: z.array(z.tuple([hexKey, heads])).refine(firstsAscending).optional(),
  stands: heads.optional(),
  standsIn: heads.optional(),
  removals: z.array(z.object({ who, id: hexKey, cutoff: heads.optional(), inSpaces: heads.optional() })).optional(),
  drops: z.array(z.object({ key: hexKey, id: hexKey })).optional(),
  opens: z.array(z.tuple([hexKey, sortedUnique(spaceId)])).refine(firstsAscending).optional(),
  spaceCuts: z.array(z.tuple([hexKey, z.array(z.tuple([spaceId, heads])).refine(firstsAscending)])).refine(firstsAscending).optional(),
  handed: z.int().positive().optional(),
  wasServer: sortedUnique(hexKey).optional(),
  who: z.array(z.string().regex(/^[ceso]:[0-9a-f:]{64,400}$/)).max(100_000).refine((list) => new Set(list).size === list.length).optional(),
  at: hexKey.optional(),
})
  .refine((s) => !s.ownerReads || s.sealed === true)
  .refine((s) => !s.sealedRefs || s.sealed === true)
  // A space sealed on its own, and the setting, only where the workspace is not (0938).
  .refine((s) => s.sealed !== true || (!s.privateSealed && s.spaces.every(([, x]) => !x.sealed)));

/** A policy operation as it travels (0163), checked for shape (not for who may make it). */
export const policyOp = z.discriminatedUnion('t', [
  z.object({ t: z.literal('genesis'), state: z.lazy(() => genesisState), secret: z.lazy(() => sealedSecret).optional(), handed: z.object({ who: hexKey, n: z.int().positive(), link: linkId.optional(), personKey: identityKey, given: signature, signer: hexKey }).optional() }).refine((op) => !op.state.after || !!op.state.at).refine((op) => !op.secret || !!op.state.after).refine((op) => !op.handed || (!!op.state.after && op.state.owner === op.handed.who)),
  z.object({ t: z.literal('grant'), group, who, role, cutoff, inSpaces }).refine(spacesBesideCutoff),
  z.object({ t: z.literal('revoke'), group, who, cutoff, inSpaces, secret: sealedSecret.optional(), open }).refine(spacesBesideCutoff),
  z.object({
    t: z.literal('join'), group, role: z.enum(['admin', 'member', 'server']), link: linkId, once: z.boolean(), granter: hexKey, grant: signature,
    expires: z.int().nonnegative(), issuer: hexKey, linkKey: hexKey.optional(), linkProof: signature.optional(), reads: z.literal('all').optional(),
    letIn: z.object({ by: hexKey, at: z.int().nonnegative(), sig: signature }).optional(),
  })
    // A link's key and its proof (0121): both, or neither. A server's join (0099): for the workspace alone; what it reads, only a server's.
    .refine((o) => (o.linkKey === undefined) === (o.linkProof === undefined))
    .refine((o) => o.role !== 'server' || o.group === WORKSPACE)
    .refine((o) => o.reads === undefined || o.role === 'server'),
  z.object({ t: z.literal('space'), id: spaceId, audience: writers({ min: 1 }), nonce: spaceId.optional() }),
  z.object({ t: z.literal('owner'), who: hexKey, n: z.int().positive().optional(), link: linkId.optional(), personKey: identityKey.optional(), given: signature.optional() })
    // The identity's word (0979): its key, signature and number together, or none (made before); a link only with them.
    .refine((o) => (o.n === undefined) === (o.personKey === undefined) && (o.n === undefined) === (o.given === undefined) && (o.link === undefined || o.n !== undefined)),
  z.object({ t: z.literal('drop'), key: hexKey, cutoff, inSpaces, secret: sealedSecret.optional(), open }).refine(spacesBesideCutoff),
  z.object({ t: z.literal('cutoff'), of: hexKey, space: spaceId, heads: sortedUnique(commit, { min: 1 }) }),
  z.object({ t: z.literal('unlink'), link: linkId, group }),
  z.object({ t: z.literal('admit'), link: linkId, key: hexKey }),
  z.object({
    t: z.literal('perm'), path: z.string().refine((p) => isRulePath(p) || /^h:[0-9a-f]{64}$/.test(p)),
    write: writers({ min: 1 }).optional(), read: writers({ min: 1 }).optional(), space: spaceId.optional(), cutoff, inSpaces,
  })
    // A folder's own space (0072): only with who reads it.
    .refine((o) => o.space === undefined || o.read !== undefined)
    .refine(spacesBesideCutoff),
  z.object({ t: z.literal('publish'), id: publicationId, path: z.string().refine((p) => (p !== '' && !p.endsWith('/') && isRulePath(p)) || /^h:[0-9a-f]{64}$/.test(p)), space: spaceId.optional(), version: commit, kind: z.literal('document') })
    // A file in a space is named by its hash, and only it (0268): who does not read it learns nothing of its name.
    .refine((o) => (o.space !== undefined) === o.path.startsWith('h:')),
  z.object({ t: z.literal('unpublish'), id: publicationId }),
  z.object({ t: z.literal('sealed') }),
  z.object({ t: z.literal('owner-reads'), on: z.boolean() }),
  z.object({ t: z.literal('sealed-refs') }),
  z.object({ t: z.literal('private-sealed'), on: z.boolean() }),
]);

// TRANSITION(0915, until 0.39): the forms from before (OldOp), as records hold them signed.
const oldOp = z.union([
  z.object({ t: z.literal('genesis'), admins: sortedUnique(hexKey), legacy: z.literal(false) }),
  z.object({ t: z.literal('start'), from: hexKey, state: z.lazy(() => genesisState) }),
]);

/** An operation as a record holds it (0163), checked for shape (not for who may make it): today's, or a form from before. */
export const signedOp = z.union([policyOp, oldOp]);
/** Whether a state is one a genesis may carry: its shape, each list sorted and said once. */
export const genesisStateHolds = (state: unknown): boolean => genesisState.safeParse(state).success;

/** An operation from elsewhere, checked for shape (not for who may make it); null if it is not one. */
export const readOp = (v: unknown): SignedOp | null => parsed(signedOp, v);

/** Whether an entry is as its signer made it, for this workspace: shape, hash and signature. */
export function entrySigned(workspace: string, e: SignedEntry): boolean {
  if (!hexKey.safeParse(e.signer).success || !signature.safeParse(e.proof).success || !e.parents.every((p) => hexKey.safeParse(p).success)) return false;
  if ([...new Set(e.parents)].sort().join() !== e.parents.join()) return false;
  // Its maker (0918): an identity's ID; with it, in one made before 1067, a statement's number, never one alone.
  if (e.person !== undefined && !hexKey.safeParse(e.person).success) return false;
  // TRANSITION(1067, until 0.41): the number read, and in Maker, policyMessage and the record: once no log holds one (the record's Later).
  if (e.n !== undefined && (e.person === undefined || !Number.isInteger(e.n) || e.n <= 0)) return false;
  const by = makerOf(e);
  if (e.id !== opHash(workspace, e.op, e.parents, e.signer, by)) return false;
  return crypto.verify(policyMessage(workspace, e.op, e.parents, e.signer, by), Buffer.from(e.proof, 'hex'), Buffer.from(e.signer, 'hex'));
}
