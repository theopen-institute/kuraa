// The platform contract (0353): what the device a page runs on offers (the system's spell checker, its voices; later
// sharing, saving, menus, haptics…), through one interface, whichever app or browser that is. Features ask what is
// there, never which device they are on.
//
// Each app implements what it can, in its own native code (on iOS it may not be downloaded), and reports it: each
// service it gives, at a whole-number version (as extension points have, 0146). The page makes the catalog from that
// report and one way of calling the app, and gives a feature each service it `uses` (`platform.<name>`) by
// `ctx.platform(name)`, or null where this device has none. A feature that is nothing without one says it `needs` it,
// and is not started where it is not offered (0353, *Decided* 2): a device never pretends to have what it has not.
//
// Nothing here names the page (no DOM type): the same catalog is to be given to the device's own host later (the
// desktop app's hub, the phone's host, never a server's), over the app's own channel to it (0353, *Decided* 1).
import type { Json } from './index.js';

/** The platform contract's major version: a component names it in its manifest's `contracts` as `"platform": "1.0"`. */
export const PLATFORM_API_VERSION = 1;
/** Its minor version: 1.0 (0353, step 1) has `spelling` and `speech`. */
export const PLATFORM_API_MINOR = 0;

/** The system's spell checker (the desktop app's on a Mac: NSSpellChecker), for menus the page draws itself. */
export interface SpellingService {
  /** A misspelled word's suggestions (perhaps none); null if it is spelled right, or the spell checker did not answer. */
  suggest(word: string): Promise<string[] | null>;
  /** Take a word as spelled right from now on, in the system's own dictionary. */
  learn(word: string): void;
}

/** One of the system's voices (0254). */
export interface SystemVoice {
  id: string;
  name: string;
  /** BCP 47: `en-US`. */
  language: string;
  quality: 'default' | 'enhanced' | 'premium';
}

/**
 * A passage said by a voice (0254), rendered: its audio, and its marks as ranges of the passage it was given
 * (UTF-16 units, as a string is indexed here), each at seconds from the audio's start.
 */
export interface SpokenPassage {
  sampleRate: number;
  /** 16-bit PCM, little-endian, one channel, as base64. */
  audio: string;
  marks: { from: number; to: number; at: number; kind: 'word' | 'sentence' }[];
}

/** The system's voices (0254: the desktop app's, on a Mac from macOS 14). */
export interface SpeechService {
  voices(): Promise<SystemVoice[]>;
  speak(voice: string, text: string): Promise<SpokenPassage>;
}

/** Every service of the contract, by name. A device offers some of them, or none. */
export interface PlatformServices {
  spelling: SpellingService;
  speech: SpeechService;
}

/** A service by its name: 'spelling'. */
export type PlatformServiceName = keyof PlatformServices;

/** A service as a feature's `uses` and `needs` name it: 'platform.spelling'. `platform` is a first-party id no feature takes. */
export type PlatformServiceRef = `platform.${PlatformServiceName}`;

/** Where a service may be given: in the page, or (later) to the device's own host. */
export type PlatformSide = 'page' | 'host';

/** What the contract says of each service. */
export interface PlatformServiceInfo {
  /** The version of the app's side of it this contract speaks: the page uses a service only where the app reports this one. */
  readonly version: number;
  /** Where it may be given. */
  readonly sides: readonly PlatformSide[];
  /** Whether a page that is not the app's own (a joined host's, 0127) may ask it; else only the app's own hub's pages. */
  readonly anyPage: boolean;
  /** What it is, for people: "Needs the system's voices, which this app does not offer." */
  readonly label: string;
}

export const PLATFORM_SERVICES: { readonly [K in PlatformServiceName]: PlatformServiceInfo } = Object.freeze({
  spelling: { version: 1, sides: ['page'], anyPage: true, label: "the system's spell checker" },
  speech: { version: 1, sides: ['page'], anyPage: true, label: "the system's voices" },
});

