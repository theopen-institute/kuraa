// The policy's operations made here (0066, 0070, 0072, 0078, 0099, 0121, 0138): an operation signed with this person's
// key after all this device knows of, an admin's change refused here first if this person may not make it, a clash's
// loser made again, spaces made and given their audience, a new workspace's genesis and its start (0712), and a
// computer's key dropped. How the policy judges each is policy.ts's. Part of Identity (identity.ts), which it
// reaches through PolicyMakingContext.
import { randomBytes } from '../base/crypto.js';
import type { MemberRecord, RecordKind } from './records.js';
import { WORKSPACE, type Policy, type Role } from './policy.js';
import { spaceIdFor, makeOp, type PolicyOp, type StartState } from './policyOps.js';
import { firstState } from './start.js';
import type { KeyPair } from '../base/keys.js';
import type { WorkspaceIdentity } from './config.js';
import type { Who } from './who.js';

/** This computer's key dropped here (0072): nothing it signs counts in this workspace (0138). */
export const BLOCKED_HERE = 'This computer is blocked in this workspace (its key was removed for good), so nothing it does counts here';

/** Said where a workspace with no genesis pinned is asked to change its policy. */
export const NO_POLICY = 'This workspace has no policy yet';

/** Said where a workspace never started (0712, step 5: Policy.waiting) is asked to change its policy. */
export const WAITING = 'This workspace waits for its owner to begin it again: nothing about who is in it can change until then';

