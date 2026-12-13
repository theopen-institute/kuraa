// Records from another device taken (0072, 0136, 0473 M2, 0504, 0517): each as records.ts (judge) says, until no more can
// be, against what this device knows (its standing); kept all at once, applied, and into the base where this device
// writes. Past what is worked out or kept (PolicyTooLarge, PeopleTooMany), none of those last offered is taken, the
// records set back as they were and those refused remembered. Part of Identity (identity.ts), which it reaches through
// IntakeContext.
import { judge, readRecord, type MemberRecord, type RecordKind, type Standing } from './records.js';
import type { Policy } from './policy.js';
import { PolicyTooLarge } from './judging.js';
import type { SerialQueue } from '../serial.js';
import type { KeyPair } from '../keys.js';
import type { Member, WorkspaceIdentity } from './config.js';
import type { DevicesInOut } from './who.js';
import type { BaseOrder, RecordStore } from './recordStore.js';
import { BASE_KINDS } from './policyOrder.js';
import { SECRET_KINDS } from './workspaceSecret.js';

/** The records the policy is worked out from: its operations, and who people are (0099: its memo is keyed on these). */
export const POLICY_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'held', 'witness']);

/**
 * The most records of who people are a workspace keeps (as 0136 for its operations, OPERATIONS_KEPT_MOST): their
 * identities' events, vouches, the key each device signs with, servers' marks, devices' witnesses (0473, M2). Each is taken from whichever device
 * passes it on, before anything shows its maker to be in (records.ts, selfProven), and a device let in can make any
 * number. Past this, none of those last offered is kept, and the device says so. Far more than people make: a
 * workspace has no more people than its operations let in, each with a few of these.
 */
export const PEOPLE_RECORDS_MOST = 50_000;
const PEOPLE_KINDS = new Set<RecordKind>(['key-event', 'vouch', 'signs', 'held', 'witness', 'continues', 'founded', 'claims']);

/** A workspace's records of who people are, more than are kept (PEOPLE_RECORDS_MOST). */
export class PeopleTooMany extends Error {
  constructor(readonly records: number) {
    super(`This workspace's records of people and their keys are too many to keep (${records}): someone in it made far more than people do. Those offered past them are not taken on this device.`);
    this.name = 'PeopleTooMany';
  }
}

/** The kinds of record that may change which devices are in the workspace, or out, and who its admins are. */
export const CHANGES_WHO = new Set<RecordKind>(['policy', 'vouch', 'key-event', 'signs', 'revoke-key', 'remove', 'held']);


/** What taking records reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface IntakeContext {
  /** Changes to the members, one at a time (Identity's). */
  readonly serial: SerialQueue;
  readonly store: RecordStore;
  workspace(): Promise<WorkspaceIdentity | null>;
  deviceKey(): Promise<KeyPair>;
  records(): Promise<MemberRecord[]>;
  policy(): Promise<Policy>;
  devices(): Promise<DevicesInOut>;
  members(): Promise<Member[]>;
  /** Who may remove a device (Identity.managers, 0068). */
  managers(): Promise<Pick<Standing, 'managers' | 'persons' | 'adminDevices' | 'assigners' | 'rules'>>;
  /** This device's clock (Identity.clock). */
  clock(): number;
  /** The base, as the host keeping it lends it (Identity.baseWriter, 0504). */
  baseWriter(): ((list: MemberRecord[]) => Promise<BaseOrder | null>) | null;
  /** Apply a record taken; if it cannot be now, it will be (reconcile) before the next change. */
  applyOrLater(r: MemberRecord, o: { rethrow: boolean; secretLater?: boolean }): Promise<void>;
  /** The workspace's secret as the records say, into the config (workspaceSecret.ts). */
  applySecret(): Promise<void>;
  /** Make the config say what the records say, in turn already (Identity.reconcile). */
  reconcileNow(): Promise<void>;
  syncRemotesOrLater(): Promise<void>;
  /** Whether a record kept was not applied (Identity.reconcile applies it); and saying one was not. */
  unapplied(): boolean;
  markUnapplied(): void;
  /** Forget the policy worked out (its memo): the records it was worked out from were set back. */
  forgetPolicy(): void;
}

export class RecordIntake {
  constructor(private readonly ctx: IntakeContext) {}

  /** What this device knows, to judge a record by. */
  private async standing(): Promise<Standing> {
    const ws = await this.ctx.workspace();
    const { out, back, left } = await this.ctx.devices();
    return {
      workspace: ws?.id ?? '',
      self: (await this.ctx.deviceKey()).publicKey.toString('hex'),
      members: new Set((await this.ctx.members()).map((m) => m.key)),
      removed: new Set(out),
      // A device that may come back (0433): what it says of its new key and its person's vouch is taken (judge).
      back,
      left,
      ...(await this.ctx.managers()),
      // Records dated ahead of this device's clock wait (FUTURE_MS).
      now: this.ctx.clock(),
    };
  }

