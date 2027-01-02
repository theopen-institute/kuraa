// A room's life in the relay (0077, 0082, 0136): its first client here (a session started from the file, or another
// device's joined), what is typed in it (written and committed after waits, by the device that leads it), its last
// client gone (saved, and kept warm a while), and its session left; and what a room holds, as its document now.
import type { ParsedDocument } from '@kuraa-writer/kernel';
import { vectorOf, type FeatureView, type PresenceUser, type Relay, type RoomSeed } from '@kuraa-writer/session/server';
import { decodeDoc, encodeDoc, featuresOfState, roomContent } from '@kuraa-writer/session-prosemirror/server';
import type { Turn } from './base/serial.js';
import type { HostPorts } from './host-ports.js';
import type { RoomCache } from './room-cache.js';
import { clearTimers, leads, roomKey, type RoomRecord, type RoomTable } from './room-records.js';

/** Rooms kept warm with nobody in them, at most (scheduleDrop). */
const MAX_IDLE_ROOMS = 24;

/** What a room's life is given of the host's own: whether it is stopping, its rooms and relay, the room cache, and saving's help. */
export interface RoomLifePort {
  closed(): boolean;
  rooms(): RoomTable;
  relay(): Relay;
  roomCache(): RoomCache;
  writeOwn(turn: Turn, rec: RoomRecord, leaving?: boolean): Promise<void>;
  saveUnsaved(rec: RoomRecord): Promise<void>;
  keepRecord(rec: RoomRecord): void;
}

/** Rooms in the relay, from their first client to their session left. */
export class RoomLife {
  constructor(private readonly host: Pick<HostPorts, 'log' | 'serial' | 'flushNow' | 'features' | 'peers' | 'peerRooms' | 'timings' | 'commitNow' | 'commitRoom' | 'seedOpenRooms' | 'workspace' | 'room'>, private readonly port: RoomLifePort) {}

  /**
   * A room's first client here: the room's session. One another device has
   * open is joined, from the state of a device in it (peers/rooms.ts); else a
   * session starts here, from the file as already parsed (or from edits of
   * this device's not yet written, which meet the others' in git, never in the room).
   */
  async loadRoom(room: string): Promise<RoomSeed | null> {
    let rec = this.port.rooms().named(room);
    if (!rec) {
      // After a restart a client may reconnect before asking for the room name.
      const parts = room.split('|').map(decodeURIComponent);
      const path = parts[2];
      if (!path) return null;
      try {
        rec = await this.host.room(path);
      } catch {
        return null;
      }
      if (rec.room !== room) return null;
    }
    this.port.keepRecord(rec);
    // A new session: nothing yet done in it by this host's person (0082).
    rec.mine = new Map();
    // Moved to another device's session (switchRoom): its state, as it came.
    if (rec.session && rec.state) {
      const state = rec.state;
      rec.stateOpened();
      return { state };
    }
    const joined = !rec.dirty && this.host.peerRooms ? await this.host.peerRooms.join(roomKey(rec)).catch(() => null) : null;
    if (this.port.rooms().named(room) !== rec || rec.session) return rec.session && rec.state ? { state: rec.state } : null;
    if (joined) {
      rec.joinSession(joined.session, joined.base);
      this.host.log(`joined ${rec.path}'s session on another device`);
      return { state: joined.state };
    }
    // What features keep in the room starts from their companions (0082): read first, then made from the document as it is.
    // (Nothing is waited for where no feature keeps state in rooms: a session starts as it always did.)
    const seeding = this.host.features.keepsRoomState() ? await this.host.features.seedFor(rec.path, rec.keptCompanions ?? undefined).catch((e: unknown) => {
      this.host.log(`could not read what features keep beside ${rec.path}: ${(e as Error).message}`);
      return undefined;
    }) : undefined;
    if (this.port.rooms().named(room) !== rec || rec.session) return rec.session && rec.state ? { state: rec.state } : null;
    rec.startSession();
    // Afresh, written by a client id of its own: never the state of a session before.
    const doc = this.current(rec);
    const state = encodeDoc(doc, seeding?.(rec.type, doc, this.parsedOf(rec, doc)));
    rec.stateOpened();
    // Edits kept from before are now in the room's state, where a feature on seeded from them; else they wait to be written (flushNow).
    if (seeding) rec.keptCompanionsUsed();
    rec.fileHolds(rec.dirty ? null : vectorOf(state));
    void this.host.features.emit('open', { path: rec.path });
    // Made here, from this person's own files: theirs (0082).
    return { state, own: true };
  }

