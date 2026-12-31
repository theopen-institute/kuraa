// The workspace's history between this device and the others (0066, 0073, 0756, 0757, 0771): git served and fetched
// (transfer.ts), space keys and sealed pack logs among readers (spaceKeyring.ts, sealedPacks.ts), past versions kept as
// the device's setting says and fetched back from the whole copies (letGo.ts), what this device offers of them (`keep`,
// `letGo`), the workspace's own history opened by the key in the link this device joined by, and where its branches are,
// told to the devices let in. The history part of a workspace's node (node.ts: PeerNode in three, 0792 R6), which it
// reaches through HistoryContext.
import type { Duplex } from 'node:stream';
import { SPACES } from '../base/spaceRefs.js';
import { isHidden } from './packs.js';
import { boxKeys, xwingKeys } from '../boxKey.js';
import { personKeysHere } from './personKey.js';
import { xwingPublicOf } from '../signerCore.js';
import type { SigningKey } from '../signer.js';
import type { Access } from './access.js';
import type { Identity } from './identity.js';
import type { WorkspaceIdentity } from './config.js';
import type { Capability } from './policy.js';
import { refsSeqNow, type PeerLink } from './link.js';
import type { Offer } from './offers.js';
import { decodeLink } from './invite.js';
import { GitTransfer } from './transfer.js';
import { SpaceKeyring } from './spaceKeyring.js';
import { SealedPacks } from './sealedPacks.js';
import { SealedRefs } from './sealedRefs.js';
import { CopyProgress, type CopyCount } from './copyProgress.js';
import { letGoListFor, PastVersionsKeeping, PastVersionsSetting, setVersionSource } from './letGo.js';
import type { NodeEvents, NodeOptions } from './nodeTypes.js';
import type { ReadOn } from './readOn.js';
import { originHere } from './origin.js';

/** What the history part reaches of the node it is part of (node.ts builds it): each read when asked. */
export interface HistoryContext {
  readonly identity: Identity;
  /** Who may do what, as the records said when the members last changed (nodeMembership.ts). */
  readonly access: Access;
  /** The node's options, as they are when asked (a joining node's change as it goes on as a member: becomeMember). */
  options(): NodeOptions;
  myKey(): string;
  /** What this device is called to its peers. */
  name(): string;
  ws(): WorkspaceIdentity;
  closing(): boolean;
  links(): Map<string, PeerLink>;
  events(): NodeEvents;
  /** Whether a device is out of the workspace (nodeMembership.ts, isOut). */
  isOut(device: string): boolean;
  /** The devices out of the workspace (nodeMembership.ts, removedKeys). */
  removed(): Iterable<string>;
  /** Whether this device reads itself as out and listens still (nodeMembership.ts, listenOut): it gives no device anything meanwhile. */
  listeningOut(): boolean;
  can(device: string, cap: Capability): boolean;
  /** Whether this device reads no space: a server of a sealed workspace (nodeMembership.ts, readsNoSpace). */
  readsNoSpace(): boolean;
  signingKeyNow(): Promise<SigningKey>;
  /** This device's branches: name → commit (node.ts, heads). */
  heads(): Promise<Record<string, string>>;
  /** Where this device's components' data is (node.ts, dataRefs). */
  dataRefs(): Promise<Record<string, string>>;
  /** What this device offers, said again to the devices it is paired with if it differs (saying.ts, sayOffers). */
  sayOffers(offers: Offer[]): void;
  /** What another device of the workspace offers to do, as it last said (saying.ts, offersOf). */
  offersOf(key: string): { offers: Offer[]; at: number; live: boolean } | null;
  /** Phones away that lack these branches woken, not those `here` (saying.ts, wakes). */
  wakePhones(heads: Record<string, string>, here: Set<string>): void;
  log(m: string): void;
  logUnlessClosing(e: Error): void;
}

export class NodeHistory {
  /** Git between this device and the others: serving, fetching, and the room on the disk (transfer.ts). */
  readonly transfer: GitTransfer;
  /** Space keys (0073, step 2): made before sealing, passed among readers' devices (spaceKeyring.ts). */
  readonly spaceKeys: SpaceKeyring;
  /** Sealed pack logs between readers (0073, step 3a): sealedPacks.ts. */
  readonly sealedPacks: SealedPacks;
  /** The devices' chains of signed sealed commits, of each space that is sealed (0868): sealedRefs.ts. */
  readonly sealedRefs: SealedRefs;
  /** How far a copy waiting for its history has come (0927): what its fetches bring, counted while it waits. */
  private readonly copied = new CopyProgress();
  private readonly unsetVersionSource: () => void;
  /** Past versions kept as the device's setting says (0756). */
  private readonly pastVersions: PastVersionsKeeping;
  /** The device's setting followed (followSetting), and the function that stops following it (close). */
  private followed: PastVersionsSetting | null = null;
  private unfollow: (() => void) | null = null;
  /** The setting of a node given none (a test's, the command line's): kept, as unset, and changed by no one. */
  private ownSetting: PastVersionsSetting | null = null;
  /** Whether this device let past versions go (0771), as its list says; told as that changes (`hearLetGo`). */
  private letGoAny = false;
  private unsetLetGoSaid: (() => void) | null = null;
  /** The work this device's host offers (0368, sayOffers), to which `keep` is added where it keeps the full history. */
  private workOffers: Offer[] = [];
  /** Whether the link this device joined by has opened the workspace's own history here (0757), or holds no key to it. */
  private historyLinkDone = false;
  /** The spaces sealed when this device's access was last read, and who reads each (policyRead), joined; null before it was. */
  private sealedNow: string | null = null;
  /**
   * Links not let in yet when this device's branches moved (broadcastRefs): their hello may have gone before the move,
   * saying where the branches were, and nothing said it since. Told as each is let in (refsMissed).
   */
  private readonly refsUnsaid = new WeakSet<PeerLink>();

