// What the policy's change brings about on this device, in one place (0919, 0899's R8): the places this device's links
// invited people back into, given as their joins count (0738), and a claim handed back to its owner by one (0862); the
// places of those come to the workspace founded again, given back by the founder's own devices (0688); a key revoked as
// lost or stolen said here and its links closed (0454, 0708); and links that let no one in any more unlinked (0112,
// 0121, 0670). Each is a function of the policy as it now is, and runs once as the policy changes (records taken or
// made here, this device starting), and once more when a link's grace runs out; one run at a time. What is this
// person's to accept (0702, H5: spaces to carry over, 0689; places to give back where they did not found it) runs as
// they accept it (accept). Members' (members.ts), which answers for it.
import type { KeyPair } from '../base/keys.js';
import { carryOverSpaces, mayGivePlace, mayHandBack, mayRecognise, type ContinuityWork } from './continuity.js';
import { placesToGive, type Places } from './founding.js';
import { digestOf } from './gossip.js';
import type { AgainOp } from './identity.js';
import type { IssuedLink } from './invite.js';
import { WORKSPACE, type Policy, type Role } from './policy.js';
import type { PolicyEntry, PolicyOp } from './policyOps.js';
import type { MemberRecord } from './records.js';

/** An admin's operation (members.ts, adminOp). */
export type AdminOp = Extract<PolicyOp, { t: 'grant' | 'revoke' | 'perm' }>;
/** A revocation of a key as lost or stolen (0454), as its record says. */
export type LostRevocation = Pick<MemberRecord, 'person' | 'personKey' | 'subject' | 'proof' | 'at'> & { sig?: string };

/** What the reactions read and do, on this device. */
export interface ReactingWork {
  closing(): boolean;
  /** Joining by a link, not in yet: nothing unlinked (its device is no admin's here yet). */
  joining(): boolean;
  /** This person's identity ID; null where this computer has none. */
  me(): Promise<string | null>;
  policy(): Promise<{ policy: Policy; me: string | null }>;
  records(): Promise<MemberRecord[]>;
  entries(): Promise<Map<string, PolicyEntry>>;
  links(): Promise<IssuedLink[]>;
  /** A link's place or claim given: nothing more by it (inviting.ts, placeDone). */
  placeDone(link: string): Promise<void>;
  /** The claim of ownership made here, as the records say; null where it was not founded again (members.ts, founded). */
  here(): Promise<Places | null>;
  /** Whether this person founded the workspace again (0688): its genesis is signed by a key of theirs. */
  foundedByMe(): Promise<boolean>;
  adminOp(op: AdminOp): Promise<void>;
  /** Who reads a space, said (identity.ts, makeSpace): only by whoever may. */
  makeSpace(op: Extract<PolicyOp, { t: 'space' }>): Promise<void>;
  /** This device's changes a beginning it went on under did not keep, to make again (1059: identity.ts, toMakeAgain), and those made. */
  toMakeAgain(): Promise<AgainOp[]>;
  madeAgain(made: number): Promise<void>;
  recognise(lost: string, next: string): Promise<unknown>;
  handBack(next: string, link?: IssuedLink): Promise<unknown>;
  /** Whether a handover made here is settled here at once (checkpointing.ts, mayPlace). */
  mayPlace(): Promise<boolean>;
  continuity(): ContinuityWork;
  signingKeyNow(): Promise<KeyPair>;
  /** Links that let no one in any more unlinked (inviting.ts, unlinkStale), by an admin's device. */
  unlinkStale(key: KeyPair): Promise<void>;
  /** A revocation of a key as lost said here too (identity.ts, revokeKey): by its person, or as an admin's (0708). */
  revokeKey(r: LostRevocation, o: { admin: boolean }): Promise<void>;
  /** Whether a device in this workspace signs with the key (identity.ts, devicesSigningWith). */
  signedWithHere(key: string): Promise<boolean>;
  /** The keys cut: revoked by their person, counting (identity.ts, cutKeys). */
  cutKeys(): Promise<ReadonlyMap<string, unknown>>;
  /** Every invite link still open and made before `before` closed (members.ts, closeLinks). */
  closeLinks(before: number): Promise<void>;
  membersChanged(): Promise<void>;
  log(m: string): void;
}

