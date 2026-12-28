// The invite links this device makes and the workspace's links' life (0050, 0066, 0099, 0112, 0121): making
// one (signed, with its grant and its own key), checking a link's grant, joining by one, revoking and unlinking (and
// unlinking those that no longer let anyone in), saying who was let in by one, a link for one person used up, and the
// topics of the links that still let people in. What a link carries, and its checks, are invite.ts's. Part of
// Identity (identity.ts), which it reaches through InvitingContext.
import { randomBytes } from '../base/crypto.js';
import crypto from 'hypercore-crypto';
import type { Repository } from '../repository.js';
import { NotAllowed } from '../base/errors.js';
import { inState, makeStateFolders } from '../base/stateFolder.js';
import type { KeyPair, SecretPair } from '../base/keys.js';
import { JsonStore } from '../json-store.js';
import type { WorkspaceIdentity } from './config.js';
import { encodeLink, linkMessage, linkProofFor, secretHashOf, type InviteLink, type IssuedLink, type LinkGrant, type LinkHints } from './invite.js';
import { WORKSPACE, type Policy } from './policy.js';
import { boundGrantMessage, isGroupName, letInMessage, type JoinRole, type LetIn, type PolicyOp } from './policyOps.js';
import type { HandoverGiver } from './policyMaking.js';
import type { MemberRecord, RecordKind } from './records.js';
import type { Who } from './who.js';
import { isHexKey } from './shapes.js';
import { signHex, type SigningKey } from '../signer.js';

/** A link's join that can never be made: its text lacks the key that proves it. */
export const LINK_KEYLESS = 'This invite link is missing its key: ask for a new one';

/** At most this many invite links' topics are announced (the latest): each member announces every one (0099). */
const MAX_LINK_TOPICS = 32;
/**
 * Of those, at most this many of one person's (the latest), before the cap of all (0974): a member who writes dozens of
 * links no longer pushes everyone else's out of what every device announces.
 */
const LINKS_EACH = 8;
/**
 * Spent links (used or revoked) still announced, so a device trying one is told why at once (0677: the members are under
 * keys of the week, so it can no longer dial the link's maker by its key and hear it refused): the latest 8, until each
 * expires, or for a week from when it was made where it never does.
 */
const MAX_SPENT_LINK_TOPICS = 8;
const SPENT_LINK_MS = 7 * 24 * 3_600_000;

/**
 * What a device in the workspace says to one joining by a link it may not let it in by (0711): only a device of someone
 * who could have made the link does. Not a refusal of the link: the joining device waits for such a device (join.ts).
 */
export const NOT_MINE_TO_LET_IN = 'only a device of someone who may invite people lets people in by a link';

/** Why no device lets anyone in while the policy it is pinned to is not here (1012: Policy.awaits). */
export const POLICY_AWAITED = 'it is still waiting for the workspace’s policy: try again in a moment';

/**
 * What a server says to one joining by a link for anyone (0112): it lets people in only by a link for one person. Not a
 * refusal of the link either: a device of a person in the workspace may let it in by it, so the joining device waits.
 */
export const SERVER_ONE_PERSON = 'a server lets people in only by a link for one person';

/**
 * What a device says to one joining by a link when it could not give its word that it let it in (1000 A7; 1054: the
 * signer gone): nobody let in. Not a refusal of the link: the joining device waits, and is let in as it connects again
 * (join.ts).
 */
export const LET_IN_AGAIN = 'it could not be let in just now: it may ask again';

/** What a device removed is turned away with: a join turned away so joins as a new device (hub-joins.ts, 1040). */
export const REMOVED = 'this device was removed from the workspace';


/** Whether a link still lets people in (1064): the one answer, for the app's list, the command line's and every count of links still open. */
export type LinkState = 'active' | 'expired' | 'revoked' | 'used';
/** What shuts links (Inviting.linksShut). */
export interface LinksShut { used: ReadonlySet<string>; revoked: ReadonlySet<string> }
/** A link's state at `now`: used before revoked (a link used is put among the revoked too), then its expiry (0: never). */
export const linkState = (l: { id: string; expires?: number | null }, shut: LinksShut, now: number): LinkState =>
  shut.used.has(l.id) ? 'used' : shut.revoked.has(l.id) ? 'revoked' : l.expires && l.expires <= now ? 'expired' : 'active';