  /** How far a copy waiting for its history has come (0927); null where nothing it fetches has been counted. */
  copyCount(): CopyCount | null {
    return this.ctx.options().awaitingHistory?.() ? this.copied.count() : null;
  }

  constructor(private readonly ctx: HistoryContext) {
    const o = () => ctx.options();
    const access = ctx.access;
    // Counted only while a copy waits for its history (0846); once it has come, nothing more is, and what was is let go.
    const counting = () => {
      if (o().awaitingHistory?.()) return this.copied;
      this.copied.clear();
      return null;
    };
    // What git serving and fetching reach of this node, read as it is when they ask (becomeMember replaces options).
    this.transfer = new GitTransfer({
      git: () => o().git,
      // Not from a sealed workspace's server, which offers none of its history in the clear: what it held from before
      // the workspace was sealed is set aside (0832), not the copy's history coming.
      progress: (device) => (access.withholdsBranches(device) ? null : counting()),
      dir: () => o().dir,
      log: (m) => ctx.log(m),
      closing: () => ctx.closing(),
      links: () => ctx.links(),
      myKey: () => ctx.myKey(),
      // Nor to any device while this one reads itself as out and listens: none fetches of it until it is in again.
      isOut: (device) => ctx.isOut(device) || ctx.listeningOut(),
      can: (device, cap) => ctx.can(device, cap),
      hintsFrom: (device) => access.hintsFrom(device),
      hiddenRefs: (device) => access.hiddenRefs(device),
      webOrigin: () => o().webOrigin ?? null,
      linkTo: async (remote) => {
        const member = (await ctx.identity.remotes()).find((m) => m.name === remote);
        return member ? ctx.links().get(member.key) : undefined;
      },
      spacesSealedOnly: () => !!o().spacesSealedOnly,
      sealed: () => this.sealedPacks,
      versionHere: (oid) => this.sealedRefs.versionHere(oid),
      heldChains: async () => {
        const everyone = access.policy?.sealed ? access.policy.everyone : null;
        return everyone ? this.sealedRefs.chainsOf(everyone) : {};
      },
      // The sealed repository served, where anything is sealed (0868, step 3), to each device the chains it holds.
      sealedRefs: () => this.chains(),
      holdsChainsOf: (device, space) => this.holdsChainsOf(device, space),
      fullHistory: () => this.fullHistory(),
      // A server is a whole copy where it reads (the policy's `wholeCopy`); a person's device may be, by its mode, which
      // it alone knows: asked, it answers or refuses.
      mayBeWholeCopy: (device) => ctx.can(device, 'wholeCopy') || !access.isServerDevice(device),
      branchesWithheld: () => !!o().branchesSealedOnly || access.withholdsBranches(ctx.myKey()),
      readsNoSpace: () => ctx.readsNoSpace(),
      letGoOfSpaces: () => ctx.events().carrying?.(),
      letGoOfSealedSpaces: () => {
        if (access.policy?.someSealed && access.isServerDevice(ctx.myKey())) ctx.events().carryingSome?.();
      },
    }, o().maxFetchBytes);
    // Past versions this device let go of fetched from the whole copies it is linked to (0756).
    this.unsetVersionSource = setVersionSource(o().dir, () => this.transfer.versionSource());
    const serial = o().serial;
    this.pastVersions = new PastVersionsKeeping({
      repo: () => o().git, copies: () => this.transfer.versionSource(), log: (s) => ctx.log(`peers: ${s}`),
      setting: () => this.setting(), facts: () => o().pastVersionsFacts, ...(serial ? { turn: serial } : {}),
    });
    ctx.sayOffers(this.offersNow());
    this.followSetting();
    void this.hearLetGo();
    this.spaceKeys = new SpaceKeyring({
      stateDir: () => o().stateDir,
      workspace: () => originHere(ctx.ws()),
      identity: ctx.identity,
      personOfDevice: (device) => access.personOfDevice(device),
      // None while this device reads itself as out and listens, as the pack logs: no lockbox of its own made or passed
      // on until it is in again (sayKeys says them then).
      links: () => (ctx.listeningOut() ? [] : [...ctx.links().values()]),
      listeningOut: () => ctx.listeningOut(),
      signingKeyNow: () => ctx.signingKeyNow(),
      box: () => boxKeys(o().keys.file),
      xwing: () => xwingKeys(o().keys.file),
      personKeys: () => personKeysHere(o().keys.file),
      // Carriers keep epochs and lockboxes sealed against a quantum computer (0755), as they keep packs (step 4, 6): every
      // device of a sealed workspace, whatever it keeps of past versions (0829).
      // Anything sealed: in a workspace not sealed, its spaces sealed on their own (0938), whose keys its servers carry.
      sealed: () => !!access.policy?.someSealed,
      sealedSpace: (space) => !!access.policy?.spaceSealed(space),
      carries: () => !!access.policy?.sealed || (!!access.policy?.someSealed && access.isServerDevice(ctx.myKey())),
      changed: () => this.keysChanged(),
      log: (m) => ctx.log(m),
    });
    this.sealedRefs = new SealedRefs({
      stateDir: () => o().stateDir,
      progress: counting,
      workspace: () => originHere(ctx.ws()),
      git: () => o().git,
      epoch: (space) => this.spaceKeys.prepare(space),
      signingKeyNow: () => ctx.signingKeyNow(),
      myKey: () => ctx.myKey(),
      log: (m) => ctx.log(m),
      signingKeyOf: (device) => ctx.identity.signingKeyOf(device),
      // Whose a device is, and whether they read the space now (the everyone-space: everyone in the workspace, 0757).
      // And only of a space this device holds the chains of (holdsChainsOf).
      reads: (device, space) => {
        const person = access.personOfDevice(device);
        return !!person && this.holdsChainsOf(ctx.myKey(), space) && access.readsSpace(person, space);
      },
      // A device out since, whose key was once a person's who reads the space still (revoked, or left behind in a
      // recovery: 0868, *A key cut since*; as the pack logs' signerReads, 0830): asked only by a reader of the space,
      // never by a server or another carrier, which take nothing new signed by a cut key. A server's key was never a
      // person's (who.ts), so a server's chain is never taken by this.
      readOnce: async (device, space) => {
        const me = access.personOfDevice(ctx.myKey());
        if (access.isServerDevice(ctx.myKey()) || !me || !access.policy?.spaceSealed(space) || !access.policy.mayRead(me, space)) return false;
        const key = await ctx.identity.signingKeyOf(device);
        const person = key ? (await ctx.identity.sealing()).onceOfKey.get(key) : undefined;
        return !!person && !!access.policy?.mayRead(person, space);
      },
      // Asked of the policy, not of whom this device serves (readsSpace): a reader withheld for a while keeps their chain.
      keeps: async (device, space) => {
        const policy = access.policy;
        if (!policy?.founded || ctx.listeningOut() || !policy.sealedSpaces().includes(space) || !policy.spaceSealed(space)) return null;
        // In a workspace not sealed, a person's device holds only the chains of the spaces its person reads (holdsChainsOf).
        if (!policy.sealed && !access.isServerDevice(ctx.myKey())) {
          const me = access.personOfDevice(ctx.myKey());
          if (!me) return null;
          if (!policy.mayRead(me, space)) return false;
        }
        const person = access.personOfDevice(device);
        if (person) return policy.mayRead(person, space);
        const key = await ctx.identity.signingKeyOf(device);
        if (!key) return null;
        const once = (await ctx.identity.sealing()).onceOfKey.get(key);
        return !!once && policy.mayRead(once, space);
      },
      inRoomTurn: (fetch) => this.transfer.inRoomTurn(fetch),
      // What a chain begun here, or made whole, needs of the past versions this device let go of (step 7).
      wholeCopies: () => this.transfer.versionSource(),
      again: () => this.spacesMoved(),
      moved: () => {
        void this.sealedMoved().catch((e: Error) => ctx.logUnlessClosing(e));
        // A chain moved, or came: it may hold what a pack log here does (step 7, part 5).
        this.sealedPacks.look();
        // A chain held here grew, as a carried log does (0832): a server keeping plain history asks again whether the
        // sealed packs it carries hold it now (the trial, 2026-12-18).
        ctx.events().carriedGrew?.();
      },
      // Read here (step 4): the chains of the spaces this device's person reads, opened by the spaces' keys, taken in as
      // a pack log's packs are.
      readsHere: (space) => {
        const person = access.personOfDevice(ctx.myKey());
        return !!person && !!access.policy?.mayRead(person, space);
      },
      open: (space, epoch) => this.spaceKeys.open(space, epoch),
      takeIn: (by, space, envelope, data, how) => this.sealedPacks.takeIn(by, space, envelope, data, how),
      // Sealed work taken in (0849), as a carried log's: said to the members and in the server's status.
      taken: () => {
        this.transfer.carriedTaken();
        ctx.events().carriedTaken?.();
      },
      askAll: () => this.sealedAsked(),
    });
    this.sealedPacks = new SealedPacks({
      stateDir: () => o().stateDir,
      workspace: () => originHere(ctx.ws()),
      git: () => o().git,
      identity: ctx.identity,
      keyring: this.spaceKeys,
      personOfDevice: (device) => access.personOfDevice(device),
      // None while this device reads itself as out and listens: nothing of its own, sealed or not, until it is in again.
      links: () => (ctx.listeningOut() ? [] : [...ctx.links().values()].filter((l) => l.accepted && !l.closed)),
      listeningOut: () => ctx.listeningOut(),
      signingKeyNow: () => ctx.signingKeyNow(),
      closing: () => ctx.closing(),
      log: (m) => ctx.log(m),
      taken: (by, space) => ctx.events().sealed?.(by, space),
      // A server of a sealed workspace carries its readers' logs (0073, step 4); of one not sealed, those of the spaces
      // sealed on their own (0938), reading the rest.
      carrier: () => !!access.policy?.someSealed && access.isServerDevice(ctx.myKey()),
      isCarrier: (device) => !!access.policy?.someSealed && access.isServerDevice(device),
      sealed: () => !!access.policy?.sealed,
      // And any person's device, of the spaces its person does not read (step 6), whole, whatever it keeps of its own
      // past versions (0829): what it carries it cannot open, so none of it is ever let go of as a past version.
      carriesForOthers: () => !!access.policy?.sealed && !access.isServerDevice(ctx.myKey()),
      signingKeyOf: (device) => ctx.identity.signingKeyOf(device),
      myKey: () => ctx.myKey(),
      // Its chains in place of its logs (0868, step 7): whatever this device's access says as yet, which may be read
      // after the policy it asks (policyRead), so that no log is ever begun in that moment.
      refs: () => (o().packLogs ? null : this.sealedRefs),
      // Versions a snapshot left out listed (0769): fetched back now by a device of full history, as its round does.
      versionsListed: () => void this.pastVersions.round(),
      // A file a sealed pack's snapshots hold, missing here, fetched from a whole copy before the pack is refused (0804).
      wholeCopies: () => this.transfer.versionSource(),
      carriedGrew: () => ctx.events().carriedGrew?.(),
      // Sealed work taken in (0849): said as a fetch's is, to the members and in the server's status.
      carriedTaken: () => {
        this.transfer.carriedTaken();
        ctx.events().carriedTaken?.();
      },
    });
  }