  /** A room's document is open here (a client came): the other devices are told. */
  onRoomLoaded(room: string): void {
    const rec = this.port.rooms().named(room);
    if (!rec) return;
    this.host.peerRooms?.opened(room);
    // A session joined from another device: this person's own maps, from their files (0082).
    if (this.host.features.keepsRoomState()) void this.host.seedOpenRooms(rec).catch((e) => this.host.log(`could not seed your own beside ${rec.path}: ${e}`));
  }

  /** A room edited: on this device (`here`), or on another in its session. */
  onClientChange(room: string, user: PresenceUser | null, here: boolean): void {
    const rec = this.port.rooms().named(room);
    if (!rec) return;
    if (here) rec.edited();
    else rec.editedElsewhere();
    if (user) rec.contributors.set(user.email || user.name, user);
    // Stopping: what comes now is saved by close (or kept for the next start), never by a wait set going that outlives it.
    if (this.port.closed()) return;
    // Written and committed by the device that leads the session (0077); this person's own annotations, by their device (0082).
    if (!leads(rec)) {
      if (this.host.features.keepsRoomState() && !rec.timers.own) rec.timers.own = setTimeout(() => void this.host.serial((turn) => this.port.writeOwn(turn, rec)).catch((e) => this.host.log(`could not write your own beside ${rec.path}: ${e}`)), this.host.timings.flushMs);
      return;
    }
    const t = rec.timers;
    if (t.flush) clearTimeout(t.flush);
    // A draft's file is made as soon as something is written in it (0097), not after the usual wait from the last edit:
    // the file list has it while the writing goes on.
    t.flush = setTimeout(() => void this.host.serial((turn) => this.host.flushNow(turn, rec)).catch((e) => this.host.log(`flush failed: ${e}`)), rec.draft ? 0 : this.host.timings.flushMs);
    if (t.commit) clearTimeout(t.commit);
    t.commit = setTimeout(() => void this.host.commitRoom(rec).catch((e) => this.host.log(`commit failed: ${e}`)), this.host.timings.idleCommitMs);
    if (rec.editingSince === null) {
      rec.editingStarted();
      t.max = setTimeout(() => void this.host.commitRoom(rec).catch((e) => this.host.log(`commit failed: ${e}`)), this.host.timings.maxCommitMs);
    }
  }

  onRoomEmpty(room: string): void {
    const rec = this.port.rooms().named(room);
    if (!rec) return;
    // Leaving a file saves it, by the device that leads its session; the room stays open, in its session, a while.
    if (leads(rec)) {
      void this.host.serial(async (turn) => {
        await this.host.flushNow(turn, rec);
        await this.host.commitNow(turn, rec);
      }).catch((e) => this.host.log(`saving on leaving failed: ${e}`));
    }
    rec.used();
    this.scheduleDrop(rec);
  }

