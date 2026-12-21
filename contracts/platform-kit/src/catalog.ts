// The platform's catalog (0369, 0403 step 5): every service of the contract by name, where each may be given, the
// version this catalog speaks of each, what an app reports, and what a device offers (`Platform`). Apart from the
// kit's entry since 0792 R7.
import type { Json, PointVersion } from '@kuraa-writer/feature-kit';
import { POINTS } from './points.js';
import type { BookmarksService } from './services/bookmarks.js';
import type { DeviceService } from './services/device.js';
import type { DragOutService } from './services/drag-out.js';
import type { HapticsService } from './services/haptics.js';
import type { KeyStoreService } from './services/key-store.js';
import type { LinksService } from './services/links.js';
import type { MenuBarService } from './services/menu-bar.js';
import type { NotifyService } from './services/notify.js';
import type { OpenService } from './services/open.js';
import type { PickService } from './services/pick.js';
import type { PopupMenuService } from './services/popup-menus.js';
import type { SaveService } from './services/save.js';
import type { SearchIndexService } from './services/search-index.js';
import type { ShareService } from './services/share.js';
import type { SpeechService } from './services/speech.js';
import type { SpellingService } from './services/spelling.js';
import type { TrashService } from './services/trash.js';
import type { OnnxService } from './services/onnx.js';
import type { WakeService } from './services/wake.js';

/** Every service of the contract, by name. A device offers some of them, or none. */
export interface PlatformServices {
  spelling: SpellingService;
  speech: SpeechService;
  save: SaveService;
  share: ShareService;
  open: OpenService;
  menuBar: MenuBarService;
  pick: PickService;
  popupMenus: PopupMenuService;
  haptics: HapticsService;
  device: DeviceService;
  notify: NotifyService;
  links: LinksService;
  searchIndex: SearchIndexService;
  keyStore: KeyStoreService;
  wake: WakeService;
  dragOut: DragOutService;
  trash: TrashService;
  onnx: OnnxService;
  bookmarks: BookmarksService;
}

/** A service by its name: 'spelling'. */
export type PlatformServiceName = keyof PlatformServices;

/** A service as a feature's `uses` and `needs` name it: 'platform.spelling'. `platform` is a first-party id no feature takes. */
export type PlatformServiceRef = `platform.${PlatformServiceName}`;

/** Where a service may be given: in the page, or (later) to the device's own host. */
export type PlatformSide = 'page' | 'host';

/** What the contract says of each service. */
export interface PlatformServiceInfo {
  /** Where it may be given. */
  readonly sides: readonly PlatformSide[];
  /**
   * Whether a page that is not the app's own (a joined host's, 0127) may ask it; else only the app's own hub's pages:
   * the one rule the app tells its pages by (`forPage`, 1000 K10), as its shell answers them.
   */
  readonly anyPage: boolean;
  /** What it is, for people: "Needs the system's voices, which this app does not offer." */
  readonly label: string;
}

export const PLATFORM_SERVICES: { readonly [K in PlatformServiceName]: PlatformServiceInfo } = Object.freeze({
  spelling: { sides: ['page'], anyPage: true, label: "the system's spell checker" },
  speech: { sides: ['page'], anyPage: true, label: "the system's voices" },
  save: { sides: ['page'], anyPage: true, label: 'saving files' },
  share: { sides: ['page'], anyPage: true, label: "the system's sharing" },
  open: { sides: ['page'], anyPage: true, label: 'opening in other apps' },
  menuBar: { sides: ['page'], anyPage: true, label: "the app's menu bar" },
  // A folder by its path (the shell's choose_folder): for the host on this computer, so its own pages alone.
  pick: { sides: ['page'], anyPage: false, label: 'choosing files' },
  popupMenus: { sides: ['page'], anyPage: true, label: "the system's menus" },
  haptics: { sides: ['page'], anyPage: true, label: 'touch feedback' },
  // The page's alone (1000 K10): the host is told the device's facts as they change by the app's own line to it
  // (DeviceBudget.setFacts), never through its platform, which has no way to hear them.
  device: { sides: ['page'], anyPage: true, label: "the device's power and network" },
  notify: { sides: ['page', 'host'], anyPage: false, label: "the system's notifications" },
  links: { sides: ['page'], anyPage: false, label: 'links from other apps' },
  searchIndex: { sides: ['host'], anyPage: false, label: "the system's search" },
  keyStore: { sides: ['host'], anyPage: false, label: "the system's key store" },
  wake: { sides: ['host'], anyPage: false, label: 'waking by push' },
  // Files of the computer the app is on: for the pages of its own host alone, whose workspaces are there.
  dragOut: { sides: ['page'], anyPage: false, label: 'dragging files to other apps' },
  trash: { sides: ['host'], anyPage: false, label: "the system's Trash" },
  // A model run by the app itself (0812): an iPhone's host runs no native code but what the app carries.
  onnx: { sides: ['host'], anyPage: false, label: 'running models on this device' },
  bookmarks: { sides: ['host'], anyPage: false, label: "the system's bookmarks of folders" },
});

