// Letting a device in (0071, 0072, 0099, 0112, 0136): by an invite link a member made, one at a time, and again for a
// while as it connects anew before its join comes; and weighing what a device not known to be in shows, at a pace,
// as anyone can connect. What a hello says, and what is done with it, is the node's (node.ts, heard); this is what it
// asks. Part of a workspace's node, which it reaches through AdmissionContext.
import type { Capability } from './policy.js';
import type { Identity } from './identity.js';
import type { ControlMessage, PeerLink } from './link.js';
import { checkLink, decodeLink, holderProven, linkProven, type InviteLink } from './invite.js';
import { LET_IN_AGAIN, REMOVED, SERVER_ONE_PERSON } from './inviting.js';
import type { SigningKey } from '../signer.js';

/** Why a device removed is not let in by a link. */

/** How long a device let in by an invite link is let in again, connecting anew, before its join comes (0072). */
const LET_IN_MS = 10 * 60_000;

/** How often a device not known to be in has the records it shows weighed, at most, and how many devices' a minute (mayWeigh). */
const PROOF_EACH_MS = 1_000;
const PROOF_PER_MINUTE = 60;

/** The most devices whose proof's weighing is remembered (mayWeigh), so one that keeps connecting cannot grow it (as node.ts, MAX_VERSIONS). */
const MAX_WEIGHED = 256;

/** What letting devices in reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface AdmissionContext {
  readonly identity: Identity;
  closing(): boolean;
  myKey(): string;
  /** The node's workspace's id. */
  workspace(): string;
  /** What a device does by its kind (access.ts, can). */
  can(device: string, cap: Capability): boolean;
  /** This device's signing key now: what it says in the policy who it let in with (admit). */
  signingKeyNow(): Promise<SigningKey>;
  log(m: string): void;
  logUnlessClosing(e: Error): void;
}

/** A hello, as a device joining by a link says it. */
type Hello = Extract<ControlMessage, { type: 'hello' }>;

export class Admission {
  constructor(private readonly ctx: AdmissionContext) {}

  private admitting: Promise<unknown> = Promise.resolve();

  /**
   * Devices let in by an invite link here, and until when (0072): a device
   * joining may connect again (a second connection, by the workspace's topic,
   * once it has the secret) before its join reaches this device; it is let in
   * again meanwhile, not checked against a link it has used up.
   */
  readonly letIn = new Map<string, { name: string; until: number }>();