  /** What this device's host offers changed (0368): said again with what it offers of the history (offersNow). */
  sayOffers(offers: Offer[]): void {
    this.workOffers = offers;
    this.ctx.sayOffers(this.offersNow());
  }

  /**
   * What this device offers: the work its host does for others, keeping the whole history where it does (0756), and
   * that it let past versions go where it did (0771).
   */
  private offersNow(): Offer[] {
    return [...this.workOffers, ...(this.fullHistory() ? [{ work: 'keep' } as const] : []), ...(this.letGoAny ? [{ work: 'letGo' } as const] : [])];
  }

  /**
   * The whole copies of the workspace this device knows of (0756, *Whole copies* 9), for its owner's Health: this one
   * where it keeps the full history; its servers that read it, by their kind (never one of a sealed workspace, which
   * holds it unopened and gives no version back: 0868, step 7); and each other device in it that last said it does
   * (`keep`), with when. `devices`: how many devices the workspace has, this one too.
   */
  async wholeCopies(): Promise<{ devices: number; relying: number; known: { name: string; here: boolean; server: boolean; said: number | null }[] }> {
    const members = (await this.ctx.identity.members()).filter((m) => !this.ctx.isOut(m.key));
    const known: { name: string; here: boolean; server: boolean; said: number | null }[] = [];
    const mine = this.ctx.myKey();
    const here = this.ctx.access.isServerDevice(mine);
    if (here ? this.ctx.can(mine, 'wholeCopy') : this.fullHistory()) known.push({ name: this.ctx.name(), here: true, server: here, said: null });
    let relying = this.letGoAny ? 1 : 0;
    const names = await this.memberNames();
    for (const m of members) {
      const server = this.ctx.access.isServerDevice(m.key);
      const heard = this.ctx.offersOf(m.key);
      const keeps = !!heard?.offers.some((o) => o.work === 'keep');
      if (server ? this.ctx.can(m.key, 'wholeCopy') : keeps) known.push({ name: names.get(m.key)!, here: false, server, said: keeps ? heard!.at : null });
      if (heard?.offers.some((o) => o.work === 'letGo')) relying++;
    }
    return { devices: members.length + 1, relying, known };
  }

