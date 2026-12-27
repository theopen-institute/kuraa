// The workspace's secret, the whole of its life (0028, 0099, 0121, 0136, 0453, 0473, 0916): drawn and sealed into the
// removal that takes someone out (the removal carries the secret), which one counts (the last removal that counts, in
// the records' one order), sealed once for each person, to their own key (1041), and to a server by its own; opened here
// and put into git config, sealed again to a person whose key is named after (secret-for, 2a), and checked as a welcome
// hands it to a device joining. Nothing hands it between devices in (1041, step 3). Part of Identity (identity.ts), which it
// reaches through SecretContext.
import { randomBytes } from '../base/crypto.js';
import { openSealedTo, sealToKey } from '../boxKey.js';
import type { SigningKey } from '../signer.js';
import type { WorkspaceConfig, WorkspaceIdentity } from './config.js';
import { secretHashOf, type InviteLink } from './invite.js';
import { WORKSPACE, type Policy } from './policy.js';
import type { SealedSecret } from './policyOps.js';
import { pinIn, type SettledRecords } from './policyOrder.js';
import { readRecord, type MemberRecord } from './records.js';
import { lockboxFor } from './spaceKeys.js';
import { notedAt } from './log.js';
import { identitiesOf, personOfKey, revocationsCounting, sealedByOwn, type DevicesInOut, type Who } from './who.js';

/** What the secret is sealed for (0802, OpenedFor): the signer opens it for the host. */
export const SECRET_PURPOSE = 'kuraa-workspace-secret' as const;

/** What the secret's life reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface SecretContext {
  readonly settings: WorkspaceConfig;
  workspace(): Promise<WorkspaceIdentity | null>;
  pin(): Promise<string | null>;
  records(): Promise<MemberRecord[]>;
  policy(list?: MemberRecord[]): Promise<Policy>;
  who(list: MemberRecord[]): Promise<Who>;
  devices(list?: MemberRecord[]): Promise<DevicesInOut>;
  /** The records in the one order (0903, recordOrder), worked out once for the same records. */
  orderOf(records: MemberRecord[], workspace: string, pin: string | null): SettledRecords;
  /** This device's X-Wing key (boxKey.ts, 0755); null where it has none. */
  xwing(): Promise<SigningKey | null>;
  deviceKey(): Promise<{ publicKey: Buffer }>;
  /** Its person's own key as this device has it, and those it had before (personKey.ts, 1041). */
  personKeys(): Promise<SigningKey[]>;
  /** A record of this device's made (identity.ts, decide). */
  decide(kind: 'secret-for', subject: string, extra: { person: string; of: string; sealed: string; n: number }): Promise<unknown>;
  log(m: string): void;
}

/** A removal carrying the secret that counts: the record, and what it carries. */
export interface CurrentSecret {
  record: MemberRecord;
  sealed: SealedSecret;
}

/**
 * The secret that counts (0916), of the records in the one `order` (recordOrder: the chain's places, then the tail,
 * which every device reads alike): the last record carrying a secret that takes someone out and counts: a removal from
 * the workspace (`revoke` of its group, not of another: anyone may leave a group) or a `drop` the policy counted
 * (`counted`), or a key's sign-out made by a device in (`devicesIn`) that may carry one (`carries`: revocationCarries,
 * 0974). A sign-out is no entry of the log (1052): it stands where the primary device noted its key, among the
 * operations, and after all of them until it is noted; of two in one place (both not noted yet, or two of one key),
 * the one with the greater signature, on every device. Null where none is on record: the secret stays what the config
 * holds (founded, or handed with the welcome). Nothing depends on a clock, nor on the order records came in.
 */
