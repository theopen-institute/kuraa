// A report (0936): what a device said in its log, with what its page said and a line from its person, packed, sealed to
// a reports inbox's key and sent to it, for whoever reads that inbox to find what went wrong. Made by the hub
// (hub-reports.ts); kept and opened by a server's inbox (core/server's reports.ts, `kuraa server reports`).
//
// What is sent is the logs as they are, with the home folder said as `~`: they name workspaces, folders, files and
// devices, never what a document says. Sealed with X-Wing (0755) to the inbox's key, so the inbox's server keeps nothing it
// can read, unless it is the one that holds the key.
import { open, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename } from 'node:path';
import * as zlib from 'node:zlib';
import { promisify } from 'node:util';
import { absent } from './base/files.js';
import { isXwing, REPORT_PURPOSE, xwingSeal } from './signerCore.js';

/** How a report is packed: 1 as gzipped JSON, 0 as JSON (a runtime with no gzip). */
const GZIPPED = 1;
const PLAIN = 0;
/** The most of a device's log a report takes, from its end: the first file's (the log now), and each one after (put aside). */
export const LOG_TAIL = 4 * 1024 * 1024;
export const OLD_LOG_TAIL = 1024 * 1024;
/** The most lines of the page's console a report takes, and of its person's own words. */
export const CONSOLE_MOST = 500;
export const WHAT_MOST = 2000;
/** The most of a failed join's report kept in a report (0996). */
export const JOIN_MOST = 20_000;
/** The most a sealed report may be, as an inbox takes it. */
export const REPORT_MOST = 16 * 1024 * 1024;
/**
 * The most a report may be unpacked (0969, S-5): four times what one made here takes (its logs' ends, its console), and
 * where a stranger's gzipped zeros stop, as the inbox's key is public and anyone may send one.
 */
export const REPORT_UNPACKED_MOST = 64 * 1024 * 1024;

/** Why a report was made: asked for, the day's, or after Kuraa stopped unexpectedly. */
export type ReportWhy = 'asked' | 'daily' | 'stopped';

/** What a report holds, as it is opened. */
export interface Report {
  format: 1;
  /** When it was made (ISO). */
  made: string;
  why: ReportWhy;
  /** What its person said happened, if anything. */
  what?: string;
  /** The device: its name, the release it runs (null from the repository), its platform and system. */
  device: { name: string; release: string | null; platform: string; system: string };
  /** The workspaces open on it, by id and name. */
  workspaces: { id: string; name: string }[];
  /** Each log file's end, by its name. */
  logs: { name: string; text: string }[];
  /** What the page said on its console (warnings and errors), last lines first kept. */
  console: string[];
  /** The reports of the last joins that failed on it (0996, joinReport.ts), oldest first: none, where none did. */
  joins?: string[];
  /** How each workspace open on it stands, in a line of counts (0744), where a person asked for the report. */
  health?: string[];
}

/** What a report is made of, but its logs. */
export type ReportGiven = Omit<Report, 'format' | 'made' | 'logs'>;

const gzip = typeof zlib.gzip === 'function' ? promisify(zlib.gzip) : null;
const gunzip = typeof zlib.gunzip === 'function' ? promisify(zlib.gunzip) : null;

/** The end of a file, at most `most` bytes of it, from a line's start; null where there is no such file. */
async function tail(file: string, most: number): Promise<string | null> {
  const size = await stat(file).then((s) => s.size, (e: unknown) => absent(e, null));
  if (size === null) return null;
  const from = Math.max(0, size - most);
  const h = await open(file, 'r');
  try {
    const bytes = Buffer.alloc(size - from);
    await h.read(bytes, 0, bytes.length, from);
    const text = bytes.toString('utf8');
    // A line cut at its start left out.
    return from > 0 ? text.slice(text.indexOf('\n') + 1) : text;
  } finally {
    await h.close();
  }
}

/** Text with the home folder said as `~`: a person's account name is in it, and nothing else is learned by it. */
export function homeAsTilde(text: string, home = homedir()): string {
  return home && home.length > 1 ? text.split(home).join('~') : text;
}

/**
 * On a device several people use (0402, 0479), what tells the others' lines in its one log apart from those of the
 * person making a report (0998): theirs, by the tags their hub's lines carry, and the others' workspaces.
 */