/**
 * Who is out of the workspace by their own leaving alone, said before the join that let them back in and not known to
 * whoever let them in (1144): with the join's place, and the key of the device that let them in. `at`: when each
 * operation was made, by its maker's clock. One made knowing of the join, or by someone else, takes them out as it says.
 */
export function outByLeavingBefore(policy: Policy, entries: ReadonlyMap<string, PolicyEntry>, at: ReadonlyMap<string, number>): { who: string; by: string; group: string; role: Role }[] {
  const knows = (from: PolicyEntry, id: string): boolean => {
    const seen = new Set<string>();
    const next = [...from.parents];
    for (let p = next.pop(); p !== undefined; p = next.pop()) {
      if (p === id) return true;
      if (!seen.has(p)) next.push(...(entries.get(p)?.parents ?? []));
      seen.add(p);
    }
    return false;
  };
  // One that found them out already took no one out, and says as much that they are to be.
  const already = new Set(policy.clashes.filter((c) => c.refused === 'alreadyOut').map((c) => c.lost));
  const said = (id: string) => policy.counted.has(id) || already.has(id);
  const out = new Map<string, { who: string; by: string; group: string; role: Role }>();
  for (const e of entries.values()) {
    const { op, person: who } = e;
    if (op.t !== 'join' || op.role === 'server' || !op.letIn || !who || policy.role(who) !== null || !policy.counted.has(e.id)) continue;
    const since = [...entries.values()].filter((r) => r.op.t === 'revoke' && r.op.group === WORKSPACE && r.op.who === who && said(r.id) && !knows(e, r.id));
    const before = (r: PolicyEntry) => r.person === who && (at.get(r.id) ?? Infinity) < op.letIn!.at && !knows(r, e.id);
    if (since.length && since.every(before)) out.set(who, { who, by: op.letIn.by, group: op.group, role: op.role });
  }
  return [...out.values()];
}

export class Reacting {
  /** The runs, one after another (exclusive). */
  private chain: Promise<unknown> = Promise.resolve();
  /** The run waiting to begin, if one is (changed). */
  private pending: Promise<void> | null = null;
  /** The records as the last run left them: a run finding the same has nothing to react to. */
  private lastDigest: string | null = null;
  /** The lost revocations reacted to, by their signatures: each once. */
  private readonly lostSaid = new Set<string>();

  constructor(private readonly work: ReactingWork) {}

  /**
   * The policy changed (records taken or made here, or this device started): every reaction run once for it. One run
   * at a time, and one waiting at most: a call while one waits joins it, and the run waited for begins after the call,
   * so it sees what the caller changed. Nothing where the records are as the last run left them.
   */
  changed(): Promise<void> {
    this.pending ??= this.exclusive(() => {
      this.pending = null;
      return this.react();
    });
    return this.pending;
  }

  /** What is this person's to accept (0702, H5) done, as they chose to: spaces carried over (0689), places given back (0688). */
  accept(): Promise<void> {
    return this.exclusive(async () => {
      if (!(await this.work.me())) return;
      const n = await carryOverSpaces(this.work.continuity());
      if (n) this.work.log(`peers: ${n} space${n === 1 ? '' : 's'} carried over to someone's new identity`);
      await this.giveBackPlaces(true);
      await this.work.membersChanged();
    });
  }

