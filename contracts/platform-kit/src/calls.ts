// Each service made from calls to the app (0369, 0403 step 5): what a call carries (bytes as base64, a notification, a
// document for the search, menus), each service's methods said once here for every app, and the catalog made from an
// app's report (`makePlatform`). Apart from the kit's entry since 0792 R7.
import type { Json } from '@kuraa-writer/feature-kit';
import { serves, versionParts, type PointVersion } from '@kuraa-writer/feature-kit';
import { isPlatformService, PLATFORM_SERVICES, platformVersion, reportedVersion, type Platform, type PlatformCall, type PlatformListen, type PlatformReport, type PlatformServiceName, type PlatformServices } from './catalog.js';
import type { DeviceFacts } from './services/device.js';
import type { PlatformFile } from './services/files.js';
import { PresenceDeclined } from './services/key-store.js';
import type { MenuBarMenu } from './services/menu-bar.js';
import type { PopupMenuItem } from './services/popup-menus.js';
import type { SystemNotification } from './services/notify.js';
import type { OnnxTensor } from './services/onnx.js';
import type { SearchItem } from './services/search-index.js';
import type { SpeechHostAsk, SpeechPlayer, SpeechReading, SpeechReadingEvent, SpokenPassage, SystemVoice } from './services/speech.js';

/**
 * A key store's answer: a secret, or none where it said none (null); anything else thrown (0748), never read as none,
 * since the host forgets a secret its store has none of (0702, M7).
 */
function secretOrNone(v: unknown): string | null {
  if (typeof v === 'string' || v === null) return v;
  throw new Error('The system’s key store gave an answer that is neither a secret nor none');
}

/** A key store's answer to `hold` (0743): held or not (a boolean), or none where it said none (null); anything else thrown, as secretOrNone. */
function heldOrNone(v: unknown): boolean | null {
  if (typeof v === 'boolean' || v === null) return v;
  throw new Error('The system’s key store gave an answer that is neither held nor none');
}

/** Bytes as base64, for a call to the app: what its channel carries (JSON). With no dependency on the page or the host. */
export function base64(bytes: Uint8Array): string {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out: string[] = [];
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out.push(A[n >> 18]! + A[(n >> 12) & 63]! + A[(n >> 6) & 63]! + A[n & 63]!);
  }
  if (i < bytes.length) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8);
    out.push(A[n >> 18]! + A[(n >> 12) & 63]! + (i + 1 < bytes.length ? A[(n >> 6) & 63]! : '=') + '=');
  }
  return out.join('');
}

/** Bytes from base64, as the app's channel carries them back. */
export function unbase64(text: string): Uint8Array {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const at = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) at[A.charCodeAt(i)] = i;
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (at[clean.charCodeAt(i)]! << 18) | (at[clean.charCodeAt(i + 1)]! << 12) | ((at[clean.charCodeAt(i + 2)] ?? 0) & 63) << 6 | ((at[clean.charCodeAt(i + 3)] ?? 0) & 63);
    out[o++] = n >> 16;
    if (i + 2 < clean.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}

/** A tensor as a call to the app carries it (0812): `{ name, type, dims, base64 }`, its numbers little-endian. */
const tensorForCall = (t: OnnxTensor): Json => ({ name: String(t.name), type: t.type, dims: t.dims.map(Number), base64: base64(new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.byteLength)) });

/** A tensor the app gave back; thrown where it is not one. */
function tensorOf(v: unknown): OnnxTensor {
  const o = (v ?? {}) as { [k: string]: unknown };
  if (typeof o.name !== 'string' || typeof o.base64 !== 'string' || !Array.isArray(o.dims) || (o.type !== 'float32' && o.type !== 'int64')) throw new Error('The app gave back something that is not a tensor');
  const bytes = unbase64(o.base64);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const dims = o.dims.map(Number);
  return o.type === 'float32' ? { name: o.name, type: 'float32', dims, data: new Float32Array(copy) } : { name: o.name, type: 'int64', dims, data: new BigInt64Array(copy) };
}

/** A file's bytes, whichever it was given as. */
export const bytesOf = async (data: PlatformFile['data']): Promise<Uint8Array> => (data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer()));

/** A file as a call to the app carries it: `{ name, type, base64 }`. */
const fileForCall = async (f: PlatformFile): Promise<Json> => ({ name: String(f.name), type: f.type ?? (f.data instanceof Uint8Array ? '' : f.data.type), base64: base64(await bytesOf(f.data)) });

