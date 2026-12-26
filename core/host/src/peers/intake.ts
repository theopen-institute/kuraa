// Records from another device taken (0072, 0136, 0473 M2, 0504, 0517, 0793): each as records.ts (judge) says, until no
// more can be, against what this device knows (its standing); kept all at once, applied, and the order read again where this
// device writes. A device full of operations takes only the owner's and the admins' (records.ts, HELD_MOST). Records of who people are past their maker's share (peopleQuota.ts) are let
// go of, the rest taken. Part of Identity (identity.ts), which it reaches through IntakeContext.
import { checkpointsBefore } from './checkpoints.js';
import { fullFor, HELD_MOST, judge, readRecord, type MemberRecord, type RecordKind, type Standing } from './records.js';
import type { Policy } from './policy.js';
import { followsFrom } from './policyOrder.js';
import type { SerialQueue } from '../base/serial.js';
import type { KeyPair } from '../base/keys.js';
import type { Member, WorkspaceIdentity } from './config.js';
import type { DevicesInOut } from './who.js';
import type { RecordStore } from './recordStore.js';
import { PEOPLE_KINDS, PEOPLE_MOST, checkpointsPast, overOutsiders, overShares, type PeopleMost } from './peopleQuota.js';

/**
 * The records the policy is worked out from: its operations, and who people are (0099: its memo is keyed on these). The
 * key each device signs with too: whose device passed a revocation on says whether its heads are its person's word
 * (who.ts, ownWrapped; 0708), so a revocation that came before its maker's `signs` counts otherwise once that comes.
 */
export const POLICY_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'signs', 'checkpoint']);

/**
 * The most records of who people are not in the workspace a device keeps, together (0473 M2; since 0793 each maker's
 * share counted first, and those of people in the workspace not here: peopleQuota.ts, PEOPLE_MOST).
 */
export const PEOPLE_RECORDS_MOST = PEOPLE_MOST.outsiders;

/** Records of who people are past their maker's share, let go of (0793): what the device says. */
/** What a device full of operations says (1020). */
export const FULL = `This device holds more than ${HELD_MOST.toLocaleString('en')} changes to who is in the workspace, and takes only the owner's and the admins' until they are tidied`;

export class PeopleTooMany extends Error {
  constructor(readonly records: number) {
    super(`Someone made far more records of who they are, or of their keys, than people do (${records} past their share): those are not kept on this device.`);
    this.name = 'PeopleTooMany';
  }
}

/** The kinds of record that may change which devices are in the workspace, or out, and who its admins are. */
export const CHANGES_WHO = new Set<RecordKind>(['policy', 'vouch', 'key-event', 'signs', 'revoke-key']);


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
  managers(): Promise<Pick<Standing, 'managers' | 'persons' | 'once' | 'owners' | 'linkMakers' | 'trusted' | 'sealedFor' | 'servers'>>;
  /** This device's clock (Identity.clock). */
  clock(): number;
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
  /** The genesis this workspace is pinned to; a test's context may give none. */
  pin?(): Promise<string | null>;
  /** Whether an identity, or a key, is in the workspace (0793): in it, taken out of it, or a server, as the policy has it; or the person of a device in. */
  inWorkspace(): Promise<(who: string) => boolean>;
  /** The IDs of the chain of checkpoints read from `list` (recordOrder): kept first where a key's checkpoints are past its share (0974). */
  chainRead?(list: MemberRecord[]): Promise<ReadonlySet<string>>;
}

/**
 * A batch with each operation after the parents it names, and each checkpoint after the one before it, where they came
 * with it (the full audit, 7): under a log begun again one is taken only with those held, and a batch sent children
 * first took a round of judging, and a reading of the policy, for each record.
 */
