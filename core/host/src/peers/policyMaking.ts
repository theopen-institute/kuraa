// The policy's operations made here (0066, 0070, 0072, 0078, 0099, 0121, 0138): an operation signed with this person's
// key after all this device knows of, an admin's change refused here first if this person may not make it, a clash's
// loser made again, spaces made and given their audience, a new workspace's genesis (0915), and a
// computer's key dropped. How the policy judges each is policy.ts's. Part of Identity (identity.ts), which it
// reaches through PolicyMakingContext.
import { randomBytes } from '../base/crypto.js';
import type { MemberRecord, RecordKind } from './records.js';
import { WORKSPACE, type Policy, type Refusal, type Role } from './policy.js';
import { firstState, handoverMessage, spaceIdFor, makeOp, type GenesisState, type HandedWord, type MakerStatement, type PolicyOp, type SealedSecret } from './policyOps.js';
import { NotAllowed } from '../base/errors.js';
import type { KeyPair } from '../base/keys.js';
import type { WorkspaceIdentity } from './config.js';
import { statementsOn, type Who } from './who.js';
import { keyNow, type IdentityState } from './kel.js';
import { verifyHex } from './keyKinds.js';

/** This computer's key dropped here (0072): nothing it signs counts in this workspace (0138). */
export const BLOCKED_HERE = 'This computer is blocked in this workspace, so nothing it does counts here';

/**
 * A change a person asked for that would not count where it falls (0937), so it was not made: tried first, as one made
 * and refused would stay on record, and say once more that it did not count (a Make it again pressed twice, twice).
 */
export class NotCounted extends Error {
  constructor(readonly op: PolicyOp, readonly refused: Refusal | undefined) {
    super('That change would have no effect, so it was not made');
  }
}

/**
 * What a handover's giver's identity is asked to sign (0979: handoverMessage), and its word: its key, and its signature.
 * Asked with the person there, as a key's revocation is (identityAct), or of the server keeping their identity.
 */
export interface HandoverAsk {
  workspace: string;
  genesis: string;
  who: string;
  /** A link for one person (0862): whoever joins by it, in place of `who` (an empty string until then). */
  link?: string;
  n: number;
  signer: string;
}
export interface HandoverWord {
  personKey: string;
  given: string;
}
export type HandoverGiver = (ask: HandoverAsk) => Promise<HandoverWord>;

/** Said where a workspace with no genesis pinned is asked to change its policy. */
export const NO_POLICY = 'This workspace has no policy yet';

/** Said where the owner is to be made a member, taken out, or to leave (0070). */
export const OWNER_STAYS = 'The owner must first give the owner’s role to someone else';

/** What making the policy's operations reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface PolicyMakingContext {
  workspace(): Promise<WorkspaceIdentity | null>;
  pin(): Promise<string | null>;
  setPin(genesis: string): Promise<void>;
  records(): Promise<MemberRecord[]>;
  policy(list?: MemberRecord[]): Promise<Policy>;
  who(list: MemberRecord[]): Promise<Who>;
  /** Each identity's log, as the records show it (who.ts, identitiesOf). */
  identities(list: MemberRecord[]): Map<string, IdentityState>;
  decide(kind: RecordKind, subject: string, extra?: { op?: PolicyOp; parents?: string[]; signer?: string; proof?: string; person?: string; n?: number }): Promise<MemberRecord>;
  /** Whether an operation would count, judged with the rest, without keeping it (0937: Identity.tryPolicy). */
  tryPolicy(subject: string, extra: { op?: PolicyOp; parents?: string[]; signer?: string; proof?: string; person?: string; n?: number }): Promise<{ counts: boolean; refused?: Refusal }>;
  /** The secret the removal of `outgoing` devices carries (0916, workspaceSecret.ts); null where none goes out. */
  sealedSecret(outgoing: ReadonlySet<string>): Promise<SealedSecret | null>;
}

type Removal = Extract<PolicyOp, { t: 'revoke' | 'drop' }>;

/**
 * A removal's cutoff as a device makes it (0066, 0959: spaceCutoffs.ts, cutoffHere): the commits it has, the spaces' tips
 * apart (1000 A1), and the spaces it leaves open.
 */
export interface Cutoff {
  cutoff: string[];
  inSpaces?: string[];
  open?: string[];
}
/** The cutoff this device makes for a removal of someone (a person; null, no one's: a server's key). */
export type CutoffFor = (person: string | null) => Promise<Cutoff>;