/** What making the policy's operations reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface PolicyMakingContext {
  workspace(): Promise<WorkspaceIdentity | null>;
  pin(): Promise<string | null>;
  setPin(genesis: string): Promise<void>;
  records(): Promise<MemberRecord[]>;
  policy(list?: MemberRecord[]): Promise<Policy>;
  who(list: MemberRecord[]): Promise<Who>;
  decide(kind: RecordKind, subject: string, extra?: { op?: PolicyOp; parents?: string[]; signer?: string; proof?: string }): Promise<MemberRecord>;
}

export class PolicyMaking {
  constructor(private readonly ctx: PolicyMakingContext) {}

  /**
   * Make a policy operation, signed with this person's signing key, after all this device knows of: the policy's heads,
   * or `after` (a start made late, after every operation on record: Identity.startLate).
   */
  async makePolicy(op: PolicyOp, key: KeyPair, after?: string[]): Promise<string> {
    const ws = await this.ctx.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const policy = op.t === 'genesis' ? null : await this.ctx.policy();
    // Signed by a key dropped here (this computer blocked, 0072), an operation counts for nothing: not made (0138).
    if (policy?.out.keys.has(key.publicKey.toString('hex'))) throw new Error(BLOCKED_HERE);
    // Judged no more (0712, step 5): nothing made but the start of a workspace just founded (found).
    if (policy?.waiting && op.t !== 'start') throw new Error(WAITING);
    const parents = after ?? policy?.heads ?? [];
    const e = makeOp(ws.id, op, parents, key);
    await this.ctx.decide('policy', e.id, { op: e.op, parents: e.parents, signer: e.signer, proof: e.proof });
    return e.id;
  }

  /**
   * A change to the policy that only an admin may make (`group`'s, or the
   * workspace's): refused here first if this person may not, and checked after.
   */
  async adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'rule' | 'perm' | 'owner' }>, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.founded) throw new Error(NO_POLICY);
    // The owner's (0070): giving the role; making, unmaking or taking out admins; the owner is never made a member or taken out.
    if (op.t === 'owner' && !policy.isOwner(me)) throw new Error('Only the owner gives the owner’s role');
    if ((op.t === 'grant' || op.t === 'revoke') && op.group === WORKSPACE) {
      if (op.who === policy.owner && (op.t === 'revoke' || op.role !== 'admin')) throw new Error('The owner stays an admin and in the workspace: they give the owner’s role to someone else first');
      const admin = policy.groups.get(WORKSPACE)?.get(op.who) === 'admin';
      if (((op.t === 'grant' && (op.role === 'admin' || admin)) || (op.t === 'revoke' && admin && op.who !== me)) && !policy.mayAssignAdmins(me)) {
        throw new Error('Only the workspace’s owner makes, unmakes or takes out admins');
      }
    }
    if (op.t === 'owner') {
      // Checked above.
    } else if (op.t === 'rule' || op.t === 'perm') {
      if (!policy.isAdmin(me)) throw new Error('Only an admin of this workspace can say who may change what');
    } else if (!policy.isAdmin(me, op.group) && !(op.t === 'revoke' && op.who === me)) {
      throw new Error(op.group === WORKSPACE ? 'Only an admin of this workspace can change who is in it' : `Only an admin of ${op.group} can change who is in it`);
    }
    const id = await this.makePolicy(op, key);
    if (!(await this.ctx.policy()).applied.includes(id)) throw new Error('That change is not allowed');
  }

  /**
   * Make again, on purpose, an operation that lost a clash (0078): the same
   * change, as this person's, after everything this device holds (so after
   * both), with the commits this device has (`tips`) as a removal's cutoff. A
   * join, which only its maker makes, is made again as a grant of the same place.
   * Refused if this person may not make it now; checked after.
   */
  async redo(op: string, key: KeyPair, tips: string[]): Promise<void> {
    if (!(await this.ctx.pin())) throw new Error(NO_POLICY);
    const records = await this.ctx.records();
    const r = records.find((x) => x.kind === 'policy' && x.subject === op);
    const was = r?.op;
    if (!r || !was) throw new Error('No such change');
    const by = (await this.ctx.who(records)).personOf.get(r.signer!)?.key ?? null;
    const cutoff = [...new Set(tips)].sort();
    // A server's join is its own to make (0099): no one makes it again for it.
    if (was.t === 'join' && was.role === 'server') throw new Error('A server’s joining is the server’s own: invite it again');
    const again: PolicyOp = was.t === 'join' ? { t: 'grant', group: was.group, who: by ?? '', role: was.role as Role }
      : was.t === 'revoke' ? { ...was, cutoff }
        : was.t === 'drop' ? { ...was, cutoff }
          : was;
    if (again.t === 'grant' && !again.who) throw new Error('Whose that change was is not known here');
    if (['genesis', 'start', 'admit'].includes(again.t)) throw new Error('That change is not one to make again');
    const made = await this.makePolicy(again, key);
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
   * Whether the workspace waits to be sealed by this device (0778, carries/workspace-sealed): its policy written down and
   * followed, not sealed yet, and this device's person its owner. From the records alone: nothing made.
   */
  async maySeal(key: KeyPair): Promise<boolean> {
    const policy = await this.ctx.policy();
    if (!policy.founded || policy.waiting || policy.sealed) return false;
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    return policy.isOwner(me);
  }

  /** Seal the workspace (0073, *Decided* 15): the owner's word, said once. */
  async seal(key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    if (!policy.founded) throw new Error(NO_POLICY);
    if (policy.sealed) return;
    const me = (await this.ctx.who(await this.ctx.records())).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
    if (!policy.isOwner(me)) throw new Error('Only the owner seals the workspace');
    const id = await this.makePolicy({ t: 'sealed' }, key);
    if (!(await this.ctx.policy()).applied.includes(id)) throw new Error('The workspace could not be sealed');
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
    if (!policy.isOwner(me)) throw new Error('Only the owner switches the workspace to sealed refs');
    const id = await this.makePolicy({ t: 'sealed-refs' }, key);
    if (!(await this.ctx.policy()).applied.includes(id)) throw new Error('The workspace could not be switched to sealed refs');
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
    if (!policy.isOwner(me)) throw new Error('Only the owner says whether the owner reads everything');
    const id = await this.makePolicy({ t: 'owner-reads', on }, key);
    if (!(await this.ctx.policy()).applied.includes(id)) throw new Error('The rule could not be changed');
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
    const made = await this.makePolicy(op, key);
    if (!(await this.ctx.policy()).applied.includes(made)) throw new Error('That audience is not one you may make');
  }

  /**
   * Write the policy down for a workspace just made (`fresh`): its genesis,
   * naming this person its owner, and its start (found), pinned. Sealed from its start (0778), unless `unsealed` (a
   * test's, trying the unsealed way while it is still there; your settings' store is sealed too since 0830). Its sealed
   * work carried on refs of its own where `sealedRefs` (0868, *Tried first*: chosen as it is made, and only then).
   */
  async ensureGenesis(person: string, key: KeyPair, fresh: boolean, o: { unsealed?: boolean; sealedRefs?: boolean } = {}): Promise<void> {
    if (!fresh || !(await this.ctx.workspace()) || (await this.ctx.pin())) return;
    await this.found(person, key, o.unsealed ? firstState(person) : { ...firstState(person), sealed: true, ...(o.sealedRefs ? { sealedRefs: true as const } : {}) });
  }

  /**
   * A workspace's policy begun (ensureGenesis; Identity.beginAgain): its genesis, naming this person its owner, and
   * right after it its start (0712), saying `state`, from which it is judged by one set of rules: a workspace pinned
   * to a genesis alone is one from before 0712, judged no more (Policy.waiting). The start pinned. Its genesis.
   */
  async found(person: string, key: KeyPair, state: StartState): Promise<string> {
    const genesis = await this.makePolicy({ t: 'genesis', admins: [person], legacy: false }, key);
    await this.ctx.setPin(genesis);
    await this.ctx.setPin(await this.makePolicy({ t: 'start', from: genesis, state }, key));
    return genesis;
  }

  /**
   * Drop one of a person's signing keys here (0072): the computer that signs
   * with it stops syncing, and what it signs from now on counts for nothing; what
   * it signed among `cutoff` (the commits this device has) still counts. Its own
   * person's to do, or an admin's (the owner's, for an admin's computer).
   */
  async dropKey(target: string, cutoff: string[], key: KeyPair): Promise<void> {
    if (!(await this.ctx.pin())) throw new Error(NO_POLICY);
    const made = await this.makePolicy({ t: 'drop', key: target, cutoff: [...new Set(cutoff)].sort() }, key);
    if (!(await this.ctx.policy()).applied.includes(made)) throw new Error('Only an admin of this workspace (the owner, for an admin’s), or whoever it is, can remove a computer');
  }
}
