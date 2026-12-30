// The hub's reports (0936): Send a report…, made of the device's logs (reports.ts) and sent, sealed, to where its person
// said (your settings' `reportsTo`), or given to the page to save as a file; and, where its person turned it on
// (`reportsDaily`), one sent each day and one after Kuraa stopped unexpectedly, by a file beside their identity saying
// whether it is running.
import { release, type as osType } from 'node:os';
import { dirname, join } from 'node:path';
import { JsonStore } from './json-store.js';
import { makeReport, packReport, ReportNotSent, reportsOrigin, sendReport, type LogApart, type Report, type ReportWhy } from './reports.js';
import { failedJoins } from './peers/index.js';
import type { YouSettings } from './you.js';
import type { HubWorkspace } from './hub-types.js';

/** How often the hub looks whether the day's report is due, and how long after its start it looks first. */
const LOOK_MS = 60 * 60_000;
const FIRST_LOOK_MS = 2 * 60_000;
/** How long between the day's reports. */
const DAY_MS = 24 * 60 * 60_000 - 10 * 60_000;

/** What the hub's reports are given of it. */
export interface HubReportsPort {
  /** The device's log files, the log now first (AppHubOptions.logs): none where the hub writes none. */
  readonly logs: readonly string[];
  /** Whether an unexpected stop is looked for (AppHubOptions.reportStops): the desktop app's, not a phone's, whose system ends it. */
  readonly stops: boolean;
  /** Whose hub this is (their identity's file): what the hub keeps of its reports is beside it. */
  readonly personFile: string;
  /** Your settings, with what the server keeping your identity sets for you (0699: where reports go); null where none are kept. */
  you(): Promise<YouSettings | null>;
  /** Your servers (0936), as each said just now: by name, where it takes reports (null: it takes none, or did not answer), and whether it answered. */
  places(): Promise<{ name: string; to: string | null; reached: boolean }[]>;
  deviceName(): Promise<string>;
  list(): HubWorkspace[];
  /** How each workspace open here stands, in a line each (0744); one that cannot be read says so. */
  health(): Promise<string[]>;
  /**
   * On a device others use too (0402, 0479): what tells their lines in the device's one log apart from this person's,
   * for a report to hold none of theirs (0998); null, or none, where the device keeps this person alone.
   */
  apart?(): Promise<LogApart | null>;
  version(): string | null;
  log(m: string): void;
  /** Tests': how reports are sent, and the time now. */
  fetch?: typeof fetch;
  now?: () => number;
}

/** What is kept of reports: whether Kuraa is running (set as it starts, unset as it stops), and when one was last sent by itself. */
interface Kept {
  running?: boolean;
  sent?: number;
}

/** A server of yours that takes reports (0936): its name, and where they go. */
export interface ReportPlace {
  name: string;
  to: string;
}

/** What a report is asked with: its person's words and what their page's console said. */
export interface ReportAsked {
  what?: string;
  console?: string[];
}

export class HubReports {
  private timer: ReturnType<typeof setInterval> | undefined;
  private first: ReturnType<typeof setTimeout> | undefined;
  /** Whether Kuraa stopped unexpectedly before this start, its report not sent yet. */
  private stoppedBefore = false;
  /** A look under way (a report being sent): the next waits for none, so none is sent twice. */
  private looking = false;

  constructor(private readonly p: HubReportsPort) {}

  private now(): number {
    return this.p.now?.() ?? Date.now();
  }

  /** What is kept of reports, beside their person's identity: in its turn, read and written whole (JsonStore, 1000 S6). */
  private readonly store = new JsonStore<Kept>(() => join(dirname(this.p.personFile), 'reports.json'), {
    private: true,
    read: (text) => {
      const v = text === null ? {} : (JSON.parse(text) as unknown);
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not what is kept of reports');
      return v as Kept;
    },
    write: (v) => `${JSON.stringify(v)}\n`,
  });

  private kept(): Promise<Kept> {
    return this.store.get().catch(() => ({}));
  }

  private async keep(change: Kept): Promise<void> {
    await this.store.change((now) => ({ ...now, ...change })).catch((e: Error) => this.p.log(`reports: ${e.message}`));
  }

  /** Begun as the hub's settings open: an unexpected stop before noted, and the day's report looked for. */
  async start(): Promise<void> {
    if (this.p.stops) {
      this.stoppedBefore = (await this.kept()).running === true;
      await this.keep({ running: true });
    }
    this.first = setTimeout(() => void this.sendDue(), FIRST_LOOK_MS);
    this.first.unref?.();
    this.timer = setInterval(() => void this.sendDue(), LOOK_MS);
    this.timer.unref?.();
  }