export interface LogApart {
  /** The reporting person's: their workspaces' ids, and how the log names their settings (youStore's settingsLogTag). */
  mine: { workspaces: readonly string[]; settings: readonly string[] };
  /** The workspaces the device's other people list, by id and folder. */
  theirs: readonly { id: string; dir: string }[];
}

/** A line's start, as the log writes it (deviceEntry.ts's keepConsole): its time. A line without one goes on the one before (a stack's). */
const LINE_START = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/;

/**
 * A log without the lines of the device's other people (0998): those that carry, in brackets, a workspace's id that
 * another lists and the reporting person does not, or settings named as not theirs (`your settings, <folder>`), and
 * those that name another's workspace's folder; with each the lines that go on it (a stack). The rest is kept: the
 * reporting person's, and the device's own (its app's, and a hub's lines that name no workspace).
 */
export function withoutOthers(text: string, apart: LogApart): string {
  const mine = new Set(apart.mine.workspaces);
  const ids = new Set(apart.theirs.map((w) => w.id).filter((id) => !mine.has(id)));
  const dirs = apart.theirs.filter((w) => ids.has(w.id) && w.dir).map((w) => w.dir);
  const settings = new Set(apart.mine.settings);
  const theirs = (line: string): boolean => {
    for (const [, tag] of line.matchAll(/\[([^\]\n]*)\]/g)) {
      if (ids.has(tag!)) return true;
      if (tag!.startsWith('your settings') && !settings.has(tag!)) return true;
    }
    return dirs.some((d) => line.includes(d));
  };
  let dropping = false;
  return text.split(/(?<=\n)/).filter((line) => {
    if (LINE_START.test(line) || !dropping) dropping = theirs(line);
    return !dropping;
  }).join('');
}

/**
 * A report made now: the ends of `logs` (the first the log now, the others put aside), with what is given; on a device
 * others use too, without their lines (`apart`, 0998).
 */
export async function makeReport(logs: readonly string[], given: ReportGiven, home = homedir(), apart: LogApart | null = null): Promise<Report> {
  const kept: Report['logs'] = [];
  for (const [i, file] of logs.entries()) {
    const text = await tail(file, i === 0 ? LOG_TAIL : OLD_LOG_TAIL).catch(() => null);
    if (text !== null) kept.push({ name: basename(file), text: homeAsTilde(apart ? withoutOthers(text, apart) : text, home) });
  }
  return {
    format: 1, made: new Date().toISOString(), why: given.why,
    ...(given.what?.trim() ? { what: given.what.trim().slice(0, WHAT_MOST) } : {}),
    device: given.device, workspaces: given.workspaces, logs: kept,
    console: given.console.slice(-CONSOLE_MOST).map((l) => homeAsTilde(l.slice(0, 4000), home)),
    ...(given.joins?.length ? { joins: given.joins.map((j) => homeAsTilde(j.slice(0, JOIN_MOST), home)) } : {}),
    ...(given.health?.length ? { health: given.health } : {}),
  };
}

/** A report packed: gzipped JSON where the runtime has gzip, else JSON, behind a byte saying which. */
export async function packReport(r: Report): Promise<Buffer> {
  const json = Buffer.from(JSON.stringify(r));
  return gzip ? Buffer.concat([Buffer.from([GZIPPED]), await gzip(json)]) : Buffer.concat([Buffer.from([PLAIN]), json]);
}

/**
 * A report unpacked, or null where it is not one: at most REPORT_UNPACKED_MOST, each field as a report has it, and its
 * text fit to print (`printable`), as whoever sent it may be anyone (0969, S-5).
 */
export async function unpackReport(packed: Buffer): Promise<Report | null> {
  try {
    const kind = packed[0];
    const body = packed.subarray(1);
    const json = kind === GZIPPED ? (gunzip ? await gunzip(body, { maxOutputLength: REPORT_UNPACKED_MOST }) : null) : kind === PLAIN && body.length <= REPORT_UNPACKED_MOST ? body : null;
    if (!json) return null;
    return reportOf(JSON.parse(json.toString('utf8')));
  } catch {
    return null;
  }
}

const WHYS: readonly ReportWhy[] = ['asked', 'daily', 'stopped'];

