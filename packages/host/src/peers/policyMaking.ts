// The policy's operations made here (0066, 0070, 0072, 0078, 0099, 0121, 0138, 0174): an operation signed with this
// person's key after all this device knows of (or, where a server holds that key, by their present key once they
// confirm it), an admin's change refused here first if this person may not make it, a clash's loser made again, spaces
// made and given their audience, a new workspace's genesis, a computer's key dropped, and the rules this build knows
// adopted. How the policy judges each is policy.ts's. Part of Identity (identity.ts), which it reaches through
// PolicyMakingContext.
import { randomBytes } from '../crypto.js';
import crypto from 'hypercore-crypto';
import type { MemberRecord, RecordKind } from './records.js';
import { KNOWN_RULES, WORKSPACE, type Policy, type Role } from './policy.js';
import { CHANGES_WORKSPACE, opHash, policyMessage, spaceIdFor, makeOp, type PolicyEntry, type PolicyOp } from './policyOps.js';
import { NOT_CONFIRMED, describeChange, type PresentSigner } from './present.js';
import type { KeyPair } from '../keys.js';
import type { WorkspaceIdentity } from './config.js';
import type { Who } from './who.js';

/** This computer's key dropped here (0072): nothing it signs counts in this workspace (0138). */
export const BLOCKED_HERE = 'This computer is blocked in this workspace (its key was removed for good), so nothing it does counts here';
/** Said where a key a server holds (0174) is asked to change the workspace itself. */
export const HELD_HERE = 'A server keeps the key that signs for you here, so it cannot change who is in the workspace, their roles, who reads what, or its owner. Do this in the Kuraa app.';

/** Said where a workspace with no genesis pinned is asked to change its policy. */
export const NO_POLICY = 'This workspace has no policy yet';

/** What making the policy's operations reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface PolicyMakingContext {
  workspace(): Promise<WorkspaceIdentity | null>;
  pin(): Promise<string | null>;
  setPin(genesis: string): Promise<void>;
  records(): Promise<MemberRecord[]>;
  policy(list?: MemberRecord[]): Promise<Policy>;
  who(list: MemberRecord[]): Who;
  isHeld(key: string): Promise<boolean>;
  people(): Promise<{ key: string; name: string }[]>;
  /** A seat's person's present key (Identity.present, 0174). */
  present(): PresentSigner | null;
  decide(kind: RecordKind, subject: string, extra?: { op?: PolicyOp; parents?: string[]; signer?: string; proof?: string }): Promise<MemberRecord>;
}

export class PolicyMaking {
  constructor(private readonly ctx: PolicyMakingContext) {}

  /** Make a policy operation, signed with this person's signing key, after all this device knows of. */
  async makePolicy(op: PolicyOp, key: KeyPair): Promise<string> {
    const ws = await this.ctx.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const policy = op.t === 'genesis' ? null : await this.ctx.policy();
    // Signed by a key dropped here (this computer blocked, 0072), an operation counts for nothing: not made (0138).
    if (policy?.dropped.has(key.publicKey.toString('hex'))) throw new Error(BLOCKED_HERE);
    const parents = policy?.heads ?? [];
    // Signed by a key a server holds (0174), a change to the workspace itself would count for nothing: signed instead
    // by its person's present key, in their browser, once they confirm it (step 2); with none, not made.
    // A seat founding a workspace (0384: its person's settings' store, the one a seat founds) has it founded by its
    // person's present key where it has one, as they chose: in their browser, confirmed with their passkey.
    const held = op.t === 'genesis'
      ? !!this.ctx.present() && (await this.ctx.isHeld(key.publicKey.toString('hex')))
      : !!policy && policy.rulesVersion >= 14 && CHANGES_WORKSPACE.has(op.t) && (await this.ctx.isHeld(key.publicKey.toString('hex')));
    if (held && !this.ctx.present()) throw new Error(HELD_HERE);
    const e = held ? await this.presentEntry(ws.id, op, parents) : makeOp(ws.id, op, parents, key);
    await this.ctx.decide('policy', e.id, { op: e.op, parents: e.parents, signer: e.signer, proof: e.proof });
    return e.id;
  }

