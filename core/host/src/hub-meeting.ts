// A hub's devices at their workspaces' meeting places (0828): in each workspace it syncs, a place for each person in it,
// made from the workspace's ID and that person's backup key (meeting.ts, meetingPlaceOf), announced; and the holder of
// that backup key answered with their log and the workspaces here they are in, sealed to that key, as a server answers
// its people at their key's topic (0806, step 2). So someone with nothing but their recovery key and a link from you
// finds their workspaces here, and a link alone finds no device. Started only once the hub syncs a workspace, on the
// network its workspaces use; a server answers at its own meeting point (its meeting.ts).
import type { MeetingAnswer, MeetingPoint } from './peers/meeting.js';
import type { KeyEvent } from './peers/kel.js';
import type { DeviceSource } from './hub-types.js';

/** What the hub's meeting places reach of the hub (hub.ts builds it). */
export interface HubMeetingPort {
  /** The places it waits at: each workspace it syncs, for each person in it (hub-nodes.ts, meetingPlaces). */
  places(): Promise<{ workspace: string; backup: string }[]>;
  /** What to say to a backup key's holder (hub-nodes.ts, meetingFor); null where no one here has it. */
  meetingFor(backup: string): Promise<{ person: string; name: string; events: KeyEvent[]; workspaces: { workspace: DeviceSource['workspace']; from: { key: string; name: string }; name: string }[]; by: { key: string; name: string } } | null>;
  /** The X-Wing half of a backup key, where a workspace here has it named; null where none does. */
  backupXwingOf(person: string, backup: string): Promise<string | null>;
  bootstrap(): unknown[] | undefined;
  log(m: string): void;
}

/** How often it looks at which workspaces the hub syncs: one may begin to (a link made, one joined) at any time. */
const LOOK_MS = 60_000;

export class HubMeeting {
  private point: MeetingPoint | null = null;
  private starting: Promise<void> | null = null;
  private closed = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** The places last announced, as one string: announced again only where they change (the DHT is asked each time). */
  private placed = '';

  constructor(private readonly p: HubMeetingPort) {}

  /** Started: the places looked at now, and every minute. */
  begin(): void {
    if (this.timer || this.closed) return;
    this.timer = setInterval(() => void this.refresh().catch((e: Error) => this.p.log(`meeting places: ${e.message}`)), LOOK_MS);
    this.timer.unref?.();
    void this.refresh().catch((e: Error) => this.p.log(`meeting places: ${e.message}`));
  }

  /** The places announced again where they changed; the listener started with the first of them. */
  async refresh(): Promise<void> {
    if (this.closed) return;
    const places = (await this.p.places().catch(() => [] as { workspace: string; backup: string }[])).map((p) => `${p.workspace}:${p.backup}`).sort().join();
    if (places === this.placed) return;
    if (this.point) {
      this.placed = places;
      return this.point.refresh();
    }
    if (!places) return;
    this.starting ??= this.start().then(() => void (this.placed = places)).finally(() => (this.starting = null));
    await this.starting;
  }

  private async start(): Promise<void> {
    const { listenAtMeeting, meetKeyPair } = await import('./peers/meeting.js');
    const { randomBytes } = await import('node:crypto');
    // A key pair of its own each time it starts: found by the places it announces, tied to nothing else of this device.
    const point = await listenAtMeeting({
      ...(this.p.bootstrap() ? { bootstrap: this.p.bootstrap() } : {}),
      keyPair: meetKeyPair(randomBytes(32)),
      backups: async () => [],
      places: () => this.p.places(),
      answer: (backup) => this.answer(backup),
      log: (m) => this.p.log(m),
    });
    if (this.closed) return void (await point.close());
    this.point = point;
  }

  private async answer(backup: string): Promise<MeetingAnswer | null> {
    const f = await this.p.meetingFor(backup);
    if (!f) return null;
    // Sealed to the backup key's X-Wing half alone (0871): where its person never named one, nothing is answered.
    const sealTo = await this.p.backupXwingOf(f.person, backup).catch(() => null);
    if (!sealTo) return null;
    return {
      met: { person: f.person, name: f.name, events: f.events, workspaces: f.workspaces, you: null, server: f.by, member: true },
      sealTo,
    };
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    await this.starting?.catch(() => undefined);
    const p = this.point;
    this.point = null;
    await p?.close().catch(() => undefined);
  }
}
