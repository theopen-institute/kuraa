// Loaded into a host that runs on a copy of real state (run.mts), before it starts:
// - the system's key store read, never written: what the app keeps in the Keychain (this device's keys) is read from the
//   same items, as pnpm dev's host reads them (dev/scripts/dev-keychain.ts); what the host would keep or remove there
//   goes to a file in the copy instead. Never the identity's key nor the recovery key (0578).
// - the local network not listened on: the real Kuraa on this computer says where it is there, with the same
//   workspaces' secrets, and the copy must not meet it.
// - no connection by TCP but to this computer itself, on the ports the trial names (KC_PORTS) or on loopback.
import { AsyncEntry } from '@napi-rs/keyring';
import dgram from 'node:dgram';
import net from 'node:net';
import { networkInterfaces } from 'node:os';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { useKeyStore } from '../../../core/host/src/credentials.js';
import { isIdentityName, isRecoveryName } from '../dev-keychain.js';
import { LAN_PORT } from '../../../core/host/src/peers/lan.js';

const OVERLAY = process.env.KC_OVERLAY;
if (!OVERLAY) throw new Error('KC_OVERLAY, where the copy keeps what it would have put in the key store, is not set');
/**
 * What the copy keeps in place of the key store: what the host kept or removed there (`set`: a secret, or null once
 * removed), every answer the Keychain gave (`read`: a secret, or null for nothing there), and the names it refused
 * (`refused`: why). So no name is asked of the Keychain twice, in this run or a later one on the same copy: each ask
 * may be a dialog on the person's screen wanting their password, as node is not the app the items were made by.
 */
interface Overlay { set: Record<string, string | null>; read: Record<string, string | null>; refused: Record<string, string>; asked: number }
const overlay = (): Overlay => ({ set: {}, read: {}, refused: {}, asked: 0, ...(existsSync(OVERLAY) ? (JSON.parse(readFileSync(OVERLAY, 'utf8')) as Partial<Overlay>) : {}) });
const keep = (change: (o: Overlay) => void) => {
  const o = overlay();
  change(o);
  writeFileSync(OVERLAY, JSON.stringify(o), { mode: 0o600 });
};
const short = (name: string) => name.replace(/[0-9a-f]{24,}/g, (h) => `${h.slice(0, 8)}…`);
/** The names that may be asked of the Keychain (KC_NAMES: a file, a name a line), and how many asks at most (KC_MOST). None named: none asked. */
const NAMES = new Set(process.env.KC_NAMES && existsSync(process.env.KC_NAMES) ? readFileSync(process.env.KC_NAMES, 'utf8').split('\n').filter(Boolean) : []);
const MOST = Number(process.env.KC_MOST ?? NAMES.size);
/** Where the names the host asked for and was not given are written, a line each (KC_WANTED): what a run would have to ask. */
const WANTED = process.env.KC_WANTED;
const wanted = new Set<string>();
/**
 * Not given: thrown, never answered as nothing. To the host nothing means the key is gone (it may then make another);
 * a failure means "not now", and it leaves everything as it is (storedKeys.ts, secretInStore: KeyStoreUnavailable).
 */
const notGiven = (name: string, why: string): never => {
  if (WANTED && !wanted.has(name)) {
    wanted.add(name);
    writeFileSync(WANTED, `${[...wanted].join('\n')}\n`, { mode: 0o600 });
  }
  throw new Error(`not read in this trial (${why})`);
};
/**
 * The asks going on, one after another, each name's shared by all who want it meanwhile: several workspaces open at once
 * and want the same key, and each had a dialog of its own for it (2026-12-28).
 */
const asking = new Map<string, Promise<string | null>>();
let last: Promise<unknown> = Promise.resolve();
const once = (name: string, ask: () => Promise<string | null>): Promise<string | null> => {
  const going = asking.get(name);
  if (going) return going;
  const mine = last.then(ask).finally(() => asking.delete(name));
  last = mine.catch(() => undefined);
  asking.set(name, mine);
  return mine;
};
useKeyStore(
  {
    get: (name) => once(name, async () => {
      if (isRecoveryName(name)) throw new Error('only the Kuraa app gives your recovery key, once you confirm it is you');
      if (isIdentityName(name)) return null;
      const o = overlay();
      if (name in o.set) return o.set[name] ?? null;
      if (name in o.read) return o.read[name] ?? null;
      if (name in o.refused) return notGiven(name, `refused before: ${o.refused[name]}`);
      if (!NAMES.has(name)) return notGiven(name, 'not among the names this trial asks for');
      if (o.asked >= MOST) return notGiven(name, `the ${MOST} asks this trial may make are made`);
      keep((x) => x.asked++);
      console.error(`[copy] key store: asking for ${short(name)} (${o.asked + 1} of at most ${MOST})`);
      let secret: string | null;
      try {
        secret = (await new AsyncEntry('Kuraa', name).getPassword()) ?? null;
      } catch (e) {
        // Refused on the screen, or not to be had: not asked again, in this run or the next.
        keep((x) => (x.refused[name] = (e as Error).message));
        console.error(`[copy] key store: refused ${short(name)}: ${(e as Error).message}`);
        return notGiven(name, (e as Error).message);
      }
      keep((x) => (x.read[name] = secret));
      console.error(`[copy] key store: ${secret ? 'read' : 'nothing at'} ${short(name)}`);
      return secret;
    }),
    set: async (name, secret) => keep((o) => (o.set[name] = secret)),
    remove: async (name) => keep((o) => (o.set[name] = null)),
  },
  (m) => console.error(`[keychain] ${m}`),
);

const bind = dgram.Socket.prototype.bind;
dgram.Socket.prototype.bind = function (this: dgram.Socket, ...args: unknown[]) {
  const first = args[0];
  const port = typeof first === 'object' && first !== null ? (first as { port?: number }).port : first;
  if (port !== LAN_PORT) return (bind as (...a: unknown[]) => dgram.Socket).apply(this, args);
  console.error('[copy] the local network not listened on');
  const cb = args.find((a) => typeof a === 'function');
  return (bind as (...a: unknown[]) => dgram.Socket).call(this, { port: 0, address: '127.0.0.1' }, cb);
} as typeof bind;
dgram.Socket.prototype.addMembership = function () {
  // No group joined: nothing said there is heard.
};

const ports = new Set((process.env.KC_PORTS ?? '').split(',').filter(Boolean).map(Number));
const own = () => new Set(Object.values(networkInterfaces()).flatMap((a) => (a ?? []).map((x) => x.address)));
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
  const a = (Array.isArray(args[0]) ? args[0] : args) as unknown[];
  const o = typeof a[0] === 'object' && a[0] !== null ? (a[0] as { host?: string; port?: number; path?: string }) : typeof a[0] === 'string' && Number.isNaN(Number(a[0])) ? { path: a[0] } : { port: Number(a[0]), host: typeof a[1] === 'string' ? a[1] : 'localhost' };
  const host = o.host ?? 'localhost';
  const loopback = host === 'localhost' || host === '::1' || host.startsWith('127.');
  if (o.path || loopback || (own().has(host) && ports.has(Number(o.port)))) return (connect as (...x: unknown[]) => net.Socket).apply(this, args);
  console.error(`[copy] a connection refused here: to ${host}:${o.port}`);
  queueMicrotask(() => this.destroy(new Error(`the copy connects to nothing but this computer (${host}:${o.port})`)));
  return this;
} as typeof connect;