/** Whether a name is one of the contract's services. */
export const isPlatformService = (name: string): name is PlatformServiceName => Object.hasOwn(PLATFORM_SERVICES, name);

/** The service a `uses` or `needs` entry names ('platform.speech' → 'speech'), or null where it names none of the platform's. */
export function platformServiceOf(ref: string): PlatformServiceName | null {
  if (!ref.startsWith('platform.')) return null;
  const name = ref.slice('platform.'.length);
  return isPlatformService(name) ? name : null;
}

/** What an app reports it gives: each service by name, at the version its side speaks. A name it does not know, ignored. */
export type PlatformReport = { readonly [service: string]: number };

/** One call to the app: a service, one of its methods, the arguments; its answer, or a rejection saying why. */
export type PlatformCall = (service: string, method: string, args: Json[]) => Promise<unknown>;

/** What this device offers, as the page (or later the host) has it. */
export interface Platform {
  /** A service, or null where this device has none. */
  get<K extends PlatformServiceName>(name: K): PlatformServices[K] | null;
  /** Whether this device offers it. */
  has(name: PlatformServiceName): boolean;
  /** The services it offers, in the contract's order. */
  offered(): PlatformServiceName[];
}

const words = (v: unknown): string[] | null => (Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string') : null);

/** Each service made from calls to the app: its methods, said once here for every app. */
const FROM_CALLS: { [K in PlatformServiceName]: (call: (method: string, ...args: Json[]) => Promise<unknown>) => PlatformServices[K] } = {
  spelling: (call) => ({
    suggest: (word) => call('suggest', String(word)).then(words, () => null),
    learn: (word) => void call('learn', String(word)).catch(() => undefined),
  }),
  speech: (call) => ({
    voices: () => call('voices').then((v) => (Array.isArray(v) ? (v as SystemVoice[]) : [])),
    speak: (voice, text) => call('speak', String(voice), String(text)) as Promise<SpokenPassage>,
  }),
};

/**
 * The catalog: from what the app reports and how to call it, each service it gives at the version this contract
 * speaks; else, where the page has one of its own (a web standard that really does it: `web`), that; else none.
 */
export function makePlatform(report: PlatformReport = {}, call?: PlatformCall, web: Partial<PlatformServices> = {}): Platform {
  const made = new Map<PlatformServiceName, object>();
  const order = Object.keys(PLATFORM_SERVICES) as PlatformServiceName[];
  const fromApp = (name: PlatformServiceName) => !!call && report[name] === PLATFORM_SERVICES[name].version;
  const get = <K extends PlatformServiceName>(name: K): PlatformServices[K] | null => {
    if (!isPlatformService(name)) return null;
    let s = made.get(name) as PlatformServices[K] | undefined;
    if (!s) {
      if (fromApp(name)) s = FROM_CALLS[name]((method, ...args) => call!(name, method, args)) as PlatformServices[K];
      else s = web[name] as PlatformServices[K] | undefined;
      if (!s) return null;
      made.set(name, s);
    }
    return s;
  };
  return Object.freeze({
    get,
    has: (name: PlatformServiceName) => get(name) !== null,
    offered: () => order.filter((n) => get(n) !== null),
  });
}

/** A device that offers nothing: a page with no app around it, and none of its own. */
export const NO_PLATFORM: Platform = makePlatform();

/**
 * Of what a feature `needs`, the platform's services this device does not offer, by name, in its order: one this
 * page does not know at all (a feature written for a newer contract) among them, as it cannot be given either.
 */
export function platformLacks(needs: readonly string[] | undefined, platform: Platform): string[] {
  return (needs ?? []).flatMap((ref) => {
    if (!ref.startsWith('platform.')) return [];
    const name = platformServiceOf(ref);
    return name && platform.has(name) ? [] : [ref.slice('platform.'.length)];
  });
}

/** A service as people read it, for a row that says why a feature is not in use: "the system's voices". */
export const platformServiceLabel = (name: string): string => (isPlatformService(name) ? PLATFORM_SERVICES[name].label : `the system's ${name}`);
