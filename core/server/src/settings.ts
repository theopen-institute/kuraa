// A server's settings, changed from the app by its owner (decision 0638): kept in `settings.json` in its folder, read
// as it starts. A flag on its command line wins over what is kept here, and the app shows such a setting as fixed there;
// `autoUpdate` alone is the other way about, as the service it was installed as gives --auto-update to every start.
//
// What may be set here is what cannot cut the app off from the server: its name, accounts and their mail, what server devices
// keep, how long a removed workspace's copy is kept, and whether it looks for updates and takes them itself. Its ports, addresses, certificates
// and folder stay on its command line.
//
// A setting saved takes effect as the server next starts (the app offers to restart it, where a service starts it
// again). One that would stop it starting (accounts with no mail) is refused as it is saved, and said and left out if
// it is found so as it starts: nothing set from the app keeps the server from starting.
import { statSync } from 'node:fs';
import { totalmem } from 'node:os';
import { join } from 'node:path';
import * as z from 'zod';
import { readIfThereSync, writePrivate, type ServerSettingKey, type ServerSettingsChange, type ServerSettingsChanged, type ServerSettingsShown, type ServerSmtpShown } from '@kuraa-writer/host';
import { isMailFrom, smtpMailer } from './mail.js';

/** What may be set from the app, as kept. */
export interface ServerSettings {
  /** What it is called to people: in pairing words, on its sign-in page, in the app (default: its domain or computer). */
  name?: string;
  /** Accounts (0611), with what they need: the addresses allowed (none: any), the mail's sender and its SMTP server. */
  accounts?: boolean;
  accountDomains?: string[];
  /** Accounts made only by those its owner invites (0642). */
  accountsByInvitation?: boolean;
  /** The workspaces of the people with accounts kept here, as its owner's and admins' are (0697). */
  accountsKeepWorkspaces?: boolean;
  mailFrom?: string;
  /** An smtp:// or smtps:// address, its user and password in it. Never said back to the app, only where it goes. */
  smtp?: string;
  /**
   * Who may make it one of their devices and use it from a browser (0950): anyone using Kuraa (0952 amended, 0.37), its
   * owner and admins alone, or no one; absent, anyone in a workspace it holds as well. People with accounts here are the
   * Accounts setting's, and always may.
   */
  devicesFor?: DevicesFor;
  /** The memory each server device's process may take for its JavaScript, in MiB (0795): one person's never all the server's. */
  deviceMemory?: number;
  /** How long a workspace's copy is kept once its owner takes the server out (0112). */
  keepRemovedDays?: number;
  /** Whether it looks for newer releases on its own (1147): absent, it does. Off, only as its owner asks, and it does not update itself. */
  lookForUpdates?: boolean;
  /** Whether a release updates itself (0052, 0284). */
  autoUpdate?: boolean;
  /**
   * Reports taken (0936): never kept here, but as the reports inbox's option (1001 §5: server-reports' `takes`, in
   * `componentOptions`), in effect at once; a key of the app's changes alone.
   */
  reports?: boolean;
  /**
   * The server's own components (1001 §2), on or off by their ids, as whoever runs it set them: in effect as it next
   * starts. One not named is as its manifest says (`onByDefault`), else off. Kept through every change from the app,
   * which does not set it yet (where it is drawn there is 1001's Not decided).
   */
  components?: { [id: string]: boolean };
  /**
   * Its own components' options (1001 §4), by their ids, as whoever runs it set them (`kuraa server components <id>
   * <option>=<value>`): each checked by its manifest's `options` as its part is given them (the host's component-options.ts). A part reads
   * them as it works, so a change is in effect as it next reads them; what it reads as it starts, as the server next starts.
   */
  componentOptions?: { [id: string]: { [option: string]: string | number | boolean | string[] } };
}

export type SettingKey = ServerSettingKey;

/** The reports inbox (0936), a component of the server's (1001 §5): whether it takes reports is its option `takes`. */
const REPORTS = 'server-reports';
/** Whether its reports inbox takes reports, as its settings keep it (1001 §5). */
export const reportsTaken = (s: ServerSettings): boolean => s.componentOptions?.[REPORTS]?.takes === true;
/** Who may use it as one of their devices (0950), besides people with accounts: `members` the default, never kept. */
export type DevicesFor = 'anyone' | 'members' | 'admins' | 'none';

