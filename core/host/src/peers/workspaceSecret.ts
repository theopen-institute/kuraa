// The workspace's secret, the whole of its life (0028, 0099, 0121, 0136, 0453, 0473, 0916): drawn and sealed into the
// removal that takes someone out (the removal carries the secret), which one counts (the last removal that counts, in
// the records' one order), opened here with this device's X-Wing key and put into git config, handed to a device in that
// could not open it, and checked as a welcome hands it to a device joining. Part of Identity (identity.ts), which it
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
import { identitiesOf, personOfKey, revocationsCounting, type DevicesInOut, type Who } from './who.js';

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
 * (`counted`), or a key's revocation made by a device in (`devicesIn`) that may carry one (`carries`: revocationCarries,
 * 0974). Null where none is on record: the secret stays what the config holds (founded, or handed with the welcome).
 * Nothing depends on a clock.
 */
export function currentSecret(order: readonly MemberRecord[], workspace: string, policy: Policy, devicesIn: ReadonlySet<string>, carries: (r: MemberRecord) => boolean): CurrentSecret | null {
  for (let i = order.length - 1; i >= 0; i--) {
    const r = order[i]!;
    if (r.workspace !== workspace) continue;
    if (r.kind === 'policy') {
      const op = r.op;
      if (op && ((op.t === 'revoke' && op.group === WORKSPACE) || op.t === 'drop') && op.secret && policy.counted.has(r.subject)) return { record: r, sealed: op.secret };
      // The genesis the log began again with (1020) says the secret as it was then: what came before it says none.
      if (op?.t === 'genesis' && 'secret' in op && op.secret && policy.geneses.includes(r.subject)) return { record: r, sealed: op.secret };
    } else if (r.kind === 'revoke-key' && r.secret && devicesIn.has(r.by) && carries(r)) return { record: r, sealed: r.secret };
  }
  return null;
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
   * The secret the removal of `outgoing` (devices, by their keys) carries (0916): drawn now, sealed to every device in
   * but those, to the X-Wing key each one's identity named for its signing key (0755); a device that named none is
   * sealed nothing (0871), and is handed the secret as it connects (hearing.ts, node.ts). This device is among them, so
   * it opens it as the others do (applySecret). Null where no device goes out: nothing to keep from anyone.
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

  private async sealedTo(secret: string, outgoing: ReadonlySet<string>): Promise<SealedSecret> {
    const records = await this.ctx.records();
    const [devices, who] = await Promise.all([this.ctx.devices(records), this.ctx.who(records)]);
    const to = new Map<string, string>();
    let unnamed = 0;
    for (const device of devices.in.keys()) {
      if (outgoing.has(device)) continue;
      const signing = who.signsWith.get(device);
      const xwing = signing ? who.xwings.get(signing) : undefined;
      if (!xwing) {
        unnamed++;
        continue;
      }
      const id = lockboxFor(xwing);
      if (!to.has(id)) to.set(id, sealToKey(xwing, Buffer.from(secret, 'hex'), SECRET_PURPOSE));
    }
    if (unnamed) this.ctx.log(`peers: the workspace's secret is sealed to no X-Wing key for ${unnamed} device(s) that named none: handed to each as it connects`);
    return { hash: secretHashOf(secret), to: [...to].sort(([a], [b]) => (a < b ? -1 : 1)) };
  }

  /** The removal whose secret counts, as the records say (currentSecret); null where none carries one. */
  private async current(records: MemberRecord[], workspace: string, pin: string | null): Promise<CurrentSecret | null> {
    const order = this.ctx.orderOf(records, workspace, pin).order;
    const [policy, devices, who] = await Promise.all([this.ctx.policy(records), this.ctx.devices(records), this.ctx.who(records)]);
    return currentSecret(order, workspace, policy, new Set(devices.in.keys()), revocationCarries(records, who, policy));
  }

  /**
   * The workspace's secret as the records say (0916: the last counted removal's), opened with this device's X-Wing key
   * and put into the config; the one before kept as `kuraa.secretbefore`, for the keys of the week the others may still
   * be under (nodeTransport.ts). Nothing where no removal carries one, or the config holds it already. One sealed to no
   * key of this device's (named after the removal reached its maker) is said once, and handed over as the devices meet.
   * Worked out again whenever the policy, a key's revocation or the order came (apply).
   */
  async applySecret(): Promise<void> {
    const ws = await this.ctx.workspace();
    if (!ws) return;
    const records = await this.ctx.records();
    const current = await this.current(records, ws.id, await this.ctx.pin());
    if (!current || current.sealed.hash === secretHashOf(ws.secret)) return;
    const secret = (await this.open(current.sealed)) ?? (this.drawn && secretHashOf(this.drawn) === current.sealed.hash ? this.drawn : null);
    if (secret === null) {
      if (this.lackingSaid !== current.sealed.hash) {
        this.lackingSaid = current.sealed.hash;
        this.ctx.log('peers: the workspace\'s secret was made anew, sealed to no key of this device\'s: handed to it by another device as they meet');
      }
      return;
    }
    await this.keep(ws, secret);
  }

  /** What a sealed secret holds for this device, opened with its X-Wing key; null where none of its lockboxes is for it, or does not open. */
  private async open(sealed: SealedSecret): Promise<string | null> {
    const xwing = await this.ctx.xwing().catch(() => null);
    if (!xwing) return null;
    const mine = lockboxFor(xwing.publicKey.toString('hex'));
    const box = sealed.to.find(([f]) => f === mine);
    if (!box) return null;
    const plain = openSealedTo(xwing, box[1], SECRET_PURPOSE);
    if (!plain || plain.length !== 32) return null;
    const secret = plain.toString('hex');
    return secretHashOf(secret) === sealed.hash ? secret : null;
  }

  private async keep(ws: WorkspaceIdentity, secret: string): Promise<void> {
    await this.ctx.settings.closeConfig();
    await this.ctx.settings.write((g) => g.setSetting('kuraa.secretbefore', ws.secret));
    await this.ctx.settings.write((g) => g.setSetting('kuraa.secret', secret));
  }

  /**
   * A secret a device in handed this one (0916: over their link, as it proved an older one in its hello, or as the
   * other's changed): taken where it is the counted removal's (its hash), and not held already. Whether it was taken.
   */
  async handed(secret: string): Promise<boolean> {
    const ws = await this.ctx.workspace();
    if (!ws || ws.secret === secret) return false;
    const current = await this.current(await this.ctx.records(), ws.id, await this.ctx.pin());
    if (!current || current.sealed.hash !== secretHashOf(secret)) return false;
    await this.keep(ws, secret);
    return true;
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
