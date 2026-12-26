// Who may do what among this workspace's devices, as the records said when the members last changed (0066, 0099,
// 0121): who may write where (live rooms take edits only from those that may), who reads which space (what a device
// is shown and may fetch), whose each device is, and what it does by its kind. Worked out again after every change
// (update); asked at every edit and fetch. Part of a workspace's node (node.ts), which it reaches through
// AccessContext.
import type { Ref, Repository } from '../repository.js';
import { SPACES } from '../base/spaceRefs.js';
import { ownerOf } from '@kuraa-writer/kernel/references';
import { documentsBeside, type Capability, type Policy } from './policy.js';
import { mayChangeHere } from './gate.js';
import type { Identity } from './identity.js';
import { DATA } from './data.js';

/** What the access cache reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface AccessContext {
  git(): Repository;
  myKey(): string;
  readonly identity: Identity;
  closing(): boolean;
  /** Whether a file of the workspace is on the disk here. */
  isThere(path: string): boolean;
  /** A server says how it stands (transfer.ts, sayHealth). */
  sayHealth(): Promise<void>;
}

export class Access {
  constructor(private readonly ctx: AccessContext) {}

  /** Who may write where, as the policy said when the members last changed (mayWrite). */
  private now: { policy: Policy; personOf: Map<string, string>; withheld: Map<string, Set<string>> } | null = null;

  /** The policy as it was when the members last changed; null before. */
  get policy(): Policy | null {
    return this.now?.policy ?? null;
  }

  /** Who may do what, worked out again from the records (node.ts, refresh: after the members changed). */
  async update(): Promise<void> {
    const personOf = new Map<string, string>();
    for (const d of [this.ctx.myKey(), ...(await this.ctx.identity.membersOfRecord()).map((m) => m.key)]) {
      const id = await this.ctx.identity.whoIs(d);
      if (id) personOf.set(d, id);
    }
    const wasExposed = this.can(this.ctx.myKey(), 'exposed');
    this.now = { policy: await this.ctx.identity.policy(), personOf, withheld: await this.ctx.identity.withheldReaders() };
    // Taken in as a server just now (0121): how it stands said to the members connected, and every few minutes after.
    if (!wasExposed && this.can(this.ctx.myKey(), 'exposed') && !this.ctx.closing()) void this.ctx.sayHealth().catch(() => undefined);
  }

  /**
   * Whether to take where to reach others (relays, DHT nodes, addresses) from a
   * device: only one that is someone here, a person's or a server's (0099), not
   * one let in by a link a moment ago; at its first hello and every one after
   * (0112: the second was taken from anyone accepted).
   */
  hintsFrom(key: string): boolean {
    if (this.now?.policy.awaits) return false;
    return !this.now?.policy.founded || this.now.personOf.has(key);
  }

  /**
   * Whether a device's person may change a file (0066): for live rooms, which take edits only from devices that may
   * make them, and work asked of this one. As the gate will judge a commit of it (1000 R1: gate.ts, mayChangeHere), so
   * that a room takes nothing a commit of it would be refused: in the space it is in (`space`; null, the workspace's
   * own), a person's own file by whether a document is beside it, on the disk here (asked at every edit, so nothing is
   * waited for). Anyone may where there is no policy; a server's device, nowhere (0099).
   */
  mayWrite(device: string, path: string, space: string | null, beside?: boolean): boolean {
    const a = this.now;
    if (a?.policy.isServer(a.personOf.get(device) ?? null)) return false;
    // A device that is no one yet (0099: let in by a link, its join not come; a server's before its join counts):
    // no edit of it is taken, nor does it lead a room, where there is a policy.
    if (a?.policy.founded && device !== this.ctx.myKey() && !a.personOf.get(device)) return false;
    // The policy not here yet (1012): no one's edits but this device's own, until it is.
    if (a?.policy.awaits) return device === this.ctx.myKey();
    if (!a?.policy.founded) return true;
    const by = beside ?? (ownerOf(path) ? documentsBeside(path).some((d) => this.ctx.isThere(d)) : undefined);
    return mayChangeHere(a.policy, a.personOf.get(device) ?? null, path, space, by);
  }

  /** Whether a device (this one too) is a server's, as the policy said when the members last changed (0099). */
  isServerDevice(device: string): boolean {
    const a = this.now;
    return !!a?.policy.isServer(a.personOf.get(device) ?? null);
  }

