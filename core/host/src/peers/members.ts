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
import { NotCounted, OWNER_STAYS } from './policyMaking.js';
import { handoverGiver } from './handover.js';
import type { HandoverGiver } from './policyMaking.js';
import type { Successor } from './successor.js';
import type { IssuedLink } from './invite.js';
import { notCountedWords } from './clashes.js';
import { foundedMessage, joinedMessage, sign, statementNumber, type MemberRecord } from './records.js';
import { saidLater } from './recordIndex.js';
import type { KeyPair } from '../base/keys.js';
import { xwingMake } from '../signerCore.js';
import { withHistoryKey } from './invite.js';
import { continuing, givePlace, goingOn, handBack, hasPlace, mayGivePlace, mayHandBack, nameIn, recognise, sayContinues, spacesToCarry, type ContinuityWork, type Recognised } from './continuity.js';
import { Reacting, type LostRevocation } from './reacting.js';
import { foundedRecords, founding, genesisOf, placesToGive, type Claim, type Founding } from './founding.js';

/** An identity's word that it goes on here as another (1010), or as itself after all: given in an act of its person's (person.ts, goesOnWord). */
export type GoesOnGiver = (ask: { workspace: string; to: string; n: number }) => Promise<{ personKey: string; proof: string }>;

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
  /** Not sealed (0914): its owner and its servers read everything; its owner may seal it (Seal…). */
  unsealed?: true;
  /**
   * Not sealed, but its private files are (0938): `on`, each one made from now on; `files`, how many sealed ones this device
   * holds (still some after the setting is off). Absent: none is, and the setting is off.
   */
  privateSealed?: { on: boolean; files: number };
  /**
   * Each person: `formerly`, the name they went by before, for a while after they changed it (0292: RECENTLY_RENAMED), never of you;
   * `tag`, the start of their identity ID, where someone else here goes by the same name, to tell them apart.
   */
  /**
   * `continues` (0686): someone who lost their identity, whose place an admin gave this one; by their name, where known.
   * `invitedBack` (0740): when a link of this device's, not used yet, was made to invite their new identity back in
   * their place (0738); only this device knows it, and gives the place. `goesOn` (1010): the identity they say they go on
   * as, whose place here is not given yet; `may`, whether this person may give it (recognise).
   */
  people: { id: string; role: Role | 'owner'; name: string | null; devices: string[]; you: boolean; formerly?: string; tag?: string; changes?: boolean; continues?: { id: string; name: string | null }; invitedBack?: number; goesOn?: { id: string; name: string | null; may: boolean } }[];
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

/** A handover is made only on the device that settles it at once (1013, checkpointing.ts mayPlace). */
const NOT_SETTLED_HERE = 'Another of your devices confirms changes to who is in this workspace. Hand it on from that device, or choose “Confirm changes on another device…” in People there first; if it is lost, sign it out in Settings › You.';

/** The workspace's people and devices, as this person manages them. */
export class Members {
  constructor(
    private readonly node: PeerNode,
    /** This computer's person, where given (PeerOptions.person), and their keys (SyncHost.keys). */
    private readonly opts: { person?: Person | null; keys: PersonKeys },
    private readonly stateDir: string,
  ) {
    const id = () => this.node.identity;
    this.reacting = new Reacting({
      closing: () => this.node.isClosing,
      joining: () => this.node.joining,
      me: async () => (await this.node.me())?.id ?? null,
      policy: () => this.node.policy(),
      records: () => id().records(),
      entries: () => id().policyEntries(),
      links: () => id().links(),
      placeDone: (link) => id().placeDone(link),
      here: async () => (await this.founded()).here,
      foundedByMe: () => this.foundedByMe(),
      adminOp: (op) => this.adminOp(op),
      recognise: (lost, next) => this.recognise(lost, next),
      handBack: (next, link) => this.handBack(next, link),
      mayPlace: () => this.node.checkpointing.placesHere(),
      continuity: () => this.continuityWork(),
      signingKeyNow: () => this.node.signingKeyNow(),
      unlinkStale: (key) => id().unlinkStale(key),
      revokeKey: async (r, o) => id().revokeKey(r.person!, r.personKey!, r.subject, r.proof!, await this.node.tipsApart(), { lost: true, ...(o.admin ? { admin: true } : {}) }),
      signedWithHere: async (key) => (await id().devicesSigningWith(key)).length > 0,
      cutKeys: () => id().cutKeys(),
      closeLinks: (before) => this.closeLinks({ before }),
      membersChanged: () => this.node.membersChanged(),
      log: (m) => this.node.log(m),
    });
  }