/** Who is asking for a server device, as far as `mayHaveDevice` asks: each looked up only where the rule needs it. */
export interface DeviceAsker {
  /** Whether they are this server's owner or an admin (0451). */
  role(): boolean;
  /** Whether they have an account here. */
  account(): Promise<boolean>;
  /** Whether they are in a workspace this server holds. */
  member(): Promise<boolean>;
}

/**
 * Who may have this server as one of their devices (0950), as its owner says (`devicesFor`, `members` the default):
 * written once (1000 S7), asked as one is made for someone (`make`) and as it is used (`use`). Anyone using Kuraa, where
 * it says so. Made: by its owner and admins, unless it says no one; by anyone in a workspace it holds, by default. Used:
 * by whoever it was made for, by default (being in a workspace is asked as it is made, not again); where it says no one,
 * or admins, by those with an account here (whose account is their server device, 0713), and by its owner and admins
 * where it says admins.
 */
export async function mayHaveDevice(devicesFor: DevicesFor | undefined, asked: 'make' | 'use', who: DeviceAsker): Promise<boolean> {
  const d = devicesFor ?? 'members';
  if (d === 'anyone') return true;
  if (asked === 'use') return d === 'members' || (await who.account()) || (d === 'admins' && who.role());
  if (d === 'none') return false;
  if (who.role()) return true;
  return d === 'members' && (await who.member());
}
export type { ServerSettingsChange, ServerSettingsShown };
export const SETTING_KEYS: readonly SettingKey[] = ['name', 'accounts', 'accountDomains', 'accountsByInvitation', 'accountsKeepWorkspaces', 'mailFrom', 'smtp', 'devicesFor', 'deviceMemory', 'keepRemovedDays', 'lookForUpdates', 'autoUpdate', 'reports'];
/** Accounts' own: given on the command line (--accounts), all of them are the command line's. */
export const ACCOUNT_KEYS: readonly SettingKey[] = ['accounts', 'accountDomains', 'accountsByInvitation', 'accountsKeepWorkspaces', 'mailFrom', 'smtp'];

/** A change made, kept with the settings: when, by whom, which (never what to: a password is among them). */
export type SettingsChanged = ServerSettingsChanged;

/** How many changes are kept to show. */
const CHANGES_KEPT = 20;
/** Changes by one person this close together are one line (0947): the app saves each setting as it is changed. */
const CHANGES_MERGED_MS = 10 * 60_000;
export const DEFAULT_KEEP_REMOVED_DAYS = 7;
/** The least and most a server device's process may be given (deviceMemory), in MiB. */
export const DEVICE_MEMORY_LEAST = 256;
export const DEVICE_MEMORY_MOST = 65_536;

/**
 * The memory a server device's process may take for its JavaScript (V8's old space, `--max-old-space-size`), in MiB,
 * unless its owner says (0795: `--device-memory`, or from the app): a quarter of the computer's, between 512 MiB and 2 GiB.
 */
export function defaultDeviceMemory(): number {
  return Math.max(512, Math.min(2048, Math.floor(totalmem() / 1024 ** 2 / 4)));
}
/** How long a test mail is waited for. */
const TEST_MAIL_MS = 12_000;

/** An SMTP server as the app is shown it: the parts, its password said only as there or not. */
export type SmtpShown = ServerSmtpShown;

const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const DOMAIN = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

/** A change, as the server takes it from the app: anything else refused. */
export const settingsChange = z.object({
  name: z.string().trim().min(1).max(80).nullable().optional(),
  accounts: z.boolean().optional(),
  accountDomains: z.array(z.string().trim().toLowerCase().regex(DOMAIN, 'Not a domain')).max(20).optional(),
  accountsByInvitation: z.boolean().optional(),
  accountsKeepWorkspaces: z.boolean().optional(),
  mailFrom: z.string().trim().max(300).refine(isMailFrom, 'Not an address to send mail from (kuraa@example.org, or "Kuraa <kuraa@example.org>")').nullable().optional(),
  smtp: z.object({
    host: z.string().trim().regex(HOST, 'Not a mail server’s address'),
    port: z.number().int().min(1).max(65535),
    user: z.string().max(300),
    password: z.string().max(1000).optional(),
    secure: z.boolean().optional(),
  }).nullable().optional(),
  devicesFor: z.enum(['anyone', 'members', 'admins', 'none']).optional(),
  deviceMemory: z.number().int().min(DEVICE_MEMORY_LEAST).max(DEVICE_MEMORY_MOST).nullable().optional(),
  keepRemovedDays: z.number().int().min(0).max(3650).optional(),
  lookForUpdates: z.boolean().optional(),
  autoUpdate: z.boolean().optional(),
  reports: z.boolean().optional(),
}).strict();

