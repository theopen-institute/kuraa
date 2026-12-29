// A workspace's syncing with its other devices, as long as it lasts (1000 S4: out of host.ts): its peer layer (peers/)
// started, with this host's live editing across devices and its components' data on them, and what replaces it while
// the host runs: the copy claimed as a workspace of its own, gone on elsewhere, let in anew, or started again.
import { HttpError } from './base/errors.js';
import { isThereFollowing } from './base/files.js';
import { inState, stateDirIn } from './base/stateFolder.js';
import type { Carried } from './carries/index.js';
import { DeviceData, type DeviceShelves } from './deviceData.js';
import type { HostPorts } from './host-ports.js';
import { deviceFor, loadGoingOn, loadInvite, loadJoin, loadPeers, loadRooms, madeWhole, type ForkKnown, type Founding, type GoingOnAt, type PeerOptions, type Peers, type RoomsAcross, type RoomsHost, type SyncHost, type WorkGiven } from './peers/index.js';

/** How long a copy leaving for a claim waits for the devices of the workspace it leaves, connected until then, to be found again. */
const FOUND_AGAIN_MS = 15_000;

/** What the host gives of its own beside its ports. */
export interface SyncingPort {
  /** What live editing across devices is given of the host. */
  roomsHost(): RoomsHost;
  /** The components' shelves, joined to the device data while syncing runs. */
  shelves(): DeviceShelves;
  /** The work done for the other devices and asked of them (0368: device-work.ts). */
  work(): WorkGiven;
  /** This copy gone on in a fork (1069: PersonScope.movedTo). */
  movedTo(from: string, to: string, device: string): Promise<void>;
}

export class Syncing {
  /** The workspace's other devices, when this host is one of them (see peers/). */
  peers: Peers | null = null;
  /** What its carries came to as syncing last started (0754, 1000 R8): each that was needed, carried or not. */
  carried: Promise<Carried[]> = Promise.resolve([]);
  /** Live editing across those devices (peers/rooms.ts, 0077): made for its peers, there while they are (0601). */
  peerRooms: RoomsAcross | null = null;

  constructor(
    private readonly host: SyncHost & Pick<HostPorts, 'options' | 'changes' | 'peers'>,
    private readonly port: SyncingPort,
  ) {}

  /** What syncing was started with: to start it again (fork). */
  private peerOptions: PeerOptions = {};

  /** Syncing being started, for a second ask meanwhile to wait for (0588: a workspace made now is turned on twice at once). */
  private starting: Promise<Peers> | null = null;

  async start(options: PeerOptions): Promise<Peers> {
    if (this.peers) return this.peers;
    if (this.starting) return this.starting;
    this.starting = (async () => {
      // Loaded only when on: it brings Hyperswarm and its native parts. Live editing across devices, and the data each
      // device keeps for components, are this host's, given to the peer layer, which brings neither itself (0601 §5
      // steps 2 and 5): its components' shelves joined to the device data while syncing runs.
      const [{ Peers }, { Rooms }] = await Promise.all([loadPeers(), loadRooms()]);
      // Let in by a claim and stopped before it went on in it (1065): finished now, before anything here is read.
      const at = await this.goingOnAt();
      if (!this.leavingForClaim && isThereFollowing(inState(at.stateDir, 'going-on'))) await (await loadGoingOn()).finishGoingOn(at, (m) => this.host.log(m), async (...a) => this.port.movedTo(...a));
      let rooms: RoomsAcross | null = null;
      const peers = new Peers(this.host, options, stateDirIn(await this.host.git.gitDir()), {
        rooms: (node) => (rooms = new Rooms(this.port.roomsHost(), node)),
        data: (channel) => {
          const data = new DeviceData({ git: this.host.git, ...channel }, () => this.port.shelves().detach());
          this.port.shelves().attach(data);
          return data;
        },
        work: this.port.work(),
      });
      // Its devices and people as they change, said on the change feed (0622).
      peers.onStatus = () => this.host.changes?.told('peers');
      // Its live editing the host's before the node starts (1000 A12): a device let in as it starts is told the rooms
      // open then (Rooms.connected), and one opened meanwhile was told to none, its session apart from theirs.
      this.peerRooms = rooms;
      try {
        await peers.start();
      } catch (e) {
        if (this.peerRooms === rooms) this.peerRooms = null;
        // What its constructor made (its live editing, its node) closed, not left running for a peer layer never kept.
        await peers.close().catch(() => undefined);
        throw e;
      }
      this.peers = peers;
      // What carries the place to how this version has it (0754), where its peer layer starts, as the notes app's host
      // does: what they carry is what that layer reads (1000 R8). Each time it starts; not waited for. A server's (0099)
      // is the one whose peers have no person.
      const { carryWhereSyncing } = await import('./carries/index.js');
      this.carried = carryWhereSyncing(this.host.options.carries ?? 'workspace', { dir: this.host.dir, host: this.host, log: (m) => this.host.log(m), server: options.person === null });
      // A node given (a join's, kept connected: PeerOptions.node) is gone on with once: it closes with these peers, so
      // syncing started again (founded again, gone on elsewhere, back, afresh) makes a node of its own.
      const { node: _given, ...again } = options;
      this.peerOptions = again;
      // Syncing on: /api/peers says so.
      this.host.changes?.told('peers');
      return peers;
    })();
    try {
      return await this.starting;
    } finally {
      this.starting = null;
    }
  }