  /**
   * Records from another device: each taken as records.ts (judge) says, until
   * no more can be (one taken may make another's maker known to be in).
   * Returns those taken.
   */
  takeRecords(list: unknown[]): Promise<MemberRecord[]> {
    return this.ctx.serial(async () => {
      // Kept all at once, written down once (not the whole file again for each).
      const taken = await this.ctx.store.batch(async () => {
        const was = await this.ctx.records();
        try {
          const kept = await this.takeNow(list);
          // What they make of the policy can be worked out, or none of them is kept (0136).
          if (kept.some((r) => POLICY_KINDS.has(r.kind))) await this.ctx.policy();
          return kept;
        } catch (e) {
          if (!(e instanceof PolicyTooLarge) && !(e instanceof PeopleTooMany)) throw e;
          await this.setBack(was, e);
          return [];
        }
      });
      // Into the base at once, where this device writes (0504): what it takes counts here as it did before.
      const ofBase = taken.filter((r) => BASE_KINDS.has(r.kind));
      const order = this.ctx.baseWriter() && ofBase.length ? await this.ctx.baseWriter()!(ofBase) : null;
      if (order) await this.ctx.store.writeOrder(order);
      return taken;
    });
  }

  /**
   * Why this workspace's records are no longer taken here, if they are not (0136): with those last
   * offered, its history of permissions was more than is worked out (PolicyTooLarge), or its records
   * of who people are more than are kept (PeopleTooMany). Someone in
   * the workspace made far more operations than people do, by design; every device they reach
   * would be held for minutes, or stopped, at each start. This device keeps the policy as it was
   * and takes none of them, nor (as each device passes them on with the rest) what comes with them.
   */
  tooLarge: string | null = null;
  /** Records offered and not kept for that, by signature: not worked out again each time they are passed on. */
  private readonly refused = new Set<string>();

  /** The records as they were before some were taken that made the policy too large to work out (or people's records too many); those, remembered as refused. */
  private async setBack(was: MemberRecord[], why: PolicyTooLarge | PeopleTooMany): Promise<void> {
    const had = new Set(was.map((r) => r.sig));
    // Never more remembered than a few floods' worth: past that, forgotten, and worked out again if offered.
    if (this.refused.size > 100_000) this.refused.clear();
    for (const r of await this.ctx.records()) if (!had.has(r.sig)) this.refused.add(r.sig);
    await this.ctx.store.restore(was);
    this.ctx.forgetPolicy();
    this.tooLarge = why.message;
    // What taking them did to git's settings (remotes, the secret), as the records kept say.
    this.ctx.markUnapplied();
    await this.ctx.reconcileNow().catch(() => undefined);
  }

  private async takeNow(list: unknown[]): Promise<MemberRecord[]> {
    if (this.ctx.unapplied()) await this.ctx.reconcileNow();
    const known = new Set([...(await this.ctx.records()).map((r) => r.sig), ...this.refused]);
    // Those held already (or refused) passed over before their signatures are checked: every device passes on all it has.
    const sigOf = (v: unknown) => (typeof v === 'object' && v !== null ? (v as { sig?: unknown }).sig : undefined);
    let waiting = list.filter((v) => !known.has(sigOf(v) as string)).map(readRecord).filter((r): r is MemberRecord => !!r);
    const taken: MemberRecord[] = [];
    if (!waiting.length) return taken;
    let secret = false;
    // What this device knows, read once and kept up to date as records are taken.
    const standing = await this.standing();
    for (let progress = true; progress && waiting.length;) {
      progress = false;
      const next: MemberRecord[] = [];
      // Who is an admin, worked out again once a round (0071), not after each record: a record that waits for
      // what one taken this round says is judged again in the next.
      let stale = false;
      for (const r of waiting) {
        const verdict = judge(r, standing);
        if (verdict === 'take') {
          // One that says what a newer record says already is passed over: nothing changes.
          if (!(await this.ctx.store.keepRecord(r))) continue;
          // The secret, its mark (0517), and who is out (whose secret counts, 0136): applied once all are taken, not worked out for each.
          if (SECRET_KINDS.has(r.kind) || CHANGES_WHO.has(r.kind)) secret = true;
          await this.ctx.applyOrLater(r, { rethrow: false, secretLater: true });
          // Who is in, and who is an admin, may have changed: a record waiting for that is judged again.
          if (CHANGES_WHO.has(r.kind)) stale = true;
          taken.push(r);
          progress = true;
        } else if (verdict === 'wait') next.push(r);
      }
      if (stale) Object.assign(standing, await this.standing());
      waiting = next;
    }
    // No more records of who people are than a workspace has (PEOPLE_RECORDS_MOST): past that, none of these is kept
    // (takeRecords). A count every device holding the same records comes to alike.
    if (taken.some((r) => PEOPLE_KINDS.has(r.kind))) {
      let people = 0;
      for (const r of this.ctx.store.batchList ?? (await this.ctx.records())) if (PEOPLE_KINDS.has(r.kind)) people++;
      if (people > PEOPLE_RECORDS_MOST) throw new PeopleTooMany(people);
    }
    if (secret) {
      await this.ctx.applySecret().catch((e: Error) => {
        // A policy too large to work out is the caller's to undo (takeRecords); anything else, tried again later.
        if (e instanceof PolicyTooLarge) throw e;
        this.ctx.markUnapplied();
      });
    }
    // One could not be applied: try again now, and if that fails too, before the next change.
    if (this.ctx.unapplied()) await this.ctx.reconcileNow().catch(() => undefined);
    if (taken.length) await this.ctx.syncRemotesOrLater();
    return taken;
  }
}