const words = (v: unknown): string[] | null => (Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string') : null);

/** Each service made from calls to the app: its methods, said once here for every app. */
/**
 * The app's player (0695, speech 1.1; asking the host itself, 1.2: 0811) from calls to it (`read`, `give`, `control`) and its `reading` event. What it
 * is told is not waited on: a failure comes back as the reading's `error`.
 */
function speechPlayer(call: (method: string, ...args: Json[]) => Promise<unknown>, listen: (event: string, fn: (value: unknown) => void) => () => void): SpeechPlayer {
  const control = (reading: string, what: string, value: Json = null) => void call('control', String(reading), what, value).catch(() => undefined);
  return {
    read: async (r) => {
      // Where the player asks the host itself (0811): as the core made it of the page's `ask`, never the page's own.
      const host = (r as SpeechReading & { host?: SpeechHostAsk }).host;
      await call('read', {
        id: String(r.id),
        ...(r.voice ? { voice: String(r.voice) } : {}),
        passages: r.passages.map(String),
        passage: Number(r.passage) || 0,
        at: Number(r.at) || 0,
        rate: Number(r.rate) || 1,
        title: String(r.title ?? ''),
        ...(host ? { host: { url: String(host.url), headers: { ...host.headers }, bodies: host.bodies.map(String) } } : {}),
      });
    },
    give: (reading, passage, said) =>
      void call('give', String(reading), Number(passage), 'failed' in said ? null : { sampleRate: said.sampleRate, audio: said.audio, marks: said.marks }, 'failed' in said ? String(said.failed) : null).catch(
        () => undefined,
      ),
    pause: (reading) => control(reading, 'pause'),
    resume: (reading) => control(reading, 'resume'),
    stop: (reading) => control(reading, 'stop'),
    setRate: (reading, rate) => control(reading, 'rate', Number(rate) || 1),
    seek: (reading, passage, at) => control(reading, 'seek', { passage: Number(passage) || 0, at: Number(at) || 0 }),
    quiet: (reading, quiet) => control(reading, 'quiet', quiet === true),
    onReading: (fn) =>
      listen('reading', (v) => {
        const e = v as SpeechReadingEvent | null;
        if (e && typeof e === 'object' && typeof e.reading === 'string' && typeof e.kind === 'string') fn(e);
      }),
  };
}

/**
 * Each service as the app gives it, from calls to it and, for one the app tells of, its events: null where it cannot
 * be (a menu bar whose choices the page is never told of is none). `version`: the one the app offers, for members it
 * may lack (an older app's).
 */
const FROM_CALLS: {
  [K in PlatformServiceName]: (
    call: (method: string, ...args: Json[]) => Promise<unknown>,
    listen: ((event: string, fn: (value: unknown) => void) => () => void) | null,
    version: PointVersion | null,
  ) => Partial<PlatformServices[K]> | null;
} = {
  spelling: (call) => ({
    suggest: (word) => call('suggest', String(word)).then(words, () => null),
    learn: (word) => void call('learn', String(word)).catch(() => undefined),
  }),
  speech: (call, listen, version) => ({
    voices: () => call('voices').then((v) => (Array.isArray(v) ? (v as SystemVoice[]) : [])),
    speak: (voice, text) => call('speak', String(voice), String(text)) as Promise<SpokenPassage>,
    // The app's player, where it offers 1.1 and can tell the page what it does.
    ...(listen && version && serves(version, '1.1') ? { player: speechPlayer(call, listen) } : {}),
  }),
  save: (call) => ({
    save: async (file) => void (await call('save', await fileForCall(file))),
  }),
  // An app that shares shares all of it: words, an address and files.
  share: (call) => ({
    can: () => true,
    share: async (what) => {
      const files = await Promise.all((what.files ?? []).map(fileForCall));
      const said: { [k: string]: Json } = { files };
      for (const k of ['title', 'text', 'url'] as const) if (typeof what[k] === 'string') said[k] = what[k];
      return (await call('share', said)) === true;
    },
  }),
  open: (call) => ({
    link: (url) => void call('link', String(url)).catch(() => undefined),
    file: async (file) => void (await call('file', await fileForCall(file))),
  }),
  // A folder by the app's dialog; files by the page's own picker, which every app's webview shows as its system's.
  pick: (call) => ({
    folder: (purpose) => call('folder', String(purpose)).then((p) => (typeof p === 'string' && p ? p : null)),
  }),
  popupMenus: (call, _listen, version) => {
    // Headings, notes, what takes away and a smaller line (1017) only where the app draws them (1.4).
    const lines = !!version && serves(version, '1.4');
    return {
      show: async (menu) => {
        const items = menu.items.map((i) => (i ? { id: String(i.id), label: String(i.label), ...(i.disabled ? { disabled: true } : {}), ...(i.checked !== undefined ? { checked: !!i.checked } : {}), ...(i.muted ? { muted: true } : {}), ...(typeof i.keys === 'string' && i.keys ? { keys: i.keys } : {}), ...(i.edit === 'cut' || i.edit === 'copy' || i.edit === 'paste' ? { edit: i.edit } : {}), ...(lines ? menuLines(i) : {}) } : null));
        const chosen = await call('show', { at: { x: Number(menu.at.x), y: Number(menu.at.y) }, items });
        return typeof chosen === 'string' ? chosen : null;
      },
    };
  },
  // Said and forgotten: a tap the app could not give is none.
  haptics: (call) => {
    const say = (method: string, ...args: Json[]) => void call(method, ...args).catch(() => undefined);
    return {
      impact: (weight) => say('impact', String(weight)),
      selection: () => say('selection'),
      notice: (kind) => say('notice', String(kind)),
    };
  },
  menuBar: (call, listen) =>
    listen && {
      set: async (menus) => void (await call('set', menuBarJson(menus))),
      onChoose: (fn) => listen('choose', (id) => typeof id === 'string' && fn(id)),
    },
  // The app keeps each link until the page takes it (`take`), and says when there are some (`waiting`): none lost while
  // the page loads, none told twice. None where the app could not tell the page.
  links: (call, listen) => {
    if (!listen) return null;
    return {
      onLink: (fn: (url: string) => void) => {
        let stopped = false;
        const take = () =>
          void call('take').then(
            (urls) => {
              if (!stopped && Array.isArray(urls)) for (const u of urls) if (typeof u === 'string') fn(u);
            },
            () => undefined,
          );
        const stop = listen('waiting', take);
        take();
        return () => {
          stopped = true;
          stop();
        };
      },
    };
  },
  // A click is told to the page where the app can tell it (`open`); on the host's side, the app opens it itself.
  notify: (call, listen) => ({
    show: (n) => call('show', notificationJson(n)).then((v) => v === true, () => false),
    allow: () => call('allow').then((v) => v === true, () => false),
    clear: (person) => call('clear', ...(typeof person === 'string' ? [person] : [])).then(() => undefined, () => undefined),
    withdraw: (tag, person) => call('withdraw', tag, ...(typeof person === 'string' ? [person] : [])).then(() => undefined, () => undefined),
    badge: (count) => call('badge', Math.max(0, Math.floor(Number(count) || 0))).then(() => undefined, () => undefined),
    ...(listen
      ? {
          openSettings: () => call('openSettings').then((v) => v === true, () => false),
          onOpen: (fn: (open: { workspace: string; path?: string; person?: string }) => void) =>
            listen('open', (said) => {
              const o = openedOf(said);
              if (o) fn(o);
            }),
        }
      : {}),
  }),
  searchIndex: (call) => ({
    put: async (items) => void (await call('put', items.map(searchItemJson))),
    remove: async (workspace, paths, person) => void (await call('remove', String(workspace), paths.map(String), ...(typeof person === 'string' ? [person] : []))),
    forget: async (workspace, person) => void (await call('forget', String(workspace), ...(typeof person === 'string' ? [person] : []))),
    clear: async (person) => void (await call('clear', ...(typeof person === 'string' ? [person] : []))),
  }),
  keyStore: (call) => ({
    get: (name) => call('get', String(name)).then(secretOrNone),
    set: async (name, secret) => void (await call('set', String(name), String(secret))),
    remove: async (name) => void (await call('remove', String(name))),
    // The app answers `{ declined: true }` where the person did not say it was them (0578).
    unlock: (name, reason) =>
      call('unlock', String(name), String(reason)).then((v) => {
        if ((v as { declined?: unknown } | null)?.declined === true) throw new PresenceDeclined();
        return secretOrNone(v);
      }),
    hold: (name, kind, publicKey) => call('hold', String(name), String(kind), String(publicKey)).then(heldOrNone),
    // Its public half, whole: 32 bytes, or an X-Wing key's 1,216 (0755; until 0817, taken for none, and made again).
    make: (prefix, kind) =>
      call('make', String(prefix), String(kind)).then((v) => {
        if (typeof v !== 'string' || !(kind === 'xwing' ? /^[0-9a-f]{2432}$/ : /^[0-9a-f]{64}$/).test(v)) throw new Error('No key was made');
        return v;
      }),
    unlockHold: (name, reason, publicKey, act) =>
      call('unlockHold', String(name), String(reason), String(publicKey), ...(act === undefined ? [] : [String(act)])).then((v) => {
        if ((v as { declined?: unknown } | null)?.declined === true) throw new PresenceDeclined();
        return heldOrNone(v);
      }),
  }),
  wake: (call) => ({
    registration: () =>
      call('registration').then((v) => {
        const o = (v ?? {}) as { [k: string]: unknown };
        return typeof o.relay === 'string' && typeof o.device === 'string' ? { relay: o.relay, device: o.device, sandbox: o.sandbox === true } : null;
      }),
  }),
  onnx: (call) => ({
    open: (path, options) =>
      call('open', String(path), { threads: Math.max(1, Math.floor(Number(options?.threads ?? 1)) || 1) }).then((v) => {
        if (typeof v !== 'number') throw new Error('The app did not load the model');
        return v;
      }),
    run: (model, inputs, outputs) =>
      call('run', Number(model), inputs.map(tensorForCall), outputs.map(String)).then((v) => {
        if (!Array.isArray(v)) throw new Error('The app gave back no outputs');
        return v.map(tensorOf);
      }),
    close: async (model) => void (await call('close', Number(model))),
  }),
  // Said and forgotten: a drag the app could not take out of the page stays the page's.
  trash: (call) => ({
    put: async (path) => void (await call('put', String(path))),
  }),
  bookmarks: (call) => ({
    make: (path) => call('make', String(path)).then((v) => {
      if (typeof v !== 'string' || !v) throw new Error('No bookmark was made');
      return v;
    }),
    resolve: (bookmark) => call('resolve', String(bookmark)).then((v) => {
      const o = (v ?? {}) as { [k: string]: unknown };
      return typeof o.path === 'string' && o.path ? { path: o.path, stale: o.stale === true } : null;
    }),
  }),
  dragOut: (call) => ({
    carry: (paths) => void call('carry', paths.map(String)).catch(() => undefined),
    end: () => void call('end').catch(() => undefined),
  }),
  // Asked once, then told of each change: none where the app could not tell the page of one.
  device: (call, listen) => {
    if (!listen) return null;
    let facts: DeviceFacts = {};
    const told = new Set<(facts: DeviceFacts) => void>();
    const take = (said: unknown) => {
      facts = deviceFacts(said);
      for (const fn of told) fn(facts);
    };
    listen('change', take);
    void call('facts').then(take, () => undefined);
    return {
      facts: () => facts,
      onChange: (fn) => {
        told.add(fn);
        return () => void told.delete(fn);
      },
    };
  },
};

/** A notification as the app is given it: only what the contract names, each word a string. */
export function notificationJson(n: SystemNotification): Json {
  const out: { [k: string]: Json } = { title: String(n.title) };
  if (typeof n.body === 'string') out.body = n.body;
  if (typeof n.tag === 'string') out.tag = n.tag;
  if (n.open && typeof n.open.workspace === 'string') out.open = { workspace: n.open.workspace, ...(typeof n.open.path === 'string' ? { path: n.open.path } : {}), ...(typeof n.open.person === 'string' ? { person: n.open.person } : {}) };
  if (typeof n.person === 'string') out.person = n.person;
  return out;
}

/** A document as the app is given it for the system's search: only what the contract names, each word a string. */
export function searchItemJson(item: SearchItem): Json {
  const out: { [k: string]: Json } = { workspace: String(item.workspace), path: String(item.path), title: String(item.title) };
  if (typeof item.description === 'string') out.description = item.description;
  if (typeof item.text === 'string') out.text = item.text;
  if (typeof item.person === 'string') out.person = item.person;
  return out;
}

/** What a click opens, as the app says it: null where it says nothing that can be opened. */
export function openedOf(said: unknown): { workspace: string; path?: string; person?: string } | null {
  const o = (said ?? {}) as { [k: string]: unknown };
  if (typeof o.workspace !== 'string' || !o.workspace) return null;
  return { workspace: o.workspace, ...(typeof o.path === 'string' && o.path ? { path: o.path } : {}), ...(typeof o.person === 'string' && o.person ? { person: o.person } : {}) };
}

/** The facts as the app says them: only what the contract names, each a boolean. */
export function deviceFacts(said: unknown): DeviceFacts {
  const o = (said ?? {}) as { [k: string]: unknown };
  const out: DeviceFacts = {};
  for (const k of ['lowPower', 'onBattery', 'expensive', 'constrained', 'online'] as const) if (typeof o[k] === 'boolean') out[k] = o[k];
  return out;
}

/** Menus as the app is given them: only what the contract names, each word a string. */
/** What a system's menus have since 1.4 (1017): a line to read, what takes something away, a smaller line. */
const menuLines = (i: PopupMenuItem): { [key: string]: Json } => ({
  ...(i.line === 'heading' || i.line === 'note' ? { line: i.line } : {}),
  ...(i.danger ? { danger: true } : {}),
  ...(typeof i.detail === 'string' && i.detail ? { detail: i.detail } : {}),
});

const menuBarJson = (menus: MenuBarMenu[]): Json =>
  menus.map((m) => ({
    id: String(m.id),
    label: String(m.label),
    items: m.items.map((i) => (i ? { id: String(i.id), label: String(i.label), ...(i.keys ? { keys: String(i.keys) } : {}), ...(i.disabled ? { disabled: true } : {}) } : null)),
  }));

/** The methods a service is nothing without, where the app may give only some of them. */
const REQUIRED: { readonly [K in PlatformServiceName]?: readonly string[] } = { pick: ['files'] };

/**
 * The catalog: from what the app reports and how to call it (and how it tells the page: `listen`), each service it
 * gives at the version this contract speaks; else, where the page has one of its own (a web standard that really does
 * it: `web`), that; else none.
 */
export function makePlatform(report: PlatformReport = {}, call?: PlatformCall, web: Partial<PlatformServices> = {}, listen?: PlatformListen): Platform {
  const made = new Map<PlatformServiceName, object>();
  const order = Object.keys(PLATFORM_SERVICES) as PlatformServiceName[];
  // The app's, where it offers the major this catalog speaks: a newer minor is all this catalog's and more; an older
  // one, what a member since then does there is the app's to say (it ignores what it does not know).
  const offeredBy = (name: PlatformServiceName): PointVersion | null => {
    const v = reportedVersion(report[name]);
    return v && versionParts(v).major === versionParts(platformVersion(name)).major ? v : null;
  };
  const fromApp = (name: PlatformServiceName) => !!call && offeredBy(name) !== null;
  const get = <K extends PlatformServiceName>(name: K): PlatformServices[K] | null => {
    if (!isPlatformService(name)) return null;
    let s = made.get(name) as PlatformServices[K] | undefined;
    if (!s) {
      const told = listen ? (event: string, fn: (value: unknown) => void) => listen(name, event, fn) : null;
      const app = fromApp(name) ? FROM_CALLS[name]((method, ...args) => call!(name, method, args), told, offeredBy(name)) : null;
      const page = web[name];
      // Each method the app's where it gives it, else the page's own (`pick`: the app's folder, the page's files).
      s = (app && page ? { ...page, ...app } : (app ?? page)) as PlatformServices[K] | undefined;
      if (!s || (REQUIRED[name] ?? []).some((m) => typeof (s as unknown as { [m: string]: unknown })[m] !== 'function')) return null;
      made.set(name, s);
    }
    return s;
  };
  const version = (name: PlatformServiceName): PointVersion | null => (get(name) === null ? null : fromApp(name) ? offeredBy(name) : platformVersion(name));
  return Object.freeze({
    get,
    has: (name: PlatformServiceName) => get(name) !== null,
    version,
    serves: (name: PlatformServiceName, asked: string) => {
      const v = version(name);
      return v !== null && serves(v, asked);
    },
    offered: () => order.filter((n) => get(n) !== null),
  });
}

/** A device that offers nothing: a page with no app around it, and none of its own. */
export const NO_PLATFORM: Platform = makePlatform();
