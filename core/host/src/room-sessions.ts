// Rooms as other devices see them (peers/rooms.ts, 0077): each room's view among devices, its text, base and people;
// who leads its session, the lead taken over (on the newest commit it holds) or handed over; a named version made
// where it is led; and a room moved to another device's session of its file.
import { isUtf8 } from 'node:buffer';
import { vectorOf, type PresenceUser, type Relay } from '@kuraa-writer/session/server';
import { exists, readNoFollow } from './base/files.js';
import type { Turn } from './base/serial.js';
import { pausedBecause } from './git-state.js';
import type { HostPorts, RoomView } from './host-ports.js';
import { oneLine } from './messages.js';
import { keepNotTaken } from './not-kept.js';
import { heldBase, holdsBase, leads, roomKey, stopTimers, type RoomRecord, type RoomTable } from './room-records.js';
import { signCommitObject } from './signing.js';

/** How long a device that is to lead a room's session waits for the last commit of the one before (Host.takeOver). */
const LEAD_WAIT_MS = 10_000;

/** What sessions among devices are given of the host's own: its rooms and relay, a room's document, and how a room closes or takes a change. */
export interface RoomSessionsPort {
  rooms(): RoomTable;
  relay(): Relay;
  current(rec: RoomRecord): ReturnType<RoomRecord['type']['parse']>['doc'];
  scheduleDrop(rec: RoomRecord): void;
  applyOutside(turn: Turn, rec: RoomRecord, text: string, quiet?: boolean): Promise<void>;
  writeOwn(turn: Turn, rec: RoomRecord): Promise<void>;
}

/** Rooms as other devices see them. */
export class RoomSessions {
  constructor(private readonly host: Pick<HostPorts, 'log' | 'serial' | 'peers' | 'peerRooms' | 'flushNow' | 'commitNow' | 'commitRoom' | 'commitSoon' | 'workspace' | 'timings' | 'textAt' | 'resolvePath' | 'readGitState' | 'git' | 'roomView'>, private readonly port: RoomSessionsPort) {}

  roomView(name: string): RoomView | undefined {
    const rec = this.port.rooms().named(name);
    return rec && { name: rec.room, key: roomKey(rec), session: rec.session, leading: leads(rec), path: rec.path, branch: rec.branch, base: heldBase(rec, () => this.vectorOf(rec)) };
  }

  /** A room's state vector as it is now: its relay's, or the state it holds to open or kept unwritten; null if none. */
  private vectorOf(rec: RoomRecord): Uint8Array | null {
    return this.port.relay().stateVector(rec.room) ?? (rec.state ? vectorOf(rec.state) : null);
  }

  /** A room's state vector, for what another device is told it held a commit at (0246): null where it is not open. */
  roomVector(name: string): Uint8Array | null {
    const rec = this.port.rooms().named(name);
    return rec ? this.vectorOf(rec) : null;
  }

  /** Rooms in a session, open here. */
  liveRooms(): RoomView[] {
    return [...this.port.rooms().values()].filter((r) => r.session && this.port.relay().isOpen(r.room)).map((r) => this.host.roomView(r.room)!);
  }

  /** The room in a session, open here, with this key among devices, if any. */
  liveRoom(key: string): RoomView | undefined {
    for (const r of this.port.rooms().values()) if (r.session && roomKey(r) === key && this.port.relay().isOpen(r.room)) return this.host.roomView(r.room);
    return undefined;
  }

  /** A room's text as it is now. */
  roomText(name: string): string | undefined {
    const rec = this.port.rooms().named(name);
    return rec && rec.type.serialize(this.port.current(rec), rec.previous);
  }

  /** The commit a room's text was last based on (where it started, its last commit or a merge brought in). */
  roomBase(name: string): string | null {
    return this.port.rooms().named(name)?.baseCommit ?? null;
  }

  /** Who has edited a room since its last commit. */
  roomContributors(name: string): PresenceUser[] {
    return [...(this.port.rooms().named(name)?.contributors.values() ?? [])];
  }

  /** Credit people who edited a room on another device, for the next commit. */
  addContributors(name: string, users: PresenceUser[]): void {
    const rec = this.port.rooms().named(name);
    if (!rec) return;
    for (const u of users) {
      if (!u || typeof u.name !== 'string') continue;
      const email = oneLine(String(u.email ?? ''));
      rec.contributors.set(email || oneLine(u.name), { name: oneLine(u.name), email, color: oneLine(String(u.color ?? '')) });
    }
  }

  /**
   * A commit the room holds, as the device that leads its session says (it left, or committed): the next to lead
   * builds on it, once the room here holds it too (`at`: that device's room's state vector then; 0246).
   */
  roomHolds(name: string, commit: string, at: Uint8Array | null = null): void {
    const rec = this.port.rooms().named(name);
    if (rec && /^[0-9a-f]{40,64}$/.test(commit)) rec.noteBase(commit, at);
  }