export function currentSecret(order: readonly MemberRecord[], workspace: string, policy: Policy, devicesIn: ReadonlySet<string>, carries: (r: MemberRecord) => boolean): CurrentSecret | null {
  let best: { at: number; record: MemberRecord; sealed: SealedSecret } | null = null;
  const take = (at: number, record: MemberRecord, sealed: SealedSecret) => {
    if (!best || at > best.at || (at === best.at && record.sig > best.record.sig)) best = { at, record, sealed };
  };
  order.forEach((r, i) => {
    if (r.workspace !== workspace) return;
    if (r.kind === 'policy') {
      const op = r.op;
      if (op && ((op.t === 'revoke' && op.group === WORKSPACE) || op.t === 'drop') && op.secret && policy.counted.has(r.subject)) take(i, r, op.secret);
      // The genesis the log began again with (1020) says the secret as it was then: what came before it says none.
      else if (op?.t === 'genesis' && 'secret' in op && op.secret && policy.geneses.includes(r.subject)) take(i, r, op.secret);
    } else if (r.kind === 'revoke-key' && r.secret && devicesIn.has(r.by) && carries(r)) {
      const at = notedAt(order, r.subject);
      take(at === undefined ? Infinity : at - 0.5, r, r.secret);
    }
  });
  const found = best as { record: MemberRecord; sealed: SealedSecret } | null;
  return found ? { record: found.record, sealed: found.sealed } : null;
}

/**
 * Whether a key's revocation may carry the workspace's secret (P-1 of the audit of 20 December, 0974), as an honest
 * device makes one (keyRecords.ts, revokeKey): it counts by its identity's log (who.ts, revocationsCounting), of a key
 * that is or was its person's and that a device of the workspace signed with, passed on by another device of that
 * person's or by an admin's. A member's device revoking a key of no one's with a secret of noise made it the one that
 * counts: every join refused, and the devices split between secrets. `records`: those the order was read from.
 *
 * Once the device is signed in again (1029), with a new key, its word for that takes the place of the one before, and no
 * device signs with the key revoked: that one did is told by the X-Wing key its identity named for it (0755), which
 * stays on record. It tells which computer it was too, as a computer keeps its X-Wing key whatever it signs with: a
 * revocation passed on by that computer itself (a thief's, in its person's words) carries none, as before it was back.
 */
export function revocationCarries(records: readonly MemberRecord[], who: Pick<Who, 'signsWith' | 'personOf' | 'cut'>, policy: Pick<Policy, 'isAdmin'>): (r: MemberRecord) => boolean {
  const signed = new Set(who.signsWith.values());
  let ids: ReturnType<typeof identitiesOf> | undefined;
  const identities = () => (ids ??= identitiesOf([...records]));
  /** The X-Wing keys the identity of `person` named for one of their signing keys, now or before. */
  const xwingsOf = (key: string, person: string) => {
    const state = identities().get(person);
    return new Set(state && !state.disputed ? records.filter((x) => x.kind === 'xwing' && x.subject === key && x.person === person && state.events.some((e) => e.key === x.personKey)).map((x) => x.xwing!) : []);
  };
  let counting: Set<string> | undefined;
  return (r) => {
    if (!r.person || personOfKey(who, r.subject) !== r.person) return false;
    const wrapping = who.signsWith.get(r.by);
    if (!wrapping || wrapping === r.subject) return false;
    const by = personOfKey(who, wrapping);
    if (by !== r.person && !policy.isAdmin(by)) return false;
    if (!signed.has(r.subject)) {
      const computer = xwingsOf(r.subject, r.person);
      const passing = by === r.person ? xwingsOf(wrapping, r.person) : null;
      if (!computer.size || (passing && (!passing.size || [...passing].some((x) => computer.has(x))))) return false;
    }
    return (counting ??= new Set(revocationsCounting([...records], identities()).map((x) => x.sig))).has(r.sig);
  };
}

export class WorkspaceSecret {
  constructor(private readonly ctx: SecretContext) {}

  /** The secret this device drew last (sealed), for the config where its own lockbox does not open here (no X-Wing key). */
  private drawn: string | null = null;
  /** The hash of the counted secret this device could not open, said once. */
  private lackingSaid: string | null = null;

  /**
   * The secret the removal of `outgoing` (devices, by their keys) carries (0916): drawn now, sealed once for each person
   * with a device in but those, to the person's own key (1041); to a server's device, and a server, by the X-Wing key
   * its identity named for it. A person whose identity has named no key yet is sealed nothing here, and is sealed it by
   * whoever is in as it does (pass). This device's person is among them, so it opens it as the others do
   * (applySecret). Null where no device goes out: nothing to keep from anyone.
   */
  async sealed(outgoing: ReadonlySet<string>): Promise<SealedSecret | null> {
    if (!outgoing.size) return null;
    const secret = randomBytes(32).toString('hex');
    const sealed = await this.sealedTo(secret, outgoing);
    this.drawn = secret;
    return sealed;
  }

