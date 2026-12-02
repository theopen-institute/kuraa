// Letting a device in (0071, 0072, 0099, 0112, 0136): by an invite link a member made, one at a time, and again for a
// while as it connects anew before its join comes; and weighing what a device not known to be in shows, at a pace,
// as anyone can connect. What a hello says, and what is done with it, is the node's (node.ts, heard); this is what it
// asks. Part of a workspace's node, which it reaches through AdmissionContext.
import type { Capability } from './policy.js';
import type { Identity } from './identity.js';
import { checkLink, decodeLink } from './invite.js';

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
  logUnlessClosing(e: Error): void;
}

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

  /** Why an invite link does not let a device in here, or null if it does. */
  async refuseLink(code: string): Promise<string | null> {
    let l;
    try {
      l = decodeLink(code);
    } catch (e) {
      return (e as Error).message;
    }
    // Any member's links (0038), if an admin's grant lets its holder in (0066).
    const members = [this.ctx.myKey(), ...(await this.ctx.identity.members()).map((m) => m.key)];
    return checkLink(l, { workspace: this.ctx.workspace(), members, revoked: await this.ctx.identity.revokedLinks() }) ?? this.ctx.identity.refuseGrant(l);
  }
}