  /** Each other member's name by its key, as it names itself (1085), else the short one git knows it by ("iphone-3"). */
  private async memberNames(): Promise<Map<string, string>> {
    const said = await this.ctx.identity.deviceNames();
    return new Map((await this.ctx.identity.members()).map((m) => [m.key, said.get(m.key) ?? m.name]));
  }

  /**
   * The whole sealed packs refused here as not holding the whole history (0868, step 6), for Health: whose chain, by
   * the member's name (this device's own: not written), when, why. None where nothing is sealed.
   */
  async sealedRefused(): Promise<{ name: string; here: boolean; why: string; at: number }[]> {
    if (!this.chains()) return [];
    const refused = await this.sealedRefs.refused();
    if (!refused.length) return [];
    const names = await this.memberNames();
    return refused.map((r) => {
      const here = r.device === this.ctx.myKey();
      return { name: here ? this.ctx.name() : (names.get(r.device) ?? `${r.device.slice(0, 8)}…`), here, why: r.why, at: r.at };
    });
  }

  /** The damaged sealed copies no device has mended for a while, for Health (0868): whose, by the member's name, each once, since when. */
  async sealedDamaged(): Promise<{ name: string; at: number }[]> {
    const damaged = await this.chains()?.unmended() ?? [];
    if (!damaged.length) return [];
    const names = await this.memberNames();
    const out = new Map<string, number>();
    for (const { device, at } of damaged) {
      const name = device === this.ctx.myKey() ? this.ctx.name() : (names.get(device) ?? `${device.slice(0, 8)}…`);
      out.set(name, Math.min(at, out.get(name) ?? Infinity));
    }
    return [...out].map(([name, at]) => ({ name, at }));
  }

