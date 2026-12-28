// Waking a phone (decision 0400, step 3). A phone the system puts to sleep says, in its hello to the devices it is
// paired with, where it can be woken: a wake relay (a server holding the app's push key) and a wake token. Each of
// them keeps that in its hints, with the branches the phone last said it has; when its own branches move (its own
// work, or work it took in) while the phone is away and has not got them, it asks the relay to wake it, at most once
// every 20 minutes. Woken, the phone does its round (0327) and takes the work. Never written into the workspace: the
// token is a device's own, told to the devices it syncs with, kept in `.git/kuraa/shared/hints.json`.
import { lookup, type LookupAddress } from 'node:dns';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { readHeads } from './link.js';
import { isHexKey } from './shapes.js';
import { isPublicAddress } from './connections.js';

/** Where a phone can be woken: its relay (https), and its token there. */
export interface WakeAddress {
  relay: string;
  token: string;
}

/** What a device keeps of a phone it may wake: where, the branches it last said, when it was last heard. */
export interface WakeHeard extends WakeAddress {
  heads: Record<string, string>;
  at: number;
}

/** The least time between two wakes of one phone asked by this device: the relay keeps Apple's budget too. */
export const WAKE_EVERY_MS = 20 * 60_000;

/** A wake address as another device says it: null for anything else. */
export function readWake(v: unknown): WakeAddress | null {
  const o = (v ?? {}) as { relay?: unknown; token?: unknown };
  if (typeof o.relay !== 'string' || typeof o.token !== 'string' || o.relay.length > 300 || !/^[A-Za-z0-9_-]{32}$/.test(o.token)) return null;
  try {
    const u = new URL(o.relay);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    return { relay: u.origin + u.pathname.replace(/\/+$/, ''), token: o.token };
  } catch {
    return null;
  }
}

/** What was kept of phones' wake addresses: each read as another device's would be, bounded. */
export function readWakes(v: unknown): Record<string, WakeHeard> {
  const out: Record<string, WakeHeard> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [key, h] of Object.entries(v as Record<string, unknown>).slice(0, 1000)) {
    const w = readWake(h);
    const x = h as { heads?: unknown; at?: unknown };
    if (isHexKey(key) && w && typeof x.at === 'number') out[key] = { ...w, heads: readHeads(x.heads) ?? {}, at: x.at };
  }
  return out;
}

/** Whether a device that said `theirs` lacks any of `ours`. */
export function lacks(theirs: Record<string, string>, ours: Record<string, string>): boolean {
  return Object.entries(ours).some(([branch, tip]) => theirs[branch] !== tip);
}

/** The phones a device may wake, and its asking. */
export class Wakes {
  /** When this device last asked for each phone to be woken. */
  private readonly asked = new Map<string, number>();

  constructor(
    private readonly o: {
      /** The phones' wake addresses as kept (the hints' `wakes`), changed in place. */
      kept: () => Record<string, WakeHeard>;
      save: () => void;
      log: (m: string) => void;
      /** How a wake is asked of a relay: its answer's status. */
      post?: (url: string, body: unknown) => Promise<number>;
      now?: () => number;
    },
  ) {}

  private now(): number {
    return this.o.now?.() ?? Date.now();
  }

  /** A paired device's hello: where it can be woken, kept with the branches it says; none, forgotten. */
  heard(key: string, wake: unknown, heads: Record<string, string>): void {
    const kept = this.o.kept();
    const w = readWake(wake);
    if (!w) {
      if (kept[key]) {
        delete kept[key];
        this.o.save();
      }
      return;
    }
    const was = kept[key];
    kept[key] = { ...w, heads, at: this.now() };
    if (!was || was.relay !== w.relay || was.token !== w.token || lacks(was.heads, heads) || lacks(heads, was.heads)) this.o.save();
  }

  /** A phone said where its branches are now: kept for when it is away. */
  refs(key: string, heads: Record<string, string>): void {
    const w = this.o.kept()[key];
    if (!w || (!lacks(w.heads, heads) && !lacks(heads, w.heads))) return;
    w.heads = heads;
    this.o.save();
  }

  /**
   * This device's branches moved: each phone away (not in `here`) that lacks them asked to be woken, at most once
   * every WAKE_EVERY_MS. A relay that knows the token no more (404): forgotten.
   */
  changed(ours: Record<string, string>, here: Set<string>): void {
    const kept = this.o.kept();
    for (const [key, w] of Object.entries(kept)) {
      if (here.has(key) || !lacks(w.heads, ours)) continue;
      const last = this.asked.get(key) ?? -Infinity;
      if (this.now() - last < WAKE_EVERY_MS) continue;
      this.asked.set(key, this.now());
      void this.ask(key, w);
    }
  }

  private async ask(key: string, w: WakeHeard): Promise<void> {
    const post = this.o.post ?? postJson;
    try {
      const status = await post(`${w.relay}/push/wake`, { token: w.token });
      if (status === 404) {
        const kept = this.o.kept();
        if (kept[key]?.token === w.token) {
          delete kept[key];
          this.o.save();
        }
      } else if (status >= 300) this.o.log(`peers: the wake relay said ${status} for ${key.slice(0, 8)}…${status < 400 ? ' (sent elsewhere: not followed)' : ''}`);
    } catch (e) {
      // Offline, or the relay down: the phone syncs at its next round.
      this.o.log(`peers: could not ask for ${key.slice(0, 8)}… to be woken: ${(e as Error).message}`);
    }
  }
}

/**
 * A POST of JSON to a wake relay, its status, within ten seconds (0970). A member's phone names the relay, and every
 * device of the workspace, servers too, posts to it: so only to a public address (a name is looked up, and refused
 * where it is at none, as it is connected to: no second look-up to be answered otherwise), and a redirect is not
 * followed but answered as its status. `mayReach`: whether an address may be posted to (tests give their own).
 */
export function postJson(url: string, body: unknown, o: { mayReach?: (address: string) => boolean } = {}): Promise<number> {
  const mayReach = o.mayReach ?? isPublicAddress;
  return new Promise((resolve, reject) => {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return reject(new Error('the wake relay is no address'));
    }
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (u.protocol !== 'https:') return reject(new Error('the wake relay is not https'));
    if (isIP(host) && !mayReach(host)) return reject(new Error(`the wake relay is at ${host}, not a public address`));
    const data = Buffer.from(JSON.stringify(body));
    const req = request(u, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': data.length },
      timeout: 10_000,
      // Each address it is connected to, checked as connected to.
      lookup: (name, options, done) => {
        lookup(name, { ...options, all: true }, (e, found: LookupAddress[]) => {
          if (e) return done(e, '', 0);
          const ok = found.filter((a) => mayReach(a.address));
          if (!ok.length) return done(new Error(`the wake relay ${name} is at no public address`), '', 0);
          if ((options as { all?: boolean }).all) return (done as unknown as (e: null, a: LookupAddress[]) => void)(null, ok);
          done(null, ok[0]!.address, ok[0]!.family);
        });
      },
    }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('timeout', () => req.destroy(new Error('the wake relay did not answer within 10 s')));
    req.on('error', reject);
    req.end(data);
  });
}
