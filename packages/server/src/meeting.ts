// The server at the meeting point (0806, step 2; the host's peers/meeting.ts): it waits for each of its people, so that a
// device with nothing but their recovery key finds them. Its people are its owner and admins (0451), and whoever has a
// server device here (0170). For each, it announces the topic of the backup key their log names now. It answers the
// holder of that key with their log, the workspaces of theirs it holds (from its own device in each), and what their
// settings' store is taken by where their server device keeps a copy. All of it is sealed to the backup key's X-Wing
// half where a workspace here has it named, else to the backup key. It waits at its workspaces' meeting places too
// (0819), as every device in one does, and answers anyone in one of them there with their log and the workspaces here
// they are in (not their settings: only a server device of theirs keeps those).
import { backupNamed, meetingPoint, resolveLog, type Hub, type KeyEvent, type MeetingAnswer, type MeetingPoint, type SecretPair, type YouSource } from '@kuraa-writer/host';

/** Someone it waits for: their identity, their name, and their log as it last saw it (none: as its workspaces know it). */
export interface Awaited {
  id: string;
  name: string;
  events?: unknown[];
}

export interface ServerMeetingOptions {
  signing: SecretPair;
  /** Its name, as its pairing words carry it. */
  name: () => string;
  bootstrap?: unknown[];
  dht?: { port?: number; ephemeral?: boolean };
  hub: Hub;
  /** Its people now. */
  people: () => Awaited[];
  /** Where a person's settings' store is taken from, as their server device here keeps it; null where none. */
  youOf: (person: string) => Promise<YouSource | null>;
  log?: (m: string) => void;
}

export class ServerMeeting {
  private point: MeetingPoint | null = null;
  /** Its people by the backup key each one's log names now, as last announced. */
  private byBackup = new Map<string, Awaited>();

  constructor(private readonly o: ServerMeetingOptions) {}

  async start(): Promise<void> {
    const { listenAtMeeting, meetKeyPair } = await meetingPoint();
    this.point = await listenAtMeeting({
      ...(this.o.bootstrap ? { bootstrap: this.o.bootstrap } : {}),
      ...(this.o.dht ? { dht: this.o.dht } : {}),
      keyPair: meetKeyPair(this.o.signing.secretKey),
      backups: () => this.backups(),
      places: () => this.o.hub.meetingPlaces(),
      answer: async (backup) => (await this.answer(backup)) ?? (await this.answerMember(backup)),
      ...(this.o.log ? { log: this.o.log } : {}),
    });
  }

  /** Its people's topics announced again, as they are now: someone paired, or a log naming a new backup key. */
  refresh(): Promise<void> {
    return this.point?.refresh() ?? Promise.resolve();
  }

  async close(): Promise<void> {
    const p = this.point;
    this.point = null;
    await p?.close();
  }

  /** A person's log, the longer of what it kept and what its workspaces know; null where neither resolves. */
  private async logOf(p: Awaited): Promise<KeyEvent[] | null> {
    const state = p.events?.length ? resolveLog(p.events) : null;
    const kept = state && state.id === p.id && !state.disputed ? state.events : null;
    const known = await this.o.hub.identityLog(p.id).catch(() => null);
    return (known?.length ?? 0) >= (kept?.length ?? 0) ? known : kept;
  }

  private async backups(): Promise<string[]> {
    const by = new Map<string, Awaited>();
    const seen = new Set<string>();
    for (const p of this.o.people()) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      const log = await this.logOf(p);
      const backup = log ? backupNamed(log) : null;
      if (backup) by.set(backup, p);
    }
    this.byBackup = by;
    return [...by.keys()];
  }

  /** Someone in a workspace here, not one of its people, asking at its meeting place (0819): their log and workspaces here. */
  private async answerMember(backup: string): Promise<MeetingAnswer | null> {
    const f = await this.o.hub.meetingFor(backup);
    if (!f) return null;
    return {
      met: { person: f.person, name: f.name, events: f.events, workspaces: f.workspaces, you: null, server: { key: this.o.signing.publicKey.toString('hex'), name: this.o.name() } },
      sealTo: (await this.o.hub.backupXwingOf(f.person, backup).catch(() => null)) ?? backup,
    };
  }

  private async answer(backup: string): Promise<MeetingAnswer | null> {
    if (!this.byBackup.has(backup)) await this.backups();
    const p = this.byBackup.get(backup);
    if (!p) return null;
    const events = await this.logOf(p);
    // Its log since moved on to another backup key: not this key's to be told.
    if (!events || backupNamed(events) !== backup) return null;
    const hub = this.o.hub;
    const workspaces = [];
    for (const w of await hub.workspacesOf(p.id)) {
      const src = await hub.source(w.workspace).catch(() => null);
      // Its own device in it, found as any device is (the DHT): never the address it takes connections on here.
      if (src) workspaces.push({ workspace: src.workspace, from: { key: src.from.key, name: src.from.name }, name: src.name });
    }
    const you = await this.o.youOf(p.id).catch(() => null);
    return {
      met: {
        person: p.id,
        name: p.name,
        events,
        workspaces,
        you: you ? { workspace: you.workspace, from: { key: you.from.key, name: you.from.name } } : null,
        server: { key: this.o.signing.publicKey.toString('hex'), name: this.o.name() },
      },
      sealTo: (await hub.backupXwingOf(p.id, backup).catch(() => null)) ?? backup,
    };
  }
}