/** A cutoff's tips as an operation says them: each list sorted, each once. */
const sortedTips = (c: Cutoff): Pick<Cutoff, 'cutoff' | 'inSpaces'> => {
  const sorted = (list: string[]) => [...new Set(list)].sort();
  return { cutoff: sorted(c.cutoff), ...(c.inSpaces ? { inSpaces: sorted(c.inSpaces) } : {}) };
};

/** A person's join asked for before this device's statement of whose key it signs with is on record here. */
export const NOT_SAID_YET = 'This device has not said whose it is in this workspace yet: its join is made once it has';

export class PolicyMaking {
  constructor(private readonly ctx: PolicyMakingContext) {}

  /**
   * Make a policy operation, signed with this person's signing key, after all this device knows of: the policy's heads;
   * naming its maker's statement for the key (0918), where the workspace has one.
   */
  async makePolicy(op: PolicyOp, key: KeyPair, o: { mustCount?: boolean; parents?: string[]; named?: boolean } = {}): Promise<string> {
    const ws = await this.ctx.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const policy = op.t === 'genesis' ? null : await this.ctx.policy();
    // Signed by a key dropped here (this computer blocked, 0072), an operation counts for nothing: not made (0138).
    if (policy?.out.keys.has(key.publicKey.toString('hex'))) throw new Error(BLOCKED_HERE);
    const parents = o.parents ?? policy?.heads ?? [];
    const by = await this.statementFor(key.publicKey.toString('hex'));
    // `named`: not made where it would name no one (a person's join, inviting.ts): settled before its maker's
    // statement came, it was no one's for good (the audit of 24 December); naming it, it waits for it (0918).
    if (o.named && !by) throw new Error(NOT_SAID_YET);
    const e = makeOp(ws.id, op, parents, key, by);
    const record = { op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, ...(by ? { person: by.person, n: by.n } : {}) };
    // `mustCount`: what a person asked for is tried first (0937), and not made where it would not count.
    if (o.mustCount) {
      const tried = await this.ctx.tryPolicy(e.id, record);
      if (!tried.counts) throw new NotCounted(op, tried.refused);
    }
    await this.ctx.decide('policy', e.id, record);
    return e.id;
  }

  /** Make an operation only where it counts (1012): refused with `why`, and nothing left on record, where it would not. */
  private async makeOr(op: PolicyOp, key: KeyPair, why: Error): Promise<void> {
    const id = await this.makePolicy(op, key, { mustCount: true }).catch((e: unknown) => {
      throw e instanceof NotCounted ? why : e;
    });
    if (!(await this.ctx.policy()).applied.includes(id)) throw why;
  }

  /**
   * The statement an operation signed with `key` names as its maker's (0918): the person whose the key is, as the
   * records say, and the highest-numbered statement of theirs for it as a device (0713); undefined where the key is no
   * one's here yet: the operation then names none, and counts as no one's (1052).
   */
  async statementFor(key: string): Promise<MakerStatement | undefined> {
    const list = await this.ctx.records();
    const person = (await this.ctx.who(list)).personOf.get(key)?.key;
    if (!person) return undefined;
    // Of those by a key ever the person's identity's, as judging reads them (who.ts, statementsOn): one by any other key
    // (0939, a second claim) is a statement judging never reads, so an operation naming it would count for nothing.
    // The number is read by no one since 1052 (an operation is its maker's by the person it names): 1 where their
    // statement has none (from before 0713), so that what such a device makes says whose it is too.
    return { person, n: statementsOn(list, this.ctx.identities(list)).numbers.get(`${person}\0${key}`) ?? 1 };
  }

  /**
   * A removal with the secret it carries (0916): the devices it takes out (a person's, a server's, those signing with
   * the key dropped), and the secret made anew sealed to every other device in; as it is where none goes out.
   */
  private async withSecret<O extends Removal>(op: O): Promise<O> {
    if (op.t === 'revoke' && op.group !== WORKSPACE) return op;
    const who = await this.ctx.who(await this.ctx.records());
    const goes = (key: string) => (op.t === 'drop' ? key === op.key : key === op.who || who.personOf.get(key)?.key === op.who);
    const outgoing = new Set([...who.signsWith].filter(([, key]) => goes(key)).map(([device]) => device));
    const secret = await this.ctx.sealedSecret(outgoing);
    return secret ? { ...op, secret } : op;
  }