export function parentsFirst(list: MemberRecord[]): MemberRecord[] {
  const idOf = (r: MemberRecord) => `${r.kind === 'policy' ? 'p' : 'c'}:${r.subject}`;
  const before = (r: MemberRecord) => (r.kind === 'policy' ? (r.parents ?? []).map((p) => `p:${p}`) : r.kind === 'checkpoint' && r.previous ? [`c:${r.previous}`] : []);
  const by = new Map<string, MemberRecord[]>();
  for (const r of list) if (r.kind === 'policy' || r.kind === 'checkpoint') by.set(idOf(r), [...(by.get(idOf(r)) ?? []), r]);
  if (by.size < 2) return list;
  const out: MemberRecord[] = [];
  // Put already, or being put (one that names itself through others is put as it comes).
  const seen = new Set<MemberRecord>();
  const on = new Set<MemberRecord>();
  // Not by calling itself: a log is as deep as it is long.
  for (const first of list) {
    const stack: MemberRecord[] = [first];
    while (stack.length) {
      const r = stack.at(-1)!;
      on.add(r);
      const lacks = seen.has(r) ? undefined : before(r).flatMap((k) => by.get(k) ?? []).find((d) => !seen.has(d) && !on.has(d));
      if (lacks) {
        stack.push(lacks);
        continue;
      }
      if (!seen.has(r)) out.push(r);
      seen.add(r);
      on.delete(r);
      stack.pop();
    }
  }
  return out;
}