  /** The pack logs kept still, for Health (0868, step 7): whose, by the member's name, each once, and why (SealedPacks.logsKept). */
  async logsKept(): Promise<{ name: string; why: string }[]> {
    const kept = await this.sealedPacks.logsKept();
    if (!kept.length) return [];
    const names = await this.memberNames();
    const out = new Map<string, string>();
    for (const { by, why } of kept) {
      const device = (await this.ctx.identity.devicesSigningWith(by))[0];
      const name = device === this.ctx.myKey() ? this.ctx.name() : ((device && names.get(device)) ?? `${by.slice(0, 8)}…`);
      if (!out.has(name)) out.set(name, why);
    }
    return [...out].map(([name, why]) => ({ name, why }));
  }

  /**
   * The workspace's own history opened by the key in the link this device joined by (0757): its lockbox, which carriers
   * keep, opened with it and sealed for this device, so that a newcomer reads it whoever is online. Tried as space keys
   * come and as the members change, until it opens. Not while it joins (1135): the link is kept as the join ends, and
   * looked for before that it was taken for none, for as long as Kuraa ran.
   */
  async historyFromLink(): Promise<void> {
    const access = this.ctx.access;
    if (this.historyLinkDone || this.ctx.closing() || this.ctx.options().joining || !access.policy?.sealed) return;
    const code = await this.ctx.identity.joinedLink().catch(() => null);
    let seed: string | undefined;
    try {
      seed = code ? decodeLink(code).historyKey : undefined;
    } catch {
      seed = undefined;
    }
    if (!seed) {
      this.historyLinkDone = true;
      return;
    }
    const secretKey = Buffer.from(seed, 'hex');
    const opened = await this.spaceKeys.fromLink(access.policy.everyone, { publicKey: xwingPublicOf(secretKey), secretKey }).catch((e: Error) => {
      this.ctx.log(`peers: the key in the link this device joined by not used: ${e.message}`);
      return false;
    });
    if (!opened) return;
    this.historyLinkDone = true;
    this.ctx.log('peers: the workspace’s history opened by the key in the link this device joined by');
    this.sealedPacks.retry();
    this.sealedRead();
  }

  /** Whether it let past versions go (0771), said again to the others whenever that changes. */
  private async hearLetGo(): Promise<void> {
    try {
      const list = letGoListFor(await this.ctx.options().git.gitDir());
      if (this.ctx.closing()) return;
      const said = (holds: boolean) => {
        if (holds === this.letGoAny) return;
        this.letGoAny = holds;
        this.ctx.sayOffers(this.offersNow());
      };
      this.unsetLetGoSaid = list.onHolds(said);
      said(await list.holds());
    } catch (e) {
      this.ctx.logUnlessClosing(e as Error);
    }
  }

  /** Whether this device keeps the full history (0756): its option, else the device's setting. Not whether it carries (0829). */
  fullHistory(): boolean {
    return !(this.ctx.options().currentContent ?? this.setting().fetched);
  }

  /** The device's setting for past versions (0756): the node's, as its options now say (its hub's), else kept. */
  private setting(): PastVersionsSetting {
    return this.ctx.options().pastVersions ?? (this.ownSetting ??= new PastVersionsSetting());
  }

  /**
   * The device's setting followed (0756): as it changes, what this device offers said again (`keep`) and its keeping
   * told. Again where the node's options gave it another (a joining node going on as the workspace's: becomeMember),
   * and where that one says otherwise, as though it had changed.
   */
  followSetting(): void {
    const setting = this.setting();
    if (setting === this.followed) return;
    const again = this.followed !== null && this.followed.fetched !== setting.fetched;
    this.unfollow?.();
    this.followed = setting;
    this.unfollow = setting.onChange(() => {
      this.ctx.sayOffers(this.offersNow());
      this.pastVersions.settingChanged();
    });
    if (again) {
      this.ctx.sayOffers(this.offersNow());
      this.pastVersions.settingChanged();
    }
  }

  /** A round of keeping past versions now (0769: the versions opened lately let go of at once), done when it is. */
  pastVersionsRound(): Promise<void> {
    return this.pastVersions.round();
  }