/** What making and keeping invite links reaches of the Identity it is part of (identity.ts builds it): each read when asked. */
export interface InvitingContext {
  readonly git: Repository;
  /** .git/kuraa */
  readonly stateDir: string;
  workspace(): Promise<WorkspaceIdentity | null>;
  deviceKey(): Promise<SecretPair>;
  deviceName(): Promise<string>;
  pin(): Promise<string | null>;
  policy(list?: MemberRecord[]): Promise<Policy>;
  records(): Promise<MemberRecord[]>;
  who(list: MemberRecord[]): Promise<Who>;
  devices(): Promise<{ in: Map<string, { person: string; name: string }>; out: Set<string> }>;
  revokedLinks(): Promise<string[]>;
  /** Keys revoked as lost or dropped (Identity.cutKeys): what they signed after their cutoff counts for nothing. */
  cutKeys(): Promise<Map<string, unknown>>;
  makePolicy(op: PolicyOp, key: KeyPair, o?: { named?: boolean }): Promise<string>;
  decide(kind: RecordKind, subject: string, extra?: { name?: string; topic?: string; expires?: number }): Promise<MemberRecord>;
  /** Said where a workspace with no genesis pinned is asked to change its policy (identity.ts). */
  readonly noPolicy: string;
}

export class Inviting {
  constructor(private readonly ctx: InvitingContext) {}

  get linksFile(): string {
    return inState(this.ctx.stateDir, 'links.json');
  }

  /** The links this device made: kept in turn (JsonStore, 0338), so two made at once are both listed. */
  private readonly issued = new JsonStore<IssuedLink[]>(() => this.linksFile, {
    private: true,
    // Its folder the workspace's own, made only where the workspace is there (makeStateFolders, below).
    makeFolder: false,
    // What is not a list is set aside before the next link is kept (JsonStore), never written over.
    read: (text) => {
      const v = text ? (JSON.parse(text) as unknown) : [];
      if (!Array.isArray(v)) throw new Error('not a list of links');
      return v as IssuedLink[];
    },
  });

  /** The links this device made. */
  links(): Promise<IssuedLink[]> {
    return this.issued.get();
  }

  /** A link's place given, or no longer to give (0738; its claim handed back, 0862): let go of, so it is given once. */
  async placeDone(id: string): Promise<void> {
    await this.issued.change((list) => list.map((l) => (l.id === id ? { ...l, place: undefined, owner: undefined } : l)));
  }