  /**
   * The workspace's secret as it is, sealed to every device in (1020): what a genesis that goes on from another
   * carries, so that a device that had missed the removal that made it reads on. Null where this device has none.
   */
  async sealedNow(): Promise<SealedSecret | null> {
    const secret = (await this.ctx.workspace())?.secret;
    return secret ? this.sealedTo(secret, new Set()) : null;
  }

  /** The key each device in but `outgoing` is sealed to: its person's own (1041); its own where its identity's statement says it runs on a server, or its person has no key that counts here. */
  private async keysIn(records: MemberRecord[], outgoing: ReadonlySet<string>): Promise<{ to: Set<string>; unnamed: number }> {
    const [devices, who] = await Promise.all([this.ctx.devices(records), this.ctx.who(records)]);
    const to = new Set<string>();
    let unnamed = 0;
    // A person one of whose devices goes out with this secret, where their key is not made without it: the device going
    // has it, and the records do not say the key revoked until this removal is among them (a removal carried into a
    // workspace before the statement naming the key anew sealed its secret to the key of before: the audit of 1041).
    const had = new Set<string>();
    for (const device of outgoing) {
      const signing = who.signsWith.get(device);
      const person = signing && who.personOf.get(signing)?.key;
      if (person && !who.personKeys.get(person)?.without?.includes(signing)) had.add(person);
    }
    for (const device of devices.in.keys()) {
      if (outgoing.has(device)) continue;
      const signing = who.signsWith.get(device);
      // Its own where its person has named none, or theirs leaves in a key revoked since (who.ts, personKeys): the
      // device removed may have that one, and until the person's key is named anew each device left is sealed to by its own.
      const person = signing && who.personOf.get(signing)?.key;
      const xwing = signing && ((!sealedByOwn(who, signing) && !!person && !had.has(person) && who.personKeys.get(person)?.xwing) || who.xwings.get(signing));
      if (xwing) to.add(xwing);
      else unnamed++;
    }
    return { to, unnamed };
  }

  private async sealedTo(secret: string, outgoing: ReadonlySet<string>): Promise<SealedSecret> {
    const { to, unnamed } = await this.keysIn(await this.ctx.records(), outgoing);
    if (unnamed) this.ctx.log(`peers: the workspace's secret is sealed to no key for ${unnamed} device(s) whose person has named none: sealed to each as it does`);
    return { hash: secretHashOf(secret), to: [...to].map((x): [string, string] => [lockboxFor(x), sealToKey(x, Buffer.from(secret, 'hex'), SECRET_PURPOSE)]).sort(([a], [b]) => (a < b ? -1 : 1)) };
  }

  /**
   * The secret that counts, held here, sealed to each person's key that the removal carrying it was not sealed to
   * (1041, 2a: a key named since, or made anew), as a record of this device's (secret-for), one from each person's
   * devices for each such key. How many were made.
   */
  async pass(): Promise<number> {
    const ws = await this.ctx.workspace();
    if (!ws) return 0;
    const records = await this.ctx.records();
    const current = await this.current(records, ws.id, await this.ctx.pin());
    if (!current || current.sealed.hash !== secretHashOf(ws.secret)) return 0;
    const who = await this.ctx.who(records);
    const mine = who.personOf.get(who.signsWith.get((await this.ctx.deviceKey()).publicKey.toString('hex')) ?? '')?.key;
    if (!mine) return 0;
    const has = new Set([...current.sealed.to.map(([f]) => f), ...records.filter((r) => r.kind === 'secret-for' && r.person === mine && r.of === current.sealed.hash).map((r) => r.subject)]);
    let made = 0;
    for (const xwing of (await this.keysIn(records, new Set())).to) {
      if (has.has(lockboxFor(xwing))) continue;
      await this.ctx.decide('secret-for', lockboxFor(xwing), { person: mine, of: current.sealed.hash, sealed: sealToKey(xwing, Buffer.from(ws.secret, 'hex'), SECRET_PURPOSE), n: Date.now() });
      made++;
    }
    return made;
  }