  /**
   * Who reads a space may have changed (gossip.ts, readersChanged): what this device holds of each said again to those
   * who read it now, and what it let go of in a space its person reads no more fetched back while it can be (0756).
   */
  readersChanged(): void {
    this.spaceKeys.sayAll();
    void this.spaceKeys.sealToNamed().catch((e: Error) => this.ctx.logUnlessClosing(e));
    this.sealedPacks.sayAll();
    // A reader new to a space given its lockbox now, to start at the log's latest snapshot (0073, step 3c).
    this.spacesMoved();
    this.sealedRead();
    // What this device let go of in a space its person reads no more, fetched back while it can be (0756).
    const access = this.ctx.access;
    if (access.policy) {
      const hidden = access.hiddenRefs(this.ctx.myKey());
      void this.pastVersions.unread((space) => !isHidden(`${SPACES}${space}/heads/main`, hidden)).catch((e: Error) => this.ctx.logUnlessClosing(e));
    }
  }

  /**
   * Since when a space's key has been awaited here (0777): to read others' sealed work, in a pack log or a chain, or to
   * seal this device's own, which goes to no one meanwhile (0868, step 7). The earliest; null where none is.
   */
  async keyAwaitedSince(): Promise<number | null> {
    const since = [await this.sealedPacks.keyAwaitedSince(), this.sealedRefs.keyAwaitedSince(), await this.spaceKeys.keyAwaitedSince()].filter((x) => x !== null);
    return since.length ? Math.min(...since) : null;
  }

  /** A key came that may open what waited for one (a space's, or the person's own, 1041): the sealed packs and history tried again. */
  keysChanged(): void {
    this.sealedPacks.retry();
    this.sealedRead();
    void this.historyFromLink();
  }

  /** The members changed (node.ts, membersChanged): the history the link opens tried, and the spaces' keys and logs said again. */
  membersChanged(): void {
    void this.historyFromLink();
    // Who reads a space may have changed: what this device holds of each said again to those who read it now.
    this.spaceKeys.sayAll();
    // A device's X-Wing key named since: the epochs sealed to its box key sealed to it too, for carriers to keep (0777).
    void this.spaceKeys.sealToNamed().catch((e: Error) => this.ctx.logUnlessClosing(e));
    this.sealedPacks.sayAll();
    this.spacesMoved();
    this.sealedRead();
  }

  /** The chains, where anything of the workspace is sealed (0868, step 7); null where nothing is, or a test keeps the pack logs. */
  private chains(): SealedRefs | null {
    return this.ctx.access.policy?.someSealed && !this.ctx.options().packLogs ? this.sealedRefs : null;
  }

  /**
   * Whether a device (this one too) holds a space's chains (0868, step 7), so is said them and served them: in a sealed
   * workspace every device, read or not (0073, step 6). In one not sealed, of a space sealed on its own (0938): its
   * servers, which carry it, and the devices of those who read it; no other's.
   */
  private holdsChainsOf(device: string, space: string): boolean {
    const access = this.ctx.access;
    if (!access.policy?.spaceSealed(space)) return false;
    return access.policy.sealed || access.isServerDevice(device) || access.readsSpace(access.personOfDevice(device), space);
  }

  /** The spaces' branches looked at: each of this device's chains begun, or brought to where they are (SealedPacks). */
  private spacesMoved(): void {
    void this.sealedPacks.spacesMoved({ readersChanged: true }).catch((e: Error) => this.ctx.logUnlessClosing(e));
  }

  /**
   * The policy read again into this device's access (node.ts, refresh). Where more is sealed now than when last read
   * (Seal…, or a space sealed on its own: 0914, 0938; said here or taken here): this device's chains begun, the
   * others' read, and each device's sealed refs said before fetched. Not left to readersChanged and membersChanged,
   * which run before the access is read again, so see the policy from before: a device then began no chain of its own,
   * and took none it heard of, until its branches next moved (the flaky switch test, 2026-12-20). So too where who reads
   * a space changed: chains refused until then may be taken, and those of who reads it no more are marked to be let go
   * of (step 7, part 4), as they are at its first reading, for what changed while this device was closed. Not while it
   * joins, as its chains are not begun then either (started): the host that opens the copy takes them, and says how far
   * they have come (0927).
   */
  policyRead(): void {
    const policy = this.ctx.access.policy;
    const now = policy ? policy.sealedSpaces().filter((s) => policy.spaceSealed(s)).sort().map((s) => `${s}:${[...policy.readers(s)].sort().join(',')}`).join(' ') : '';
    const was = this.sealedNow;
    this.sealedNow = now;
    if (now === was || !this.chains() || this.ctx.closing() || this.ctx.options().joining) return;
    void this.chains()?.letGoOfUnread().catch((e: Error) => this.ctx.logUnlessClosing(e));
    if (was === null) return;
    this.spacesMoved();
    this.sealedRead();
    // Said now: a chain written before this device's access was read was said to no one.
    void this.sealedMoved().catch((e: Error) => this.ctx.logUnlessClosing(e));
    this.sealedAsked();
  }

  /**
   * Syncing started: this device's chains looked at once, each begun where there is none, or brought to where its
   * branches are (0868, step 7). A device stopped before it sealed its last change, or that could not for want of a
   * key, would otherwise seal it only at its next. Nothing is written where nothing moved.
   */
  started(): void {
    if (!this.chains() || this.ctx.listeningOut() || this.ctx.closing()) return;
    this.spacesMoved();
    this.sealedPacks.look();
  }