  /**
   * A room's document let go of here (dropped): this device has left its
   * session. If it led it, the room's text is written and committed first; what
   * another device in it still has is that device's. The session is over here:
   * its name is not opened again, and the next starts from the file.
   */
  onRoomUnloaded(room: string, state: Uint8Array): void {
    const rec = this.port.rooms().named(room);
    if (!rec || !rec.session) return;
    // What it held, for whatever writes it now (stopping: close, which saves every room).
    rec.stateLeft(state);
    if (this.port.closed()) return;
    const key = roomKey(rec);
    const leading = leads(rec);
    this.port.rooms().renew(rec, this.host.workspace);
    rec.leaveSession();
    rec.stateLeft(state);
    if (!leading) rec.editsLeftToLeader();
    void this.host.serial(async (turn) => {
      if (leading) {
        try {
          await this.host.flushNow(turn, rec);
          await this.host.commitNow(turn, rec);
        } catch (e) {
          this.host.log(`could not save ${rec.path} on leaving it: ${(e as Error).message}`);
        }
      } else {
        // Not led here: this person's own, from the session as it was left (0082).
        await this.port.writeOwn(turn, rec, true).catch((e) => this.host.log(`could not save your own beside ${rec.path} on leaving it: ${(e as Error).message}`));
      }
      if (!rec.dirty) rec.stateWritten();
      this.host.peerRooms?.left(key, rec.baseCommit, vectorOf(state));
      if (rec.releasing && !this.port.relay().clients(rec.room) && !rec.dirty && !rec.uncommitted) await this.forget(rec);
      else {
        if (rec.dirty) await this.port.saveUnsaved(rec);
        // Let go of, and not all committed: closed once it is (0136).
        if (rec.releasing) this.dropLater(rec);
      }
    }).catch((e) => this.host.log(`could not leave ${rec.path}'s session: ${e}`));
  }

  /**
   * Close a room nobody is in after a while (dropMs). Until then it is kept
   * warm: still in its session, so opening its file again is at once. At most
   * MAX_IDLE_ROOMS are kept so; past that, the one used longest ago closes now.
   */
  scheduleDrop(rec: RoomRecord): void {
    if (this.port.closed()) return;
    if (rec.timers.drop) clearTimeout(rec.timers.drop);
    rec.timers.drop = setTimeout(() => this.drop(rec), this.host.timings.dropMs);
    const idle = [...this.port.rooms().values()].filter((r) => r.timers.drop && !this.port.relay().clients(r.room));
    if (idle.length <= MAX_IDLE_ROOMS) return;
    const oldest = idle.reduce((a, b) => (b.usedAt < a.usedAt ? b : a));
    clearTimeout(oldest.timers.drop);
    this.drop(oldest);
  }

  /**
   * Memory short (0401): every room nobody is in closed now, not kept warm. Its edits saved first, or kept (as `drop`
   * does): never one with someone in it.
   */
  dropIdle(): void {
    if (this.port.closed()) return;
    for (const rec of [...this.port.rooms().values()]) {
      if (!rec.timers.drop || this.port.relay().clients(rec.room) > 0) continue;
      clearTimeout(rec.timers.drop);
      this.drop(rec);
    }
  }

  private drop(rec: RoomRecord): void {
    rec.timers.drop = undefined;
    if (this.port.relay().clients(rec.room) > 0) return;
    // In a session: it is left first (onRoomUnloaded), then dropped.
    if (this.port.relay().isOpen(rec.room)) {
      rec.letGo();
      this.port.relay().release(rec.room);
      return;
    }
    this.host.serial(async (turn) => {
      // Not if it was taken up again meanwhile.
      if (this.port.relay().clients(rec.room) > 0 || this.port.relay().isOpen(rec.room) || this.port.rooms().get(rec.key) !== rec || rec.timers.drop) return;
      // Edits still to save (a commit that failed, saving paused): saved now if they can be; if not, kept, and
      // the room looked at again after a while (0136: it was kept for good, never counted among the rooms kept warm).
      if (rec.dirty || rec.uncommitted) {
        try {
          await this.host.flushNow(turn, rec);
          await this.host.commitNow(turn, rec);
        } catch {
          // Said, and tried again (saveFailed).
        }
        if (rec.dirty || rec.uncommitted || this.port.relay().clients(rec.room) > 0 || this.port.relay().isOpen(rec.room)) {
          await this.port.saveUnsaved(rec);
          return this.dropLater(rec);
        }
      }
      await this.forget(rec);
    }).catch((e) => this.host.log(`could not close ${rec.path}'s room: ${e}`));
  }