/** The version this catalog speaks of a service (POINTS' `platform.<name>`): '1.1'. */
export const platformVersion = (name: PlatformServiceName): PointVersion => POINTS[`platform.${name}`];

/**
 * A version an app reports as the catalog reads it: `major.minor`; a whole number (an app from before 0403) its `.0`;
 * anything else none.
 */
export function reportedVersion(said: unknown): PointVersion | null {
  if (typeof said === 'number' && Number.isInteger(said) && said >= 0) return `${said}.0`;
  return typeof said === 'string' && /^\d+\.\d+$/.test(said) ? (said as PointVersion) : null;
}

/** Of an app's report, the services one side may be given (`PLATFORM_SERVICES`' `sides`): the page's, or the host's; each version as the catalog reads it. */
export function reportFor(side: PlatformSide, report: PlatformReport | undefined): PlatformReport {
  const out: { [service: string]: PointVersion } = {};
  for (const [name, said] of Object.entries(report ?? {})) {
    const version = reportedVersion(said);
    if (version && isPlatformService(name) && PLATFORM_SERVICES[name].sides.includes(side)) out[name] = version;
  }
  return out;
}

/**
 * Of an app's report, what one of its pages is told (1000 K10): all of it on the app's own pages; on another's (a joined
 * host's, 0127), only the services any page may ask (`anyPage`). Versions as the app said them.
 */
export function forPage(report: PlatformReport | undefined, own: boolean): PlatformReport {
  return Object.fromEntries(Object.entries(report ?? {}).filter(([name]) => own || (isPlatformService(name) && PLATFORM_SERVICES[name].anyPage)));
}

/** Whether a name is one of the contract's services. */
export const isPlatformService = (name: string): name is PlatformServiceName => Object.hasOwn(PLATFORM_SERVICES, name);

/** The service a `uses` or `needs` entry names ('platform.speech' → 'speech'), or null where it names none of the platform's. */
export function platformServiceOf(ref: string): PlatformServiceName | null {
  if (!ref.startsWith('platform.')) return null;
  const name = ref.slice('platform.'.length);
  return isPlatformService(name) ? name : null;
}

/**
 * What an app reports it gives: each service by name, at the version it offers (`"1.1"`; an app from before 0403 a
 * whole number, its major). A name it does not know, ignored.
 */
export type PlatformReport = { readonly [service: string]: string | number };

/** One call to the app: a service, one of its methods, the arguments; its answer, or a rejection saying why. */
export type PlatformCall = (service: string, method: string, args: Json[]) => Promise<unknown>;

/**
 * The app telling the page: `fn` given each value it says of a service's event (`menuBar`'s `choose`).
 * Returns how to stop.
 */
export type PlatformListen = (service: string, event: string, fn: (value: unknown) => void) => () => void;

/** What this device offers, as the page (or later the host) has it. */
export interface Platform {
  /** A service, or null where this device has none. */
  get<K extends PlatformServiceName>(name: K): PlatformServices[K] | null;
  /** Whether this device offers it. */
  has(name: PlatformServiceName): boolean;
  /**
   * The version it offers it at (0403): the app's, where the app gives it; this catalog's, where the page's own does.
   * Null where it has none.
   */
  version(name: PlatformServiceName): PointVersion | null;
  /** Whether it offers it at a version serving the one asked (`'1.1'`: the same major, a minor no older). */
  serves(name: PlatformServiceName, asked: string): boolean;
  /** The services it offers, in the contract's order. */
  offered(): PlatformServiceName[];
}

/**
 * Of the platform's points a feature's manifest requires (`{ "platform.menuBar": "1.0" }`, 0403), the services this
 * device does not offer at a version serving them, by name, in their order: one this page does not know at all (a
 * feature written for a newer catalog) among them, as it cannot be given either.
 */
export function platformLacks(requires: { readonly [point: string]: string } | undefined, platform: Platform): string[] {
  return Object.entries(requires ?? {}).flatMap(([ref, asked]) => {
    if (!ref.startsWith('platform.')) return [];
    const name = platformServiceOf(ref);
    return name && platform.serves(name, asked) ? [] : [ref.slice('platform.'.length)];
  });
}

/** A service as people read it, for a row that says why a feature is not in use: "the system's voices". */
export const platformServiceLabel = (name: string): string => (isPlatformService(name) ? PLATFORM_SERVICES[name].label : `the system's ${name}`);