  /**
   * A change to the policy that only an admin may make (`group`'s, or the
   * workspace's): refused here first if this person may not, and checked after.
   */
  async adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'perm' }>, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.founded) throw new Error(NO_POLICY);
    // By the rules the log is judged by (Policy.refuses), said here before it is made: the owner is never made a member
    // or taken out, admins are the owner's to make, unmake and take out (0070), the rest an admin's. Anything else it
    // would be refused for is said as it is made (mustCount).
    const why = me ? policy.refuses(op, me, key.publicKey.toString('hex')) : 'notIn';
    if (why === 'theOwner') throw new Error(OWNER_STAYS);
    if (why === 'ownersOnly') throw new NotAllowed('Only the workspace’s owner makes, unmakes or takes out admins');
    if (why === 'notAdmin' || why === 'notIn') {
      throw new NotAllowed(op.t === 'perm' ? 'Only an admin can change who can change what' : op.group === WORKSPACE ? 'Only an admin can change who is in this workspace' : `Only an admin of ${op.group} can change who is in it`);
    }
    const id = await this.makePolicy(op.t === 'revoke' ? await this.withSecret(op) : op, key, { mustCount: true });
    if (!(await this.ctx.policy()).applied.includes(id)) throw new Error('That change is not allowed');
  }

  /**
   * The word that hands the owner's role to `who` (0070), the owner's identity's own (0979): `give` asks their identity
   * to sign it (with them there, as a key's revocation is asked), for this workspace, its genesis, the handover's
   * number and the signing key its beginning is made with. `link`: by an invite link for one person (0862), to whoever
   * its join let in, `who`, with the word given when it was made. Refused here if this person may not, or the word
   * does not hold: no device would follow its beginning. No operation is made (1052): the word goes in the beginning
   * that hands the workspace on (identity.ts, handOver).
   */
  async handedWord(who: string, key: KeyPair, give: HandoverGiver | { link: string; word: HandoverWord & { n: number; signer: string } }): Promise<HandedWord> {
    const ws = await this.ctx.workspace();
    const genesis = await this.ctx.pin();
    const policy = await this.ctx.policy();
    const signer = key.publicKey.toString('hex');
    const list = await this.ctx.records();
    const me = (await this.ctx.who(list)).personOf.get(signer)?.key ?? null;
    if (!ws || !genesis || !policy.founded) throw new Error(NO_POLICY);
    if (!me || !policy.isOwner(me)) throw new NotAllowed('Only the owner gives the owner’s role');
    if (who === me) throw new Error('You are the owner already');
    if (!policy.role(who)) throw new Error('Whoever takes it must be in the workspace: invite them first');
    const n = policy.handovers + 1;
    // By a link's word (0862), with the key it was given for: this device's signing key changed since, it is given anew.
    if (typeof give !== 'function' && give.word.signer !== signer) throw new Error('This device’s key changed since the link was made: make a new one');
    const word: HandedWord = typeof give === 'function'
      ? { who, n, ...(await give({ workspace: ws.id, genesis, who, n, signer })), signer }
      : { who, n: give.word.n, link: give.link, personKey: give.word.personKey, given: give.word.given, signer };
    // As each device that follows it asks (identity.ts, handedBy and differs): the next handover, by a key the
    // owner's identity has, for this workspace and genesis; by a link, only to whom it let in.
    const mine = this.ctx.identities(list).get(me);
    const holds = word.n === n && !!mine && keyNow(mine, word.personKey) && (!word.link || policy.usedBy.get(word.link) === who)
      && verifyHex(word.personKey, handoverMessage(ws.id, genesis, { who, link: word.link }, word.n, signer), word.given);
    if (!holds) throw new Error('That change is not allowed');
    return word;
  }

  /**
   * Make again, on purpose, an operation that lost a clash (0078): the same
   * change, as this person's, after everything this device holds (so after
   * both), with the commits this device has as a removal's cutoff (`cutoffFor`, 0959). A
   * join, which only its maker makes, is made again as a grant of the same place.
   * Refused if this person may not make it now; checked after.
   */
  async redo(op: string, key: KeyPair, cutoffFor: CutoffFor | string[]): Promise<void> {
    if (!(await this.ctx.pin())) throw new Error(NO_POLICY);
    const records = await this.ctx.records();
    const r = records.find((x) => x.kind === 'policy' && x.subject === op);
    const was = r?.op;
    if (!r || !was) throw new Error('No such change');
    const who = await this.ctx.who(records);
    const by = who.personOf.get(r.signer!)?.key ?? null;
    // A removal's (0959): of whom it takes out, a person (none for a server, whose signing counts for nothing anyway).
    const policy = await this.ctx.policy();
    const removed = was.t === 'revoke' ? (policy.servers.has(was.who) ? null : was.who) : was.t === 'drop' ? (who.personOf.get(was.key)?.key ?? null) : null;
    const { open, ...tips }: Cutoff = was.t !== 'revoke' && was.t !== 'drop' ? { cutoff: [] } : Array.isArray(cutoffFor) ? { cutoff: cutoffFor } : await cutoffFor(removed);
    const opened = open?.length && (was.t === 'drop' || (was.t === 'revoke' && was.group === WORKSPACE)) ? { open } : {};
    // A server's join is its own to make (0099): no one makes it again for it.
    if (was.t === 'join' && was.role === 'server') throw new Error('A server’s joining is the server’s own: invite it again');
    if (was.t === 'genesis' || was.t === 'start' || was.t === 'admit') throw new Error('That change is not one to make again');
    // A removal made again carries a secret of its own (0916), never the one it lost with.
    const again: PolicyOp = was.t === 'join' ? { t: 'grant', group: was.group, who: by ?? '', role: was.role as Role }
      : was.t === 'revoke' ? await this.withSecret({ t: 'revoke', group: was.group, who: was.who, ...sortedTips(tips), ...opened })
        : was.t === 'drop' ? await this.withSecret({ t: 'drop', key: was.key, ...sortedTips(tips), ...opened })
          : was;
    if (again.t === 'grant' && !again.who) throw new Error('Whose that change was is not known here');
    const made = await this.makePolicy(again, key, { mustCount: true });
    if (!(await this.ctx.policy()).counted.has(made)) throw new Error('You may not make that change');
  }

  /**
   * A new space, its ID its maker's (0121: spaceIdFor), so no one else makes it
   * again at the same time: its ID.
   */
  async newSpace(audience: string[], key: KeyPair): Promise<string> {
    const ws = await this.ctx.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key;
    if (!me) throw new Error('Only a person makes a space');
    const nonce = randomBytes(16).toString('hex');
    const id = spaceIdFor(ws.id, me, nonce);
    await this.makeSpace(id, audience, key, nonce);
    return id;
  }

  /**
   * Whether the workspace waits to be sealed by this device (0778): its policy written down and
   * followed, not sealed yet, and this device's person its owner. Not one founded unsealed by its owner's choice (0914:
   * its start says so), which only their word seals. From the records alone: nothing made.
   */
  async maySeal(key: KeyPair): Promise<boolean> {
    const policy = await this.ctx.policy();
    if (!policy.founded || policy.sealed || policy.unsealed) return false;
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    return policy.isOwner(me);
  }

  /** Seal the workspace (0073, *Decided* 15): the owner's word, said once. */
  async seal(key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    if (!policy.founded) throw new Error(NO_POLICY);
    if (policy.sealed) return;
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.isOwner(me)) throw new NotAllowed('Only the owner seals the workspace');
    await this.makeOr({ t: 'sealed' }, key, new Error('The workspace could not be sealed'));
  }

  /**
   * The workspace's sealed work carried on refs of its own from now on (0868, *Tried first* 6): the owner's word, in a
   * sealed workspace, said once. Each device carries over on its own (a whole pack begins its chain, no pack log after).
   */
  async switchSealedRefs(key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    if (!policy.founded) throw new Error(NO_POLICY);
    if (policy.sealedRefs) return;
    if (!policy.sealed) throw new Error('Only a sealed workspace carries its sealed work on refs of its own');
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.isOwner(me)) throw new NotAllowed('Only the owner switches the workspace to sealed refs');
    await this.makeOr({ t: 'sealed-refs' }, key, new Error('The workspace could not be switched to sealed refs'));
  }

  /**
   * Whether the owner reads everything, as the sealed workspace's rule (0073, step 5): the owner's word. On, spaces made
   * after name the owner at once, and each space there already has the owner proposed to its readers; off, the owner
   * reads only what names them by name.
   */
  async ownerReads(on: boolean, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    if (!policy.founded) throw new Error(NO_POLICY);
    if (!policy.sealed) throw new Error('Only a sealed workspace has this rule: elsewhere the owner reads everything');
    if (policy.ownerReads === on) return;
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.isOwner(me)) throw new NotAllowed('Only the owner says whether the owner reads everything');
    await this.makeOr({ t: 'owner-reads', on }, key, new Error('The rule could not be changed'));
  }

  /**
   * Private files sealed (0938): the owner's word, in a workspace not sealed. On, every space is sealed from now on, and
   * each made after it from its making; off, those sealed stay so, and spaces made after are not.
   */
  async privateSealed(on: boolean, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    if (!policy.founded) throw new Error(NO_POLICY);
    if (policy.sealed) throw new Error('In a sealed workspace every file is sealed already');
    if (policy.privateSealed === on) return;
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.isOwner(me)) throw new NotAllowed('Only the owner says whether private files are sealed');
    await this.makeOr({ t: 'private-sealed', on }, key, new Error('The setting could not be changed'));
  }

  /**
   * Say no, as a reader of a space, to whom its audience proposes (0073, step 5): the audience agreed to said again.
   * Whom someone who did not read it added is taken out again, and nothing is sealed for them.
   */
  async decline(space: string, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    const s = policy.spaces.get(space);
    if (!s) throw new Error('There is no such space');
    if (!policy.proposed(space).size || !s.agreed) return;
    await this.makeSpace(space, s.agreed, key);
  }

  /**
   * Agree, as a reader of a space, to who its audience now names (0073, step 2b): its audience said again. Whom someone
   * who did not read it added then reads, and is sealed for.
   */
  async agree(space: string, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    const s = policy.spaces.get(space);
    if (!s) throw new Error('There is no such space');
    if (!policy.proposed(space).size) return;
    await this.makeSpace(space, s.audience, key);
  }

  /** Make a space, or change who reads it (0066): checked after, as the policy judges it. */
  async makeSpace(id: string, audience: string[], key: KeyPair, nonce?: string): Promise<void> {
    if (!(await this.ctx.pin())) throw new Error(NO_POLICY);
    const op: PolicyOp = { t: 'space', id, audience: [...new Set(audience)].sort(), ...(nonce ? { nonce } : {}) };
    await this.makeOr(op, key, new Error('That audience is not one you may make'));
  }

  /**
   * Write the policy down for a workspace just made (`fresh`): its genesis, this person its owner and one admin
   * (found), pinned. Sealed from the first (0778), unless `unsealed` (0914: its owner's choice where it was made, or a
   * test's), which its start says too (`sealed: false`), so that no device of the owner's seals it as it opens. Its
   * sealed work carried on refs of its own where `sealedRefs` (0868, *Tried first*: chosen as it is made, and only then).
   */
  async ensureGenesis(person: string, key: KeyPair, fresh: boolean, o: { unsealed?: boolean; sealedRefs?: boolean } = {}): Promise<void> {
    if (!fresh || !(await this.ctx.workspace()) || (await this.ctx.pin())) return;
    await this.found(person, key, o.unsealed ? { ...firstState(person), sealed: false } : { ...firstState(person), sealed: true, ...(o.sealedRefs ? { sealedRefs: true as const } : {}) });
  }

  /**
   * A workspace's policy begun (ensureGenesis; Identity.beginAgain): its genesis, carrying `state` (0915), from which
   * it is judged by one set of rules (0712), pinned. Its genesis. `person`: whom the state names owner.
   */
  async found(person: string, key: KeyPair, state: GenesisState): Promise<string> {
    if (state.owner !== person) throw new Error('A workspace is founded by its owner');
    const genesis = await this.makePolicy({ t: 'genesis', state }, key);
    await this.ctx.setPin(genesis);
    return genesis;
  }

  /**
   * Drop one of a person's signing keys here (0072): the computer that signs
   * with it stops syncing, and what it signs from now on counts for nothing; what
   * it signed among `cutoff` (the commits this device has) still counts, and in the spaces it leaves `open`, what their
   * readers say (0959). Its own person's to do, or an admin's (the owner's, for an admin's computer).
   */
  async dropKey(target: string, cut: Cutoff | string[], key: KeyPair): Promise<void> {
    if (!(await this.ctx.pin())) throw new Error(NO_POLICY);
    const c: Cutoff = Array.isArray(cut) ? { cutoff: cut } : cut;
    await this.makeOr(await this.withSecret({ t: 'drop', key: target, ...sortedTips(c), ...(c.open?.length ? { open: c.open } : {}) }), key, new NotAllowed('Only an admin or its own person can remove a computer. An admin’s needs the owner.'));
  }
}