  /** The chains of the spaces this device reads, read from where they were left (0868, step 4). */
  private sealedRead(): void {
    void this.chains()?.read().catch((e: Error) => this.ctx.logUnlessClosing(e));
  }

  /**
   * Say a device's space keys and pack logs (0073): none while this device reads itself as out and listens; said once
   * it is in again (nodeMembership.ts, backIn).
   */
  sayKeys(link: PeerLink): void {
    if (this.ctx.listeningOut()) return;
    void this.spaceKeys.say(link).catch((e: Error) => this.ctx.logUnlessClosing(e));
    void this.sealedPacks.say(link).catch((e: Error) => this.ctx.logUnlessClosing(e));
    // A chain not written for want of past versions let go of here: this device may have them.
    if (this.sealedRefs.lacks) this.spacesMoved();
  }

  /** Let a paired device fetch (transfer.ts, serveGit). */
  serveGit(link: PeerLink, service: string, protocol: string, stream: Duplex): void {
    this.transfer.serveGit(link, service, protocol, stream);
  }

  /**
   * Tell every connected device where this one's branches and device data are, and the spaces each may read (0066).
   * `refsSeq`: the number taken before `heads` and `data` were read (refsSeqNow, 1000 A6).
   */
  async broadcastRefs(heads: Record<string, string>, data: Record<string, string>, refsSeq: number): Promise<void> {
    // The spaces read once, and each device told those its person may read (0071: not once for each device).
    const listed = await this.ctx.options().git.refs(SPACES);
    const said = await this.allSealed();
    // Each space's moves sealed in this device's pack log of it, where its person reads it (0073, step 3a).
    void this.sealedPacks.spacesMoved().catch((e: Error) => this.ctx.logUnlessClosing(e));
    for (const link of this.ctx.links().values()) {
      if (this.ctx.isOut(link.key)) continue;
      // This device reads itself as out and listens: told once it is in again (nodeMembership.ts, backIn).
      if (this.ctx.listeningOut()) {
        this.refsUnsaid.add(link);
        continue;
      }
      // No branches nor shelves to a server of a sealed workspace, which carries them sealed (0757).
      const withheld = this.ctx.access.withholdsBranches(link.key);
      const sealed = this.sealedFor(link.key, said);
      if (link.accepted) link.send({ type: 'refs', heads: withheld ? this.heldSealed.get(link) ?? {} : heads, data: withheld ? {} : data, spaces: await this.ctx.access.spaceHeads(link.key, listed), ...(sealed ? { sealed } : {}), refsSeq });
      else if (!link.closed) this.refsUnsaid.add(link);
    }
    // Phones away that lack them, woken (0400): not one connected now (told just now), nor one out of the workspace.
    const here = new Set([...this.ctx.links().values()].filter((l) => l.accepted && !l.closed).map((l) => l.key));
    for (const k of this.ctx.removed()) here.add(k);
    this.ctx.wakePhones(heads, here);
  }

  /** This device in again after listening as out (nodeMembership.ts, backIn): a device told where its branches are now. */
  refsAgain(link: PeerLink): void {
    this.refsUnsaid.add(link);
    void this.refsMissed(link).catch((e: Error) => this.ctx.logUnlessClosing(e));
  }

  /**
   * A device let in on a link this device's branches moved while it was not (refsUnsaid): told where they are now. Its
   * hello there said where they were before, and the device, thinking itself up to date, would fetch nothing until
   * they moved again (your workspaces, 0376: an entry written once, never read on your other computer).
   */
  async refsMissed(link: PeerLink): Promise<void> {
    if (!this.refsUnsaid.delete(link)) return;
    await link.said;
    const refsSeq = refsSeqNow();
    const [heads, data] = await Promise.all([this.ctx.heads(), this.ctx.dataRefs()]);
    if (link.closed || this.ctx.isOut(link.key)) return;
    const withheld = this.ctx.access.withholdsBranches(link.key);
    const sealed = await this.sealedSaid(link.key);
    link.send({ type: 'refs', heads: withheld ? this.heldSealed.get(link) ?? {} : heads, data: withheld ? {} : data, spaces: await this.ctx.access.spaceHeads(link.key), ...(sealed ? { sealed } : {}), refsSeq });
  }

  /**
   * What a server of a sealed workspace was last told of its own plain heads that this device's sealed work holds
   * (peers.ts, vouchSealed): said in each refs to it in place of the branches it is withheld (0757), so that none says
   * them away.
   */
  private readonly heldSealed = new WeakMap<PeerLink, Record<string, string>>();

  /** Tell a server of a sealed workspace which of its plain heads this device's sealed work holds, where that changed. */
  async sayHeldSealed(link: PeerLink, heads: Record<string, string>): Promise<void> {
    const was = this.heldSealed.get(link);
    // Nothing said yet and nothing to say; or the same again.
    if ((!was && !Object.keys(heads).length) || JSON.stringify(was) === JSON.stringify(heads)) return;
    this.heldSealed.set(link, heads);
    if (!link.accepted || link.closed || !this.ctx.access.withholdsBranches(link.key)) return;
    const refsSeq = refsSeqNow();
    const sealed = await this.sealedSaid(link.key);
    link.send({ type: 'refs', heads, data: {}, spaces: await this.ctx.access.spaceHeads(link.key), ...(sealed ? { sealed } : {}), refsSeq });
  }