  /** An operation signed by one of the present keys (the page's): what each would sign sent to it, the signature checked. */
  private async presentEntry(workspace: string, op: PolicyOp, parents: string[]): Promise<PolicyEntry> {
    const present = this.ctx.present()!;
    const sorted = [...new Set(parents)].sort();
    const names = new Map((await this.ctx.people()).map((p) => [p.key, p.name]));
    const { key, signature } = await present.sign((k) => policyMessage(workspace, op, sorted, k), describeChange(op, (id) => names.get(id) ?? null));
    if (!present.keys.includes(key) || !crypto.verify(policyMessage(workspace, op, sorted, key), Buffer.from(signature, 'hex'), Buffer.from(key, 'hex'))) throw new Error(NOT_CONFIRMED);
    return { id: opHash(workspace, op, sorted, key), op, parents: sorted, signer: key, proof: signature };
  }

  /**
   * A change to the policy that only an admin may make (`group`'s, or the
   * workspace's): refused here first if this person may not, and checked after.
   */
  async adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'rule' | 'perm' | 'owner' }>, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    const me = this.ctx.who(await this.ctx.records()).personOf.get(key.publicKey.toString('hex'))?.key ?? null;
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
    const by = this.ctx.who(records).personOf.get(r.signer!)?.key ?? null;
    const cutoff = [...new Set(tips)].sort();
    // A server's join is its own to make (0099): no one makes it again for it.
    if (was.t === 'join' && was.role === 'server') throw new Error('A server’s joining is the server’s own: invite it again');
    const again: PolicyOp = was.t === 'join' ? { t: 'grant', group: was.group, who: by ?? '', role: was.role as Role }
      : was.t === 'revoke' ? { ...was, cutoff }
        : was.t === 'drop' ? { ...was, cutoff }
          : was;
    if (again.t === 'grant' && !again.who) throw new Error('Whose that change was is not known here');
    if (['genesis', 'seal', 'verifier', 'admit'].includes(again.t)) throw new Error('That change is not one to make again');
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
    const me = this.ctx.who(await this.ctx.records()).personOf.get(key.publicKey.toString('hex'))?.key;
    if (!me) throw new Error('Only a person makes a space');
    const nonce = randomBytes(16).toString('hex');
    const id = spaceIdFor(ws.id, me, nonce);
    await this.makeSpace(id, audience, key, nonce);
    return id;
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
   * naming this person its owner, pinned.
   */
  async ensureGenesis(person: string, key: KeyPair, fresh: boolean): Promise<void> {
    if (!fresh || !(await this.ctx.workspace()) || (await this.ctx.pin())) return;
    await this.ctx.setPin(await this.makePolicy({ t: 'genesis', admins: [person], legacy: false }, key));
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

  /**
   * The owner's device says the workspace is judged by the rules this build
   * knows (0121), where it is not yet: every device that knows them judges its
   * whole history by them from then on. Whether it said so now: only if what it
   * said counts. Signed by a key dropped here (this computer blocked, 0072), it
   * would count for nothing, and is not said: said, it would be said again at
   * each turn, for good (0138).
   */
  async adoptRules(key: KeyPair): Promise<boolean> {
    if (!(await this.ctx.workspace()) || !(await this.ctx.pin())) return false;
    const records = await this.ctx.records();
    const policy = await this.ctx.policy(records);
    const signer = key.publicKey.toString('hex');
    const me = this.ctx.who(records).personOf.get(signer)?.key ?? null;
    if (!policy.founded || !policy.isOwner(me) || policy.dropped.has(signer) || policy.rulesVersion >= KNOWN_RULES) return false;
    await this.makePolicy({ t: 'rules', v: KNOWN_RULES }, key);
    return (await this.ctx.policy()).rulesVersion >= KNOWN_RULES;
  }
}
