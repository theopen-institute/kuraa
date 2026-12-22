// The wake relay (decision 0400, step 2; a component of the server's since 1001 §6, its registrations in its own folder): a server holding the app's push key wakes a phone for the devices it syncs
// with, by an empty background push, so that it syncs (0327's round) without waiting for iOS to choose a moment.
//
// - A phone registers its push token (APNs' device token, which iOS gives the app without asking anyone) and is given
//   a wake token: a random secret naming that registration, nothing else. The same one each time it asks again, until
//   it asks for a new one (`renew`: the old one forgotten).
// - It tells the devices it syncs with, in its hello; any of them posts the wake token when it has work the phone
//   lacks. The relay sends an empty background push, at most once every 20 minutes for each token, whoever asks (a
//   wake asked for sooner is sent at the end of that time, once): Apple's budget for background pushes kept here,
//   rather than spent and dropped.
//
// What it keeps: each wake token's push token and environment, nothing else; not who asks, nor for which workspace
// (the wake token is the same whoever posts it, and the push says nothing). A push token Apple says is no longer the
// app's (uninstalled) is forgotten with its wake token.
//
// Only push tokens Apple takes are kept (0969, S-3): a new one is pushed to once as it registers, and refused where Apple
// says it is none of the app's, so that made-up tokens never fill the relay; and one neither registered again nor woken
// for REGISTRATION_UNUSED_MS is let go of (a phone registers each time its app starts).
import { randomBytes } from 'node:crypto';
import { open as openFile, readFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** The least time between two pushes to one phone: Apple's guidance is no more than two or three background pushes an hour. */
export const WAKE_GAP_MS = 20 * 60_000;
/** The most registrations kept: past it, new phones refused ('full'), none let go of for them. */
const MOST = 200_000;
/**
 * How long a registration is kept unused, neither registered again nor woken (0969, S-3): its phone's app started not once
 * in that time, nor any device it syncs with had work for it. Started again, it registers again.
 */
export const REGISTRATION_UNUSED_MS = 90 * 24 * 60 * 60_000;
/** How seldom a registration's use is written, at most: once a day is enough for REGISTRATION_UNUSED_MS. */
const USE_WRITTEN_MS = 24 * 60 * 60_000;
/** How long a write of the registrations waits for others to join it. */
const SAVE_MS = 1_000;

/**
 * The relay as whoever runs the server chooses: its options (1001 §4: `kuraa server components server-push keyFile=…`, or
 * the flags `--push-key`, `--push-key-id`, `--push-team`, `--push-topic`).
 */
export interface PushOptions {
  /** The app team's token key (a `.p8` file from Apple's developer site). */
  keyFile: string;
  keyId: string;
  team: string;
  /** The app's bundle identifier. */
  topic: string;
}

/** What a push came to: sent, or the push token no longer the app's, or failed for now. */
export type Pushed = 'sent' | 'gone' | 'failed';
/** How a push is sent: Apple's service, or a test's. */
export type PushSender = (device: string, sandbox: boolean) => Promise<Pushed>;

interface Registration {
  device: string;
  sandbox: boolean;
  made: number;
  /** When its phone last registered it again, or it was woken (REGISTRATION_UNUSED_MS). */
  used: number;
}

/** A push token as iOS gives it: hex. */
const DEVICE = /^[0-9a-f]{64,200}$/i;
/** A wake token as the relay makes it. */
const TOKEN = /^[A-Za-z0-9_-]{32}$/;

/** A file's text, or null where there is none: one that cannot be read thrown, never taken for none (0832). */
async function readIfThere(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

/** A file written whole, readable by whoever runs the server alone: beside it first, flushed, then put in its place. */
async function writePrivate(file: string, text: string): Promise<void> {
  const tmp = join(dirname(file), `.${randomBytes(6).toString('hex')}.tmp`);
  const h = await openFile(tmp, 'wx', 0o600);
  try {
    await h.writeFile(text);
    await h.sync();
  } finally {
    await h.close();
  }
  await rename(tmp, file);
}

/** A file that is not what it should hold set aside beside it, so that what is written in its place never writes over it. */
async function setAsideUnreadable(file: string): Promise<string> {
  const to = `${file}.unreadable-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  await rename(file, to);
  return to;
}

/** Apple's push service, for the production app and for one built from Xcode (sandbox). Its library loaded only here. */
export async function apnsSender(o: PushOptions, log: (m: string) => void): Promise<{ send: PushSender; close(): Promise<void> }> {
  const { ApnsClient, ApnsError, Errors, Host, SilentNotification } = await import('apns2');
  const signingKey = await readFile(o.keyFile, 'utf8');
  const client = (host: string) => new ApnsClient({ team: o.team, keyId: o.keyId, signingKey, defaultTopic: o.topic, host });
  const clients = { production: client(Host.production), sandbox: client(Host.development) };
  const gone = new Set<string>([Errors.unregistered, Errors.badDeviceToken, Errors.deviceTokenNotForTopic]);
  return {
    send: async (device, sandbox) => {
      try {
        await (sandbox ? clients.sandbox : clients.production).send(new SilentNotification(device));
        return 'sent';
      } catch (e) {
        if (e instanceof ApnsError && gone.has(e.reason)) return 'gone';
        log(`push relay: a push failed: ${e instanceof ApnsError ? e.reason : (e as Error).message}`);
        return 'failed';
      }
    },
    close: async () => {
      await Promise.all([clients.production.close(), clients.sandbox.close()]).catch(() => undefined);
    },
  };
}

export class PushRelay {
  private readonly tokens = new Map<string, Registration>();
  /** Each push token's wake token. */
  private readonly byDevice = new Map<string, string>();
  /** When each wake token was last pushed to, and the push waiting for the end of its gap. */
  private readonly last = new Map<string, number>();
  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>();
  private loaded = false;

  constructor(
    private readonly o: {
      /** Where the registrations are kept (readable only by whoever runs the server). */
      file: string;
      send: PushSender;
      log?: (m: string) => void;
      now?: () => number;
      /** The most phones registered (MOST); fewer in tests. */
      most?: number;
    },
  ) {}

  private now(): number {
    return this.o.now?.() ?? Date.now();
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    // None only where there is no file: one that cannot be read now is thrown, and read again when next asked, never
    // taken for none and saved over (0832); one that is not JSON set aside, and said.
    const text = await readIfThere(this.o.file);
    this.loaded = true;
    if (text === null) return;
    let kept: { tokens?: { [token: string]: Registration } };
    try {
      kept = JSON.parse(text) as typeof kept;
      if (!kept || typeof kept !== 'object') throw new Error('not an object');
    } catch (e) {
      const aside = await setAsideUnreadable(this.o.file);
      this.o.log?.(`push: the devices registered could not be read (${(e as Error).message}): set aside as ${aside}`);
      return;
    }
    for (const [token, r] of Object.entries(kept.tokens ?? {})) {
      if (!TOKEN.test(token) || typeof r?.device !== 'string' || !DEVICE.test(r.device)) continue;
      const made = Number(r.made) || 0;
      // Kept before uses were (0969): as used when made.
      this.tokens.set(token, { device: r.device, sandbox: r.sandbox === true, made, used: Number(r.used) || made });
      this.byDevice.set(r.device, token);
    }
  }

  /** Registrations unused for REGISTRATION_UNUSED_MS let go of: whether any were. */
  private dropUnused(): boolean {
    const now = this.now();
    let dropped = false;
    for (const [token, r] of this.tokens) {
      if (now - r.used < REGISTRATION_UNUSED_MS) continue;
      this.drop(token);
      dropped = true;
    }
    return dropped;
  }

  /** When the registrations were last written, and the write waiting meanwhile (SAVE_MS). */
  private written = 0;
  private saving: Promise<void> | null = null;

  /**
   * The registrations written: at once, where none were this last second; else once at its end, with every change made
   * meanwhile, not the whole file again for each (0702, low: a flood of registrations rewrote it each time).
   */
  private save(): Promise<void> {
    const write = () => {
      this.written = Date.now();
      return writePrivate(this.o.file, JSON.stringify({ tokens: Object.fromEntries(this.tokens) }));
    };
    if (!this.saving && Date.now() - this.written >= SAVE_MS) return write();
    return (this.saving ??= new Promise<void>((resolve) => {
      const t = setTimeout(resolve, SAVE_MS);
      t.unref?.();
    }).then(() => {
      this.saving = null;
      return write();
    }));
  }

  private drop(token: string): void {
    const r = this.tokens.get(token);
    if (!r) return;
    this.tokens.delete(token);
    if (this.byDevice.get(r.device) === token) this.byDevice.delete(r.device);
    this.last.delete(token);
    clearTimeout(this.waiting.get(token));
    this.waiting.delete(token);
  }

  /**
   * A phone's push token registered: its wake token, the one it had unless it asks for a new one. Null: not a push
   * token, or one Apple says is none of the app's (0969, S-3: a new one pushed to first). 'full': MOST registered already,
   * none taken out for it (0702, low: a caller no one knows evicted real phones), but those long unused. 'later': Apple
   * could not be asked now.
   */
  async register(device: unknown, sandbox: unknown, renew: unknown): Promise<string | null | 'full' | 'later'> {
    if (typeof device !== 'string' || !DEVICE.test(device)) return null;
    await this.load();
    const key = device.toLowerCase();
    const had = this.byDevice.get(key);
    const kept = had ? this.tokens.get(had) : undefined;
    if (had && kept && renew !== true && kept.sandbox === (sandbox === true)) {
      const now = this.now();
      if (now - kept.used >= USE_WRITTEN_MS) {
        kept.used = now;
        await this.save();
      }
      return had;
    }
    if (!had && this.tokens.size >= (this.o.most ?? MOST) && (!this.dropUnused() || this.tokens.size >= (this.o.most ?? MOST))) return 'full';
    // A phone not known here: pushed to once, as a wake would, kept only where Apple takes it as the app's.
    if (!had) {
      const pushed = await this.o.send(key, sandbox === true);
      if (pushed === 'gone') return null;
      if (pushed === 'failed') return 'later';
      // Registered meanwhile by another request of its own: that one's.
      const now = this.byDevice.get(key);
      if (now) return now;
    } else this.drop(had);
    const token = randomBytes(24).toString('base64url');
    const made = this.now();
    this.tokens.set(token, { device: key, sandbox: sandbox === true, made, used: made });
    this.byDevice.set(key, token);
    await this.save();
    return token;
  }

  /** A wake token forgotten (its phone's device removed, or the phone asking): whether it was one. */
  async forget(token: unknown): Promise<boolean> {
    if (typeof token !== 'string' || !TOKEN.test(token)) return false;
    await this.load();
    if (!this.tokens.has(token)) return false;
    this.drop(token);
    await this.save();
    return true;
  }

  /**
   * A phone woken: now, if it was not pushed to in the last gap; else once, at the gap's end. `unknown` for a token
   * that names none (forgotten: the device asking should stop).
   */
  async wake(token: unknown): Promise<'now' | 'later' | 'unknown'> {
    if (typeof token !== 'string' || !TOKEN.test(token)) return 'unknown';
    await this.load();
    if (!this.tokens.has(token)) return 'unknown';
    const since = this.now() - (this.last.get(token) ?? -Infinity);
    if (since >= WAKE_GAP_MS) {
      await this.push(token);
      return 'now';
    }
    if (!this.waiting.has(token)) {
      const timer = setTimeout(() => {
        this.waiting.delete(token);
        void this.push(token);
      }, WAKE_GAP_MS - since);
      timer.unref?.();
      this.waiting.set(token, timer);
    }
    return 'later';
  }

  private async push(token: string): Promise<void> {
    const r = this.tokens.get(token);
    if (!r) return;
    const now = this.now();
    this.last.set(token, now);
    // Its use kept (REGISTRATION_UNUSED_MS), written at most once a day.
    const write = now - r.used >= USE_WRITTEN_MS;
    r.used = now;
    if ((await this.o.send(r.device, r.sandbox)) === 'gone') this.drop(token);
    else if (!write) return;
    await this.save().catch((e: Error) => this.o.log?.(`push relay: could not keep its registrations: ${e.message}`));
  }

  /** Pushes waiting let go of. */
  close(): void {
    for (const t of this.waiting.values()) clearTimeout(t);
    this.waiting.clear();
  }
}