  /**
   * Make an invite link: whoever has it can join the workspace as a device,
   * until it expires (`hours`; null: never) or is revoked; `once`, for one
   * person: the first device it lets in uses it up. Signed with this device's
   * key, so any member can check it and let them in. Where the workspace has a
   * policy (0066), the link puts its holder in a group (`grant`: the workspace,
   * as a member, unless it says otherwise), signed by this person's signing key,
   * who must be an admin of that group.
   */
  async createLink(hours: number | null, once: boolean, hints: LinkHints = { relays: [], tcp: [] }, grant?: { key: KeyPair; group?: string; role?: JoinRole; place?: string; owner?: string; give?: HandoverGiver }): Promise<string> {
    const ws = await this.ctx.workspace();
    if (!ws) throw new Error('This repository is not a workspace shared between devices');
    const key = await this.ctx.deviceKey();
    const id = randomBytes(8).toString('hex');
    const policy = await this.ctx.policy();
    const expires = hours === null ? 0 : Date.now() + hours * 3600_000;
    const issuer = key.publicKey.toString('hex');
    let granted: LinkGrant | undefined;
    let linkKeys: SecretPair | undefined;
    if (policy.founded) {
      if (!(await this.ctx.pin())) throw new Error(this.ctx.noPolicy);
      if (!grant) throw new Error('This computer has no identity key, so it can’t invite.');
      const group = grant.group ?? WORKSPACE;
      const role = grant.role ?? 'member';
      if (!isGroupName(group)) throw new Error('Not a group');
      const who = (await this.ctx.who(await this.ctx.records())).personOf.get(grant.key.publicKey.toString('hex'))?.key ?? null;
      if (!policy.isAdmin(who, group)) throw new NotAllowed(group === WORKSPACE ? 'Only an admin of this workspace can invite people to it' : `Only an admin of ${group} can invite people to it`);
      if (group === WORKSPACE && role === 'admin' && !policy.mayAssignAdmins(who)) throw new NotAllowed('Only the workspace’s owner invites people as admins');
      // An admin by a link for one person only (0112): a link for anyone that makes admins is one any holder, or anyone
      // who has seen a join by it, could make admins with for as long as it lasts.
      if (role === 'admin' && !once) throw new Error('A link that makes admins is for one person. Make one for each.');
      // A server (0099): the owner's to invite, to the workspace, one by each link.
      if (role === 'server' && (!policy.isOwner(who) || group !== WORKSPACE || !once)) throw new NotAllowed('Only the workspace’s owner invites a server, one by each link');
      const genesis = await this.ctx.pin();
      // Counting only for whom a device in the workspace lets in by it (admit), which checks it has not expired; and
      // (0121) only for its holder: a key of its own, whose public half the grant names and whose secret half the link
      // carries, signs the joiner's signing key. One who only sees the link (a device it is shown to) cannot.
      linkKeys = crypto.keyPair();
      const linkKey = linkKeys.publicKey.toString('hex');
      const granting = boundGrantMessage(ws.id, genesis, id, group, role, once, expires, issuer, linkKey, role === 'server' ? 'all' : '');
      granted = { group, role, genesis, granter: grant.key.publicKey.toString('hex'), linkKey, signature: signHex('device', grant.key, granting) };
    }
    // A claim handed back by it (0862): the owner's role handed on by the claim's owner's identity's word (0979), given
    // now, while they are here, to whoever joins by it; their device hands it on as that join counts.
    let handover: IssuedLink['handover'];
    if (grant?.owner && granted?.genesis && grant.give) {
      const n = policy.handovers + 1;
      const signer = grant.key.publicKey.toString('hex');
      handover = { n, signer, ...(await grant.give({ workspace: ws.id, genesis: granted.genesis, who: '', link: id, n, signer })) };
    }
    // Its own topic, not the workspace's secret: whoever holds the link finds the members by it
    // while it lets people in (every member announces it, from the link record), and nothing after.
    const topic = randomBytes(32).toString('hex');
    // Where its maker's history was (0099): a device let in by a server takes what came before as its maker had it, and
    // checks only what came after.
    const tip = (await this.ctx.git.commitAt('HEAD')) ?? undefined;
    // The workspace's secret's hash (0121), signed with the rest: a device let in by a server checks the secret it gives.
    const secretHash = ws.secret ? secretHashOf(ws.secret) : undefined;
    const signature = signHex('device', key, linkMessage(ws.id, id, expires, once, issuer, topic, tip, granted?.linkKey, secretHash, ws.forkedFrom));
    await makeStateFolders(this.ctx.stateDir);
    await this.issued.change((list) => [...list, { id, expires, once, created: Date.now(), ...(granted ? { group: granted.group, admitted: true, bound: true, ...(granted.role === 'server' ? { server: true } : {}) } : {}), ...(grant?.place ? { place: grant.place } : {}), ...(grant?.owner ? { owner: grant.owner } : {}), ...(handover ? { handover } : {}) }]);
    await this.ctx.decide('link', id, { topic, expires });
    // How it is read, said before anyone joins (0073, step 5).
    const reading = policy.founded && policy.sealed ? (policy.ownerReads ? 'owner' as const : 'readers' as const) : undefined;
    return encodeLink({ workspace: { id: ws.id, forkedFrom: ws.forkedFrom }, topic, issuer: { key: issuer, name: await this.ctx.deviceName() }, id, expires, once, signature, hints, ...(granted ? { grant: granted } : {}), ...(tip ? { tip } : {}), ...(linkKeys ? { linkSecret: linkKeys.secretKey.toString('hex') } : {}), ...(secretHash ? { secretHash } : {}), ...(reading ? { reading } : {}), ...(policy.forks.at(-1)?.beside ? { beside: true as const } : {}) });
  }