  /** What the policy's change brings about here (0919: reacting.ts), run as it changes (Peers) and as this person accepts proposals. */
  readonly reacting: Reacting;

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
  async inviteLink(o: { hours: number | null; once: boolean; role?: JoinRole; group?: string; changes?: boolean; place?: string; owner?: boolean }, headers: Record<string, string | string[] | undefined> = {}): Promise<string> {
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
      // As a handover made here (makeOwner): this device carries the link's out, so it is the one that settles it.
      if (!(await this.node.checkpointing.placesHere())) throw new NotAllowed(NOT_SETTLED_HERE);
      owner = here!.owner!;
    }
    const group = o.group ?? (person && o.role !== 'server' ? await this.changersFor(o.role === 'admin', o.changes ?? true) : undefined);
    // Handed back by the claim's owner's identity's word (0979), given as they make the link: the dialog names the owner.
    const give = owner ? handoverGiver(this.opts.keys, (await this.node.identity.people()).find((p) => p.key === owner)?.name || 'the owner', headers, this.opts.person) : undefined;
    const grant = person ? { key: await this.node.signingKeyNow(), group, role: o.role, ...(o.place ? { place: o.place } : {}), ...(owner ? { owner, give } : {}) } : undefined;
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
   * is false (0433): it may then come back by signing in again on it. The removal carries the workspace's secret anew
   * (0916), the revocation of its key where it is one's own, the drop of its key where not. The link for anyone it
   * joined by closed; with `closeLinks`, every link still open (0676). Whether its key was revoked, and the key it
   * signed with.
   */
  async removeDevice(key: string, o: { secret?: boolean; closeLinks?: boolean } = {}): Promise<{ revoked: boolean; key: string | null }> {
    if (key === this.node.myKey) throw new Error('This is this device: another device removes it');
    if (!(await this.node.identity.members()).some((m) => m.key === key)) throw new Error('No such device in this workspace');
    // A server's device (0099): removing it would drop the whole server's key, for good. A server is taken out as one.
    if (await this.node.identity.isServerDevice(key)) throw new NotAllowed('This is a server’s device. Remove the server under People instead.');
    // An admin, or the same person: one's own lost or retired computer (0068).
    if (!(await this.node.identity.mayRemove(this.node.myKey, key))) throw new NotAllowed('Only an admin or its own person can remove a computer. An admin’s needs the owner.');
    const target = await this.node.identity.signingKeyOf(key);
    // Another copy of the workspace on this computer (0138): it signs with this computer's key, so removing it would
    // block this computer itself, for good.
    if (target && target === (await this.node.signingKeyNow()).publicKey.toString('hex')) throw new HttpError(409, ANOTHER_COPY_HERE);
    // One's own: its signing key revoked too, if this computer keeps one's identity, so what it signs from now on is no one's.
    if (o.secret === false && target) this.node.identity.retire(target);
    const revoked = await this.revokeOwn(key);
    // With the commits this device has, and the spaces of the key's person's it holds nothing of left to their readers (0959).
    if (!revoked && target) await this.node.identity.dropKey(target, await this.node.cutoffFor(await this.node.identity.personOfKey(target)), await this.node.signingKeyNow());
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
   * drop of its key, after which no link lets that key in again. Either way the removal carries the workspace's secret
   * anew (0916), so its devices can no longer find the others.
   */
  async removeServer(key: string, o: { forGood?: boolean } = {}): Promise<void> {
    const { policy, me } = await this.node.policy();
    // One taken out before stays the owner's to block (0121: its key may have gone astray since); not removed again.
    const was = !policy.isServer(key) && (await this.node.identity.everServers()).has(key) && !policy.out.keys.has(key);
    if (!policy.isServer(key) && !(o.forGood && was)) throw new Error('No such server in this workspace');
    if (!policy.isOwner(me)) throw new NotAllowed('Only the workspace’s owner removes a server');
    const devices = (await this.node.identity.servers()).find((s) => s.key === key)?.devices.map((d) => d.key) ?? [];
    // Nothing a server signs counts (0099): no space left to its readers.
    if (o.forGood) await this.node.identity.dropKey(key, await this.node.cutoffFor(null), await this.node.signingKeyNow());
    else await this.adminOp({ t: 'revoke', group: WORKSPACE, who: key, ...(await this.node.cutoffFor(null)) });
    // Links for a server this device made and not yet used: unlinked, so the server does not come back by one (the
    // owner makes a new one to invite it back).
    for (const l of await this.links()) {
      if (l.state !== 'active') continue;
      const made = (await this.node.identity.links()).find((x) => x.id === l.id);
      if (made?.server) await this.node.identity.revokeLink(l.id, await this.node.signingKeyNow());
    }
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
    const goesOn = policy.founded ? await goingOn(this.continuityWork()) : new Map<string, string>();
    const entries = goesOn.size ? await id.policyEntries() : new Map();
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
      ...(policy.founded && !policy.sealed ? { unsealed: true as const } : {}),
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
        const next = goesOn.get(p.id);
        const asks = next && !hasPlace(policy, p.id, next) ? { id: next, name: known.get(next)?.name || null, may: !mayGivePlace(policy, entries, me, p.id) } : null;
        return { id: p.id, role: (p.id === policy.owner ? 'owner' : p.role) as Role | 'owner', name: k?.name ?? null, devices: k?.devices ?? [], you: p.id === me, ...(formerly ? { formerly } : {}), ...(tag ? { tag } : {}), ...(can !== null ? { changes: can } : {}), ...(lostOne ? { continues: lostOne } : {}), ...(back ? { invitedBack: back } : {}), ...(asks ? { goesOn: asks } : {}) };
      }),
      servers,
      managesServers: policy.founded && policy.isOwner(me),
      formerServers: policy.founded && policy.isOwner(me)
        ? [...(await id.everServers())].filter((k) => !policy.servers.has(k) && !policy.out.keys.has(k)).map((key) => ({ key, name: nameOf(key) }))
        : [],
      removals: (await id.confirmations()).map((r) => ({ op: r.op, kind: r.kind, who: nameOf(r.who), by: r.by ? nameOf(r.by) : null, confirmedBy: r.confirmedBy.map(nameOf) })),
    };
  }


  /**
   * Give the owner's role to someone in the workspace (the owner's to do, 0070), by the owner's identity's own act
   * (0979: handover.ts), asked with them there as a key's revocation is, or approved on the page of the server keeping
   * it (`headers`, the request's): you stay an admin.
   */
  async makeOwner(person: string, headers: Record<string, string | string[] | undefined> = {}): Promise<void> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    const name = (await this.node.identity.people()).find((p) => p.key === person)?.name || 'someone';
    // Only where it is settled at once (1013, the audit of 24 December): on the device that confirms the changes.
    // One made on another device waited for that one, and was lost with it.
    // To someone with a device here: with none, no device could ever confirm a change again (the owner's alone do).
    if (!(await this.node.identity.hasDeviceIn(person))) throw new NotAllowed(`${name} has no device in this workspace. Hand it on once they have opened it on one.`);
    if (!(await this.node.checkpointing.placesHere())) throw new NotAllowed(NOT_SETTLED_HERE);
    await this.handOver(person, handoverGiver(this.opts.keys, name, headers, this.opts.person));
    if (!(await this.node.checkpointing.placeAll())) throw new Error('The workspace is handed on, but that is not settled here yet');
  }

  /** The owner's role handed to `person` by a giver's word, or a link's given as it was made (0979). */
  private async handOver(person: string, give: Parameters<PeerNode['identity']['handOver']>[2]): Promise<void> {
    try {
      await this.node.identity.handOver(person, await this.node.signingKeyNow(), give);
    } catch (e) {
      // The person's presence declined, or the identity on another device or a server's page: said as it is.
      if ((e as { status?: unknown }).status !== undefined) throw e;
      throw await this.notAllowed(e);
    }
    await this.node.membersChanged();
  }

  /**
   * This person's place here for another identity of theirs, `s` (1010), who is put on record here first. The owner's
   * passes at once: given by the operations there are, then handed on by their identity's own act (`word.handover`), and
   * placed by this device, which alone may. Anyone else's is asked for: their identity says it goes on as the other
   * (`word.goesOn`), for an admin to give the place (recognise); where the other has it already, only said by this
   * device that they go on in it (`continues`), for their name to be shown beside the other's once they have left.
   */
  async goOnAs(s: Successor, word: { handover: HandoverGiver; goesOn: GoesOnGiver }): Promise<void> {
    const { policy, me } = await this.node.policy();
    if (!me || !policy.role(me)) throw new NotAllowed('You are not in this workspace');
    const to = s.vouched.id;
    await this.node.identity.introduce(s);
    if (!policy.isOwner(me)) {
      if (!hasPlace(policy, me, to)) await this.sayGoesOn(me, to, word.goesOn);
      else {
        await sayContinues(this.continuityWork(), me, to);
        await this.node.membersChanged();
      }
      return;
    }
    // Nothing made where a handover of before still waits to be placed; and not passed on, as its caller hears
    // (hub-retire.ts: tried again), where this one could not be placed here: no one else may place it.
    if (!(await this.node.checkpointing.placeAll())) throw new Error('An earlier handover of this workspace is not settled here yet');
    await givePlace(this.continuityWork(), me, to, { beside: true });
    await sayContinues(this.continuityWork(), me, to);
    await this.handOver(to, word.handover);
    if (!(await this.node.checkpointing.placeAll())) throw new Error('The workspace is handed on, but that is not settled here yet');
  }

  /** That this person goes on here as themselves after all (1010): no admin is asked any more. Nothing where none was. */
  async goOnAsMyself(word: GoesOnGiver): Promise<void> {
    const me = (await this.node.me())?.id;
    if (me && (await goingOn(this.continuityWork())).has(me)) await this.sayGoesOn(me, me, word);
  }

  private async sayGoesOn(me: string, to: string, word: GoesOnGiver): Promise<void> {
    const id = this.node.identity;
    const n = statementNumber(Math.max(0, ...(await id.records()).flatMap((r) => (r.kind === 'goes-on' && r.subject === me ? [r.n!] : []))));
    await id.decide('goes-on', me, { person: to, n, ...(await word({ workspace: (await id.workspace())!.id, to, n })) });
    await this.node.membersChanged();
  }

  /**
   * What is left to do here for `to` to go on in this person's place (1010), done as far as this device may: named in the
   * spaces this person made, agreed to where they read what someone else names them in, the handover placed, each space's
   * key sealed for them. `gone`: this person is not here any more; `admin`: their place is not given yet; `way`: something
   * is still to come here first; `ready`: this person may leave, once what is here is held there too.
   */
  async goingOnAs(to: string): Promise<'gone' | 'admin' | 'way' | 'ready'> {
    const { policy, me } = await this.node.policy();
    if (!me || !policy.role(me)) return 'gone';
    if (policy.isOwner(me) || !hasPlace(policy, me, to)) return 'admin';
    await nameIn(this.continuityWork(), me, to, { beside: true });
    for (const space of (await this.node.policy()).policy.spaces.keys()) {
      const now = (await this.node.policy()).policy;
      const proposed = now.proposed(space);
      if (proposed.size === 1 && proposed.has(to) && now.audienceReaders(space).has(me)) await this.node.identity.agree(space, await this.node.signingKeyNow());
    }
    if (!(await this.node.checkpointing.placeAll())) return 'way';
    return (await this.node.spaceKeys.reaches(to)) ? 'ready' : 'way';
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
   * their devices are out with them (0072), and the removal carries the secret anew (0050, 0916). Taken out by another,
   * the link for anyone they joined by closed (0659); with `closeLinks`, every link still open (0676).
   */
  async removePerson(person: string, o: { closeLinks?: boolean } = {}): Promise<void> {
    // With the commits this device has: what they made among them still counts, and nothing else (their cutoff); in the
    // spaces they read that this device holds nothing of, what their readers say (0959).
    await this.adminOp({ t: 'revoke', group: WORKSPACE, who: person, ...(await this.node.cutoffFor(person)) });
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
      identityKey: async (who) => {
        const s = await id.identityState(who);
        return s && !s.disputed ? s.current : null;
      },
    };
  }

  /**
   * Someone who lost their identity, recognised in a new one already in the workspace (0686): an admin's to do (the
   * owner's, for someone who has been an admin), never the owner's own place. The new one takes the lost one's groups,
   * roles, and what permissions and spaces you may change say of them; the lost one is taken out. Or someone who says they
   * go on as another identity of theirs (1010): the same, but no one is taken out, and the other need not be in yet.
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
  async handBack(next: string, link?: IssuedLink): Promise<Recognised> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    const here = (await this.founded()).here;
    try {
      const { policy, me } = await this.node.policy();
      const why = mayHandBack(policy, me, here);
      if (why) throw new NotAllowed(why);
      // By the link's word, given as it was made (0979), with no one there to ask: a link from before 0979 has none, and
      // hands the places back alone (its maker makes a new one for the owner's role).
      const word = link?.handover;
      const owner = async (who: string) => {
        if (!word) throw new Error('The link was made before a handover was its giver’s identity’s own act: make a new one');
        await this.handOver(who, { link: link!.id, word });
      };
      const r = await handBack(this.continuityWork(), owner, here!, next);
      await this.node.checkpointing.placeAll();
      await this.node.membersChanged();
      return r;
    } catch (e) {
      throw e instanceof NotAllowed ? e : new NotAllowed((e as Error).message);
    }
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

  /** What is proposed (proposals) done, as this person chose to (0702, H5: reacting.ts, accept). */
  acceptProposals(): Promise<void> {
    return this.reacting.accept();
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
      await this.node.identity.redo(op, await this.node.signingKeyNow(), (who) => this.node.cutoffFor(who));
    } catch (e) {
      throw await this.notAllowed(e);
    }
    await this.node.membersChanged();
  }

  async adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'perm' }>): Promise<void> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    try {
      await this.node.identity.adminOp(op, await this.node.signingKeyNow());
    } catch (e) {
      throw await this.notAllowed(e);
    }
    await this.node.membersChanged();
  }

  /** A change refused, as its person reads it: one tried and not made, as it would have no effect, with why (0937). */
  private async notAllowed(e: unknown): Promise<NotAllowed> {
    if (!(e instanceof NotCounted)) return new NotAllowed((e as Error).message);
    const names = new Map((await this.node.identity.people()).map((p) => [p.key, p.name]));
    return new NotAllowed(notCountedWords(e.refused, e.op, names, (await this.node.me())?.id ?? null));
  }

  /** Whether this copy may be founded again alone (0138, 0740): out of the workspace, as the person this computer's key is still said to be, or its owner beginning it again. */
  async mayFoundAlone(): Promise<boolean> {
    const person = await this.node.me();
    return !!person && (await this.node.identity.mayFoundAlone(person.id, await this.node.signingKeyNow()));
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

  /** A key revoked as lost or stolen (0454), as a record of another workspace of this person's says (the hub, person-scope.ts): said here too, its links closed (reacting.ts, lostHere). */
  lostHere(r: LostRevocation): Promise<boolean> {
    return this.reacting.lostHere(r);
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
    const live = policy.founded;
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
    const signer = key.publicKey.toString('hex');
    await this.sayFounded(ws.id, genesisOf(ws.id, f.state, signer, await id.makerStatement(signer)), f, key);
  }

  private async sayFounded(workspace: string, genesis: string, f: Founding, key: KeyPair): Promise<void> {
    const signer = key.publicKey.toString('hex');
    const owner = f.owner!;
    const n = await this.claimNumber();
    await this.node.identity.decide('founded', genesis, { person: owner, signer, places: f.roles, n, ...(f.reclaims ? {} : { contests: true as const }), proof: sign(foundedMessage(workspace, genesis, owner, f.roles, !f.reclaims, n), key, 'device') });
    // Said to the devices connected now: the device leaves right after.
    await this.node.membersChanged();
  }

  /**
   * This person goes on in the claim a link is for (0753), said before their device leaves, so those who stay see it.
   * The link names the claim's genesis and who signed it; the notices name its genesis: the claim is the
   * one its granter made, or joined, as the records here say; else, none known, the link's pin.
   */
  async sayJoined(link: { genesis: string; granter: string }): Promise<void> {
    const person = await this.node.me();
    const id = this.node.identity;
    const ws = await id.workspace();
    if (!person || !ws) throw new NotAllowed('This computer has no identity');
    const genesis = (await this.claimGenesis(link.granter)) ?? link.genesis;
    const key = await this.node.signingKeyNow();
    const n = await this.claimNumber();
    await this.node.identity.decide('joined', genesis, { person: person.id, signer: key.publicKey.toString('hex'), n, proof: sign(joinedMessage(ws.id, genesis, person.id, n), key, 'device') });
    await this.node.membersChanged();
  }

  /** The genesis of the claim a link's granter (a signing key) made or joined, as the records here say; null, none. */
  private async claimGenesis(granter: string): Promise<string | null> {
    const id = this.node.identity;
    const by = await id.personOfKey(granter);
    if (!by) return null;
    let last: MemberRecord | null = null;
    for (const r of await id.records()) {
      const theirs = r.kind === 'joined' ? r.person === by : r.kind === 'founded' && (await id.personOfKey(r.signer!)) === by;
      if (theirs && (!last || saidLater(r, last))) last = r;
    }
    return last?.subject ?? null;
  }

  /** The number of the next word of a claim said here (`founded`, `joined`): past every one held (1013), so the latest said counts, whatever the clocks. */
  private async claimNumber(): Promise<number> {
    return statementNumber(Math.max(0, ...(await this.node.identity.records()).flatMap((r) => (r.kind === 'founded' || r.kind === 'joined' ? [r.n ?? 0] : []))));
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
    const signer = key.publicKey.toString('hex');
    const foreseen = genesisOf((await id.workspace())!.id, f.state, signer, await id.makerStatement(signer));
    const genesis = await id.forkUnder(person.id, key, f.state);
    // Signed by another key than foreseen (a key a server holds: made by the present one), said again as it is.
    const ws = (await id.workspace())!.id;
    if (f.owner && genesis !== foreseen) await this.sayFounded(ws, genesis, f, key);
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

  /**
   * Whether this copy may join the claim of ownership a link is for (0688, 0753): the same workspace, under another
   * genesis. Its owner too: they choose, as anyone, whether to join a claim. Why not, or null.
   */
  async mayGoOnIn(link: { workspace: string; genesis: string | null }): Promise<string | null> {
    const ws = await this.node.identity.workspace();
    const pin = await this.node.identity.pin();
    if (!ws || ws.id !== link.workspace) return 'That link is for another workspace';
    if (!link.genesis || link.genesis === pin) return 'You are already in this workspace.';
    return null;
  }

  /**
   * This person leaves the workspace (0688: as it is founded again, or they go on in it founded again): on record, so
   * its devices hold this one out from then on, the leave carrying the secret anew for them (0916); no links closed.
   */
  async leave(): Promise<void> {
    const me = (await this.node.me())?.id;
    if (!me) throw new NotAllowed('This computer has no identity');
    // Refused before anything is done (1000 A7): the owner stays until they give the role to someone else.
    const why = await this.whyNotLeave();
    if (why) throw new NotAllowed(why);
    // Closed by the caller once what it said is held (Peers.reachedSince), not by what it takes meanwhile; where it was
    // not said after all, not leaving.
    this.node.leaving();
    try {
      await this.adminOp({ t: 'revoke', group: WORKSPACE, who: me, ...(await this.node.cutoffFor(me)) });
    } catch (e) {
      this.node.leaving(false);
      throw e;
    }
  }

  /** Why this person may not leave the workspace (leave), or null: asked before anything is said or done (1000 A7, Host.fork). */
  async whyNotLeave(): Promise<string | null> {
    const { policy, me } = await this.node.policy();
    return me && policy.founded && policy.owner === me ? OWNER_STAYS : null;
  }

  /** This copy's old policy let go of, to go on in the workspace founded again under `genesis` (0688). */
  leaveFor(genesis: string): Promise<void> {
    return this.node.identity.leaveFor(genesis);
  }
}
