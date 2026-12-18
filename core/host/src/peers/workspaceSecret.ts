// The workspace's secret, the whole of its life (0028, 0099, 0121, 0136, 0453, 0473, 0517): whether one a server
// handed a device joining is the workspace's, the one that counts put into git config, whether one was made anew since
// a key's revocation, and one made anew on record with its mark. Which one counts is policyOrder.ts's to say. Part of
// Identity (identity.ts), which it reaches through SecretContext.
import { randomBytes } from '../base/crypto.js';
import type { SerialQueue } from '../base/serial.js';
import { readRecord, rekeyOf, type MemberRecord, type RecordKind } from './records.js';
import type { WorkspaceConfig, WorkspaceIdentity } from './config.js';
import type { DevicesInOut } from './who.js';
import type { RecordStore } from './recordStore.js';
import { currentSecret, secretAnewSince } from './policyOrder.js';
import { secretHashOf, type InviteLink } from './invite.js';

/** The kinds of record that say which secret counts (0517): secrets, and the marks the order places them by. */
export const SECRET_KINDS = new Set<RecordKind>(['secret', 'rekey']);

/** What the secret's life reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface SecretContext {
  /** Changes to the members, one at a time (Identity's). */
  readonly serial: SerialQueue;
  readonly settings: WorkspaceConfig;
  readonly store: RecordStore;
  workspace(): Promise<WorkspaceIdentity | null>;
  pin(): Promise<string | null>;
  records(): Promise<MemberRecord[]>;
  devices(list?: MemberRecord[]): Promise<DevicesInOut>;
  devicesIn(list: unknown[], workspace: string, o?: { people?: boolean }): Promise<Set<string>>;
  inOrder(records: MemberRecord[], workspace: string, pin: string | null): Promise<MemberRecord[] | null>;
  /** This device's clock (Identity.clock). */
  clock(): number;
  /** The policy's heads as this device has them (Identity.policy): what a mark says its maker had seen (0903). */
  heads(): Promise<string[]>;
  /** Identity.decide, in turn already (serial). */
  decideNow(kind: RecordKind, subject: string, extra?: { at?: number; policyHeads?: string[] }): Promise<MemberRecord>;
}

export class WorkspaceSecret {
  constructor(private readonly ctx: SecretContext) {}

  /**
   * Whether a secret a server handed a device joining is the workspace's (0099):
   * the latest a person's device made, as the records it sent say; where they say
   * none (never made anew since the workspace began), the one the link's maker had.
   * A link that says none (from before 0121) is refused (0453, L6): it would take any.
   * Or one a person's device made and marked (0517): which of those counts is the
   * base's order's to say, which a device joining does not have yet; a server
   * could as well leave the later ones out of the records it sends.
   */
  async secretMatches(list: unknown[], workspace: string, secret: string, link?: InviteLink): Promise<boolean> {
    const records = list.map(readRecord).filter((r): r is MemberRecord => !!r && r.workspace === workspace);
    const people = await this.ctx.devicesIn(list, workspace, { people: true });
    const made = records.filter((r) => r.kind === 'secret' && people.has(r.by));
    // None sent (0121): as the link's maker had it (a server that leaves the records out gains nothing).
    if (!made.length) return !!link?.secretHash && secretHashOf(secret) === link.secretHash;
    const latest = made.reduce((a, b) => (b.at > a.at || (b.at === a.at && b.sig > a.sig) ? b : a));
    if (latest.subject === secret) return true;
    const marked = new Set(records.filter((r) => r.kind === 'rekey' && people.has(r.by)).map((r) => `${r.by}\0${r.subject}`));
    return made.some((r) => r.subject === secret && marked.has(`${r.by}\0${rekeyOf(r)}`));
  }

  /**
   * The workspace's secret as the records say (made anew when a device is removed), into the config; none if none says.
   * Which one, the base's order says (0517, policyOrder.ts, currentSecret): the one the last mark of a device not out
   * names, once its record is here; where there is no order, the latest by its maker's clock. By the clock alone, a
   * device whose clock ran ahead made a secret that stayed the latest after a later removal's, which the device removed
   * knew. Not a record made by a device now out (0136): a device does not take one from a device out (judge), but one
   * taken while its maker was in stayed current, so a device that held it went on being found by a secret the removed
   * one made. Whoever removes a device makes the secret anew; worked out again whenever who is out, or the order, may
   * have changed (takeNow, apply, takeFromBase).
   */
  async applySecret(): Promise<void> {
    const ws = await this.ctx.workspace();
    if (!ws) return;
    const records = await this.ctx.records();
    if (!records.some((r) => r.kind === 'secret' && r.workspace === ws.id)) return;
    const { out } = await this.ctx.devices();
    const current = currentSecret(records, ws.id, out, await this.ctx.inOrder(records, ws.id, await this.ctx.pin()));
    if (current && current.subject !== ws.secret) {
      await this.ctx.settings.closeConfig();
      await this.ctx.settings.write((g) => g.setSetting('kuraa.secret', current.subject));
    }
  }

  /**
   * Whether the workspace's secret was made anew after a key's revocation (`revocation`, as lost: Peers.lostHere) by a
   * device still in (0473 M7, 0517): in the base's order, a mark after it; with no order, one dated at or after it.
   * One a device now out made, dated ahead before its key's revocation reached the others (a stolen device's), says
   * nothing, as applySecret passes it over too.
   */
  async secretSince(revocation: Pick<MemberRecord, 'at'> & { sig?: string }): Promise<boolean> {
    const ws = await this.ctx.workspace();
    const records = await this.ctx.records();
    const { out } = await this.ctx.devices(records);
    return secretAnewSince(records, ws?.id ?? '', out, await this.ctx.inOrder(records, ws?.id ?? '', await this.ctx.pin()), revocation);
  }

  /**
   * Make the workspace's secret anew, on record (passed on to the members, never
   * to a removed device): devices find each other by it, so a device removed,
   * which knew the old one, can no longer find them. The new one is the secret
   * from now on, here and on each member as the record reaches it. With it, in the
   * same step, the mark that it was made (0517: `rekey`, naming its record, not the secret, and the policy's heads its
   * maker had seen, 0903), which the checkpoints order, and whose place there makes it count.
   */
  async newSecret(): Promise<string> {
    const secret = randomBytes(32).toString('hex');
    await this.ctx.serial(() => this.ctx.store.batch(async () => {
      // The latest counts where there is no order yet: later than any on record, even if this computer's clock is behind (0071).
      const latest = Math.max(0, ...(await this.ctx.records()).filter((r) => r.kind === 'secret').map((r) => r.at));
      const at = Math.max(this.ctx.clock(), latest + 1);
      const made = await this.ctx.decideNow('secret', secret, { at });
      await this.ctx.decideNow('rekey', rekeyOf(made), { at, policyHeads: await this.ctx.heads() });
    }));
    return secret;
  }
}
