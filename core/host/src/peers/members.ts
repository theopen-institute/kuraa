// The workspace's people and devices, as this person manages them (0066, 0070, 0072, 0099, 0138, 0292, 0433, 0454,
// 0508): invite links, removing a device, a server or a person, roles and groups, who can change the workspace as a
// whole, the People view, a clash's change made again, the keys a person signs with, the secret made anew, and a copy
// out of its workspace starting afresh. Peers' (peers.ts), which answers for it; an admin's operation (adminOp) is
// made here for the path rules too (pathRules.ts).
import type { PeerNode } from './node.js';
import { NamesSeen } from './namesSeen.js';
import { changersFor, changersOf, changes, setChangers, setChanges, type Changers, type ChangersWork } from './changers.js';
import type { KeysKnown, Person, PersonKeys } from './person.js';
import { WORKSPACE, type Role } from './policy.js';
import { isGroupName, type JoinRole, type PolicyOp } from './policyOps.js';
import { HttpError, NotAllowed } from '../base/errors.js';
import { ANOTHER_COPY_HERE, serverNameOf } from './identity.js';
import { foundedMessage, joinedMessage, sign, type MemberRecord } from './records.js';
import type { KeyPair } from '../base/keys.js';
import { xwingMake } from '../signerCore.js';
import { withHistoryKey } from './invite.js';
import { carryOverSpaces, continuing, handBack, mayGivePlace, mayHandBack, recognise, spacesToCarry, type ContinuityWork, type Recognised } from './continuity.js';
import { foundedRecords, founding, genesisOf, placesToGive, type Claim, type Founding } from './founding.js';

/** How long after someone changed their name People says what it was (0292): a month. */
export const RECENTLY_RENAMED = 30 * 24 * 60 * 60 * 1000;
/** A name as people would read it: two that differ only in case, spacing or how a letter is written are one. */
export const sameName = (name: string) => name.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
/** What tells apart two people of one name (0292): the start of their identity ID. */
export const idTag = (id: string) => id.slice(0, 6);

/** A claim of ownership (0753, founding.ts), its people by their names where known. */
export interface ClaimShown {
  claimant: { id: string; name: string | null };
  owner: { id: string; name: string | null };
  reclaims: boolean;
  genesis: string;
  at: number;
  joined: { id: string; name: string | null }[];
  /** Sealed: the spaces you read that wait for you to come along to it (by a folder each covers; null, none named). */
  waitsForYou?: (string | null)[];
}

/**
 * What claiming ownership here would do (0753), for its dialog to say: whose ownership it claims, who is in the workspace
 * and would be offered their place back, the claims made already, the sealed spaces that come along only once one of
 * their readers joins, and what stops: links, servers.
 */
export interface ClaimPlan {
  you: string;
  /** The owner now; null where there is none to name (never started, 0712). */
  owner: { id: string; name: string | null } | null;
  /** This copy is in the workspace (it leaves it, on record), not out of it nor waiting. */
  inIt: boolean;
  /** The others in it, with their role there: their places offered back as they join. */
  people: { id: string; name: string | null; role: Role | 'owner' }[];
  /** The places offered, reclaiming or not, as `founding` makes them. */
  places: { reclaiming: number; contesting: number };
  claims: ClaimShown[];
  /** Sealed spaces this person does not read: each by a folder it covers, and the readers it waits for. */
  sealed: { path: string | null; readers: { id: string; name: string | null }[] }[];
  /** Invite links of this device's not used yet: they stop working. */
  links: number;
  /** Servers in the workspace: the claim has none until they are added again. */
  servers: { key: string; name: string }[];
}

/** The workspace's people, by its policy (0066). */
export interface PeopleInfo {
  /** Whether the workspace has a policy yet (no: every member has the same say, 0038). */
  founded: boolean;
  /** Whether this person may invite people, remove devices and change who is in it. */
  admin: boolean;
  /** The workspace's owner (0070); null: one from before that has none. */
  owner: string | null;
  /** Whether this person makes, unmakes and takes out admins: the owner. */
  assignsAdmins: boolean;
  /**
   * The claims of ownership made in this workspace (0753), the newest first: each by its claimant, in the place of the
   * owner (reclaiming, or contesting it), with who has joined it; each by their name, where known. Whoever stays asks a
   * claimant for a link to join theirs.
   */
  claims?: ClaimShown[];
  /**
   * In a claim of ownership (0753): those offered a place in it who have not joined yet, still in the workspace before,
   * by their names where known; for its people to send links to.
   */
  stillBefore?: { id: string; name: string | null }[];
  /**
   * What is this person's to decide (0702, H5): spaces still naming someone who goes on as a new identity, to carry over
   * (0689), and places to give back to those who came to the workspace founded again (0688). Never done by themselves.
   */
  proposed?: { spaces: number; places: number };
  /**
   * A claim of ownership this person made in the place of an owner who is not them (0753), and owns still: the owner,
   * whose new identity a link for one person hands it back to (0862), by their name where known; `invited`, when a link
   * of this device's for it, not used or expired yet, was made.
   */
  handBack?: { owner: { id: string; name: string | null }; invited?: number };
  /**
   * Sealed (0073, *Decided* 15): each space read by its readers alone, servers carrying it unread; `ownerReads`, the owner
   * reads everything too, by the workspace's rule (step 5). Absent: the owner, and the servers, read everything (0110).
   */
  sealed?: { ownerReads: boolean; sealedRefs?: boolean };
  /**
   * Each person: `formerly`, the name they went by before, for a while after they changed it (0292: RECENTLY_RENAMED), never of you;
   * `tag`, the start of their identity ID, where someone else here goes by the same name, to tell them apart.
   */
  /**
   * `continues` (0686): someone who lost their identity, whose place an admin gave this one; by their name, where known.
   * `invitedBack` (0740): when a link of this device's, not used yet, was made to invite their new identity back in
   * their place (0738); only this device knows it, and gives the place.
   */
  people: { id: string; role: Role | 'owner'; name: string | null; devices: string[]; you: boolean; formerly?: string; tag?: string; changes?: boolean; continues?: { id: string; name: string | null }; invitedBack?: number }[];
  /**
   * Who can change the workspace as a whole (0508, changers.ts): everyone in it; the people chosen (each person's
   * `changes` says whether they are, an admin always), the rest reading only; or as a rule of another shape says,
   * set under Permissions.
   */
  changers: Changers['state'];
  /**
   * The group of the people who may change it, where they are chosen, or where everyone may and it has anyone yet (0729:
   * links put them in it): named in words, CHANGERS_WORDS, rather than by its name, and not listed among the groups.
   */
  changersGroup?: string;
  /**
   * The servers in the workspace (0099): each by its key, what its devices call
   * themselves, its devices here, and whether this is one of them.
   */
  servers: { key: string; name: string; devices: string[]; you: boolean }[];
  /** Whether this person invites and removes servers: the owner (0099). */
  managesServers: boolean;
  /** Servers taken out before, not blocked (0121): the owner may still block one whose key went astray since. */
  formerServers: { key: string; name: string }[];
  /**
   * The latest removals (0072: people taken out, computers dropped; 0099:
   * servers), each with the names of those whose devices hold it so far, and its policy entry's id (the view of it).
   */
  removals: { op: string; kind: 'person' | 'computer' | 'server' | 'server-out'; who: string; by: string | null; confirmedBy: string[] }[];
}