/** An SMTP server's address made from its parts: its user and password encoded, as a URL needs. */
export function smtpAddress(s: { host: string; port: number; user: string; password: string; secure?: boolean }): string {
  const who = s.user ? `${encodeURIComponent(s.user)}${s.password ? `:${encodeURIComponent(s.password)}` : ''}@` : '';
  return `${s.secure ? 'smtps' : 'smtp'}://${who}${s.host}:${s.port}`;
}

/** An SMTP server's address in its parts; null where it is not one. */
export function smtpParts(url: string): (SmtpShown & { passwordText: string }) | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'smtp:' && u.protocol !== 'smtps:') return null;
    const secure = u.protocol === 'smtps:';
    const password = decodeURIComponent(u.password);
    return { host: u.hostname, port: Number(u.port) || (secure ? 465 : 587), user: decodeURIComponent(u.username), secure, password: !!password, passwordText: password };
  } catch {
    return null;
  }
}

interface Kept {
  v: 1;
  settings: ServerSettings;
  changes: SettingsChanged[];
}

const keptShape = z.object({
  name: z.string().min(1).max(80).optional().catch(undefined),
  accounts: z.boolean().optional().catch(undefined),
  accountDomains: z.array(z.string()).optional().catch(undefined),
  accountsByInvitation: z.boolean().optional().catch(undefined),
  accountsKeepWorkspaces: z.boolean().optional().catch(undefined),
  mailFrom: z.string().optional().catch(undefined),
  smtp: z.string().optional().catch(undefined),
  devicesFor: z.enum(['anyone', 'admins', 'none']).optional().catch(undefined),
  deviceMemory: z.number().int().min(DEVICE_MEMORY_LEAST).max(DEVICE_MEMORY_MOST).optional().catch(undefined),
  keepRemovedDays: z.number().int().min(0).optional().catch(undefined),
  lookForUpdates: z.boolean().optional().catch(undefined),
  autoUpdate: z.boolean().optional().catch(undefined),
  components: z.record(z.string().max(100), z.boolean()).optional().catch(undefined),
  componentOptions: z.record(z.string().max(100), z.record(z.string().max(40), z.union([z.string().max(4096), z.number(), z.boolean(), z.array(z.string().max(4096)).max(100)]))).optional().catch(undefined),
});

const fileOf = (data: string) => join(data, 'settings.json');

/**
 * What is kept in a server's folder: its settings, and the changes made to them. Nothing where there is no file. A file
 * there that cannot be read, or not as settings (a typo made by hand), is thrown, saying which and why: never taken for
 * none, which started the server with accounts off and every setting at its default, and wrote them over at the next
 * change (0832).
 */
export function readServerSettings(data: string): Kept {
  const file = fileOf(data);
  const text = readIfThereSync(file);
  if (text === null) return { v: 1, settings: {}, changes: [] };
  try {
    const v = JSON.parse(text) as Partial<Kept>;
    if (!v || typeof v !== 'object') throw new Error('not an object');
    const settings = Object.fromEntries(Object.entries(keptShape.parse(v.settings ?? {})).filter(([, x]) => x !== undefined)) as ServerSettings;
    const changes = (Array.isArray(v.changes) ? v.changes : []).filter((c): c is SettingsChanged => !!c && typeof c.at === 'number' && !!c.by && typeof c.by.id === 'string' && typeof c.by.name === 'string' && Array.isArray(c.what))
      .map((c) => ({ ...c, what: c.what.filter((k) => (SETTING_KEYS as readonly string[]).includes(k)) })).filter((c) => c.what.length).slice(0, CHANGES_KEPT);
    return { v: 1, settings, changes };
  } catch (e) {
    const why = e instanceof z.ZodError ? (e.issues[0] ? `${e.issues[0].path.join('.') || 'settings'}: ${e.issues[0].message}` : 'not settings') : (e as Error).message;
    throw new Error(`The server's settings (${file}) could not be read (${why}). Put it right, or move it away to start with the defaults: nothing was changed.`, { cause: e });
  }
}

