// A workspace's syncing with its other devices, as long as it lasts (1000 S4: out of host.ts): its peer layer (peers/)
// started, with this host's live editing across devices and its components' data on them, and what replaces it while
// the host runs: the copy claimed as a workspace of its own, gone on elsewhere, let in anew, or started again.
import { HttpError } from './base/errors.js';
import type { Carried } from './carries/index.js';
import { DeviceData, type DeviceShelves } from './deviceData.js';
import type { HostPorts } from './host-ports.js';
import { deviceFor, loadInvite, loadJoin, loadPeers, loadRooms, type PeerOptions, type Peers, type RoomsAcross, type RoomsHost, type SyncHost, type WorkGiven } from './peers/index.js';
import { stateDirIn } from './base/stateFolder.js';

/** What the host gives of its own beside its ports. */
export interface SyncingPort {
  /** What live editing across devices is given of the host. */
  roomsHost(): RoomsHost;
  /** The components' shelves, joined to the device data while syncing runs. */
  shelves(): DeviceShelves;
  /** The work done for the other devices and asked of them (0368: device-work.ts). */
  work(): WorkGiven;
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
   * Claim ownership of the workspace (0753): a fork, this copy going its own way with this person its owner, its
   * permissions and spaces as this copy judges them. Reclaiming (`reclaims`: they say they are the owner, under a new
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
    const f = await peers.founding(o);
    const before = await peers.recordsNow();
    // A device out of the workspace makes nothing there (its records count for nothing): its fork goes on without one.
    const said = await peers.announceFounding(f).then(() => true, (e: Error) => (this.host.log(`no notice of the claim: ${e.message}`), false));
    if (leaves) {
      await peers.leave();
      // Both held by those this device is connected to before it leaves, as they show (or a while at most, as the
      // network is slow: Peers.reachedSince); anyone who has them passes them on after.
      await peers.reachedSince(before);
    }
    this.peers = null;
    this.peerRooms = null;
    await peers.close();
    let again: Peers;
    try {
      await peers.fork(f);
    } finally {
      again = await this.start(this.peerOptions);
    }
    // This person's own places in other groups, and the owner's where reclaimed, theirs at once.
    if (said && f.roles.length) await again.react().catch((e: Error) => this.host.log(`giving back places: ${e.message}`));
    this.host.log(`claimed ownership (0753): this copy goes on as a workspace of its own, with you its owner${f.owner ? (f.reclaims ? ', reclaimed' : ', contesting the owner') : ''}`);
  }

  /**
   * Join the claim of ownership an invite link is for (0688, 0753): this copy says so, leaves the old workspace, lets go
   * of its policy, is let in by the link where it is, and syncs as the claim's. Its files and history stay.
   */
  async goOnIn(invitation: string): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on first.');
    const { decodeLink } = await loadInvite();
    const link = decodeLink(invitation.trim());
    const genesis = link.grant?.genesis ?? null;
    const why = await peers.mayGoOnIn({ workspace: link.workspace.id, genesis });
    if (why) throw new HttpError(409, why);
    const before = await peers.recordsNow();
    // Left on record, and for which claim, so those who stay see who went where; nothing it says from now on is taken there.
    await peers.sayJoined({ genesis: genesis!, granter: link.grant!.granter }).catch((e: Error) => this.host.log(`saying which claim this copy joins: ${e.message}`));
    await peers.leave().catch((e: Error) => this.host.log(`leaving the workspace before: ${e.message}`));
    // Both held by those this device is connected to before it leaves (the joined record goes by no base), as fork.
    await peers.reachedSince(before);
    this.peers = null;
    this.peerRooms = null;
    await peers.close();
    try {
      await peers.leaveFor(genesis!);
      const { joinWorkspace } = await loadJoin();
      const o = this.peerOptions;
      await joinWorkspace({
        dir: this.host.dir, invitation, inPlace: true, log: (m) => this.host.log(m),
        ...(o.bootstrap ? { bootstrap: o.bootstrap } : {}), ...(o.relays ? { relays: o.relays } : {}), ...(o.lan !== undefined ? { lan: o.lan } : {}),
        ...deviceFor(o, this.host.keys),
      });
    } finally {
      await this.start(this.peerOptions);
    }
    this.host.log('joined a claim of ownership (0753)');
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
    this.peers = null;
    this.peerRooms = null;
    await peers.close();
    try {
      const { joinWorkspace } = await loadJoin();
      const o = this.peerOptions;
      await joinWorkspace({
        dir: this.host.dir, invitation, inPlace: true, log: (m) => this.host.log(m),
        ...(o.bootstrap ? { bootstrap: o.bootstrap } : {}), ...(o.relays ? { relays: o.relays } : {}), ...(o.lan !== undefined ? { lan: o.lan } : {}),
        ...deviceFor(o, this.host.keys),
      });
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
    this.peers = null;
    this.peerRooms = null;
    try {
      await peers.close();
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