/** An invite link this device made, and whether it still lets people in. */
export interface LinkInfo {
  id: string;
  created: number;
  /** When it stops working (ms since 1970); 0: never. */
  expires: number;
  /** For one person: the first device it lets in uses it up. */
  once: boolean;
  state: 'active' | 'expired' | 'revoked' | 'used';
  /** used: the name of whom it let in, where known. */
  by?: string;
}

/** The workspace's people and devices, as this person manages them. */
export class Members {
  constructor(
    private readonly node: PeerNode,
    /** This computer's person, where given (PeerOptions.person), and their keys (SyncHost.keys). */
    private readonly opts: { person?: Person | null; keys: PersonKeys },
    private readonly stateDir: string,
  ) {}

  /** The names this device has seen its people go by (0292): for "formerly …". */
  private namesSeenStore: NamesSeen | null = null;
  private get namesSeen(): NamesSeen {
    return (this.namesSeenStore ??= new NamesSeen(this.stateDir));
  }

  /**
   * Make an invite link (CLI: kuraa invite): for one person (`once`: the
   * first device it lets in uses it up) or anyone with it, until it expires
   * (`hours`; null: never) or is revoked.
   */
  async inviteLink(o: { hours: number | null; once: boolean; role?: JoinRole; group?: string; changes?: boolean; place?: string; owner?: boolean }): Promise<string> {
    // With the ways in besides the DHT this device knows: relays named, servers that take TCP (0053).
    // Putting its holder in a group, signed by this person (0066): the workspace, as a member, unless it says otherwise.
    const person = await this.node.me();
    // Invited back in the place of someone who lost their identity (0738): yours to give, now; given as their join counts.
    if (o.place) {
      const { policy, me } = await this.node.policy();
      const why = mayGivePlace(policy, await this.node.identity.policyEntries(), me, o.place);
      if (why) throw new NotAllowed(why);
    }
    // A claim made in the place of its owner, handed back to their new identity (0862): the claim's owner's to give, now.
    let owner: string | undefined;
    if (o.owner) {
      const { policy, me } = await this.node.policy();
      const here = (await this.founded()).here;
      const why = mayHandBack(policy, me, here);
      if (why) throw new NotAllowed(why);
      owner = here!.owner!;
    }
    const group = o.group ?? (person && o.role !== 'server' ? await this.changersFor(o.role === 'admin', o.changes ?? true) : undefined);
    const grant = person ? { key: await this.node.signingKeyNow(), group, role: o.role, ...(o.place ? { place: o.place } : {}), ...(owner ? { owner } : {}) } : undefined;
    // A link for a server (0099), or to invite someone back in a place (0738), lets one in.
    const made = await this.node.identity.createLink(o.hours, o.role === 'server' || o.once || !!o.place || !!owner, await this.node.linkHints(), grant);
    // Its holder reads the workspace's own history at once, whoever is online (0757): in a sealed workspace, for a person.
    const link = o.role === 'server' ? made : await this.historyKeyed(made);
    // On record, so every member announces its topic while it lets people in (0050).
    await this.node.membersChanged();
    return link;
  }

  /**
   * A link given the key to the workspace's own history (0757, *What it decides* 4): in a sealed workspace, a new X-Wing
   * key's seed in the part of the link no server is given, and the everyone-space's key sealed for it, which carriers
   * keep. As it was where this device cannot seal it (its person does not read it yet, or its key has not come).
   */
  private async historyKeyed(link: string): Promise<string> {
    const { policy } = await this.node.policy();
    if (!policy.sealed) return link;
    const key = xwingMake();
    const sealed = await this.node.spaceKeys.sealForLink(policy.everyone, key.publicKey.toString('hex')).catch(() => false);
    return sealed ? withHistoryKey(link, key.secretKey.toString('hex')) : link;
  }

  /** What changers.ts changes (0508), as this person: the policy as it stands, and their operations. */
  private changersWork(): ChangersWork {
    return { policy: async () => (await this.node.policy()).policy, op: (op) => this.adminOp(op) };
  }

  /** The group a link for a person puts its holder in, besides the workspace (0508, changers.ts). */
  private changersFor(admin: boolean, may: boolean): Promise<string | undefined> {
    return changersFor(this.changersWork(), admin, may);
  }

  /** Who can change the workspace as a whole (0508): everyone in it, or the people chosen (changers.ts). */
  async setChangers(to: 'everyone' | 'chosen'): Promise<void> {
    await setChangers(this.changersWork(), to);
  }

  /** Whether a person may change the workspace as a whole, or only read it (0508, changers.ts). An admin always may. */
  async setChanges(person: string, may: boolean): Promise<void> {
    await setChanges(this.changersWork(), person, may);
  }

  /** The invite links this device made, and whether each still lets people in. */
  async links(): Promise<LinkInfo[]> {
    const revoked = await this.node.identity.revokedLinks();
    const used = await this.node.identity.usedLinks();
    // Whom a link for one person let in, by name, as the policy says (where it has their join yet).
    const { policy } = await this.node.policy();
    const names = new Map([...(await this.node.identity.people()).map((p) => [p.key, p.name] as const), ...(await this.node.identity.serverNames())]);
    return (await this.node.identity.links()).map((l) => {
      const who = policy.usedBy.get(l.id);
      const by = who ? names.get(who) : undefined;
      return {
        id: l.id,
        created: l.created,
        expires: l.expires,
        once: !!l.once,
        state: used.includes(l.id) || who ? 'used' : revoked.includes(l.id) ? 'revoked' : l.expires && l.expires < Date.now() ? 'expired' : 'active',
        ...(by?.trim() ? { by } : {}),
      };
    });
  }