  /** Run `fn` after any other run so has finished. */
  oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.admitting.then(fn, fn);
    this.admitting = run.catch(() => undefined);
    return run;
  }

  /**
   * Whether to weigh the proof a device not known to be in sends with its hello
   * (Identity.proven): each costs working the policy out anew, and anyone can
   * connect. At most once in PROOF_EACH_MS for each device, and PROOF_PER_MINUTE
   * in all; past that it is turned away, and shows its proof again next time.
   */
  mayWeigh(key: string): boolean {
    const now = Date.now();
    if ((this.weighed.get(key) ?? 0) > now - PROOF_EACH_MS) return false;
    this.weighings = this.weighings.filter((t) => t > now - 60_000);
    if (this.weighings.length >= PROOF_PER_MINUTE) return false;
    this.weighings.push(now);
    this.weighed.delete(key);
    this.weighed.set(key, now);
    // The oldest forgotten: any device can connect.
    if (this.weighed.size > MAX_WEIGHED) this.weighed.delete(this.weighed.keys().next().value!);
    return true;
  }

  private readonly weighed = new Map<string, number>();
  private weighings: number[] = [];

  /**
   * Let in a device by an invite link (0072): for as long as it is connected,
   * with a remote to fetch from. It is in for good, on every device, once its
   * person's join (the link's grant) is in the policy.
   */
  async admit(key: string, name: string): Promise<string | null> {
    if ((await this.ctx.identity.removed()).includes(key)) return null;
    const remote = await this.ctx.identity.addRemote(key, name);
    if (remote) this.letIn.set(key, { name: remote, until: Date.now() + LET_IN_MS });
    // A server lets go of the remote of one whose join never came (0112), once the time to come is over.
    if (remote && this.ctx.can(this.ctx.myKey(), 'exposed')) {
      setTimeout(() => {
        if (this.ctx.closing()) return;
        const now = Date.now();
        for (const [k, v] of this.letIn) if (v.until <= now) this.letIn.delete(k);
        void this.ctx.identity.pruneRemotes(new Set(this.letIn.keys())).catch((e: Error) => this.ctx.logUnlessClosing(e));
      }, LET_IN_MS + 5000).unref();
    }
    return remote;
  }

  /**
   * Let in, here, a device that is not in and shows an invite link in its hello (0071, 0121, 0654): the link checked
   * (made by a device in, signed, not expired, revoked or used, its grant an admin's in the policy), its holder shown
   * to be the device on this connection; who was let in said in the policy, a link for one person used up, then the
   * device let in (1000 A7: not let in where the policy could not say so, told to ask again). One at a time here (0071): two at once by a link for one person would both pass the check
   * before either used it up. Why not, or the link and the name the device is let in as.
   */
  byLink(link: PeerLink, h: Hello): Promise<{ why: string } | { l: InviteLink; name: string }> {
    return this.oneAtATime(async () => {
      const checked = await this.checkByLink(link, h);
      if ('why' in checked) return checked;
      if ((await this.ctx.identity.removed()).includes(link.key)) return { why: REMOVED };
      // Let in by it before (1037: its join stopped midway): nothing said or used up again.
      if (!checked.again && !(await this.letInBy(checked.l, h))) return { why: LET_IN_AGAIN };
      const name = await this.admit(link.key, h.name ?? 'device');
      if (!name) return { why: REMOVED };
      return { l: checked.l, name };
    });
  }

  /**
   * Let in by a link, here, a device in the workspace already (0883): a device of someone in it joining by a link into
   * a group (0729: every link for someone who may change puts them in one), or a server's join tried again (0099). The
   * device is in, so nothing of its own is let in; but its join by the link counts only for whom a device that may let
   * someone in by it said so in the policy (admit, 0711), which a device in was welcomed without, so its join never
   * counted (notLetIn). The link checked and its holder said let in, as a stranger's is; where a device said so before,
   * nothing again (`before`). Why not, or the link.
   */
  again(link: PeerLink, h: Hello): Promise<{ why: string } | { l: InviteLink; before: boolean }> {
    return this.oneAtATime(async () => {
      let l: InviteLink;
      try {
        l = decodeLink(h.link!);
      } catch (e) {
        return { why: (e as Error).message };
      }
      if (h.signer !== undefined && (await this.ctx.identity.letInBy(l.id, h.signer))) return { l, before: true };
      const checked = await this.checkByLink(link, h);
      if ('why' in checked) return checked;
      // Used by this very key before (1037): as one let in by it before.
      if (checked.again) return { l: checked.l, before: true };
      if (!(await this.letInBy(checked.l, h))) return { why: LET_IN_AGAIN };
      return { l: checked.l, before: false };
    });
  }

  /**
   * Who was let in by a link said in the policy (admit), and then a link for one person used up: the link checked here,
   * by this device's clock. In that order (1000 A7): a link used up for someone whose admission was never kept let no
   * one in, for good. Whether it was said; where it could not be, nothing is used up, and the device may ask again.
   */
  private async letInBy(l: InviteLink, h: Hello): Promise<boolean> {
    // Let in by it, in the policy (admit): its holder's join counts.
    if (h.signer !== undefined) {
      try {
        await this.ctx.identity.admit(l.id, h.signer, await this.ctx.signingKeyNow());
      } catch (e) {
        this.ctx.log(`peers: could not say in the policy who was let in, so not let in: ${(e as Error).message}`);
        return false;
      }
    }
    // A link for one person lets one device in: used up, on record, so no other device lets anyone else in by it. Not
    // kept, the admission stands all the same: the policy counts one join by a link for one person.
    if (l.once) await this.ctx.identity.useLink(l.id).catch((e: Error) => this.ctx.log(`peers: could not keep invite link ${l.id} as used: ${e.message}`));
    return true;
  }

  /** The link a device shows checked (byLink), and that the device holds it: why not, or the link. */
  private async checkByLink(link: PeerLink, h: Hello): Promise<{ why: string } | { l: InviteLink; again?: true }> {
    let why = await this.refuseLink(h.link!);
    // A link for one person, used by this very key (1037, Identity.usedBy): its holder is let in by it again, shown
    // below to hold the link and the key as at the first time.
    let again = false;
    if (why && h.signer !== undefined) {
      const used = await this.usedAgain(h.link!, h.signer);
      if (used) {
        why = await this.refuseLink(h.link!, true);
        again = !why;
      }
    }
    if (why) return { why: `not paired with this device, and ${why}` };
    const l = decodeLink(h.link!);
    const exposed = this.ctx.can(this.ctx.myKey(), 'exposed');
    // A server lets people in by a link for one person only (0112): its admit counts for no other (policy.ts), and
    // by a link for anyone, a stranger with fresh keys could be let in, and fetch everything, over and over.
    if (exposed && !l.once) return { why: SERVER_ONE_PERSON };
    // Only someone who could have made the link lets its holder in (0711, rules 22): a device of anyone else leaves it
    // to one of theirs, as its admit would count for nothing. Its expiry is this device's clock, taken at their word.
    const notMine = exposed ? null : await this.ctx.identity.refuseLetIn(l, (await this.ctx.signingKeyNow()).publicKey.toString('hex'));
    if (notMine) return { why: `not paired with this device, and ${notMine}` };
    // A link granting a role with no key of its own, from before 0121: no device lets anyone in by one (0754: a server
    // never did), as whoever saw it could be let in by it.
    if (l.grant && !l.grant.linkKey) return { why: 'the link was made by a much older Kuraa: ask for a new link' };
    // Its holder, not a device it was shown to (0121): the link's key signed the device's signing key.
    if (!linkProven(l, h.signer, h.linkProof)) return { why: 'the device did not show it holds the link (it may have been shown it by another)' };
    // And that the signing key the link's key named joins from this very device (0654): the link's key's word is
    // shown to whomever a joining device reaches (a device removed, a stranger on the link's topic), and from a key
    // of its own one of them could show it again and be let in, given the workspace's secret.
    if (!holderProven(l, h.signer, link.key, h.holderProof)) return { why: 'the device did not show it holds the link (it may have been shown it by another)' };
    // Its connection gone meanwhile (replaced by another, say): nothing used up for it, nor anyone let in; it is,
    // as it says hello on the one it has now (0225: its link for one person used up, and no welcome sent).
    if (link.closed) return { why: 'its connection closed' };
    return { l, ...(again ? { again: true as const } : {}) };
  }

  /**
   * Whether a device shows it holds an invite link that lets someone in here (1037's sixth decision: asked on a
   * connection, node.ts mayAsk): a link a member signed, not expired, not revoked (or for one person, used by this
   * very key), with its key's word for the signing key and that key's for the device, as byLink checks. Nothing is
   * used up, and no one let in.
   */
  async holdsLink(device: string, s: { link?: string; signer?: string; linkProof?: string; holderProof?: string }): Promise<boolean> {
    if (typeof s.link !== 'string' || typeof s.signer !== 'string') return false;
    try {
      if ((await this.refuseLink(s.link)) && !((await this.usedAgain(s.link, s.signer)) && !(await this.refuseLink(s.link, true)))) return false;
      const l = decodeLink(s.link);
      return linkProven(l, s.signer, s.linkProof) && holderProven(l, s.signer, device, s.holderProof);
    } catch {
      return false;
    }
  }

  /** Whether the link shown is one for one person that `signer` was let in by (Identity.usedBy). */
  private async usedAgain(code: string, signer: string): Promise<boolean> {
    try {
      const l = decodeLink(code);
      return !!l.once && (await this.ctx.identity.usedBy(l.id, signer));
    } catch {
      return false;
    }
  }

  /** Why an invite link does not let a device in here, or null if it does. */
  async refuseLink(code: string, usedCounts = false): Promise<string | null> {
    let l;
    try {
      l = decodeLink(code);
    } catch (e) {
      return (e as Error).message;
    }
    // Any member's links (0038), if an admin's grant lets its holder in (0066).
    const members = [this.ctx.myKey(), ...(await this.ctx.identity.membersOfRecord()).map((m) => m.key)];
    // `usedCounts`: for the one it was used by (usedAgain), its use is no reason to refuse; a revocation on purpose is (usedBy).
    const revoked = (await this.ctx.identity.revokedLinks()).filter((id) => !(usedCounts && id === l.id));
    return checkLink(l, { workspace: this.ctx.workspace(), members, revoked }) ?? this.ctx.identity.refuseGrant(l);
  }
}
