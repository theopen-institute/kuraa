// A report (0933): what a device said in its log, with what its page said and a line from its person, packed, sealed to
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
/** The most a sealed report may be, as an inbox takes it. */
export const REPORT_MOST = 16 * 1024 * 1024;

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

/** A report made now: the ends of `logs` (the first the log now, the others put aside), with what is given. */
export async function makeReport(logs: readonly string[], given: ReportGiven, home = homedir()): Promise<Report> {
  const kept: Report['logs'] = [];
  for (const [i, file] of logs.entries()) {
    const text = await tail(file, i === 0 ? LOG_TAIL : OLD_LOG_TAIL).catch(() => null);
    if (text !== null) kept.push({ name: basename(file), text: homeAsTilde(text, home) });
  }
  return {
    format: 1, made: new Date().toISOString(), why: given.why,
    ...(given.what?.trim() ? { what: given.what.trim().slice(0, WHAT_MOST) } : {}),
    device: given.device, workspaces: given.workspaces, logs: kept,
    console: given.console.slice(-CONSOLE_MOST).map((l) => homeAsTilde(l.slice(0, 4000), home)),
  };
}

/** A report packed: gzipped JSON where the runtime has gzip, else JSON, behind a byte saying which. */
export async function packReport(r: Report): Promise<Buffer> {
  const json = Buffer.from(JSON.stringify(r));
  return gzip ? Buffer.concat([Buffer.from([GZIPPED]), await gzip(json)]) : Buffer.concat([Buffer.from([PLAIN]), json]);
}

/** A report unpacked, or null where it is not one. */
export async function unpackReport(packed: Buffer): Promise<Report | null> {
  try {
    const kind = packed[0];
    const body = packed.subarray(1);
    const json = kind === GZIPPED ? (gunzip ? await gunzip(body) : null) : kind === PLAIN ? body : null;
    if (!json) return null;
    const r = JSON.parse(json.toString('utf8')) as Report;
    return r && r.format === 1 && Array.isArray(r.logs) ? r : null;
  } catch {
    return null;
  }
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
    const body = (await r.json().catch(() => null)) as { error?: string } | null;
    if (r.status === 404) throw new ReportNotSent(`${new URL(origin).host} takes no reports.`);
    if (!r.ok) throw new ReportNotSent(`${new URL(origin).host}: ${body?.error ?? r.statusText}`);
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