/** Its components as kept (1001): on or off, and their options, by id. */
export interface ComponentsKept {
  on: NonNullable<ServerSettings['components']>;
  options: NonNullable<ServerSettings['componentOptions']>;
}

/** The settings file as last read for its components, by when it changed: read again only once it has. */
const componentsRead = new Map<string, { stamp: string; kept: ComponentsKept }>();

/**
 * Its components as kept now (1001 §4), read again only where the file changed since (a part reads its options as it
 * works: `kuraa server components` changes them from another process). A file that cannot be read now: as last read.
 */
export function componentsKept(data: string): ComponentsKept {
  const file = fileOf(data);
  let stamp: string;
  try {
    const s = statSync(file);
    stamp = `${s.mtimeMs} ${s.size} ${s.ino}`;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') return componentsRead.get(file)?.kept ?? { on: {}, options: {} };
    stamp = 'none';
  }
  const was = componentsRead.get(file);
  if (was?.stamp === stamp) return was.kept;
  try {
    const s = readServerSettings(data).settings;
    const kept = { on: s.components ?? {}, options: s.componentOptions ?? {} };
    componentsRead.set(file, { stamp, kept });
    return kept;
  } catch {
    return was?.kept ?? { on: {}, options: {} };
  }
}

/**
 * A component of its own turned on or off (null: as its manifest says), and its options, or those of one that runs code
 * (codeComponents.ts), set (null: unset), kept with its settings (1001 §4: `kuraa server components`). The rest kept as
 * it is.
 */
export async function keepComponent(data: string, id: string, change: { on?: boolean | null; options?: { [option: string]: string | number | boolean | string[] | null } }): Promise<ComponentsKept> {
  const kept = readServerSettings(data);
  const settings: ServerSettings = { ...kept.settings };
  if (change.on !== undefined) {
    const on = { ...settings.components };
    if (change.on === null) delete on[id];
    else on[id] = change.on;
    if (Object.keys(on).length) settings.components = on;
    else delete settings.components;
  }
  if (change.options) {
    const all = { ...settings.componentOptions };
    const mine = { ...all[id] };
    for (const [k, v] of Object.entries(change.options)) {
      if (v === null) delete mine[k];
      else mine[k] = v;
    }
    if (Object.keys(mine).length) all[id] = mine;
    else delete all[id];
    if (Object.keys(all).length) settings.componentOptions = all;
    else delete settings.componentOptions;
  }
  await writePrivate(fileOf(data), `${JSON.stringify({ v: 1, settings, changes: kept.changes } satisfies Kept, null, 1)}\n`);
  return { on: settings.components ?? {}, options: settings.componentOptions ?? {} };
}

/** What the server starts with: what is kept, but what cannot be used, said and left out. */
export function startingSettings(data: string, o: { web: boolean; log?: (m: string) => void }): ServerSettings {
  const s = { ...readServerSettings(data).settings };
  if (s.accounts) {
    if (!o.web) {
      o.log?.('settings: accounts are on, but this server has no web side (--web-domain): left off');
      delete s.accounts;
    } else if (!s.smtp || !s.mailFrom) {
      o.log?.('settings: accounts are on, but no mail server or sender is set: left off until both are (Settings › You › Your servers, in the app)');
      delete s.accounts;
    }
  }
  return s;
}

export interface SettingsOptions {
  data: string;
  /** Given on its command line, which wins. */
  fixed: SettingKey[];
  /** What it started with, flags and kept settings together: the fixed ones shown as they are. */
  applied: ServerSettings;
  web: boolean;
  /** Its accounts have a recovery key (0709), given as it started: a passcode mailed restores an account. */
  accountsRecovery?: boolean;
  released: boolean;
  /** Where a service starts it again: how it stops to be started again (saving everything first). */
  restart?: () => void;
  log?: (m: string) => void;
}

/** A server's settings while it runs: shown to its owner and admins, changed by its owner. */
export class ServerSettingsFile {
  /** As kept when it started: what is saved since is pending. */
  private readonly atStart: ServerSettings;

  constructor(private readonly o: SettingsOptions) {
    this.atStart = readServerSettings(o.data).settings;
  }