/** A report as JSON gives it, each field checked and its text made printable; null where it is not one. */
function reportOf(v: unknown): Report | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const why = WHYS.find((w) => w === o.why);
  if (o.format !== 1 || !Array.isArray(o.logs) || !why) return null;
  const d = (o.device && typeof o.device === 'object' ? o.device : {}) as Record<string, unknown>;
  const text = (x: unknown, none = ''): string => (typeof x === 'string' ? printable(x) : none);
  const items = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((i): i is Record<string, unknown> => !!i && typeof i === 'object') : []);
  return {
    format: 1, made: text(o.made, '(not said)'), why,
    ...(typeof o.what === 'string' ? { what: printable(o.what) } : {}),
    device: { name: text(d.name, '(not said)'), release: typeof d.release === 'string' ? printable(d.release) : null, platform: text(d.platform), system: text(d.system) },
    workspaces: items(o.workspaces).filter((w) => typeof w.id === 'string' && typeof w.name === 'string').map((w) => ({ id: printable(w.id as string), name: printable(w.name as string) })),
    logs: items(o.logs).filter((l) => typeof l.name === 'string' && typeof l.text === 'string').map((l) => ({ name: printable(l.name as string), text: printable(l.text as string) })),
    console: (Array.isArray(o.console) ? o.console : []).filter((l): l is string => typeof l === 'string').map(printable),
    ...(Array.isArray(o.joins) && o.joins.length ? { joins: o.joins.filter((j): j is string => typeof j === 'string').map(printable) } : {}),
    ...(Array.isArray(o.health) && o.health.length ? { health: o.health.filter((l): l is string => typeof l === 'string').map(printable) } : {}),
  };
}

/**
 * Text fit to print to a terminal (0969, S-5): new lines and tabs kept (a log's lines), every other control character
 * (C0 and C1: escape sequences that set a terminal's clipboard, make links or rewrite the screen; a lone carriage return)
 * and those that turn text around (0121) or break lines unseen said as their code, `\u{1b}`, never sent as they are.
 */
export function printable(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`);
}

/** A packed report sealed to an inbox's key (hex X-Wing), for reports alone. */
export function sealReport(key: string, packed: Buffer): Buffer {
  if (!isXwing(key) || !/^[0-9a-f]+$/.test(key)) throw new Error('That inbox’s key is not one reports are sealed to.');
  return xwingSeal(Buffer.from(key, 'hex'), packed, REPORT_PURPOSE);
}

/**
 * Where reports go, from what its person gave (a server's address, `kuraa.example.org` or `https://…`): its origin,
 * over HTTPS (plain HTTP to this computer alone, for trying it out); null where it is not one.
 */
export function reportsOrigin(given: string): string | null {
  const t = given.trim();
  if (!t) return null;
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(t) ? t : `https://${t}`);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
    return u.origin;
  } catch {
    return null;
  }
}

/** Why a report was not sent, said to its person. */
export class ReportNotSent extends Error {}

/** A packed report sealed to the inbox at `origin` and sent there: the id it was kept by. */
export async function sendReport(origin: string, packed: Buffer, f: typeof fetch = fetch): Promise<{ id: string }> {
  const asked = async (path: string, init?: RequestInit): Promise<unknown> => {
    let r: Response;
    try {
      r = await f(`${origin}${path}`, { ...init, signal: AbortSignal.timeout(60_000) });
    } catch (e) {
      throw new ReportNotSent(`${new URL(origin).host} did not answer (${(e as Error).message}).`);
    }
    // Its refusal in words: a server's component's (1001: `{ error: { code, message } }`), or one before it (`{ error }`).
    const body = (await r.json().catch(() => null)) as { error?: string | { message?: string } } | null;
    if (r.status === 404) throw new ReportNotSent(`${new URL(origin).host} takes no reports.`);
    const said = typeof body?.error === 'string' ? body.error : body?.error?.message;
    if (!r.ok) throw new ReportNotSent(`${new URL(origin).host}: ${said ?? r.statusText}`);
    return body;
  };
  const { key } = ((await asked('/reports/key')) ?? {}) as { key?: unknown };
  if (typeof key !== 'string') throw new ReportNotSent(`${new URL(origin).host} gave no key for reports.`);
  const sealed = sealReport(key, packed);
  if (sealed.length > REPORT_MOST) throw new ReportNotSent('The report is too large to send.');
  const { id } = ((await asked('/reports', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(sealed) })) ?? {}) as { id?: unknown };
  if (typeof id !== 'string') throw new ReportNotSent(`${new URL(origin).host} did not say it kept the report.`);
  return { id };
}