  /**
   * Claim ownership of the workspace (0753): a fork, a workspace of its own (1069) this copy goes on in with this person
   * its owner, its permissions and spaces as this copy judges them. Begun beside the copy first (peers/going-on.ts), so
   * that it is in one or the other whatever stops it; gone on in as syncing starts. Reclaiming (`reclaims`: they say they are the owner, under a new
   * identity), the owner's place theirs; else the claim contests it. Those who stay told by its notice, before this
   * device leaves (0689: kept as the copy goes on, for the places offered unless `offer` is false). Not in it (0738: the
   * owner's new identity, or a device out of it), it reaches no one there, and there is nothing to leave. Each who
   * joins by a link is given back their place. Its files and history stay.
   */
  async fork(o: { reclaims?: boolean; offer?: boolean } = {}): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on to claim ownership of this workspace');
    // In it, and this device not out of it (0138: a device dropped has nothing to leave, nor may it say anything there):
    // it leaves, which is asked first (1000 A7: the owner may not), before anything is said or done.
    const { policy, me } = await peers.node.policy();
    const leaves = !!me && !!policy.role(me) && !(await peers.status()).removed;
    const why = leaves ? await peers.whyNotLeave() : null;
    if (why) throw new HttpError(409, why);
    // What this device let go of brought back while the workspace's whole copies are still linked (1071). As many as can
    // be: a claim is often made because no one there answers, so it is not refused for want of them.
    const { lacking } = await madeWhole(this.host.git, this.host.dir, (said) => this.host.log(said));
    if (lacking.size) this.host.log(`past versions: ${lacking.size} let go of on this device could not be fetched before the claim`);
    const f = await peers.founding(o);
    const { beginForkAside } = await loadGoingOn();
    await beginForkAside(await this.goingOnAt(), f, await peers.forking());
    // From here on the copy goes on in it, whatever cannot be said where it was: that is logged.
    this.leavingForFork = true;
    const said = await this.saysItForks(peers, f, leaves)
      .catch((e: Error) => (this.host.log(`the claim was not said in the workspace before: ${e.message}`), false))
      .finally(() => (this.leavingForFork = false));
    await this.closePeers(peers);
    const again = await this.start(this.peerOptions);
    // This person's own places in other groups, and the owner's where reclaimed, theirs at once.
    if (said && f.roles.length) await again.react().catch((e: Error) => this.host.log(`giving back places: ${e.message}`));
    this.host.log(`claimed ownership (0753): this copy goes on as a workspace of its own, with you its owner${f.owner ? (f.reclaims ? ', reclaimed' : ', contesting the owner') : ''}`);
  }

  /** The fork `f` said in the workspace this copy leaves for it (0689), and that its person leaves, where they are in it. Whether its notice was. */
  private async saysItForks(peers: Peers, f: Founding, leaves: boolean): Promise<boolean> {
    const before = await peers.recordsNow();
    // A device out of the workspace makes nothing there (its records count for nothing): its fork goes on without one.
    const said = await peers.announceFounding(f).then(() => true, (e: Error) => (this.host.log(`no notice of the claim: ${e.message}`), false));
    if (leaves) {
      await peers.leave().catch((e: Error) => this.host.log(`leaving the workspace before: ${e.message}`));
      // Both held by those this device is connected to before it leaves, as they show (or a while at most, as the
      // network is slow: Peers.reachedSince); anyone who has them passes them on after.
      await peers.reachedSince(before);
    }
    return said;
  }

  /**
   * Join the claim of ownership an invite link is for (0688, 0753): this copy is let in by the link first, beside what
   * it is in now (1065: peers/going-on.ts); only then does it say so there and leave, let go of that policy, and sync
   * as the claim's. Not let in (no one there to, the link used or ended): nothing said, and in its workspace as it was.
   * Where the link proves to be for the same workspace, its record begun again unheard here: gone on in, nothing left.
   * Its files and history stay. `timeoutMs`: how long it looks for a device to let it in.
   */
  async goOnIn(invitation: string, o: { timeoutMs?: number } = {}): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on first.');
    const { decodeLink } = await loadInvite();
    const link = decodeLink(invitation.trim());
    const genesis = link.grant?.genesis ?? null;
    const why = await peers.mayGoOnIn({ workspace: link.workspace.id, forkedFrom: link.workspace.forkedFrom, genesis });
    if (why) throw new HttpError(409, why);
    const wasConnected = peers.node.anyConnected;
    // Closed while it is let in: the two would be one device in one workspace, by its id.
    await this.closePeers(peers);
    const { letInAside, asideIsClaim } = await loadGoingOn();
    const at = await this.goingOnAt();
    let claim: boolean;
    try {
      await letInAside(at, { ...this.letInBy(invitation), ...(o.timeoutMs ? { timeoutMs: o.timeoutMs } : {}) });
      claim = await asideIsClaim(at);
    } catch (e) {
      // As it was: in the workspace it was in, nothing left or let go of.
      await this.start(this.peerOptions).catch((err: Error) => this.host.log(`syncing not started again: ${err.message}`));
      throw e;
    }
    const forks = claim ? await this.leaveForClaim({ workspace: link.workspace.id, genesis: genesis! }, wasConnected) : [];
    // What it was let in with taken as it starts (finishGoingOn), as where it stopped before that.
    const now = await this.start(this.peerOptions);
    if (forks.length) await now.tellForks(forks).catch((e: Error) => this.host.log(`the forks known before were not said: ${e.message}`));
    this.host.log(claim ? 'joined a claim of ownership (0753)' : 'gone on in this workspace, its record begun again');
  }

  /**
   * Said in the workspace this copy leaves for a claim that has let it in: which claim, and that its person leaves
   * (0689, 0753), so those who stay see who went where. Reached by none (or refused: its owner stays), it goes on all
   * the same, as it was let in. The forks that workspace knew of, for the claim to be told.
   */
  private async leaveForClaim(claim: { workspace: string; genesis: string }, wasConnected: boolean): Promise<ForkKnown[]> {
    this.leavingForClaim = true;
    let forks: ForkKnown[] = [];
    try {
      const peers = await this.start(this.peerOptions);
      try {
        // Its devices found again, where any was connected before: what is said now reaches no one else from here.
        for (const until = Date.now() + FOUND_AGAIN_MS; wasConnected && !peers.node.anyConnected && Date.now() < until;) await new Promise((r) => setTimeout(r, 100));
        const before = await peers.recordsNow();
        // Each told of the forks the other knows (1070): what this one does, once the copy has gone on.
        await (async () => {
          forks = await peers.forksKnown();
          await peers.tellForks(await (await loadGoingOn()).forksOfAside(await this.goingOnAt()));
        })().catch((e: Error) => this.host.log(`the forks known were not said: ${e.message}`));
        await peers.sayJoined(claim).catch((e: Error) => this.host.log(`saying which claim this copy joins: ${e.message}`));
        await peers.leave().catch((e: Error) => this.host.log(`leaving the workspace before: ${e.message}`));
        // Both held by those this device is connected to before it leaves (the joined record goes by no base), as fork.
        await peers.reachedSince(before);
      } finally {
        await this.closePeers(peers);
      }
    } catch (e) {
      this.host.log(`leaving the workspace before was not said: ${(e as Error).message}`);
    } finally {
      this.leavingForClaim = false;
    }
    return forks;
  }

  /** Being started to say it leaves for a claim (leaveForClaim): not gone on in it yet. */
  private leavingForClaim = false;
  /** Saying it leaves for its own fork (fork): begun beside, not gone on in yet. */
  private leavingForFork = false;

  /** This copy says it leaves the workspace it is in, for a fork it goes on in next: neither one's to be said of it now. */
  get leaving(): boolean {
    return this.leavingForClaim || this.leavingForFork;
  }

  private async closePeers(peers: Peers): Promise<void> {
    this.peers = null;
    this.peerRooms = null;
    await peers.close();
  }

  /** What letting this copy in by an invite link is given: the link, and how this copy syncs and whose device it is (goOnIn, joinInPlace). */
  private letInBy(invitation: string) {
    const o = this.peerOptions;
    return {
      invitation, log: (m: string) => this.host.log(m),
      ...(o.bootstrap ? { bootstrap: o.bootstrap } : {}), ...(o.relays ? { relays: o.relays } : {}), ...(o.lan !== undefined ? { lan: o.lan } : {}),
      ...deviceFor(o, this.host.keys),
    };
  }

  /** Where this copy's state is, for what lets it in beside it (peers/going-on.ts). */
  private async goingOnAt(): Promise<GoingOnAt> {
    return { git: this.host.git, stateDir: stateDirIn(await this.host.git.gitDir()), personFile: this.host.keys.file };
  }

  /**
   * Join by an invite link in this copy (0883): a device in the workspace already, given a link for it (into a group,
   * 0729: every link for someone who may change puts them in one), is let in by it where it is, so that its join by the
   * link counts (hearing.ts: a device that may let someone in by it says so in the policy first), and syncs on as
   * before; nothing copied, nothing left. As goOnIn, without leaving.
   */
  async joinInPlace(invitation: string): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on, and the link lets this copy in');
    const { decodeLink } = await loadInvite();
    decodeLink(invitation.trim());
    await this.closePeers(peers);
    try {
      const { joinWorkspace } = await loadJoin();
      await joinWorkspace({ dir: this.host.dir, inPlace: true, ...this.letInBy(invitation) });
    } finally {
      await this.start(this.peerOptions);
    }
    this.host.log('let in by an invite link in this copy (0883)');
  }

  /**
   * Start syncing again, as this device signs now (0433: signed in again on a device removed, with a new signing key):
   * a copy that took itself out starts again, says its new key and its person's vouch in its hello, and the others
   * take it back where it was out only for its old key. Nothing where this copy does not sync.
   */
  async comeBack(): Promise<void> {
    const peers = this.peers;
    if (!peers) return;
    try {
      await this.closePeers(peers);
    } finally {
      await this.start(this.peerOptions);
    }
  }

  /** The workspace's devices, syncing, for making an invitation from the app; refused unless the operator allows it. */
  async peersForInvites(): Promise<Peers> {
    const allowed = this.host.options.invites;
    if (!allowed) throw new HttpError(403, 'Making invitations from the app is turned off for this workspace');
    if (this.peers) return this.peers;
    const peers = await this.start(allowed.peers ?? {});
    this.host.log('syncing with other devices is now on, for an invitation');
    return peers;
  }
}