  /** Revoke an invite link, on record, and tell the other devices. */
  async revokeLink(id: string): Promise<void> {
    // Unlinked in the policy too (0066): no join by it counts after, whoever holds its grant.
    await this.node.identity.revokeLink(id, await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /**
   * Remove a device from the workspace, for good, and tell the others: its own
   * person (or an admin; the owner, for an admin's computer). It keeps its copy.
   * Its signing key is revoked (one's own, where this computer keeps one's
   * identity: in every workspace) or dropped here (0072), with the commits this
   * device has; what it signs from now on counts for nothing. The workspace's
   * secret is made anew, so the device, which knew the old one, can no longer
   * find the others (0050). One's own whose key is revoked, not where `secret`
   * is false (0433): it may then come back by signing in again on it. The link
   * for anyone it joined by closed; with `closeLinks`, every link still open
   * (0676). Whether its key was revoked, and the key it signed with.
   */
  async removeDevice(key: string, o: { secret?: boolean; closeLinks?: boolean } = {}): Promise<{ revoked: boolean; key: string | null }> {
    if (key === this.node.myKey) throw new Error('This is this device: another device removes it');
    if (!(await this.node.identity.members()).some((m) => m.key === key)) throw new Error('No such device in this workspace');
    // A server's device (0099): removing it would drop the whole server's key, for good. A server is taken out as one.
    if (await this.node.identity.isServerDevice(key)) throw new NotAllowed('This is a server’s device: remove the server from its view under People instead');
    // An admin, or the same person: one's own lost or retired computer (0068).
    if (!(await this.node.identity.mayRemove(this.node.myKey, key))) throw new NotAllowed('Only an admin of this workspace (the owner, for an admin’s), or whoever it is, can remove a computer');
    const target = await this.node.identity.signingKeyOf(key);
    // Another copy of the workspace on this computer (0138): it signs with this computer's key, so removing it would
    // block this computer itself, for good.
    if (target && target === (await this.node.signingKeyNow()).publicKey.toString('hex')) throw new HttpError(409, ANOTHER_COPY_HERE);
    // One's own: its signing key revoked too, if this computer keeps one's identity, so what it signs from now on is no one's.
    const revoked = await this.revokeOwn(key);
    if (!revoked && target) await this.node.identity.dropKey(target, await this.node.branchTips(), await this.node.signingKeyNow());
    if (!revoked || o.secret !== false) await this.node.newSecret();
    // The links for anyone it joined by, which it holds whole (0659): revoked, so whoever has it cannot join again by one.
    // Every link still open too, where asked (0676): lost or stolen, it may hold any of them.
    await this.closeLinks(o.closeLinks ? {} : { joinedBy: (signer) => signer === target });
    // Told first, with the others (it stops syncing once it takes the record); then let go of, in any case.
    const link = this.node.links.get(key);
    await this.node.membersChanged();
    if (link) setTimeout(() => link.close(), 1000).unref();
    return { revoked, key: target };
  }

  /**
   * Revoke the signing key of one of this person's own other computers (a lost
   * or retired one), where this computer keeps their identity (person.ts), and
   * say so in this workspace at once (with its cutoff); the person's other
   * workspaces say so as they next sync. Whether it was revoked.
   */
  private async revokeOwn(device: string): Promise<boolean> {
    const id = this.node.identity;
    const me = (await this.node.person())?.id;
    const key = await id.signingKeyOf(device);
    if (!me || !key || (await id.personIdOf(device)) !== me || this.opts.person !== undefined) return false;
    const { identityAct, IdentityNotConfirmed } = await import('./person.js');
    const keys = this.opts.keys;
    const p = await keys.readPerson();
    if (!p || p.id !== me) return false;
    try {
      // Removed by its person, here: their presence asked where the key store keeps the identity (0578).
      await identityAct('remove a device from yours', () => keys.revokeKey(key), { t: 'remove', name: device, key });
    } catch (e) {
      // Declined: nothing is done, rather than the device dropped from this workspace alone.
      if (e instanceof IdentityNotConfirmed) throw e;
      return false;
    }
    await this.node.signingKey();
    return true;
  }

  /**
   * Take a server out of the workspace (0099), the owner's to do: as a person is
   * taken out (a revoke, with the commits this device has), to be invited back
   * by a new link if the owner chooses; or, `forGood` (its key lost or stolen), a
   * drop of its key, after which no link lets that key in again. Either way the
   * workspace's secret is made anew, so its devices can no longer find the others.
   */
  async removeServer(key: string, o: { forGood?: boolean } = {}): Promise<void> {
    const { policy, me } = await this.node.policy();
    // One taken out before stays the owner's to block (0121: its key may have gone astray since); not removed again.
    const was = !policy.isServer(key) && (await this.node.identity.everServers()).has(key) && !policy.out.keys.has(key);
    if (!policy.isServer(key) && !(o.forGood && was)) throw new Error('No such server in this workspace');
    if (!policy.isOwner(me)) throw new NotAllowed('Only the workspace’s owner removes a server');
    const devices = (await this.node.identity.servers()).find((s) => s.key === key)?.devices.map((d) => d.key) ?? [];
    if (o.forGood) await this.node.identity.dropKey(key, await this.node.branchTips(), await this.node.signingKeyNow());
    else await this.adminOp({ t: 'revoke', group: WORKSPACE, who: key, cutoff: await this.node.branchTips() });
    // Links for a server this device made and not yet used: unlinked, so the server does not come back by one (the
    // owner makes a new one to invite it back).
    for (const l of await this.links()) {
      if (l.state !== 'active') continue;
      const made = (await this.node.identity.links()).find((x) => x.id === l.id);
      if (made?.server) await this.node.identity.revokeLink(l.id, await this.node.signingKeyNow());
    }
    await this.node.newSecret();
    await this.node.membersChanged();
    for (const d of devices) {
      const link = this.node.links.get(d);
      if (link) setTimeout(() => link.close(), 1000).unref();
    }
  }

  /** What this device is called, to people and to the devices of its workspace. */
  async rename(name: string): Promise<void> {
    if (!name.trim()) throw new Error('A device needs a name');
    await this.node.identity.setDeviceName(name);
    this.node.name = await this.node.identity.deviceName();
    // Said in the records at once (syncPerson), so the others show the new name, not only those it pairs with later.
    await this.node.signingKey();
    await this.node.membersChanged();
  }

  /**
   * The people of the workspace (0066), as its policy says: each with their role,
   * their name as their identity says it, and their devices here; and whether
   * this person may change who is in it.
   */
  async people(): Promise<PeopleInfo> {
    const id = this.node.identity;
    const { policy, me } = await this.node.policy();
    const known = new Map((await id.people()).map((p) => [p.key, p]));
    const servers = (await id.servers()).map((s) => ({ key: s.key, name: serverNameOf(s.devices.map((d) => d.name)) ?? `${s.key.slice(0, 8)}…`, devices: s.devices.map((d) => d.key), you: s.key === me }));
    // A person by their name; a server (0099), now or before, by what its devices call themselves.
    const names = new Map([...[...known].map(([k, p]) => [k, p.name] as const), ...(await id.serverNames())]);
    const nameOf = (k: string) => names.get(k) || `${k.slice(0, 8)}…`;
    // What each went by before, where this device saw them change it (0292): noted as their names are read.
    const renamed = await this.namesSeen.note(new Map(policy.people().flatMap((p) => (known.get(p.id)?.name ? [[p.id, known.get(p.id)!.name] as const] : []))));
    // How many people here go by each name, told apart as people would not: case, spacing, how it is written (0292).
    const alike = new Map<string, number>();
    for (const p of policy.people()) {
      const name = known.get(p.id)?.name;
      if (name?.trim()) alike.set(sameName(name), (alike.get(sameName(name)) ?? 0) + 1);
    }
    const changers = changersOf(policy);
    const continues = await continuing(this.continuityWork());
    // Links of this device's to invite someone back in their place (0738), not used or expired yet.
    const now = Date.now();
    const backLinks = new Map((await id.links()).filter((l) => l.place && !policy.usedBy.has(l.id) && (!l.expires || l.expires > now)).map((l) => [l.place!, l.created] as const));
    const { claims, here } = policy.founded ? await this.founded() : { claims: [], here: null };
    const stillBefore = here ? [...new Set(here.roles.map(([, who]) => who).filter((who) => !who.startsWith('group:') && !policy.role(who)))] : [];
    const named = (id: string) => ({ id, name: known.get(id)?.name || null });
    // Sealed (0753): the spaces you read and the claimant does not, which come along to the claim once you join it.
    const yours = me && policy.founded && policy.sealed
      ? [...policy.spaces].filter(([, sp]) => policy.audienceHolds(sp.agreed ?? sp.audience, me)).map(([space, sp]) => ({ space, sp }))
      : [];
    const pathOf = (space: string) => [...policy.perms].filter(([, perm]) => perm.space === space).map(([path]) => path).sort((a, b) => a.length - b.length)[0] ?? null;
    const waitsFor = (c: Claim) => {
      const waits = yours.filter(({ sp }) => !policy.audienceHolds(sp.agreed ?? sp.audience, c.claimant)).map(({ space }) => pathOf(space));
      return waits.length ? { waitsForYou: waits } : {};
    };
    const proposed = policy.founded ? await this.proposals() : { spaces: 0, places: 0 };
    // A claim made in the place of its owner, yours still, to hand back to their new identity (0862).
    const handing = !mayHandBack(policy, me, here) ? here!.owner! : null;
    const handLink = handing ? (await id.links()).filter((l) => l.owner === handing && !policy.usedBy.has(l.id) && (!l.expires || l.expires > now)).at(-1) : undefined;
    return {
      founded: policy.founded,
      changers: changers.state,
      ...(changers.state !== 'set' && changers.group ? { changersGroup: changers.group } : {}),
      admin: policy.founded ? policy.isAdmin(me) : true,
      // The owner (0070), and whether this person makes and unmakes admins (the owner).
      owner: policy.owner,
      assignsAdmins: policy.founded ? policy.mayAssignAdmins(me) : true,
      ...(stillBefore.length ? { stillBefore: stillBefore.map(named) } : {}),
      ...(claims.length ? { claims: claims.map((c: Claim) => ({ claimant: named(c.claimant), owner: named(c.owner), reclaims: c.reclaims, genesis: c.genesis, at: c.at, joined: c.joined.map(named), ...waitsFor(c) })) } : {}),
      ...(proposed.spaces || proposed.places ? { proposed } : {}),
      ...(handing ? { handBack: { owner: named(handing), ...(handLink ? { invited: handLink.created } : {}) } } : {}),
      ...(policy.founded && policy.sealed ? { sealed: { ownerReads: policy.ownerReads, ...(policy.sealedRefs ? { sealedRefs: true } : {}) } } : {}),
      people: policy.people().map((p) => {
        const k = known.get(p.id);
        // Not said of yourself: it is there so others know who you are, and you know what you were called.
        const was = p.id === me ? undefined : renamed.get(p.id);
        const formerly = was && was.from.trim() && Date.now() - was.at < RECENTLY_RENAMED ? was.from : null;
        const tag = k?.name && (alike.get(sameName(k.name)) ?? 0) > 1 ? idTag(p.id) : null;
        const can = policy.founded ? changes(policy, changers, p.id) : true;
        const lost = continues.get(p.id);
        const lostOne = lost ? { id: lost, name: known.get(lost)?.name || null } : null;
        const back = backLinks.get(p.id);
        return { id: p.id, role: (p.id === policy.owner ? 'owner' : p.role) as Role | 'owner', name: k?.name ?? null, devices: k?.devices ?? [], you: p.id === me, ...(formerly ? { formerly } : {}), ...(tag ? { tag } : {}), ...(can !== null ? { changes: can } : {}), ...(lostOne ? { continues: lostOne } : {}), ...(back ? { invitedBack: back } : {}) };
      }),
      servers,
      managesServers: policy.founded && policy.isOwner(me),
      formerServers: policy.founded && policy.isOwner(me)
        ? [...(await id.everServers())].filter((k) => !policy.servers.has(k) && !policy.out.keys.has(k)).map((key) => ({ key, name: nameOf(key) }))
        : [],
      removals: (await id.confirmations()).map((r) => ({ op: r.op, kind: r.kind, who: nameOf(r.who), by: r.by ? nameOf(r.by) : null, confirmedBy: r.confirmedBy.map(nameOf) })),
    };
  }


  /** Give the owner's role to someone in the workspace (the owner's to do, 0070): they stay an admin. */
  async makeOwner(person: string): Promise<void> {
    await this.adminOp({ t: 'owner', who: person });
  }

  /** Make a person of the workspace an admin, or a member (an admin's to do). */
  async setRole(person: string, role: Role): Promise<void> {
    const { policy } = await this.node.policy();
    // An admin made a member where only the people chosen may change the workspace (0508): still among them, as an
    // admin they could; whether they stay is for an admin to say after.
    const c = policy.founded ? changersOf(policy) : null;
    if (role === 'member' && c?.state === 'chosen' && policy.isAdmin(person) && !policy.groups.get(c.group)?.has(person)) {
      await this.adminOp({ t: 'grant', group: c.group, who: person, role: 'member' });
    }
    await this.adminOp({ t: 'grant', group: WORKSPACE, who: person, role });
  }

  /**
   * Take a person out of the workspace (an admin's to do; or anyone, themselves):
   * their devices are out with them (0072), and the secret is made anew (0050). Taken out by another, the link for
   * anyone they joined by closed (0659); with `closeLinks`, every link still open (0676).
   */
  async removePerson(person: string, o: { closeLinks?: boolean } = {}): Promise<void> {
    const devices = (await this.node.identity.people()).find((p) => p.key === person)?.devices ?? [];
    // With the commits this device has: what they made among them still counts, and nothing else (their cutoff).
    await this.adminOp({ t: 'revoke', group: WORKSPACE, who: person, cutoff: await this.node.branchTips() });
    if (devices.some((d) => d !== this.node.myKey)) await this.node.newSecret();
    // Taken out by another (0659): the links for anyone they joined by closed, so they do not come back by one, nor as
    // someone new; every link still open, where asked (0676). One leaving keeps theirs, for whoever else they shared it with.
    const me = (await this.node.me())?.id;
    if (me !== person) await this.closeLinks(o.closeLinks ? {} : { joinedBy: async (signer) => (await this.node.identity.personOfKey(signer)) === person });
    await this.node.membersChanged();
  }

  /**
   * Close invite links still open: revoked on record, so no device lets anyone in by them, and unlinked in the policy
   * where this person may (an admin of the link's group).
   *
   * - `joinedBy` (0659): the links for anyone that joins in the policy say whoever was taken out joined by, which they
   *   hold whole. The others still open said in the log: closed under Invite links if they may hold one.
   * - Else (0676): every link still open, whoever made it, for anyone, and for one person or a server where not yet
   *   used: whoever was taken out may hold any, or know their topics (every member announces each), and could come back
   *   by one, as someone new too. Those who were sent one and have not joined yet need a new one. Only those made by
   *   `before` (a removal's time): one looked at again, after a restart, leaves links made since open.
   */
  private async closeLinks(o: { before?: number; joinedBy?: (signer: string) => boolean | Promise<boolean> } = {}): Promise<void> {
    const before = o.before ?? Date.now();
    const id = this.node.identity;
    const ws = await id.workspace();
    const { policy } = await this.node.policy();
    const shut = new Set([...(await id.revokedLinks()), ...policy.unlinked, ...(await id.usedLinks())]);
    const now = Date.now();
    const open = new Set<string>();
    // Every link any member made (its record), and every link for anyone a join in the policy names (a link made before
    // links had records, or whose record this device lacks).
    const records = await id.records();
    for (const r of records) {
      if (r.kind === 'link' && r.workspace === ws?.id && r.at <= before && !shut.has(r.subject) && !(r.expires && r.expires <= now)) open.add(r.subject);
    }
    const at = new Map(records.filter((r) => r.kind === 'policy').map((r) => [r.subject, r.at]));
    const theirs = new Set<string>();
    for (const [hash, e] of await id.policyEntries()) {
      if (e.op.t !== 'join' || e.op.once || shut.has(e.op.link) || (e.op.expires && e.op.expires <= now)) continue;
      if ((at.get(hash) ?? Infinity) <= before) open.add(e.op.link);
      if (o.joinedBy && (await o.joinedBy(e.signer))) theirs.add(e.op.link);
    }
    const closing = o.joinedBy ? theirs : open;
    if (closing.size) {
      const key = await this.node.signingKeyNow();
      for (const link of closing) await id.revokeLink(link, key);
    }
    if (!o.joinedBy) {
      if (closing.size) this.node.log(`peers: closed ${closing.size} invite link${closing.size === 1 ? '' : 's'} still open as someone was taken out of the workspace; whoever was sent one and has not joined needs a new one`);
      return;
    }
    if (theirs.size) this.node.log(`peers: revoked ${theirs.size} invite link${theirs.size === 1 ? '' : 's'} for anyone that whoever was removed joined by`);
    const left = [...open].filter((l) => !theirs.has(l)).length;
    if (left) this.node.log(`peers: ${left} other invite link${left === 1 ? '' : 's'} still let people in: whoever was removed may join again by one they hold; revoke ${left === 1 ? 'it' : 'them'} under Invite links if so`);
  }

  /** What recognising someone who lost their identity works with (continuity.ts, 0686), as this person. */
  private continuityWork(): ContinuityWork {
    const id = this.node.identity;
    return {
      workspace: async () => (await id.workspace())?.id ?? '',
      policy: () => this.node.policy(),
      entries: () => id.policyEntries(),
      op: (op) => this.adminOp(op),
      space: async (space, audience) => {
        try {
          await id.makeSpace(space, audience, await this.node.signingKeyNow());
        } catch (e) {
          throw new NotAllowed((e as Error).message);
        }
      },
      remove: (person) => this.removePerson(person),
      signingKey: () => this.node.signingKeyNow(),
      personOfKey: (key) => id.personOfKey(key),
      decide: async (subject, extra) => {
        await id.decide('continues', subject, extra);
      },
      records: () => id.records(),
    };
  }

  /**
   * Someone who lost their identity, recognised in a new one already in the workspace (0686): an admin's to do (the
   * owner's, for someone who has been an admin), never the owner's own place. The new one takes the lost one's groups,
   * roles, and what permissions and spaces you may change say of them; the lost one is taken out.
   */
  async recognise(lost: string, next: string): Promise<Recognised> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    try {
      const r = await recognise(this.continuityWork(), lost, next);
      await this.node.membersChanged();
      return r;
    } catch (e) {
      throw e instanceof NotAllowed ? e : new NotAllowed((e as Error).message);
    }
  }

  /**
   * A claim made in the place of its owner handed back to their new identity, `next`, in it now (0862, continuity.ts's
   * handBack): the places the claim kept for the owner, then the owner's role.
   */
  async handBack(next: string): Promise<Recognised> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    const here = (await this.founded()).here;
    try {
      const { policy, me } = await this.node.policy();
      const why = mayHandBack(policy, me, here);
      if (why) throw new NotAllowed(why);
      const r = await handBack(this.continuityWork(), (who) => this.makeOwner(who), here!, next);
      await this.node.membersChanged();
      return r;
    } catch (e) {
      throw e instanceof NotAllowed ? e : new NotAllowed((e as Error).message);
    }
  }