export class RecordIntake {
  /** `most`: each maker's share of records of who people are (peopleQuota.ts); smaller in tests. */
  constructor(private readonly ctx: IntakeContext, private readonly most: PeopleMost = PEOPLE_MOST) {}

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
      // Records whose date can decide something wait while dated ahead of this clock (FUTURE_MS, dateDecides).
      now: this.ctx.clock(),
      // What the checkpoints held place: a key's revocation among them is taken whoever passes it on (judge).
      placed: new Set((await this.ctx.records()).flatMap((r) => (r.kind === 'checkpoint' ? r.placed ?? [] : []))),
      formNow: checkpointsNow(await this.ctx.records()),
      held: (await this.ctx.records()).filter((r) => r.kind === 'policy' && r.workspace === ws?.id).length,
      ...(await this.begun(ws?.id)),
    };
  }

  /** Where the log has begun again here (1020): what the door then asks (records.ts, Standing.begun). */
  private async begun(workspace: string | undefined): Promise<Pick<Standing, 'begun'>> {
    const pin = (await this.ctx.pin?.()) ?? null;
    if (!pin || !workspace) return {};
    // What follows from the pinned genesis, not all that is held: the genesis of each beginning before it is kept
    // too, and the log of before named those as its first parents (the second full audit).
    const follows = followsFrom(await this.ctx.records(), workspace, pin);
    return follows.from ? { begun: { pin, ...follows } } : {};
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
        const kept = await this.takeNow(list);
        // What they make of the policy is worked out now, not at the next question.
        if (kept.some((r) => POLICY_KINDS.has(r.kind))) await this.ctx.policy();
        return kept;
      });
      return taken;
    });
  }

  /**
   * Why some of this workspace's records are not taken here, if they are not. This device is full (1020; records.ts,
   * HELD_MOST): it holds more operations than a workspace makes between two beginnings of its log, and takes only the
   * owner's and the admins' until the log is begun again. Or (0793) someone's records of who they are went past
   * their share (PeopleTooMany): those are let go of, the rest taken as ever.
   */
  tooLarge: string | null = null;
  /**
   * Records of who people are let go of past their maker's share (0793), by signature: passed over when offered again,
   * until a record is taken that may change who ranks where (a key event, a vouch, an operation: peopleQuota.ts).
   */
  private readonly overShare = new Set<string>();

  /** Whether a record offered is passed over: let go of past its maker's share, and nothing changed since. */
  passedOver(sig: string): boolean {
    return this.overShare.has(sig);
  }

  /**
   * Let go of the records of who people are past their maker's share (0793; peopleQuota.ts), of those kept, but this
   * device's own: their signatures. In a batch of the store (takeRecords).
   */
  async letGoPastShares(): Promise<Set<string>> {
    const list = this.ctx.store.batchList ?? (await this.ctx.records());
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const chain = checkpointsPast(list, this.most) ? await this.ctx.chainRead?.(list) : undefined;
    const { over, kept } = overShares(list, this.most, chain);
    if (kept.size > this.most.outsiders) for (const r of overOutsiders(kept, await this.ctx.inWorkspace(), this.most)) over.add(r);
    for (const r of over) if (r.by === self) over.delete(r);
    const gone = new Set<string>();
    if (!over.size) return gone;
    await this.ctx.store.drop(over);
    // Never more remembered than a few floods' worth: past that, forgotten, and worked out again if offered.
    if (this.overShare.size > 100_000) this.overShare.clear();
    for (const r of over) {
      this.overShare.add(r.sig);
      gone.add(r.sig);
    }
    this.tooLarge = new PeopleTooMany(over.size).message;
    // What those already applied did (who is in, the secret), as the records kept say.
    this.ctx.markUnapplied();
    return gone;
  }

  private async takeNow(list: unknown[]): Promise<MemberRecord[]> {
    if (this.ctx.unapplied()) await this.ctx.reconcileNow();
    const known = new Set([...(await this.ctx.records()).map((r) => r.sig), ...this.overShare]);
    // Those held already passed over before their signatures are checked: every device passes on all it has.
    const sigOf = (v: unknown) => (typeof v === 'object' && v !== null ? (v as { sig?: unknown }).sig : undefined);
    let waiting = parentsFirst(list.filter((v) => !known.has(sigOf(v) as string)).map(readRecord).filter((r): r is MemberRecord => !!r));
    let taken: MemberRecord[] = [];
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
          // Not a genesis: what descends from another is not of this log (the standing is read again after the round).
          if (r.kind === 'policy' && r.op?.t !== 'genesis') standing.begun?.ops.add(r.subject);
          if (r.kind === 'policy') standing.held = (standing.held ?? 0) + 1;
          if (r.kind === 'checkpoint') standing.begun?.checkpoints.add(r.subject);
          // The secret, its mark (0517), and who is out (whose secret counts, 0136): applied once all are taken, not worked out for each.
          if (CHANGES_WHO.has(r.kind) || r.kind === 'secret-for') secret = true;
          await this.ctx.applyOrLater(r, { rethrow: false, secretLater: true });
          // Who is in, and who is an admin, may have changed: a record waiting for that is judged again.
          // A checkpoint may place a revocation that waited for it.
          if (CHANGES_WHO.has(r.kind) || r.kind === 'checkpoint') stale = true;
          taken.push(r);
          progress = true;
        } else if (verdict === 'wait') next.push(r);
      }
      if (stale) Object.assign(standing, await this.standing());
      waiting = next;
    }
    // Full, and something passed over for it: said (Health), until the log is begun again.
    if (waiting.some((r) => fullFor(r, standing))) this.tooLarge = FULL;
    else if (this.tooLarge === FULL && (standing.held ?? 0) < HELD_MOST) this.tooLarge = null;
    // No more records of who people are than each maker's share (0793): those past it let go of, whenever they came,
    // so every device holding the same records keeps the same of them; the rest taken.
    // Something taken that may change who ranks where, or who is in: those let go of before are judged again when offered.
    if (taken.some((r) => r.kind === 'key-event' || r.kind === 'vouch' || r.kind === 'policy')) this.overShare.clear();
    if (taken.some((r) => PEOPLE_KINDS.has(r.kind))) {
      const gone = await this.letGoPastShares();
      if (gone.size) taken = taken.filter((r) => !gone.has(r.sig));
    }
    if (secret) {
      await this.ctx.applySecret().catch(() => this.ctx.markUnapplied());
    }
    // One could not be applied: try again now, and if that fails too, before the next change.
    if (this.ctx.unapplied()) await this.ctx.reconcileNow().catch(() => undefined);
    if (taken.length) await this.ctx.syncRemotesOrLater();
    return taken;
  }
}

/** The checkpoints held that are of the form since the log began again (1013), by ID: what one saying no state must follow to be taken (records.ts, judge). */
function checkpointsNow(records: readonly MemberRecord[]): Set<string> {
  const before = checkpointsBefore(records);
  return new Set(records.filter((r) => r.kind === 'checkpoint' && !before.has(`${r.subject}\0${r.by}`)).map((r) => r.subject));
}