  /**
   * A key revoked as lost or stolen (0454), as a record of another workspace of this person's says (the hub says it in
   * each, person-scope.ts): the revocation said here too, where this device is that person's or an admin's (0708),
   * and every link still open closed. Whether the revocation counts here. One taken here is reacted to as the policy
   * changes (changed).
   */
  lostHere(r: LostRevocation): Promise<boolean> {
    return this.exclusive(() => this.lost(r));
  }

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(fn);
    this.chain = p.catch(() => undefined);
    return p;
  }

  private async react(): Promise<void> {
    if (this.work.closing()) return;
    const records = await this.work.records();
    if (digestOf(records) === this.lastDigest) return;
    // First: a lost key's links closed, its revocation said here, before anything else is made on record.
    for (const r of records) {
      if (r.kind !== 'revoke-key' || !r.lost || this.lostSaid.has(r.sig)) continue;
      this.lostSaid.add(r.sig);
      await this.lost(r).catch((e: Error) => this.work.log(`peers: a device lost: ${e.message}`));
    }
    // What this device made that a beginning it went on under did not keep (1059), made again.
    await this.makeAgain().catch((e: Error) => this.work.log(`peers: making changes again after the record was begun again: ${e.message}`));
    // Founded again here (0688): those who have come given back their places, by the founder's devices. Anyone else's,
    // and spaces to carry over (0689), proposed in People, never done by themselves (0702, H5: accept).
    await this.giveBackPlaces(false).catch((e: Error) => this.work.log(`peers: giving back places: ${e.message}`));
    // Someone invited back in a lost identity's place by a link of this device's (0738), or a claim handed back to its
    // owner's new identity by one (0862): given as their join counts.
    await this.givePlacesByLinks().catch((e: Error) => this.work.log(`peers: giving a place by its link: ${e.message}`));
    // Someone this person let in after they had left, and heard of leaving only now (1144): in again.
    await this.letInAgain(records).catch((e: Error) => this.work.log(`peers: letting someone in again: ${e.message}`));
    // Links this device revoked, unlinked in the policy, where their grants could still let someone in. Not one that
    // expired (the audit of 24 December): see unlinkStale.
    if (!this.work.joining() && (await this.work.me())) {
      await this.work.unlinkStale(await this.work.signingKeyNow()).catch((e: Error) => this.work.log(`peers: could not unlink old invite links: ${e.message}`));
    }
    this.lastDigest = digestOf(await this.work.records());
  }

  /**
   * This device's own changes that the log's new beginning did not keep, made again under it (1059): the primary
   * device had not heard of them as the log was tidied or the workspace handed on. Its grants, removals, rules and
   * spaces' readers as they were, and a place for each person it let in by a link whose join was not kept: they were out again, told on
   * two devices, and their work refused. Each tried once, where it still changes something and this person still
   * may; what is not made stays said as not kept (Identity.begunSaid).
   */
  private async makeAgain(): Promise<void> {
    if (this.work.joining()) return;
    const ops = await this.work.toMakeAgain();
    if (!ops.length) return;
    let made = 0;
    for (const op of ops) {
      const { policy } = await this.work.policy();
      // Said already by the beginning, or by one made again before it: nothing to make.
      const moot = op.t === 'grant' ? policy.role(op.who, op.group) === op.role
        : op.t === 'revoke' ? policy.role(op.who, op.group) === null
          : op.t === 'space' ? policy.spaces.get(op.id)?.audience.join() === [...new Set(op.audience)].sort().join() : false;
      if (moot) {
        made++;
        continue;
      }
      // A rule for a space not here (its making not kept, nor made again): no one could read what it names (1065).
      if (op.t === 'perm' && op.space && !policy.spaces.has(op.space)) {
        this.work.log(`peers: who reads ${op.path || 'the workspace'} was not made again: the space it names is not known here`);
        continue;
      }
      await (op.t === 'space' ? this.work.makeSpace(op) : this.work.adminOp(op)).then(() => made++, (e: Error) => this.work.log(`peers: a change made before the record was begun again could not be made again: ${e.message}`));
    }
    await this.work.madeAgain(made);
    if (made) await this.work.membersChanged();
  }

  /**
   * Those who left and came back by a link of this person's, their leaving heard of only after (1144): it falls after
   * their join in the log, as whoever let them in had not heard it, and they were out again though everyone had them
   * in. Given the place their link gave, as a change of its own.
   */
  private async letInAgain(records: readonly MemberRecord[]): Promise<void> {
    if (this.work.joining()) return;
    const { policy, me } = await this.work.policy();
    if (!me) return;
    const { personOfKey } = this.work.continuity();
    for (const { who, by, group, role } of outByLeavingBefore(policy, await this.work.entries(), new Map(records.filter((r) => r.kind === 'policy').map((r) => [r.subject, r.at])))) {
      if ((await personOfKey(by)) !== me || !policy.isAdmin(me, group)) continue;
      if (group !== WORKSPACE) await this.work.adminOp({ t: 'grant', group: WORKSPACE, who, role: 'member' });
      await this.work.adminOp({ t: 'grant', group, who, role });
      this.work.log(`peers: ${who.slice(0, 8)}… had left before they were let in by a link, which was heard only now: in again`);
      await this.work.membersChanged();
    }
  }

  /**
   * The places of those who have come to the workspace founded again given back (0688, 0689): their groups and roles as
   * they were, as far as this person may give them. Each once; nothing where it was not founded again. By themselves
   * only on the founder's devices, whose word the places are; anyone else's as they accept (0702, H5).
   */
  private async giveBackPlaces(accepted: boolean): Promise<void> {
    const here = await this.work.here();
    if (!here || (!accepted && !(await this.work.foundedByMe()))) return;
    const { policy, me } = await this.work.policy();
    for (const op of placesToGive(policy, await this.work.entries(), me, here)) {
      await this.work.adminOp(op).catch((e: Error) => this.work.log(`peers: could not give back a place in ${op.group}: ${e.message}`));
    }
  }

  /**
   * The places this device's links invited people back in (0738) given, as their joins count: whoever joined by one takes
   * the place of the one it names (recognise, 0686); and a claim handed back to its owner by one (0862). Each once; a
   * place no longer this person's to give let go of.
   */
  private async givePlacesByLinks(): Promise<void> {
    for (const l of (await this.work.links()).filter((x) => x.place)) {
      const { policy, me } = await this.work.policy();
      const next = policy.usedBy.get(l.id);
      const entries = await this.work.entries();
      if (mayGivePlace(policy, entries, me, l.place!)) {
        await this.work.placeDone(l.id);
        continue;
      }
      if (!next) continue;
      // Done once given, or where it is not theirs to take (their own place, or out again since). One that could not
      // be given just now (not written, say) is kept, and given at the next change (the audit of 27 December): marked
      // done all the same, whoever was invited back never got their place, and nothing said so.
      const given = await this.work.recognise(l.place!, next).then(() => true, (e: Error) => {
        this.work.log(`peers: could not give a place by its link: ${e.message}`);
        return !!mayRecognise(policy, entries, me, l.place!, next);
      });
      if (given) await this.work.placeDone(l.id);
    }
    // A claim handed back to its owner's new identity by a link (0862): theirs as their join counts, each once.
    for (const l of (await this.work.links()).filter((x) => x.owner)) {
      const { policy, me } = await this.work.policy();
      const here = await this.work.here();
      if (mayHandBack(policy, me, here) || here!.owner !== l.owner) {
        await this.work.placeDone(l.id);
        continue;
      }
      const next = policy.usedBy.get(l.id);
      // Only where it is settled at once, as a handover made by hand (1013): the link waits until this device may.
      if (!next || !(await this.work.mayPlace())) continue;
      // Likewise: done once handed back, or where whoever joined cannot take it (handBack's own rules); kept where it
      // could not be done just now.
      const handed = await this.work.handBack(next, l).then(() => true, (e: Error) => {
        this.work.log(`peers: could not hand the claim back by its link: ${e.message}`);
        return next === me || next === here!.owner || !policy.role(next);
      });
      if (handed) await this.work.placeDone(l.id);
    }
  }

  /**
   * A key revoked as lost or stolen (0454): the revocation said here too, where this device is that person's (it may
   * be the only one of theirs in this workspace), or as
   * an admin's where a device here signs with it (0708); and, for a revocation that counts (0473 L4: not one by a key
   * its identity replaced, nor of a key never theirs), every link still open closed (0676): whoever has the device
   * may hold any link, or know its topic.
   */
  private async lost(r: LostRevocation): Promise<boolean> {
    if (!r.person || !r.personKey || !r.proof) return false;
    const me = await this.work.me();
    if (me === r.person) await this.work.revokeKey(r, { admin: false });
    else if (await this.passOnAsAdmin(me, r.subject)) await this.work.revokeKey(r, { admin: true });
    if (!(await this.work.cutKeys()).has(r.subject)) return false;
    await this.work.closeLinks(r.at);
    return true;
  }

  /** Whether this device passes on a revocation of `key`, someone else's, as an admin's (0708): this person an admin, and a device here signing with the key. */
  private async passOnAsAdmin(me: string | null, key: string): Promise<boolean> {
    if (!me) return false;
    const { policy } = await this.work.policy();
    if (!policy.isAdmin(me)) return false;
    return this.work.signedWithHere(key);
  }
}