  /** Giving places by links (givePlacesByLinks), one run at a time. */
  private givingByLinks: Promise<void> | null = null;

  /**
   * The places this device's links invited people back in (0738) given, as their joins count: whoever joined by one takes
   * the place of the one it names (recognise, 0686); and a claim handed back to its owner by one (0862). Each once; a
   * place no longer this person's to give let go of.
   */
  givePlacesByLinks(): Promise<void> {
    return (this.givingByLinks ??= (async () => {
      try {
        const id = this.node.identity;
        for (const l of (await id.links()).filter((x) => x.place)) {
          const { policy, me } = await this.node.policy();
          const next = policy.usedBy.get(l.id);
          if (mayGivePlace(policy, await id.policyEntries(), me, l.place!)) {
            await id.placeDone(l.id);
            continue;
          }
          if (!next) continue;
          await this.recognise(l.place!, next).catch((e: Error) => this.node.log(`peers: could not give a place by its link: ${e.message}`));
          await id.placeDone(l.id);
        }
        // A claim handed back to its owner's new identity by a link (0862): theirs as their join counts, each once.
        for (const l of (await id.links()).filter((x) => x.owner)) {
          const { policy, me } = await this.node.policy();
          const here = (await this.founded()).here;
          if (mayHandBack(policy, me, here) || here!.owner !== l.owner) {
            await id.placeDone(l.id);
            continue;
          }
          const next = policy.usedBy.get(l.id);
          if (!next) continue;
          await this.handBack(next).catch((e: Error) => this.node.log(`peers: could not hand the claim back by its link: ${e.message}`));
          await id.placeDone(l.id);
        }
      } finally {
        this.givingByLinks = null;
      }
    })());
  }