  /**
   * Why a link's grant does not let its holder in under this workspace's policy,
   * or null if it does (or there is no policy yet: 0038). The grant must be for
   * this workspace's genesis, signed by its granter, who must be an admin of
   * the group it names.
   */
  async refuseGrant(l: InviteLink): Promise<string | null> {
    const policy = await this.ctx.policy();
    if (policy.awaits) return POLICY_AWAITED;
    if (!policy.founded) return null;
    const g = l.grant;
    if (!g || !g.linkKey) return 'the link was made by an older kuraa: ask for a new one';
    if (g.genesis !== (await this.ctx.pin())) return 'the link is for another history of this workspace';
    // Signed with the link's expiry and maker (0071), and let in by (0075), its grant naming its own key (0121).
    const signed = (m: Buffer) => crypto.verify(m, Buffer.from(g.signature, 'hex'), Buffer.from(g.granter, 'hex'));
    if (!signed(boundGrantMessage(l.workspace.id, g.genesis, l.id, g.group, g.role, l.once, l.expires, l.issuer.key, g.linkKey, g.role === 'server' ? 'all' : ''))) return 'the link is not signed by the person it names';
    // Unlinked in the policy (revoked by an admin, wherever): it lets no one in.
    if (policy.unlinks(l.id, g.group)) return l.once ? 'the link was used, or revoked' : 'the link was revoked';
    // Made on a computer removed since (0702, H7, M12): its links close with it (its maker's device out: checkLink).
    if (policy.out.keys.has(g.granter)) return 'the computer the link was made on was removed';
    const who = (await this.ctx.who(await this.ctx.records())).personOf.get(g.granter)?.key ?? null;
    if (!policy.isAdmin(who, g.group)) return 'the person who made the link may no longer invite people';
    // A link for a server (0099): the owner's, for one.
    if (g.role === 'server' && (!policy.isOwner(who) || !l.once || g.group !== WORKSPACE)) return 'the person who made the link for a server is no longer the owner';
    return null;
  }

  /**
   * Why this device, signing with `signer`, may not let anyone in by this link under the workspace's rules (0711), or
   * null: a join counts only where someone who could have made the link let its holder in, so a device of anyone else
   * leaves it to theirs (NOT_MINE_TO_LET_IN, which a joining device waits on). A server's (a link for one person) is
   * judged as before, by the caller.
   */
  async refuseLetIn(l: InviteLink, signer: string): Promise<string | null> {
    const records = await this.ctx.records();
    const policy = await this.ctx.policy(records);
    if (policy.awaits) return POLICY_AWAITED;
    if (!policy.founded) return null;
    const g = l.grant;
    if (!g) return null;
    const me = (await this.ctx.who(records)).personOf.get(signer)?.key ?? null;
    const may = g.role === 'server' ? policy.isOwner(me) : g.group === WORKSPACE && g.role === 'admin' ? policy.mayAssignAdmins(me) : policy.isAdmin(me, g.group);
    return may ? null : NOT_MINE_TO_LET_IN;
  }

  /**
   * Joined by a link that puts its holder in a group: say so in the policy, with the link's grant and the word of the
   * device that let this one in (`letIn`, 1054: the join counts by it). Once: where a join of this key's by the link
   * is made and its maker is in the group by it (or a server, one), or one with the same word is made already, it is
   * not made again; where one was made and they are not in, it is, with the word given now.
   */
  async joinPolicy(l: InviteLink, key: KeyPair, letIn?: LetIn): Promise<void> {
    const g = l.grant;
    if (!g || !(await this.ctx.workspace())) return;
    const records = await this.ctx.records();
    const signer = key.publicKey.toString('hex');
    const made = records.filter((r) => r.kind === 'policy' && r.op?.t === 'join' && r.op.link === l.id && r.signer === signer);
    if (made.length) {
      if (!letIn || made.some((r) => r.op?.t === 'join' && r.op.letIn?.sig === letIn.sig)) return;
      const policy = await this.ctx.policy(records);
      const person = (await this.ctx.who(records)).personOf.get(signer)?.key;
      if (made.some((r) => policy.counted.has(r.subject)) && (g.role === 'server' ? policy.isServer(signer) : !!person && policy.role(person, g.group) !== null)) return;
    }
    // A link of its own key (0121): its key's word that this signing key is its holder's.
    const proof = g.linkKey ? linkProofFor(l, signer) : null;
    if (g.linkKey && !proof) throw new Error(LINK_KEYLESS);
    await this.ctx.makePolicy({
      t: 'join', group: g.group, role: g.role, link: l.id, once: l.once, granter: g.granter, grant: g.signature, expires: l.expires, issuer: l.issuer.key,
      ...(g.linkKey && proof ? { linkKey: g.linkKey, linkProof: proof } : {}),
      ...(g.linkKey && g.role === 'server' ? { reads: 'all' as const } : {}),
      ...(letIn ? { letIn } : {}),
    }, key, g.role === 'server' ? {} : { named: true });
  }

