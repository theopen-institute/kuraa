// Live rooms and their commits (0077, 0792 R1): the rooms open here (room-records.ts), what is kept of them for the
// next start (room-cache.ts), and the parts that open them (room-opening.ts), keep them in the relay (room-life.ts),
// save and commit them (saving.ts), share them with other devices (room-sessions.ts) and close them for good
// (room-closing.ts): one object the host owns, made and wired together here. The host's other parts are given what
// they ask of rooms from it; the host itself says the rest (the relay, the folder outside the app, git, spaces).
import type { Relay } from '@kuraa-writer/session/server';
import { namesFoldedBy } from './base/files.js';
import { RoomCache } from './room-cache.js';
import { RoomTable } from './room-records.js';
import { RoomClosing, type RoomClosingPort } from './room-closing.js';
import { RoomLife } from './room-life.js';
import { RoomOpening, type RoomOpeningPort } from './room-opening.js';
import { RoomSessions } from './room-sessions.js';
import { Saving, type SavingPort } from './saving.js';

/** What the desk's parts use of the host (each its port: host-ports.ts). */
export type DeskHost = ConstructorParameters<typeof RoomSessions>[0] &
  ConstructorParameters<typeof RoomLife>[0] &
  ConstructorParameters<typeof RoomOpening>[0] &
  ConstructorParameters<typeof Saving>[0] &
  ConstructorParameters<typeof RoomClosing>[0];

/** What the host gives the desk of its own: the relay, its state, and its parts that work beside the rooms. */
export type RoomDeskPort = Pick<SavingPort, 'closed' | 'broadcast' | 'widened' | 'saveBeside' | 'applyOutside' | 'checkOutside' | 'commits' | 'gitState'> &
  Pick<RoomOpeningPort, 'onBranch'> &
  Pick<RoomClosingPort, 'setAsideInSpace' | 'addedBy' | 'takenByCommit'> & {
    /** The relay, once the host has started it. */
    relay(): Relay;
    /** The room cache's folder, once the host has found it. */
    cacheDir(): string;
  };

/** The host's live rooms, and the parts that open, save, share and close them. */
export class RoomDesk {
  /** The rooms open, or kept warm, here (room-records.ts): looked up by a path as the workspace's disk takes it (1000 R4). */
  readonly records: RoomTable;
  /** What the host keeps of its rooms in the room cache for its next start (room-cache.ts). */
  readonly roomCache: RoomCache;
  /** Rooms as other devices see them (room-sessions.ts). */
  readonly sessions: RoomSessions;
  /** Rooms in the relay, from their first client to their session left (room-life.ts). */
  readonly life: RoomLife;
  /** Rooms opened (room-opening.ts). */
  readonly opener: RoomOpening;
  /** Rooms saved (saving.ts). */
  readonly saving: Saving;
  /** Rooms closed for good, their file gone (room-closing.ts). */
  readonly closing: RoomClosing;

  constructor(host: DeskHost, port: RoomDeskPort) {
    // Asked of the disk once a room is first looked up: the host's folder is not known yet as the host is made.
    let fold: ((path: string) => string) | undefined;
    this.records = new RoomTable((path) => (fold ??= namesFoldedBy(host.dir))(path));
    this.roomCache = new RoomCache(() => port.cacheDir(), (m) => host.log(m));
    this.sessions = new RoomSessions(host, {
      rooms: () => this.records,
      relay: () => port.relay(),
      current: (rec) => this.life.current(rec),
      scheduleDrop: (rec) => this.life.scheduleDrop(rec),
      applyOutside: (turn, rec, text, quiet) => port.applyOutside(turn, rec, text, quiet),
      writeOwn: (turn, rec) => this.saving.writeOwn(turn, rec),
    });
    this.life = new RoomLife(host, {
      closed: () => port.closed(),
      rooms: () => this.records,
      relay: () => port.relay(),
      roomCache: () => this.roomCache,
      writeOwn: (turn, rec, leaving) => this.saving.writeOwn(turn, rec, leaving),
      saveUnsaved: (rec) => this.saving.saveUnsaved(rec),
      keepRecord: (rec) => this.opener.keepRecord(rec),
    });
    this.opener = new RoomOpening(host, {
      relay: () => port.relay(),
      rooms: () => this.records,
      scheduleDrop: (rec) => this.life.scheduleDrop(rec),
      roomCache: () => this.roomCache,
      whereWent: (branch, path) => this.closing.whereWent(branch, path),
      onBranch: () => port.onBranch(),
      applyOutside: (turn, rec, text) => port.applyOutside(turn, rec, text),
    });
    this.saving = new Saving(host, {
      closed: () => port.closed(),
      rooms: () => this.records,
      relay: () => port.relay(),
      current: (rec) => this.life.current(rec),
      broadcast: (rec, message) => port.broadcast(rec, message),
      featureView: (rec) => this.life.featureView(rec),
      parsedOf: (rec, doc) => this.life.parsedOf(rec, doc),
      widened: (rec) => port.widened(rec),
      keepAside: (turn, rec, space) => this.closing.keepAside(turn, rec, space),
      folderGone: (turn, rec) => this.closing.folderGone(turn, rec),
      movedOutside: (rec) => this.closing.movedOutside(rec),
      branchGone: (turn, rec, text) => this.closing.branchGone(turn, rec, text),
      checkOutside: (turn, rec) => port.checkOutside(turn, rec),
      saveBeside: (rec, content) => port.saveBeside(rec, content),
      applyOutside: (turn, rec, text, quiet) => port.applyOutside(turn, rec, text, quiet),
      roomCache: () => this.roomCache,
      commits: () => port.commits(),
      gitState: () => port.gitState(),
    });
    this.closing = new RoomClosing(host, {
      rooms: () => this.records,
      relay: () => port.relay(),
      current: (rec) => this.life.current(rec),
      broadcast: (rec, message) => port.broadcast(rec, message),
      unmarkWritten: (rec) => this.roomCache.unmarkWritten(rec),
      removeUnsaved: (key) => this.roomCache.removeUnsaved(key),
      discardUnsaved: (key) => this.roomCache.discardUnsaved(key),
      writeUnsaved: (entry) => this.roomCache.writeUnsaved(entry),
      keptEntries: () => this.roomCache.keptEntries(),
      readUnsaved: (key, type) => this.roomCache.readUnsaved(key, type),
      setAsideInSpace: (turn, path, space, bytes, by) => port.setAsideInSpace(turn, path, space, bytes, by),
      addedBy: (rev, path) => port.addedBy(rev, path),
      takenByCommit: (path, space) => port.takenByCommit(path, space),
      featureView: (rec) => this.life.featureView(rec),
      parsedOf: (rec, doc) => this.life.parsedOf(rec, doc),
      writeOwn: (turn, rec) => this.saving.writeOwn(turn, rec),
      leadUnheld: (rec) => this.sessions.leadUnheld(rec),
    });
  }
}