  /** What is this person's to decide (PeopleInfo.proposed): spaces to carry over, places to give back. */
  async proposals(): Promise<{ spaces: number; places: number }> {
    if (!(await this.node.me())) return { spaces: 0, places: 0 };
    const spaces = (await spacesToCarry(this.continuityWork())).length;
    const f = (await this.founded()).here;
    const { policy, me } = await this.node.policy();
    // The founder's own devices give them back by themselves (giveBackPlaces): theirs was the word.
    const places = f && !(await this.foundedByMe()) ? placesToGive(policy, await this.node.identity.policyEntries(), me, f).length : 0;
    return { spaces, places };
  }

  /** Whether this person founded the workspace again (0688): its genesis is signed by a key of theirs. */
  private async foundedByMe(): Promise<boolean> {
    const pin = await this.node.identity.pin();
    const signer = pin ? (await this.node.identity.policyEntries()).get(pin)?.signer : undefined;
    const me = (await this.node.me())?.id;
    return !!signer && !!me && (await this.node.identity.personOfKey(signer)) === me;
  }

  /** What is proposed (proposals) done, as this person chose to (0702, H5). */
  async acceptProposals(): Promise<void> {
    await this.carryOverSpaces();
    await this.giveBackPlaces({ accepted: true });
    await this.node.membersChanged();
  }