  get canRestart(): boolean {
    return !!this.o.restart;
  }

  /** Stop to be started again by its service; refused where nothing would start it again. */
  restart(): void {
    if (!this.o.restart) throw new Error('This server was started by hand: restart it where it runs');
    this.o.restart();
  }

  /** What is in use or will be: a fixed setting as the command line gave it, else as saved. */
  private now(): ServerSettings {
    const kept = readServerSettings(this.o.data).settings;
    const out: ServerSettings = { ...kept };
    for (const k of this.o.fixed) {
      const v = this.o.applied[k];
      if (v === undefined) delete out[k];
      else (out as Record<string, unknown>)[k] = v;
    }
    return out;
  }

  shown(): ServerSettingsShown {
    const kept = readServerSettings(this.o.data);
    const s = this.now();
    const smtp = s.smtp ? smtpParts(s.smtp) : null;
    const pending = SETTING_KEYS.filter((k) => k !== 'reports' && !this.o.fixed.includes(k) && JSON.stringify(kept.settings[k] ?? null) !== JSON.stringify(this.atStart[k] ?? null));
    return {
      name: s.name ?? null,
      accounts: !!s.accounts,
      accountDomains: s.accountDomains ?? [],
      accountsByInvitation: !!s.accountsByInvitation,
      accountsKeepWorkspaces: !!s.accountsKeepWorkspaces,
      accountsRecovery: !!this.o.accountsRecovery,
      mailFrom: s.mailFrom ?? null,
      smtp: smtp ? { host: smtp.host, port: smtp.port, user: smtp.user, secure: smtp.secure, password: smtp.password } : null,
      devicesFor: s.devicesFor ?? 'members',
      // Anyone using Kuraa understood here (0.37): an app offers it only to a server that says so, as one before refuses it.
      devicesForAnyone: true,
      deviceMemory: s.deviceMemory ?? defaultDeviceMemory(),
      keepRemovedDays: s.keepRemovedDays ?? DEFAULT_KEEP_REMOVED_DAYS,
      lookForUpdates: s.lookForUpdates !== false,
      autoUpdate: s.autoUpdate ?? !!this.o.applied.autoUpdate,
      reports: reportsTaken(kept.settings),
      fixed: [...this.o.fixed].filter((k) => k !== 'reports'),
      web: this.o.web,
      released: this.o.released,
      pending,
      canRestart: this.canRestart,
      changes: kept.changes,
    };
  }