  /**
   * Whether a device is withheld the workspace's own history (0757): a server that is no one's device, in a sealed
   * workspace, which carries it sealed, as the everyone-space's packs. It is sent no branches and fetches none.
   */
  withholdsBranches(device: string): boolean {
    return !!this.now?.policy.sealed && this.isServerDevice(device);
  }

  /** What a device does by its kind (0121: Policy.can), as the records said when the members last changed. */
  can(device: string, cap: Capability): boolean {
    const a = this.now;
    return !!a?.policy.can(a.personOf.get(device) ?? null, cap);
  }

  /**
   * Whether a person reads a space, for what this device gives of it: as the policy says, but for whom a beginning of
   * the log named there that this device did not know to read it (1039: Identity.withheldReaders), given nothing of
   * a sealed space until a reader it knew has sealed them its key, or its own person agrees.
   */
  readsSpace(person: string | null, space: string): boolean {
    const a = this.now;
    return !!a && a.policy.mayRead(person, space) && !(person && a.withheld.get(space)?.has(person));
  }

  /** Whose a device is (its person's identity ID; a server's key, for a server's: 0099), as the records said when the members last changed; null if no one's known. */
  personOfDevice(device: string): string | null {
    return this.now?.personOf.get(device) ?? null;
  }

  /**
   * Refs a device may not fetch, as git's transfer.hideRefs says them (packs.ts, isHidden): everything (`refs/`, `HEAD`)
   * but what a fetch of the current release asks for and this device's person is let have (0970, which made it an
   * allow-list): the workspace's branches (`refs/heads/`), the spaces its person may read (`refs/spaces/<id>/`, 0066)
   * and the devices' shelves (`refs/kuraa/data/`, 0319); to a server of a sealed workspace, neither branches nor
   * shelves, which it carries sealed (0757: withholdsBranches). Anything else, whatever namespace it is under
   * (`refs/kuraa/backup-spaces/`, `refs/kuraa/fetched/`, others' spaces as fetched here, pack logs, tags) and any added
   * later, stays hidden until a record says who is shown it. Git sends nothing that only hidden refs reach, and takes no
   * want for what it did not show.
   */
  hiddenRefs(device: string): string[] {
    const hidden = ['refs/', 'HEAD'];
    if (!this.withholdsBranches(device)) hidden.push('!refs/heads/', `!${DATA}`);
    const a = this.now;
    if (!a) return hidden;
    const person = a.personOf.get(device) ?? null;
    for (const id of a.policy.spaces.keys()) if (this.readsSpace(person, id)) hidden.push(`!${SPACES}${id}/`);
    return hidden;
  }

  /** The tips of the spaces a device's person may read, as this device has them (`<id>/<branch>` → commit), for its hello (0066). */
  async spaceHeads(device: string, listed?: Ref[]): Promise<Record<string, string>> {
    const refs = listed ?? (await this.ctx.git().refs(SPACES));
    const a = this.now;
    const person = a?.personOf.get(device) ?? null;
    const heads: Record<string, string> = {};
    for (const { name: ref, oid } of refs) {
      const m = /^refs\/spaces\/([0-9a-f]{32})\/heads\/(.+)$/.exec(ref);
      if (m && this.readsSpace(person, m[1]!)) heads[`${m[1]}/${m[2]}`] = oid;
    }
    return heads;
  }

  /** Whether a device's person may read a space: yes, no, or not known here yet (its operation has not come) (0071). */
  spaceAccess(device: string, space: string): 'read' | 'no' | 'unknown' {
    const a = this.now;
    // The workspace's own history, sealed as a space (0757), is known without a record of its own.
    if (!a || !a.policy.founded || !(a.policy.spaces.has(space) || (a.policy.sealed && space === a.policy.everyone))) return 'unknown';
    return this.readsSpace(a.personOf.get(device) ?? null, space) ? 'read' : 'no';
  }

  /**
   * Whether a device's person may read a file of a space (null: the workspace's own, which anyone in it reads, but a
   * server of a sealed workspace: 0757) (0066).
   */
  mayReadSpace(device: string, space: string | null): boolean {
    if (space === null) return !this.withholdsBranches(device);
    const a = this.now;
    if (!a || !a.policy.founded) return false;
    return this.readsSpace(a.personOf.get(device) ?? null, space);
  }
}