  /**
   * The commit another device's room holds, as it says it when the two meet again in a session (1125; `at`: its room's
   * state vector). One made while they were apart was told only to those there: not known, the next to lead here took
   * the session's own words in the file for an outside change, and put them in again. Nothing where this room is on it, or
   * past it.
   */
  async roomHoldsToo(name: string, commit: string, at: Uint8Array): Promise<void> {
    const rec = this.port.rooms().named(name);
    if (!rec || rec.bases.includes(commit)) return;
    for (const b of [...rec.bases].reverse()) if (await this.host.git.isAncestor(commit, b).catch(() => false)) return;
    if (this.port.rooms().named(name) === rec && !rec.bases.includes(commit)) this.roomHolds(name, commit, at);
  }

  /** The room's session is now another (a fork: the same document, apart from those this device no longer hears). */
  setSession(name: string, session: string): void {
    const rec = this.port.rooms().named(name);
    if (rec?.session) rec.forked(session);
  }

  /**
   * Whether this device may lead a room's session now changed (peers/rooms.ts).
   * Given up (handed on, staying in the session: 0246): its text is written and
   * committed a last time, and the others are told on what to build. Taken
   * (the one before left, or is gone): takeOver.
   */
  leadingChanged(name: string, may: boolean): void {
    const rec = this.port.rooms().named(name);
    if (!rec?.session) return;
    if (may) {
      if (rec.leading) return;
      rec.waitToLead();
      void this.takeOver(rec).catch((e) => this.host.log(`could not take ${rec.path}'s room over: ${e}`));
      return;
    }
    stopTimers(rec, ['lead']);
    rec.notWaitingToLead();
    if (!rec.leading) return;
    void this.host.serial(async (turn) => {
      if (!rec.leading || this.host.peerRooms?.mayLead(rec.room)) return;
      try {
        await this.host.flushNow(turn, rec);
        await this.host.commitNow(turn, rec);
      } catch (e) {
        this.host.log(`could not save ${rec.path} before handing it over: ${(e as Error).message}`);
      }
      rec.handOver();
      this.host.peerRooms?.handedOver(rec.room);
    }).catch((e) => this.host.log(`could not hand ${rec.path} over: ${e}`));
  }

  /** The room as last committed, if nothing has been written since: the commit, and how far the room's edits went then. */
  async committedOf(name: string): Promise<{ commit: string; sv: Uint8Array } | null> {
    const rec = this.port.rooms().named(name);
    if (!rec?.flushedSv || !leads(rec) || rec.dirty || rec.uncommitted || rec.committedHash !== rec.lastHash) return null;
    const commit = await this.host.git.resolve(`refs/heads/${rec.branch}`);
    return commit ? { commit, sv: rec.flushedSv } : null;
  }

  /** How far a room's edits went in a commit it made (its last; 0246): null if not known. */
  committedSvOf(name: string, commit: string): Uint8Array | null {
    const rec = this.port.rooms().named(name);
    return rec?.lastCommit === commit ? rec.committedSv : null;
  }

  /**
   * Whether this device, leading a room, cannot save it now (0246): it has edits to write or commit, and saving
   * fails; or saving is paused (git in the middle of an operation, a format this Kuraa does not know, no branch),
   * edits to write or not (0865): paused, it brings in nothing either, so others' work brought in elsewhere would not
   * come into the session while it led.
   */
  async cannotSave(name: string): Promise<boolean> {
    const rec = this.port.rooms().named(name);
    if (!rec || !leads(rec)) return false;
    if ((rec.dirty || rec.uncommitted) && rec.failures > 0) return true;
    return !!pausedBecause(await this.host.readGitState());
  }

  /** A named version of a room this device leads, asked for by another device in its session. */
  async namedVersion(name: string, message: string): Promise<string | null> {
    const rec = this.port.rooms().named(name);
    return rec && rec.leading ? this.host.commitRoom(rec, message) : null;
  }

  /** Write and commit a room now, if this device leads it (one moving to another session: rooms.ts). */
  async settleRoom(name: string): Promise<void> {
    const rec = this.port.rooms().named(name);
    if (!rec || !leads(rec)) return;
    await this.host.serial(async (turn) => {
      await this.host.flushNow(turn, rec);
      await this.host.commitNow(turn, rec);
    });
  }

