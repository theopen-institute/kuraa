// What the policy's change brings about on this device, in one place (0919, 0899's R8): the places this device's links
// invited people back into, given as their joins count (0738), and a claim handed back to its owner by one (0862); the
// places of those come to the workspace founded again, given back by the founder's own devices (0688); a key revoked as
// lost or stolen said here and its links closed (0454, 0708); and links that let no one in any more unlinked (0112,
// 0121, 0670). Each is a function of the policy as it now is, and runs once as the policy changes (records taken or
// made here, this device starting), and once more when a link's grace runs out; one run at a time. What is this
// person's to accept (0702, H5: spaces to carry over, 0689; places to give back where they did not found it) runs as
// they accept it (accept). Members' (members.ts), which answers for it.
import type { KeyPair } from '../base/keys.js';
import { carryOverSpaces, mayGivePlace, mayHandBack, type ContinuityWork } from './continuity.js';
import { placesToGive, type Places } from './founding.js';
import { digestOf } from './gossip.js';
import type { IssuedLink } from './invite.js';
import { GRACE_MS } from './inviting.js';
import type { Policy } from './policy.js';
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
  recognise(lost: string, next: string): Promise<unknown>;
  handBack(next: string, link?: IssuedLink): Promise<unknown>;
  /** Whether a handover made here is settled here at once (checkpointing.ts, mayPlace). */
  mayPlace(): Promise<boolean>;
  continuity(): ContinuityWork;
  signingKeyNow(): Promise<KeyPair>;
  /** Links that let no one in any more unlinked (inviting.ts, unlinkStale), by an admin's device. */
  unlinkStale(key: KeyPair, now: number): Promise<void>;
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

export class Reacting {
  /** The runs, one after another (exclusive). */
  private chain: Promise<unknown> = Promise.resolve();
  /** The run waiting to begin, if one is (changed). */
  private pending: Promise<void> | null = null;
  /** The records as the last run left them: a run finding the same has nothing to react to. */
  private lastDigest: string | null = null;
  /** The lost revocations reacted to, by their signatures: each once. */
  private readonly lostSaid = new Set<string>();
  /** When a link's grace next runs out (schedule), and the run waiting for it. */
  private dueAt: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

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

  /** The node is closing: no run waits for a link's grace any more. */
  close(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.chain.then(fn);
    this.chain = p.catch(() => undefined);
    return p;
  }

  private async react(): Promise<void> {
    if (this.work.closing()) return;
    const records = await this.work.records();
    const now = Date.now();
    const changed = digestOf(records) !== this.lastDigest;
    const due = this.dueAt !== null && this.dueAt <= now;
    if (!changed && !due) return;
    this.dueAt = null;
    if (changed) {
      // First: a lost key's links closed, its revocation said here, before anything else is made on record.
      for (const r of records) {
        if (r.kind !== 'revoke-key' || !r.lost || this.lostSaid.has(r.sig)) continue;
        this.lostSaid.add(r.sig);
        await this.lost(r).catch((e: Error) => this.work.log(`peers: a device lost: ${e.message}`));
      }
      // Founded again here (0688): those who have come given back their places, by the founder's devices. Anyone else's,
      // and spaces to carry over (0689), proposed in People, never done by themselves (0702, H5: accept).
      await this.giveBackPlaces(false).catch((e: Error) => this.work.log(`peers: giving back places: ${e.message}`));
      // Someone invited back in a lost identity's place by a link of this device's (0738), or a claim handed back to its
      // owner's new identity by one (0862): given as their join counts.
      await this.givePlacesByLinks().catch((e: Error) => this.work.log(`peers: giving a place by its link: ${e.message}`));
    }
    // Links this device revoked, or made and expired, and (0112) any link the joins by it say has expired, unlinked in
    // the policy, where their grants could still let someone in; an hour's grace after expiry (0121).
    if (!this.work.joining() && (await this.work.me())) {
      await this.work.unlinkStale(await this.work.signingKeyNow(), now).catch((e: Error) => this.work.log(`peers: could not unlink old invite links: ${e.message}`));
    }
    this.lastDigest = digestOf(await this.work.records());
    await this.schedule(now);
  }

  /** The run waiting for the next link's grace to run out, if any link's will. */
  private async schedule(now: number): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.work.closing()) return;
    let next: number | null = null;
    const at = (expires: number | undefined) => {
      if (!expires) return;
      const due = expires + GRACE_MS;
      if (due > now && (next === null || due < next)) next = due;
    };
    for (const l of await this.work.links()) at(l.expires);
    for (const r of await this.work.records()) {
      const op = r.kind === 'policy' ? r.op : undefined;
      if (op?.t === 'join' && !op.once && op.role !== 'server') at(op.expires);
    }
    this.dueAt = next;
    if (next === null) return;
    this.timer = setTimeout(() => void this.changed().catch(() => undefined), Math.min(next - now + 1000, 2 ** 31 - 1));
    this.timer.unref?.();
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
      if (mayGivePlace(policy, await this.work.entries(), me, l.place!)) {
        await this.work.placeDone(l.id);
        continue;
      }
      if (!next) continue;
      await this.work.recognise(l.place!, next).catch((e: Error) => this.work.log(`peers: could not give a place by its link: ${e.message}`));
      await this.work.placeDone(l.id);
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
      await this.work.handBack(next, l).catch((e: Error) => this.work.log(`peers: could not hand the claim back by its link: ${e.message}`));
      await this.work.placeDone(l.id);
    }
  }

  /**
   * A key revoked as lost or stolen (0454): the revocation said here too, where this device is that person's (it may
   * be the only one of theirs in this workspace), carrying the secret anew where a device signs with it (0916), or as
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