  /**
   * A change from the app, by the owner: refused where it touches a setting given on the command line, or would leave
   * accounts on without mail; else kept, with who made it, for the next start. What is shown then.
   */
  async change(given: unknown, by: { id: string; name: string }): Promise<ServerSettingsShown> {
    const parsed = settingsChange.safeParse(given);
    if (!parsed.success) throw new Error(`Not a change this server takes: ${parsed.error.issues[0]?.message ?? 'unreadable'}`);
    const c = parsed.data as ServerSettingsChange;
    const asked = Object.keys(c) as SettingKey[];
    const fixed = asked.filter((k) => k !== 'reports' && this.o.fixed.includes(k));
    if (fixed.length) throw new Error(`Set on the server’s command line, so changed only there: ${fixed.join(', ')}`);
    const kept = readServerSettings(this.o.data);
    const next: ServerSettings = { ...kept.settings };
    const set = <K extends SettingKey>(k: K, v: ServerSettings[K] | null | undefined) => {
      if (v === undefined) return;
      if (v === null) delete next[k];
      else next[k] = v;
    };
    set('name', c.name);
    set('accounts', c.accounts);
    if (c.accountDomains !== undefined) set('accountDomains', c.accountDomains.length ? [...new Set(c.accountDomains)] : null);
    if (c.accountsByInvitation !== undefined) set('accountsByInvitation', c.accountsByInvitation || null);
    if (c.accountsKeepWorkspaces !== undefined) set('accountsKeepWorkspaces', c.accountsKeepWorkspaces || null);
    set('mailFrom', c.mailFrom);
    if (c.smtp === null) delete next.smtp;
    else if (c.smtp) {
      // The password left out: the one kept, where the server is the same one, by the same user.
      const before = next.smtp ? smtpParts(next.smtp) : null;
      const same = before && before.host === c.smtp.host.toLowerCase() && before.user === c.smtp.user;
      const password = c.smtp.password ?? (same ? before.passwordText : '');
      next.smtp = smtpAddress({ ...c.smtp, host: c.smtp.host.toLowerCase(), password });
    }
    // Anyone in its workspaces, the default, kept as none.
    if (c.devicesFor !== undefined) set('devicesFor', c.devicesFor === 'members' ? null : c.devicesFor);
    set('deviceMemory', c.deviceMemory);
    set('keepRemovedDays', c.keepRemovedDays);
    // Looking, the default, kept as none.
    if (c.lookForUpdates !== undefined) set('lookForUpdates', c.lookForUpdates ? null : false);
    set('autoUpdate', c.autoUpdate);
    if (next.accounts) {
      if (!this.o.web) throw new Error('Accounts need a web side: start the server with --web-domain');
      if (!next.smtp || !next.mailFrom) throw new Error('Set a mail server and a sender address first');
    }
    // Reports (0936): taken or not at once, as the reports inbox's option (1001 §5), read by it as it works.
    const reportsNow = c.reports !== undefined && c.reports !== reportsTaken(kept.settings);
    if (reportsNow && c.reports && !this.o.web) throw new Error('Reports need a web side: start the server with --web-domain');
    const what = SETTING_KEYS.filter((k) => k !== 'reports' && JSON.stringify(next[k] ?? null) !== JSON.stringify(kept.settings[k] ?? null));
    if (reportsNow) {
      next.componentOptions = { ...next.componentOptions, [REPORTS]: { ...next.componentOptions?.[REPORTS], takes: !!c.reports } };
      what.push('reports');
      this.o.log?.(`settings: ${by.name} (${by.id.slice(0, 8)}) turned reports ${c.reports ? 'on' : 'off'}`);
    }
    if (!what.length) return this.shown();
    // One sitting's changes by the same person, one line (0947): their keys together, at the last one's time.
    const last = kept.changes[0];
    const now = Date.now();
    const merged = last && last.by.id === by.id && now - last.at < CHANGES_MERGED_MS;
    const changed = merged ? SETTING_KEYS.filter((k) => what.includes(k) || last.what.includes(k)) : what;
    const changes = [{ at: now, by: { id: by.id, name: by.name.slice(0, 200) }, what: changed }, ...kept.changes.slice(merged ? 1 : 0)].slice(0, CHANGES_KEPT);
    await writePrivate(fileOf(this.o.data), `${JSON.stringify({ v: 1, settings: next, changes } satisfies Kept, null, 1)}\n`);
    const later = what.filter((k) => k !== 'reports');
    if (later.length) this.o.log?.(`settings: ${by.name} (${by.id.slice(0, 8)}) changed ${later.join(', ')}: in effect once the server starts again`);
    return this.shown();
  }

  /** A mail sent by the mail server set (saved, or the command line's), to see that it works: why not, where it did not. */
  async testMail(to: string): Promise<void> {
    if (!/^[^\s@<>]+@[^\s@<>]+$/.test(to) || to.length > 254) throw new Error('Not an email address');
    const s = this.now();
    if (!s.smtp || !s.mailFrom) throw new Error('Set a mail server and an address to send from first');
    const { smtp, mailFrom } = s;
    let mailer: { send: (m: { to: string; subject: string; text: string }) => Promise<void>; close(): void } | null = null;
    let timer: NodeJS.Timeout | undefined;
    let over = false;
    try {
      // Within the app's wait for an answer (20 seconds): a mail server that does not answer is said so, not waited on.
      const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`The mail server did not answer within ${TEST_MAIL_MS / 1000} seconds`)), TEST_MAIL_MS)));
      await Promise.race([late, (async () => {
        const m = await smtpMailer(smtp, mailFrom);
        // Given up on meanwhile: let go of at once.
        if (over) return m.close();
        mailer = m;
        await m.send({ to, subject: `A test from ${s.name ?? 'your Kuraa server'}`, text: 'A test from Kuraa’s server settings. The mail server works.\n' });
      })()]);
      this.o.log?.(`settings: a test mail sent to ${to.replace(/^(.).*@/, '$1…@')}`);
    } finally {
      over = true;
      clearTimeout(timer);
      (mailer as { close(): void } | null)?.close();
    }
  }
}