  /**
   * Begin to lead a room's session (the one before left it, or is gone): on the
   * newest commit the room holds that is here (waiting a while for the last the
   * one before made, which may be on its way). What the file has beyond that
   * commit (others' work brought in by git while another led, an edit made
   * outside the app) is brought into the room, as the leader does; then its
   * text is written, and committed after the usual wait.
   */
  private takeOver(rec: RoomRecord): Promise<void> {
    return this.host.serial(async (turn) => {
      stopTimers(rec, ['lead']);
      if (rec.leading || !rec.session || this.port.rooms().named(rec.room) !== rec || !this.port.relay().isOpen(rec.room) || !this.host.peerRooms?.mayLead(rec.room)) return;
      const again = () => {
        rec.timers.lead = setTimeout(() => void this.takeOver(rec).catch((e) => this.host.log(`could not take ${rec.path}'s room over: ${e}`)), 200);
      };
      const st = await this.host.readGitState();
      if (pausedBecause(st) || st.branch !== rec.branch) {
        // Nothing is brought in while git is busy here (0851): the last commit of the one before, to build on, may come
        // only once it is done, so the wait for it is counted from then, not from before.
        rec.waitFromNow();
        return again();
      }
      const base = await this.baseHere(rec);
      if (base !== (rec.bases.at(-1) ?? null) && Date.now() - (rec.waitingSince ?? 0) < LEAD_WAIT_MS) return again();
      rec.takeLead();
      this.host.peerRooms?.tookLead(rec.room);
      const baseText = base ? await this.host.textAt(base, rec.path) : null;
      const abs = this.host.resolvePath(rec.path);
      const bytes = (await exists(abs)) ? await readNoFollow(abs) : null;
      const disk = bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
      this.host.log(`leading ${rec.path}'s session now`);
      rec.edited();
      rec.notKnownCommitted();
      if (baseText !== null && disk !== null && disk !== baseText) {
        rec.fileSeen(baseText);
        await this.port.applyOutside(turn, rec, disk, true);
      } else {
        if (disk !== null) {
          rec.fileSeen(disk);
        }
        await this.host.flushNow(turn, rec);
      }
      if (base) rec.noteBase(base);
      this.host.commitSoon(rec.room, this.host.timings.flushMs);
    });
  }

  /**
   * The newest commit here that a room holds (0246): one whose edits have not all come here is not built on, or what it
   * changed, missing from the room, would be taken away by the room's text written over it.
   */
  private async baseHere(rec: RoomRecord): Promise<string | null> {
    const head = await this.host.git.head();
    const vector = this.vectorOf(rec);
    for (const b of [...rec.bases].reverse()) {
      if (holdsBase(rec, b, vector) && head && (b === head || (await this.host.git.isAncestor(b, head)))) return b;
    }
    return null;
  }

  /**
   * A room another device leads, about to close here (its file renamed or deleted, the app stopping), holding what that
   * device does not (1125: typed here as it went): led here now, so that it is written as any room led here is. Waited
   * for by nothing: what a commit still to come changed is merged in git. In the workspace's turn. Whether it is.
   */
  async leadUnheld(rec: RoomRecord): Promise<boolean> {
    if (leads(rec) || rec.gone || !this.port.relay().isOpen(rec.room) || !this.host.peerRooms) return false;
    if (this.roomText(rec.room) === rec.previous.text || (await this.host.peerRooms.heldByLeader(rec.room)) || leads(rec)) return false;
    const base = await this.baseHere(rec);
    const text = base && (await this.host.textAt(base, rec.path));
    rec.takeLead();
    this.host.peerRooms.tookLead(rec.room);
    this.host.log(`leading ${rec.path}'s session now: what was typed here is not held by the device that led it`);
    // What the file has beyond that commit is an outside change to the room, merged in as it is written (takeOver).
    if (typeof text === 'string') rec.fileSeen(text);
    if (base) rec.noteBase(base);
    rec.notKnownCommitted();
    rec.edited();
    return true;
  }

  /**
   * Move a room to another device's session of the file (0077: two sessions
   * never combine; the one whose leader has the higher key gives way, once the
   * other holds all of it): its people move to the new room, and edits of theirs
   * not yet here are carried across by the app. Only while `ready` (nothing in
   * this session that is not in a commit the other holds); else false. Told why (`why`), where it is not that others
   * were joined: the same session taken again, as the others have it (1000 R1: rooms.ts, yieldText). What the room
   * reads is kept first, then (not-kept.ts), as nowhere else has it.
   */
  async switchRoom(name: string, session: string, state: Uint8Array, base: string | null, ready: () => boolean, why?: string): Promise<boolean> {
    return this.host.serial(async (turn) => {
      const rec = this.port.rooms().named(name);
      const may = () => !!rec?.session && this.port.relay().isOpen(name) && !(rec.dirty && leads(rec)) && ready();
      if (!rec || !may()) return false;
      if (why) {
        const key = await this.host.peers?.node.signingKey();
        await keepNotTaken(this.host.git, rec.path, this.roomText(name)!, key && ((raw) => signCommitObject(raw, key)));
        if (!may()) return false;
      }
      // This person's own beside it (0082), done in the session left and not written yet: nothing of that one comes along.
      if (!leads(rec)) {
        try {
          await this.port.writeOwn(turn, rec);
        } catch (e) {
          // Moved once they are.
          this.host.log(`could not write your own beside ${rec.path} before moving it: ${(e as Error).message}`);
          return false;
        }
        if (!may()) return false;
      }
      const old = this.port.rooms().renew(rec, this.host.workspace);
      rec.moveToSession(session, state, base);
      this.host.log(`moved ${rec.path} to another device's session of it`);
      this.port.relay().broadcast(old, { type: 'reseeded', at: new Date().toISOString(), room: rec.room, ...(why ? { why } : {}) });
      this.port.relay().closeRoom(old);
      this.port.relay().release(old);
      this.port.scheduleDrop(rec);
      return true;
    });
  }
}