  /** The removal whose secret counts, as the records say (currentSecret); null where none carries one. */
  private async current(records: MemberRecord[], workspace: string, pin: string | null): Promise<CurrentSecret | null> {
    const order = this.ctx.orderOf(records, workspace, pin).order;
    const [policy, devices, who] = await Promise.all([this.ctx.policy(records), this.ctx.devices(records), this.ctx.who(records)]);
    return currentSecret(order, workspace, policy, new Set(devices.in.keys()), revocationCarries(records, who, policy));
  }

  /**
   * The workspace's secret as the records say (0916: the last counted removal's), opened with this device's X-Wing key
   * and put into the config. Nothing where no removal carries one, or the config holds it already. One sealed to no
   * key of this device's (named after the removal reached its maker) is said once: it opens once the person's own key is here, or a device in seals it to a key named since (pass).
   * Worked out again whenever the policy, a key's revocation or the order came (apply).
   */
  async applySecret(): Promise<void> {
    const ws = await this.ctx.workspace();
    if (!ws) return;
    const records = await this.ctx.records();
    const current = await this.current(records, ws.id, await this.ctx.pin());
    if (!current || current.sealed.hash === secretHashOf(ws.secret)) return;
    const secret = (await this.open(current.sealed, records)) ?? (this.drawn && secretHashOf(this.drawn) === current.sealed.hash ? this.drawn : null);
    if (secret === null) {
      if (this.lackingSaid !== current.sealed.hash) {
        this.lackingSaid = current.sealed.hash;
        this.ctx.log('peers: the workspace\'s secret was made anew, sealed to no key this device has: it opens once your own key is here, or is named (1041)');
      }
      return;
    }
    await this.keep(ws, secret);
  }

  /**
   * What a sealed secret holds for this device: opened with its person's own key (1041) or its own X-Wing key, from the
   * removal that carries it or from what a device in sealed since (secret-for); null where none is for it, or opens.
   */
  private async open(sealed: SealedSecret, records: readonly MemberRecord[]): Promise<string | null> {
    const keys = [await this.ctx.xwing().catch(() => null), ...(await this.ctx.personKeys())].filter((k): k is SigningKey => !!k);
    for (const key of keys) {
      const mine = lockboxFor(key.publicKey.toString('hex'));
      const boxes = [...sealed.to.filter(([f]) => f === mine).map(([, x]) => x), ...records.filter((r) => r.kind === 'secret-for' && r.subject === mine && r.of === sealed.hash).map((r) => r.sealed!)];
      for (const box of boxes) {
        const plain = openSealedTo(key, box, SECRET_PURPOSE);
        const secret = plain?.length === 32 ? plain.toString('hex') : null;
        if (secret && secretHashOf(secret) === sealed.hash) return secret;
      }
    }
    return null;
  }

  private async keep(ws: WorkspaceIdentity, secret: string): Promise<void> {
    await this.ctx.settings.closeConfig();
    await this.ctx.settings.write((g) => g.setSetting('kuraa.secret', secret));
    // The one before was kept until 1040 (0916), read by nothing now: a line left by an older version goes.
    await this.ctx.settings.write((g) => g.unsetSetting('kuraa.secretbefore'));
  }

  /** Whether the secret held here is the last counted removal's, as the records say; false where none carries one. */
  async counts(): Promise<boolean> {
    const ws = await this.ctx.workspace();
    if (!ws) return false;
    const current = await this.current(await this.ctx.records(), ws.id, await this.ctx.pin());
    return !!current && current.sealed.hash === secretHashOf(ws.secret);
  }

  /**
   * Whether a secret a welcome hands a device joining is the workspace's (0916): the one the last counted removal
   * carries, as the records it brought say (its hash); where none carries one, from a server (0099), the one the link's
   * maker had (`secretHash`, 0121: a link that says none is refused, as it would take any); from a person's device, as
   * given. `pin`: the genesis the link names, where this device has none kept yet.
   */
  async secretMatches(list: unknown[], workspace: string, secret: string, link: InviteLink | undefined, fromServer: boolean): Promise<boolean> {
    const records = list.map(readRecord).filter((r): r is MemberRecord => !!r && r.workspace === workspace);
    const pin = (await this.ctx.pin()) ?? pinIn(records, workspace);
    const current = await this.current(records, workspace, pin);
    if (current) return current.sealed.hash === secretHashOf(secret);
    return !fromServer || (!!link?.secretHash && secretHashOf(secret) === link.secretHash);
  }
}