  /** The sealed refs a device is said (0868): `<space>/<device key>` → commit, of the spaces whose chains it holds; null where nothing is sealed. */
  async sealedSaid(device: string): Promise<Record<string, string> | null> {
    return this.sealedFor(device, await this.allSealed());
  }

  private async allSealed(): Promise<Record<string, string> | null> {
    return (await this.chains()?.offered().catch(() => null)) ?? null;
  }

  private sealedFor(device: string, all: Record<string, string> | null): Record<string, string> | null {
    return all && Object.fromEntries(Object.entries(all).filter(([name]) => this.holdsChainsOf(device, name.slice(0, name.indexOf('/')))));
  }

  /**
   * Its sealed refs moved here (0868: a chain of its written, or another's taken): every device let in told where all
   * its refs are now, as a device let in late is (refsMissed).
   */
  async sealedMoved(): Promise<void> {
    for (const link of this.ctx.links().values()) {
      if (!link.accepted || link.closed || this.ctx.isOut(link.key) || this.ctx.listeningOut()) continue;
      this.refsUnsaid.add(link);
      await this.refsMissed(link).catch((e: Error) => this.ctx.logUnlessClosing(e));
    }
  }

  /**
   * This device stopping (1132): what it did last given to a server connected now, before its links close. A server is
   * there when the others are not, so what it lacks waits until this device is on again. Each is told where all is here,
   * and the first to say it holds that ends the wait; none connected, there is none. At most `ms`. `anyone`: as this
   * device goes out of the workspace (1140), given to any device connected, as it gives nothing after.
   */
  async handOver(ms: number, anyone = false): Promise<void> {
    const until = Date.now() + ms;
    const takers = () => [...this.ctx.links().values()].filter((l) => l.accepted && !l.closed && !this.ctx.isOut(l.key) && (anyone || this.ctx.access.isServerDevice(l.key)));
    if (this.ctx.listeningOut() || !takers().length) return;
    // Its last commits on its chains (0868), where any of it is sealed.
    await this.sealedPacks.spacesMoved();
    const refsSeq = refsSeqNow();
    const [heads, data, sealed] = await Promise.all([this.ctx.heads(), this.ctx.dataRefs(), this.allSealed()]);
    const own = `/${this.ctx.myKey()}`;
    const mine = (refs: Record<string, string>) => Object.entries(refs).filter(([name]) => name.endsWith(own));
    // Its branches as they were: one moved since has taken this device's in, whether or not it merged them.
    const before = new Map(takers().map((l) => [l, l.heads] as const));
    await this.broadcastRefs(heads, data, refsSeq);
    const holds = async (l: PeerLink): Promise<boolean> => {
      if (mine(this.sealedFor(l.key, sealed) ?? {}).some(([name, oid]) => l.sealed?.[name] !== oid)) return false;
      if (!this.ctx.access.withholdsBranches(l.key)) {
        const was = before.get(l);
        if (Object.entries(heads).some(([name, oid]) => l.heads?.[name] !== oid && (!was || l.heads?.[name] === was[name]))) return false;
        if (mine(data).some(([name, oid]) => l.data?.[name] !== oid)) return false;
      }
      return this.spaceKeys.heldBy(l);
    };
    while (Date.now() < until) {
      const on = takers();
      if (!on.length) return;
      for (const l of on) if (await holds(l)) return;
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  /** Another device's sealed refs heard (0868): fetched where they are not as they are here, then each taken as checked. */
  sealedHeard(link: PeerLink): void {
    if (!link.sealed) return;
    void this.chains()?.heard(link).catch((e: Error) => this.ctx.logUnlessClosing(e));
  }

  /** Every device let in heard again, as it last said its sealed refs: asked for what is not here. */
  private sealedAsked(): void {
    for (const link of this.ctx.links().values()) if (link.accepted && !link.closed && !this.ctx.isOut(link.key)) this.sealedHeard(link);
  }

  /** The sealed copies kept here looked over for damage (0868): each object looked for, and in `full`, read (SealedRefs.check). */
  async checkSealed(o: { full: boolean }): Promise<void> {
    await this.chains()?.check(o);
  }

  /** The sealed repository's objects read on from `after` (1081: SealedRefs.readOn); null where there is none. */
  async readSealedOn(after: string, maxBytes: number): Promise<ReadOn | null> {
    return (await this.chains()?.readOn(after, maxBytes)) ?? null;
  }

  /** The node closing: past versions no longer kept nor fetched by it, nor what it offers of them followed. */
  stop(): void {
    this.unsetVersionSource();
    this.pastVersions.close();
    this.unfollow?.();
    this.unfollow = null;
    this.unsetLetGoSaid?.();
    this.unsetLetGoSaid = null;
  }
}