  /** Spaces carried over (carryOverSpaces), one run at a time. */
  private carrying: Promise<void> | null = null;

  /**
   * The spaces this person may change carried over to the new identities of those who lost theirs (0689), where the
   * admin who recognised them could not change them: as this person chose to (acceptProposals).
   */
  carryOverSpaces(): Promise<void> {
    return (this.carrying ??= (async () => {
      try {
        if (!(await this.node.me())) return;
        const n = await carryOverSpaces(this.continuityWork());
        if (n) {
          this.node.log(`peers: ${n} space${n === 1 ? '' : 's'} carried over to someone's new identity`);
          await this.node.membersChanged();
        }
      } finally {
        this.carrying = null;
      }
    })());
  }

  /** Put someone in a group, or take them out (role null): an admin's of the group, or the workspace's. */
  async setGroupRole(group: string, who: string, role: Role | null): Promise<void> {
    if (!isGroupName(group)) throw new NotAllowed('A group’s name is lowercase letters, digits and dashes');
    await this.adminOp(role ? { t: 'grant', group, who, role } : { t: 'revoke', group, who });
  }

  /** Make a clash's losing change again, on purpose, after both (0078): as this person's, if they may. */
  async redo(op: string): Promise<void> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    try {
      await this.node.identity.redo(op, await this.node.signingKeyNow(), await this.node.branchTips());
    } catch (e) {
      throw new NotAllowed((e as Error).message);
    }
    await this.node.membersChanged();
  }

  async adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'rule' | 'perm' | 'owner' }>): Promise<void> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    try {
      await this.node.identity.adminOp(op, await this.node.signingKeyNow());
    } catch (e) {
      throw new NotAllowed((e as Error).message);
    }
    await this.node.membersChanged();
  }

  /** Whether this copy may be founded again alone (0138, 0740): out of the workspace, as the person this computer's key is still said to be, or its owner beginning it again. */
  async mayFoundAlone(): Promise<boolean> {
    const person = await this.node.me();
    return !!person && (await this.node.identity.mayFoundAlone(person.id, await this.node.signingKeyNow()));
  }

  // TRANSITION(0750, until 0.31): with carries/settings-started-late (and startLate below)
  /** Whether it waits to be started late by this device (0750), from its records alone (0754's carries ask it first). */
  async mayStartLate(): Promise<boolean> {
    const person = await this.node.me();
    return !!person && (await this.node.identity.mayStartLate(person.id, await this.node.signingKeyNow()));
  }

  /** Started late, in place, by this device, where it waits (0750: Identity.startLate; your settings). Whether it was. */
  async startLate(): Promise<boolean> {
    const person = await this.node.me();
    if (!person) return false;
    const made = await this.node.identity.startLate(person.id, await this.node.signingKeyNow());
    if (!made) return false;
    this.node.log(`peers: started, as it waited since the 0.29 releases (${made.slice(0, 8)}…): your other devices follow`);
    // Begun from here at once, as a start taken from another device is (node.ts, takeRecords).
    if (await this.node.identity.followStart((m) => this.node.log(m))) {
      void this.node.retopic();
      await this.node.membersChanged();
    }
    return true;
  }

  /**
   * Whether this copy would be in again with a new signing key (0433): out only because its own person, whose identity
   * is kept here, revoked the key it signs with.
   */
  async mayComeBack(): Promise<boolean> {
    const person = await this.node.person();
    return !!person && (await this.node.identity.mayComeBackHere(person.id));
  }

  /**
   * A person's signing keys as this workspace knows them (0433: your devices in Account), each with the names of the
   * devices signing with it, whether a server holds it, and when one of them was last seen here (now, if connected);
   * and their keys cut (revoked, or left behind).
   */
  async keysOf(person: string): Promise<KeysKnown> {
    const { keys, cut, revoked } = await this.node.identity.keysOf(person);
    return {
      revoked,
      keys: keys.map((k) => {
        const seen = k.devices.map((d) => (this.node.links.get(d.key)?.accepted ? Date.now() : this.node.lastSeen(d.key))).filter((t): t is number => t !== null);
        // Named by the devices signing with it; or, where none does (a browser's), as its person's identity said (0550).
        // None held by a server (0174's marks read no more since 0712).
        const names = [...new Set(k.devices.map((d) => d.name).filter(Boolean))];
        return { key: k.key, names: names.length ? names : k.said ? [k.said.name] : [], held: false, stated: k.stated, seen: seen.length ? Math.max(...seen) : null, within: k.said?.server ?? null, boxes: k.box ? [k.box] : [] };
      }),
      cut,
    };
  }

  /**
   * A key revoked as lost or stolen (0454): the revocation said here too, where this device is that person's (it may
   * be the only one of theirs in this workspace), and the secret made anew where a device signs with it, unless one was
   * made since the revocation by a device still in (another device's, after it in the base's order: 0517).
   */
  async lostHere(r: Pick<MemberRecord, 'person' | 'personKey' | 'subject' | 'proof' | 'at'> & { sig?: string }): Promise<boolean> {
    if (!r.person || !r.personKey || !r.proof) return false;
    const me = (await this.node.me())?.id ?? null;
    if (me === r.person) {
      await this.node.identity.revokeKey(r.person, r.personKey, r.subject, r.proof, await this.node.branchTips(), { lost: true });
    } else if (await this.passOnAsAdmin(me, r.subject)) {
      // Someone else's device, lost, in a workspace where this device is an admin's (0708): said here too, with the
      // commits this device has, as dropping it would, where none of that person's devices may be in to say it.
      await this.node.identity.revokeKey(r.person, r.personKey, r.subject, r.proof, await this.node.branchTips(), { lost: true, admin: true });
    }
    // Only for a revocation that counts (0473 L4): not one by a key its identity replaced, nor of a key never theirs.
    if (!(await this.node.identity.cutKeys()).has(r.subject)) return false;
    // Lost or stolen, whoever has it may hold any link still open, or know its topic (0676): every one closed, by the first
    // device to see it.
    await this.closeLinks({ before: r.at });
    // One made since by a device still in, which every device takes alike; not one the lost device made (0473 M7).
    if (await this.node.identity.secretSince(r)) return false;
    return this.secretAnewFor(r.subject);
  }

  /**
   * Whether this device passes on a revocation of `key`, someone else's, as an admin's (0708): this device's person an
   * admin, and a device here signing with the key.
   */
  private async passOnAsAdmin(me: string | null, key: string): Promise<boolean> {
    if (!me) return false;
    const { policy } = await this.node.policy();
    if (!policy.isAdmin(me)) return false;
    return (await this.node.identity.devicesSigningWith(key)).length > 0;
  }

  /** Leavings looked at already here (leftHere), by their policy operation's hash. */
  private readonly left = new Set<string>();

  /**
   * Someone took themselves out (0670). Their device made the secret anew as they left (removePerson), but a device then
   * out makes no secret that counts (policyOrder.ts), so the secret their devices know stayed the one the others find
   * each other by. Made anew here, by a device still in, unless one was made since their leaving by a device still in
   * (as for a lost device: lostHere). Whether it was made.
   */
  async leftHere(): Promise<boolean> {
    const id = this.node.identity;
    if ((await id.removed()).includes(this.node.myKey)) return false;
    const entries = await id.policyEntries();
    const fresh = [...entries].filter(([hash, e]) => !this.left.has(hash) && e.op.t === 'revoke' && e.op.group === WORKSPACE);
    if (!fresh.length) return false;
    const { policy } = await this.node.policy();
    const me = (await this.node.me())?.id ?? null;
    let records: MemberRecord[] | null = null;
    let anew = false;
    for (const [hash, e] of fresh) {
      this.left.add(hash);
      const op = e.op;
      if (op.t !== 'revoke') continue;
      // Their own: signed by a key of the person taken out. One taken out by another made the secret anew themselves.
      if (op.who === me || policy.role(op.who) || (await id.personOfKey(e.signer)) !== op.who) continue;
      records ??= await id.records();
      const made = records.find((r) => r.kind === 'policy' && r.subject === hash);
      if (!made || (await id.secretSince(made))) continue;
      anew = true;
    }
    // Every link still open closed (0675), whether or not the secret was made since: they may hold any of them.
    if (!anew) return false;
    await this.node.newSecret();
    this.node.log('peers: someone took themselves out of the workspace; its secret was made anew, so their devices no longer find the others');
    await this.node.membersChanged();
    return true;
  }

  /** Joins that lost a race for a link for one person, looked at already here (racedHere). */
  private readonly raced = new Set<string>();

  /**
   * A link for one person raced (0659): a device let in by it here, and another at another device, before either's use
   * of it reached the other. The policy keeps the first join in its order, and the other is refused (linkUsed), its
   * device out; but this device, which let it in, gave it the workspace's secret. Made anew, unless one was made since
   * that join, or its person is in by another. Whether it was made.
   */
  async racedHere(): Promise<boolean> {
    const { policy } = await this.node.policy();
    const lost = policy.clashes.filter((c) => c.refused === 'linkUsed' && !this.raced.has(c.lost));
    if (!lost.length) return false;
    const id = this.node.identity;
    const mine = (await this.node.signingKeyNow()).publicKey.toString('hex');
    const entries = await id.policyEntries();
    const records = await id.records();
    let anew = false;
    for (const c of lost) {
      this.raced.add(c.lost);
      const e = entries.get(c.lost);
      const op = e?.op;
      if (!e || op?.t !== 'join' || op.role === 'server') continue;
      // Let in here: this device said so in the policy (admit), for its signing key, by that link.
      if (![...entries.values()].some((a) => a.op.t === 'admit' && a.signer === mine && a.op.link === op.link && a.op.key === e.signer)) continue;
      const person = await id.personOfKey(e.signer);
      if (person && policy.role(person)) continue;
      const made = records.find((r) => r.kind === 'policy' && r.subject === c.lost);
      if (made && (await id.secretSince(made))) continue;
      anew = true;
    }
    if (!anew) return false;
    await this.node.newSecret();
    this.node.log('peers: a link for one person let in two devices at once; the one whose join came second is out, and the workspace’s secret was made anew');
    await this.node.membersChanged();
    return true;
  }

  /**
   * Make the workspace's secret anew where a device that signs with `key` is (0433: a device removed that may be in
   * someone else's hands), so that it can no longer find the others; told to the members. Whether it was made. Not
   * for this device's own key: the others would go on finding it by the new one.
   */
  async secretAnewFor(key: string): Promise<boolean> {
    // Its revocation said here first (syncPerson), so the device is out, and never sent the new secret.
    if (key === (await this.node.signingKey()).publicKey.toString('hex')) return false;
    // In or out by now (its key revoked a moment ago, say): a device that last said it signs with it.
    if (!(await this.node.identity.devicesSigningWith(key)).some((d) => d !== this.node.myKey)) return false;
    await this.node.newSecret();
    await this.node.membersChanged();
    return true;
  }

  /**
   * Begin settling the workspace's policy again (0504, step 4): the owner's, where settling has not moved for long
   * (most of those it counts on gone, and not coming back). A new base carries on from the old one's order.
   */
  async settleAgain(): Promise<void> {
    if (!(await this.node.identity.baseRecord())) throw new HttpError(409, 'This workspace has no base to settle its policy in yet');
    await this.node.settleAgain();
  }

  /**
   * The claim of ownership this person would make (0753, founding.ts): in the owner's place, reclaiming it where they
   * say they are the owner, and the places to offer. Anyone with a copy and an identity here may make one.
   */
  async founding(o: { reclaims?: boolean; offer?: boolean } = {}): Promise<Founding> {
    const { policy, me } = await this.node.policy();
    if (!me) throw new NotAllowed('This computer has no identity');
    return founding(policy, me, o);
  }

  /** What claiming ownership here would do (0753: ClaimPlan), for its dialog. */
  async claimPlan(): Promise<ClaimPlan> {
    const id = this.node.identity;
    const { policy, me } = await this.node.policy();
    if (!me) throw new NotAllowed('This computer has no identity');
    const known = new Map((await id.people()).map((p) => [p.key, p]));
    const named = (who: string) => ({ id: who, name: known.get(who)?.name || null });
    const live = policy.founded && !policy.waiting;
    const people = live ? policy.people().filter((p) => p.id !== me).map((p) => ({ ...named(p.id), role: policy.isOwner(p.id) ? ('owner' as const) : p.role })) : [];
    const sealed: ClaimPlan['sealed'] = [];
    if (live && policy.sealed) {
      for (const [space, sp] of policy.spaces) {
        const readers = policy.people().filter((p) => policy.audienceHolds(sp.agreed ?? sp.audience, p.id)).map((p) => p.id);
        if (readers.includes(me)) continue;
        const paths = [...policy.perms].filter(([, perm]) => perm.space === space).map(([path]) => path).sort((a, b) => a.length - b.length);
        sealed.push({ path: paths[0] ?? null, readers: readers.map(named) });
      }
    }
    const now = Date.now();
    const links = live ? (await id.links()).filter((l) => !policy.usedBy.has(l.id) && (!l.expires || l.expires > now)).length : 0;
    const servers = (await id.servers()).map((sv) => ({ key: sv.key, name: serverNameOf(sv.devices.map((d) => d.name)) ?? `${sv.key.slice(0, 8)}…` }));
    const owner = live && policy.owner ? named(policy.owner) : null;
    return {
      you: me,
      owner,
      inIt: live && policy.role(me) !== null,
      people,
      places: { reclaiming: founding(policy, me, { reclaims: true }).roles.length, contesting: founding(policy, me).roles.length },
      claims: live ? (await this.people()).claims ?? [] : [],
      sealed,
      links,
      servers,
    };
  }

  /**
   * The claim's notice (0689, 0753), said in the workspace before this device leaves it: under which genesis, in whose
   * place, reclaiming or contesting it, and the places offered, signed by this person's signing key (what its genesis is
   * signed with). Kept as the copy goes on, for the places. Nothing where there is no owner to name.
   */
  async announceFounding(f: Founding): Promise<void> {
    if (!f.owner) return;
    const id = this.node.identity;
    const person = await this.node.me();
    const ws = await id.workspace();
    if (!person || !ws) throw new NotAllowed('This computer has no identity');
    const key = await this.node.signingKeyNow();
    await this.sayFounded(ws.id, genesisOf(ws.id, person.id, key.publicKey.toString('hex')), f, key);
  }

  private async sayFounded(workspace: string, genesis: string, f: Founding, key: KeyPair): Promise<void> {
    const signer = key.publicKey.toString('hex');
    const owner = f.owner!;
    await this.node.identity.decide('founded', genesis, { person: owner, signer, places: f.roles, ...(f.reclaims ? {} : { contests: true as const }), proof: sign(foundedMessage(workspace, genesis, owner, f.roles, !f.reclaims), key, 'device') });
    // Said to the devices connected now: the device leaves right after.
    await this.node.membersChanged();
  }

  /**
   * This person goes on in the claim a link is for (0753), said before their device leaves, so those who stay see it.
   * The link names the claim's pin (its start, 0712) and who signed it; the notices name its genesis: the claim is the
   * one its granter made, or joined, as the records here say; else, none known, the link's pin.
   */
  async sayJoined(link: { genesis: string; granter: string }): Promise<void> {
    const person = await this.node.me();
    const id = this.node.identity;
    const ws = await id.workspace();
    if (!person || !ws) throw new NotAllowed('This computer has no identity');
    const genesis = (await this.claimGenesis(link.granter)) ?? link.genesis;
    const key = await this.node.signingKeyNow();
    await this.node.identity.decide('joined', genesis, { person: person.id, signer: key.publicKey.toString('hex'), proof: sign(joinedMessage(ws.id, genesis, person.id), key, 'device') });
    await this.node.membersChanged();
  }

  /** The genesis of the claim a link's granter (a signing key) made or joined, as the records here say; null, none. */
  private async claimGenesis(granter: string): Promise<string | null> {
    const id = this.node.identity;
    const by = await id.personOfKey(granter);
    if (!by) return null;
    let genesis: string | null = null;
    let at = 0;
    for (const r of await id.records()) {
      const theirs = r.kind === 'joined' ? r.person === by : r.kind === 'founded' && (await id.personOfKey(r.signer!)) === by;
      if (theirs && r.at > at) [genesis, at] = [r.subject, r.at];
    }
    return genesis;
  }

  /** The claim of ownership a link is for (0753), as this copy's notices say it, for the hub to ask by; null, none known. */
  async claimOf(link: { granter: string }): Promise<ClaimShown | null> {
    const genesis = await this.claimGenesis(link.granter);
    return genesis ? ((await this.people()).claims ?? []).find((c) => c.genesis === genesis) ?? null : null;
  }

  /** The fork made here (0753, Identity.forkUnder), as `f` claims it: this device has left the workspace first (Host.fork). */
  async fork(f: Founding): Promise<void> {
    const person = await this.node.me();
    if (!person) throw new NotAllowed('This computer has no identity');
    const key = await this.node.signingKeyNow();
    const id = this.node.identity;
    const genesis = await id.forkUnder(person.id, key, f.reclaims ? f.owner : null);
    // Signed by another key than foreseen (a key a server holds: made by the present one), said again as it is.
    const ws = (await id.workspace())!.id;
    if (f.owner && genesis !== genesisOf(ws, person.id, key.publicKey.toString('hex'))) await this.sayFounded(ws, genesis, f, key);
  }

  /** The claims of ownership, as the records say (founding.ts, foundedRecords). */
  private async founded(): Promise<ReturnType<typeof foundedRecords>> {
    const id = this.node.identity;
    const records = await id.records();
    const signers = new Set(records.flatMap((r) => (r.kind === 'founded' || r.kind === 'joined' ? [r.signer!] : [])));
    if (!signers.size) return { here: null, claims: [] };
    const persons = new Map(await Promise.all([...signers].map(async (k) => [k, await id.personOfKey(k)] as const)));
    const { policy } = await this.node.policy();
    return foundedRecords(records, await id.policyEntries(), policy, await id.pin(), (k) => persons.get(k) ?? null);
  }

  /** Giving back places (giveBackPlaces), one run at a time. */
  private givingBack: Promise<void> | null = null;

  /**
   * The places of those who have come to the workspace founded again given back (0688, 0689): their groups and roles as
   * they were, as far as this person may give them. Each once; nothing where it was not founded again.
   */
  async giveBackPlaces(o: { accepted?: boolean } = {}): Promise<void> {
    // Accepted while a run of its own is on (which gives nothing, but on the founder's devices): after it, not in it.
    if (o.accepted) await this.givingBack?.catch(() => undefined);
    return (this.givingBack ??= (async () => {
      try {
        const f = (await this.founded()).here;
        // By themselves only on the founder's devices, whose word the places are; anyone else's as they accept (0702, H5).
        if (!f || (!o.accepted && !(await this.foundedByMe()))) return;
        const { policy, me } = await this.node.policy();
        for (const op of placesToGive(policy, await this.node.identity.policyEntries(), me, f)) {
          await this.adminOp(op).catch((e: Error) => this.node.log(`peers: could not give back a place in ${op.group}: ${e.message}`));
        }
      } finally {
        this.givingBack = null;
      }
    })());
  }

  /**
   * Whether this copy may join the claim of ownership a link is for (0688, 0753): the same workspace, under another
   * genesis. Its owner too: they choose, as anyone, whether to join a claim. Why not, or null.
   */
  async mayGoOnIn(link: { workspace: string; genesis: string | null }): Promise<string | null> {
    const ws = await this.node.identity.workspace();
    const pin = await this.node.identity.pin();
    if (!ws || ws.id !== link.workspace) return 'That link is for another workspace';
    if (!link.genesis || link.genesis === pin) return 'That link is for this workspace as it is: you are in it already';
    return null;
  }

  /**
   * This person leaves the workspace (0688: as it is founded again, or they go on in it founded again): on record, so
   * its devices hold this one out from then on; nothing else (the secret is not made anew, nor links closed).
   */
  async leave(): Promise<void> {
    const me = (await this.node.me())?.id;
    if (!me) throw new NotAllowed('This computer has no identity');
    // Never started (0712, step 5): judged no more, so no leaving on record either.
    if ((await this.node.policy()).policy.waiting) return;
    await this.adminOp({ t: 'revoke', group: WORKSPACE, who: me, cutoff: await this.node.branchTips() });
  }

  /** This copy's old policy let go of, to go on in the workspace founded again under `genesis` (0688). */
  leaveFor(genesis: string): Promise<void> {
    return this.node.identity.leaveFor(genesis);
  }
}