  /**
   * Revoke a link, on record (passed on to the others): no device lets anyone
   * join by it any more (those who did stay). With this person's signing key,
   * where the workspace has a policy, unlinked in it too: a join by it that was
   * not made before, from anyone, counts for nothing (policy.ts).
   */
  async revokeLink(id: string, key?: SigningKey): Promise<void> {
    if (!/^[0-9a-f]{16}$/.test(id)) throw new Error('Not a link id');
    await this.ctx.decide('revoke-link', id);
    if (key) await this.unlink(id, key);
  }

  /** Unlink a link in the policy (policy.ts), if this person may (an admin of its group) and it is not already. */
  private async unlink(id: string, key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    if (!policy.founded || !(await this.ctx.pin())) return;
    const records = await this.ctx.records();
    const signer = key.publicKey.toString('hex');
    // This computer blocked here (0072): its unlink would count for nothing, and be made again at each turn (0138).
    if (policy.out.keys.has(signer)) return;
    const me = (await this.ctx.who(records)).personOf.get(signer)?.key ?? null;
    // Its group: as this device made it, or as the joins by it say; else the workspace.
    const mine = (await this.links()).find((l) => l.id === id);
    const joined = records.find((r) => r.kind === 'policy' && r.op?.t === 'join' && r.op.link === id)?.op;
    const group = mine?.group ?? (joined?.t === 'join' ? joined.group : WORKSPACE);
    if (policy.unlinks(id, group) || !policy.isAdmin(me, group)) return;
    await this.ctx.makePolicy({ t: 'unlink', link: id, group }, key);
  }

  /**
   * Unlink in the policy what no longer lets anyone in but its join could still count by: links this device revoked
   * on record. Only an admin's device may (unlink). And (0670) a link for anyone revoked on record, by any device in,
   * that a key now cut (lost, stolen) joined by: its person revokes it as they remove the lost device (0659), but only
   * an admin may unlink it, and they need not be one; an admin's device does, seeing it.
   *
   * Not a link that has expired (0112 did, its maker's device and any that held a join by one for anyone; the audit of
   * 24 December): the unlink, made by a device that had been asleep and settled by it at once, fell before the join
   * of someone another device had let in in time, who was then out. A link's expiry is checked by the device letting
   * someone in (admit), and only one who could make the link anew lets anyone in by it (0711).
   */
  async unlinkStale(key: KeyPair): Promise<void> {
    const policy = await this.ctx.policy();
    if (!(await this.ctx.workspace()) || !(await this.ctx.pin()) || !policy.founded) return;
    const records = await this.ctx.records();
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const stale = new Set(records.filter((r) => r.kind === 'revoke-link' && r.name !== 'used' && r.by === self).map((r) => r.subject));
    const revoked = new Set(records.filter((r) => r.kind === 'revoke-link' && r.name !== 'used').map((r) => r.subject));
    const cut = revoked.size ? await this.ctx.cutKeys() : new Map<string, unknown>();
    for (const r of records) {
      const op = r.kind === 'policy' ? r.op : undefined;
      if (op?.t === 'join' && !op.once && op.role !== 'server' && revoked.has(op.link) && r.signer && cut.has(r.signer)) stale.add(op.link);
    }
    for (const id of stale) await this.unlink(id, key);
  }

  /**
   * This device's word that it let the holder of `signer` in by a link (1054): it checked the link, by its own clock,
   * and their join carries the word, counts by it where this device's person could have made the link (0711), and
   * uses it up.
   * Null where the workspace has no policy to say it in.
   */
  async letInWord(link: string, signer: string, key: KeyPair): Promise<LetIn | null> {
    const ws = await this.ctx.workspace();
    const pin = await this.ctx.pin();
    if (!ws || !isHexKey(signer) || !pin || !(await this.ctx.policy()).founded) return null;
    const at = Date.now();
    return { by: key.publicKey.toString('hex'), at, sig: signHex('device', key, letInMessage(ws.id, pin, link, signer, at)) };
  }

  /**
   * Whether a link for one person, used, was used by the holder of `signer`, who may be let in by it again (1040): a
   * join stopped midway (the app closed, the phone put away) left its folder half made. The join that used it, as the
   * policy counts it, is theirs (or a server's own, 0099) and they are in still; no one revoked the link on purpose;
   * the key was not cut or dropped. It lets no one else in: who holds the link and that key is shown as at the first
   * time (admission.ts, checkByLink).
   */
  async usedBy(link: string, signer: string): Promise<boolean> {
    const records = await this.ctx.records();
    const policy = await this.ctx.policy();
    const by = policy.usedBy.get(link);
    if (by === undefined) return false;
    if (records.some((r) => r.kind === 'revoke-link' && r.subject === link && r.name !== 'used')) return false;
    if (policy.out.keys.has(signer) || (await this.ctx.cutKeys()).has(signer)) return false;
    const person = (await this.ctx.who(records)).personOf.get(signer)?.key;
    return person ? by === person && !!policy.role(person) : by === signer && policy.isServer(signer);
  }