  /** Stopped as the hub stops, as expected: so its next start finds no unexpected stop. */
  async stop(): Promise<void> {
    clearTimeout(this.first);
    clearInterval(this.timer);
    if (this.p.stops) await this.keep({ running: false });
  }

  /** Your settings for reports: where they go (its origin, or null) and whether they are sent by themselves. */
  private async settings(): Promise<{ to: string | null; daily: boolean }> {
    const you = await this.p.you().catch(() => null);
    return { to: reportsOrigin(you?.reportsTo ?? ''), daily: you?.reportsDaily === true };
  }

  /** Sends what is due, where its person turned it on: the report of an unexpected stop, or the day's. One look at a time. */
  async sendDue(): Promise<void> {
    if (this.looking) return;
    this.looking = true;
    try {
      await this.lookNow();
    } finally {
      this.looking = false;
    }
  }

  private async lookNow(): Promise<void> {
    const s = await this.settings();
    if (!s.daily || !s.to) return;
    const why: ReportWhy | null = this.stoppedBefore ? 'stopped' : this.now() - ((await this.kept()).sent ?? 0) >= DAY_MS ? 'daily' : null;
    if (!why) return;
    try {
      const { id } = await sendReport(s.to, await packReport(await this.make(why, {})), this.p.fetch);
      this.stoppedBefore = false;
      await this.keep({ sent: this.now() });
      this.p.log(`reports: ${why === 'stopped' ? 'a report of the unexpected stop' : 'the day’s report'} sent to ${new URL(s.to).host} (${id})`);
    } catch (e) {
      this.p.log(`reports: not sent to ${new URL(s.to).host}: ${(e as Error).message}`);
    }
  }

  private async make(why: ReportWhy, asked: ReportAsked): Promise<Report> {
    const apart = (await this.p.apart?.()) ?? null;
    return makeReport(this.p.logs, {
      why, ...(asked.what ? { what: asked.what } : {}), console: asked.console ?? [],
      device: { name: await this.p.deviceName(), release: this.p.version(), platform: `${process.platform} ${process.arch}`, system: `${safe(osType)} ${safe(release)}` },
      workspaces: this.p.list().map((w) => ({ id: w.id, name: w.name })),
      // The joins that failed here lately, each with what it tried (0996): the process's, so none where others use the
      // device too (0998), whose they were not known.
      ...(apart ? {} : { joins: failedJoins() }),
      // Read whole, so only where a person asked: not each day, nor as it starts after a stop.
      ...(why === 'asked' ? { health: await this.p.health() } : {}),
    }, undefined, apart);
  }

  /** A report sent where your settings say (Send a report…): where, and the id it was kept by. */
  async send(asked: ReportAsked): Promise<{ to: string; id: string }> {
    // Your settings not read is not nowhere to send: said as it is, and in the log, where the report sent later is read.
    let you: YouSettings | null;
    try {
      you = await this.p.you();
    } catch (e) {
      this.p.log(`reports: not sent, as your settings could not be read: ${(e as Error).message}`);
      throw new ReportNotSent('Your settings could not be read just now. Try again in a moment.');
    }
    if (!you) {
      this.p.log('reports: not sent, as your settings are not open here yet');
      throw new ReportNotSent('Your settings are not open yet. Try again in a moment.');
    }
    const to = reportsOrigin(you.reportsTo ?? '');
    if (!to) throw new ReportNotSent('Say where reports go first.');
    const { id } = await sendReport(to, await packReport(await this.make('asked', asked)), this.p.fetch);
    this.p.log(`reports: a report sent to ${new URL(to).host} (${id})`);
    return { to: new URL(to).host, id };
  }

  /** Where reports may go (0936): your servers that take them, those that take none or did not answer (1026: listed, saying so), and where they go now (your setting, or your account server's). */
  async whereTo(): Promise<{ places: ReportPlace[]; without: { name: string; reached: boolean }[]; to: string | null }> {
    const [servers, s] = await Promise.all([this.p.places().catch(() => []), this.settings()]);
    return {
      places: servers.flatMap((p) => (p.to ? [{ name: p.name, to: p.to }] : [])),
      without: servers.flatMap((p) => (p.to ? [] : [{ name: p.name, reached: p.reached }])),
      to: s.to,
    };
  }

  /** A report as JSON, not sealed, for its person to read, save and send as they choose. */
  async asFile(asked: ReportAsked): Promise<Buffer> {
    return Buffer.from(`${JSON.stringify(await this.make('asked', asked), null, 1)}\n`);
  }
}

/** What the system says, or '' where it cannot (a runtime without it). */
function safe(f: () => string): string {
  try {
    return f();
  } catch {
    return '';
  }
}