  /**
   * A room nobody is in that could not be closed yet (its edits are not all committed): closed after a
   * while, when they may be. Not through scheduleDrop: past the most kept warm, that closes the one used
   * longest ago at once, which this one would be again and again.
   */
  private dropLater(rec: RoomRecord): void {
    if (this.port.closed() || this.port.rooms().get(rec.key) !== rec || this.port.relay().clients(rec.room) > 0) return;
    if (rec.timers.drop) clearTimeout(rec.timers.drop);
    rec.used();
    rec.timers.drop = setTimeout(() => this.drop(rec), this.host.timings.dropMs);
  }

  /** A room closed for good here: no record of it, nor of edits to keep. */
  private async forget(rec: RoomRecord): Promise<void> {
    clearTimers(rec);
    this.port.rooms().forget(rec);
    await this.port.roomCache().removeUnsaved(rec.key);
  }

  /**
   * Rooms open here whose maps for this host's person are not seeded (0082: a
   * feature turned on while they were open, or a session joined on another
   * device): seeded now from this person's own files, so what they do there is
   * written back. Every open room, led here or not: each person's are their
   * own device's to seed.
   */
  async seedOpenRooms(only?: RoomRecord): Promise<void> {
    for (const rec of only ? [only] : [...this.port.rooms().values()]) {
      if (!this.port.relay().isOpen(rec.room)) continue;
      const view = this.port.relay().features(rec.room, roomContent(rec.type.schema));
      const missing = view ? this.host.features.unseeded(view) : [];
      if (!missing.length) continue;
      const seeding = await this.host.features.seedFor(rec.path, undefined, missing).catch(() => undefined);
      if (!seeding || !this.port.relay().isOpen(rec.room)) continue;
      const doc = this.current(rec);
      const { person, seed } = seeding(rec.type, doc, this.parsedOf(rec, doc));
      this.port.relay().seedFeatures(rec.room, roomContent(rec.type.schema), person, seed);
    }
  }

  /** What this host's person keeps with a feature beside an open document, changed in its room (`ctx.changeOwn`); false where it is not open. */
  async changeOwn(path: string, feature: string, change: (text: string | null) => string | null): Promise<boolean> {
    const open = () => [...this.port.rooms().values()].find((r) => r.path === path && this.port.relay().isOpen(r.room));
    const before = open();
    if (!before) return false;
    // Their own there first, from their file, where their map was not begun yet.
    await this.seedOpenRooms(before);
    const changing = await this.host.features.ownChange(feature, path, change);
    const rec = open();
    if (!rec) return false;
    const content = roomContent(rec.type.schema);
    const view = this.port.relay().features(rec.room, content);
    if (!changing || !view) return true;
    const doc = this.current(rec);
    const changed = changing(rec.type, doc, this.parsedOf(rec, doc), view, rec.mine);
    if (!changed) return true;
    this.port.relay().updateFeature(rec.room, content, feature, changed.person, changed.changes);
    // Written with the room, as what its clients change is.
    this.onClientChange(rec.room, null, true);
    return true;
  }

  /** The room's current document: from the relay, or the state it is to open or holds unwritten, or the file as last seen. */
  current(rec: RoomRecord) {
    const live = this.port.relay().read(rec.room, roomContent(rec.type.schema));
    if (live) return live;
    if (rec.state) return decodeDoc(rec.state, rec.type.schema);
    return rec.previous.doc;
  }

  /** A room's document as parsed: its last written text's parse, if it is still that, else parsed anew from it. */
  parsedOf(rec: RoomRecord, doc: ReturnType<RoomRecord['type']['parse']>['doc']): ParsedDocument {
    if (doc === rec.previous.doc) return rec.previous;
    const text = rec.type.serialize(doc, rec.previous);
    return text === rec.previous.text ? rec.previous : rec.type.parse(text);
  }

  /**
   * What features keep in a room, as it is now, from wherever it is held (the
   * relay, or the state it is to open or holds unwritten): a copy, so it stays
   * as the document read with it, whatever is typed meanwhile. Null where no
   * feature on keeps state in rooms.
   */
  featureView(rec: RoomRecord): FeatureView | null {
    if (!this.host.features.keepsRoomState()) return null;
    const state = this.port.relay().state(rec.room) ?? rec.state;
    return state ? featuresOfState(state, rec.type.schema) : null;
  }
}