  /** What shuts links, as this device knows (linkState): used, and revoked here or unlinked in the policy by anyone. */
  async linksShut(): Promise<LinksShut> {
    return { used: new Set(await this.usedLinks()), revoked: new Set([...(await this.ctx.revokedLinks()), ...(await this.ctx.policy()).unlinked]) };
  }

  /** The links for one person that were used: a join by each counts (1054). */
  async usedLinks(): Promise<string[]> {
    // TRANSITION(1054, until 0.41): and those a device of before kept as used, on record, as it let someone in.
    const before = (await this.ctx.records()).filter((r) => r.kind === 'revoke-link' && r.name === 'used').map((r) => r.subject);
    return [...new Set([...before, ...(await this.ctx.policy()).usedBy.keys()])];
  }

  /**
   * The topics of the invite links members made that still let people in (not
   * revoked or used, and not expired): every member announces them, so the
   * link's holder finds one, whichever is online. And of the latest spent ones
   * (used or revoked, not expired), so that whoever tries one is told why at
   * once, not left to wait for no one (0677). With when the soonest expires.
   */
  async linkTopics(now = Date.now()): Promise<{ topics: string[]; next: number }> {
    const ws = await this.ctx.workspace();
    const shut = await this.linksShut();
    const revoked = new Set([...shut.revoked, ...shut.used]);
    const topics = new Set<string>();
    let next = 0;
    // Made by a person's device in the workspace (0099: not a server's, which makes none), the latest 32: every member
    // announces each, so a device that made thousands would have them all announce thousands.
    const policy = await this.ctx.policy();
    const { in: inside, out } = await this.ctx.devices();
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    // When a link was made, never later than this device's clock says: a record may be dated a little ahead (FUTURE_MS).
    const when = (r: MemberRecord) => Math.min(r.at, now);
    const links = (await this.ctx.records())
      .filter((r) => r.kind === 'link' && r.workspace === ws?.id && !!r.topic && !(r.expires && r.expires <= now))
      // Not a device's out of the workspace (0659): it may still know a link's topic, but a link of its own lets no one
      // in (checkLink), and announced here it would only lead whoever has it to the others; so too where there is no policy.
      .filter((r) => r.by === self || (policy.founded ? inside.has(r.by) && !policy.isServer(inside.get(r.by)!.person) : !out.has(r.by)))
      .sort((a, b) => when(b) - when(a));
    // Whose a link is (its device's person; the device's own where none is said), and whether they may make one now
    // (createLink: an admin of the workspace or of a group; anyone where there is no policy).
    const makerOf = (r: MemberRecord) => inside.get(r.by)?.person || r.by;
    const groups = [...policy.groups.keys()];
    const mayMake = (r: MemberRecord) => r.by === self || !policy.founded || groups.some((g) => policy.isAdmin(makerOf(r), g));
    // Each maker's latest few (LINKS_EACH), those of people who may make links first, then the latest (0974).
    const each = (list: MemberRecord[]) => {
      const counted = new Map<string, number>();
      const kept = list.filter((r) => {
        const n = counted.get(makerOf(r)) ?? 0;
        counted.set(makerOf(r), n + 1);
        return n < LINKS_EACH;
      });
      return kept.sort((a, b) => Number(mayMake(b)) - Number(mayMake(a)) || when(b) - when(a));
    };
    const live = each(links.filter((r) => !revoked.has(r.subject))).slice(0, MAX_LINK_TOPICS);
    const spent = each(links.filter((r) => revoked.has(r.subject) && (r.expires || now - r.at < SPENT_LINK_MS))).slice(0, MAX_SPENT_LINK_TOPICS);
    for (const r of [...live, ...spent]) {
      topics.add(r.topic!);
      const ends = r.expires || (revoked.has(r.subject) ? r.at + SPENT_LINK_MS : 0);
      if (ends && (!next || ends < next)) next = ends;
    }
    return { topics: [...topics], next };
  }
}
