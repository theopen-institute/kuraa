// The owner's settings: what a person running the app on their own computer
// would otherwise pass as flags (decisions 0046 and 0047). One model for every
// shell: the hub keeps it (SettingsStore), the desktop app in its
// preferences.json, `pnpm host` in settings.json with the app's data. The app
// calls them Preferences. A flag given at start still wins over its setting, and
// is reported as such.
//
// What is never a setting, because it decides what code runs with the owner's
// rights: --component, --allow-unsandboxed and a program a component runs (Podman's:
// an option with "program": true, --option env-podman.podman=…). Those stay flags.
import type { ComponentInfo } from './component-packages.js';
import type { CatalogueStanding } from '@kuraa-writer/core-routes';
import { readFileSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';
import { parseSize } from '@kuraa-writer/run-kit';
import { FEATURE_ID, SAVE_CHOICES, isDeviceSlot, slotChoicesOf, type FeatureCategory, type SaveChoice } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import { HttpError } from './base/errors.js';
import { JsonStore } from './json-store.js';
import { writeAtomic, isThereFollowing } from './base/files.js';
import type { HostTimings } from './host-ports.js';
import { DATA_MARKER, defaultDataDir as hostDataDir, markDataDir, type RunOptions } from './run-environment.js';
import { DEVICE_NAME_MAX, isHexKey } from './peers/index.js';
import { OPTION_LIST_MOST, OPTION_NAME, type OptionValue } from './manifest-schema.js';

export { DATA_MARKER };

export interface Settings {
  /** Servers to find other computers through, host:port (--bootstrap); empty for the public ones. */
  bootstrap: string[];
  /** Relays to connect to other computers through when they cannot be reached directly, by key (--relay; peers/relay.ts). */
  relays: string[];
  /** Run code in documents, with every engine on for this device (--engine names those it runs; --engine none turns it off). */
  runCode: boolean;
  /** Where code runs, by environment id (--env); null for the only one loaded. */
  environment: string | null;
  /** The most memory a code session may use, as '4g' (--memory); null for the default. */
  memory: string | null;
  /** How many CPUs a code session may use (--cpus); null for the default. */
  cpus: number | null;
  /** The most a code session may write (--disk); null for the default. */
  disk: string | null;
  /** Let a workspace ask for write access to its own folder (--allow-write). */
  allowWrite: boolean;
  /** Let a workspace ask for the network while its code runs (--allow-network). */
  allowNetwork: boolean;
  /** Let people install packages and download tools (--allow-installs). */
  allowInstalls: boolean;
  /** Render Markdown where code runs (Podman) rather than with the built-in pandoc (--render-where-code-runs: 0107). */
  renderWhereCodeRuns: boolean;
  /**
   * Whom this computer runs code for besides you (0368, --run-for): no one (the default), your other devices, or
   * everyone in the workspace. Sandboxed only.
   */
  runFor: 'nobody' | 'own' | 'members';
  /**
   * Whom this computer renders for without running code (0368, --render-for): your other devices (the default),
   * everyone in the workspace, or no one.
   */
  renderFor: 'nobody' | 'own' | 'members';
  /** Where package versions and tools are kept (--data-dir); null for the app's data folder. */
  dataDir: string | null;
  /** Seconds of quiet before edits are written to the file (--flush-ms); null for the default. */
  saveSeconds: number | null;
  /** Seconds of quiet before a version is saved (--commit-ms); null for the default. */
  versionSeconds: number | null;
  /** Where new workspaces go (--workspaces); null for Kuraa Workspaces, in the home folder (0103). */
  workspaces: string | null;
  /**
   * Have the git program beside libgit2, for what it does better (0248, 0283): serving git, tidying, online copies with
   * the person's credentials, signing. Off: libgit2 alone, as on a phone. KURAA_GIT wins over it.
   */
  gitProgram: boolean;
  /**
   * What this device is called in every workspace it is in (0332), as its person named it when they first started
   * Kuraa here, or later in Settings; null where not named, when each workspace has its own (the computer's name).
   */
  deviceName: string | null;
  /**
   * Whether this device saves its battery and its data (0389): when the system asks (Low Power Mode, battery saver; a
   * costly network, Low Data Mode), always, or never. Kept as the device's name is, apart from the rest (PUT
   * /hub/api/saving): changed at once, nothing opened again.
   */
  saveBattery: SaveChoice;
  saveData: SaveChoice;
  /**
   * The device's features switched on or off here (0417 §10: Settings › Components), by id; one not named is as its
   * manifest's `onByDefault` says. Kept as the device's name is, apart from the rest (PUT /hub/api/device-features).
   */
  deviceFeatures: Record<string, boolean>;
  /**
   * A person's features set otherwise on this device (0657), over the workspace's and your default, by id: this device's
   * alone, never sent with your settings. Kept by the hub (1000 R7), so that what runs for you here keeps to it, as the
   * device's features are (PUT /hub/api/person-here); absent, none.
   */
  personHere?: Record<string, boolean>;
  /**
   * What this device chose for its slots (0417 §7: Settings › Components), by slot: the navigation region's surface (its
   * id), the feature drawing the page's menus. One not named is Kuraa's own. Kept as `deviceFeatures` is (PUT
   * /hub/api/device-slots).
   */
  deviceSlots: Record<string, string>;
  /**
   * The device's components' options as its owner set them (1000 M1: an engine's images), by component id, each as its
   * manifest's `options` says (component-options.ts): checked as they are set, and again as they are given. Those given
   * where Kuraa starts (`--option`) win over them; a program's path is never kept here (keptOptions). Kept as
   * `deviceFeatures` is (PUT /hub/api/component-options); absent, none.
   */
  componentOptions?: Record<string, Record<string, OptionValue>>;
  /**
   * Past versions of large files (0756), the device's mode (0073, step 6): kept on this device (full history: a whole
   * copy of what it reads, a carrier of what it does not), or fetched when opened (current content: let go of where a
   * whole copy proves it holds them, nothing carried for others). Unset, kept, on every device, phones too (the owner,
   * 2026-12-14). Fetched when opened is experimental (0803), and said so wherever it shows. One for all the device's workspaces. Kept as `saveBattery` is (PUT /hub/api/past-versions):
   * changed at once, nothing opened again.
   */
  pastVersions?: 'kept' | 'fetched';
  /**
   * Whether this device looks for updates on its own (0964): the app for a newer release of itself (the desktop app's
   * updater, 0051), the hub for Kuraa's catalogue of components (0944) and the repositories of components added from
   * one (0925). Unset, it does. Off, each is looked for only when its person asks. Kept as `saveBattery` is (PUT
   * /hub/api/update-looks): changed at once, nothing opened again.
   */
  lookForUpdates?: boolean;
  /**
   * Whether this device interrupts its person (1114 §7: *Notifications on this device*): the system's notifications
   * and what is told to pages not in front. Unset, it does. Off, nothing is told here; the list stays. Kept as
   * `lookForUpdates` is (PUT /hub/api/notifications/here): changed at once, nothing opened again.
   */
  notificationsHere?: boolean;
}

/** What GET /hub/api/settings answers: what the Preferences dialog shows. */
export interface SettingsView {
  settings: Settings;
  /** Those set by flags, which win over the settings. */
  fromFlags: (keyof Settings)[];
  /** What the limits and timings are when left empty. */
  defaults: { memory: string; cpus: number; disk: string; saveSeconds: number; versionSeconds: number };
  /** Where new workspaces go if none is chosen. */
  defaultWorkspaces: string;
  /** Where packages and tools are kept if no folder is chosen. */
  defaultDataDir: string;
  /** Where code could run, and whether it can now. */
  environments: { id: string; label: string; available: boolean; message: string }[];
  /** The document types the app has. */
  formats: { id: string; label: string }[];
  /** The features the host has loaded (0082), and where each is switched on where not for a workspace (0417 §10). */
  features: { id: string; label: string; description: string; scope?: 'person' | 'device'; category?: FeatureCategory; listedWith?: string; settingsTopic?: string }[];
  /** New workspaces can be added here (not a server of one folder): where they go is a setting. */
  canAdd: boolean;
  /** Where they go is the app's to say, not a setting (a phone's: Documents, the one folder its Files app shows). */
  workspacesFixed?: true;
  /** Components from packages (0196, step 8), loaded or not, as each says it is. */
  components: ComponentInfo[];
  /** The Components folder, whose components are loaded as the app starts and which Add from a folder… adds to; null where there is none. */
  componentsFolder: string | null;
  /** Started without components from elsewhere (0196, §7): those named and those in the folder left out. */
  withoutComponents: boolean;
  /** Kuraa's catalogue of components (0944), as the host stands with it; null where it reads none (no Components folder). */
  catalogue: CatalogueStanding | null;
  /** The host's git: whether libgit2 loads here (where not, the git program is its git whatever `gitProgram` says), and the git in use, in words. */
  git: { libgit2: boolean; inUse: string };
}

export const DEFAULT_SETTINGS: Settings = {
  bootstrap: [],
  relays: [],
  runCode: true, environment: null, memory: null, cpus: null, disk: null,
  allowWrite: false, allowNetwork: false, allowInstalls: true, renderWhereCodeRuns: false, runFor: 'nobody', renderFor: 'own', dataDir: null,
  saveSeconds: null, versionSeconds: null, workspaces: null, gitProgram: true, deviceName: null,
  saveBattery: 'system', saveData: 'system', deviceFeatures: {}, deviceSlots: {},
};

/** What packages and tools put in the data folder (runner.ts, tools.ts): a folder holding only these is one. */
const DATA_ENTRIES = new Set([DATA_MARKER, 'engines', 'tools', '.DS_Store']);

/** The longest name a device may be given (0332): its identity's (peers/config.ts), which keeps it so. */
export { DEVICE_NAME_MAX };

/** A size as the limits take them ('2g', '512m'). */
export const isSize = (s: string) => (parseSize(s) ?? 0) > 0;
/** host:port, as Hyperswarm's bootstrap nodes are named. */
export const isHostPort = (s: string) => /^[^\s:/]+:\d{1,5}$/.test(s) && Number(s.split(':')[1]) <= 65535;

// Settings as zod schemas (0162), one for each field, made two ways: strictly (what the app saves), where a value
// that is there but wrong is refused in plain words; and leniently (a file on disk), where it is the default, and a
// list's wrong items are passed over. Either way, what is not of the right kind at all (a word for a flag, a number
// for a folder) is as if not said, and empty text or an empty field is none.

/** A value an option may have (1000 M1): words, a number, true or false, or a list of words. */
const isOptionValue = (x: unknown): x is OptionValue =>
  typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || (Array.isArray(x) && x.length <= OPTION_LIST_MOST && x.every((w) => typeof w === 'string'));

/** Text, trimmed: none if empty, or not text. */
const text = z.preprocess((v) => (typeof v === 'string' && v.trim() ? v.trim() : null), z.string().nullable());
/** A number, or a numeral (as a form's field sends it): none if empty, or neither. */
const number = z.preprocess(
  (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null),
  z.number().nullable(),
);
/** A list of text, each trimmed and once, the empty passed over; null if not a list. */
const strings = z.preprocess(
  (v) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean))] : null),
  z.array(z.string()).nullable(),
);
const flag = (d: boolean) => z.boolean().catch(d);

/** Text that must pass `check`, refused in the words `said` gives it. */
const valid = (check: (v: string) => boolean, said: (v: string) => string) => z.string().refine(check, { error: (iss) => said(String(iss.input)) });
const size = (what: string, e: string) => valid(isSize, (v) => `The ${what} limit should be a size such as ${e}, not “${v}”.`);
const whole = (what: string) => valid(isAbsolute, (v) => `${what} should be a full path, not “${v}”.`);
const between = (what: string, min: number) => `${what} should be between ${min} and 3600 seconds.`;

/** The settings, strictly (a field that is wrong refused) or leniently (its default; a list's wrong items passed over). */
function settingsSchema(strict: boolean) {
  const field = <S extends z.ZodType>(s: S, d: z.output<S>) => (strict ? s : s.catch(d));
  /** A list of text whose items (as `map` writes them, each once) must each be `item`. */
  const list = (item: z.ZodType<string, string>, map = (v: string) => v) => {
    const all = strings.transform((xs) => [...new Set((xs ?? []).map(map))]);
    return strict ? all.pipe(z.array(item)) : all.transform((xs) => xs.filter((x) => item.safeParse(x).success));
  };
  const seconds = (what: string, min: number) => field(number.pipe(z.number().min(min, between(what, min)).max(3600, between(what, min)).nullable()), null);
  return z.preprocess((v) => (v && typeof v === 'object' ? v : {}), z.object({
    bootstrap: list(valid(isHostPort, (b) => `“${b}” is not an address; write it as host:port, such as node.example.org:49737.`)),
    relays: list(valid((k) => isHexKey(k), (k) => `“${k}” is not a relay's key: it is 64 letters and digits, as kuraa relay prints it.`), (k) => k.toLowerCase()),
    runCode: flag(DEFAULT_SETTINGS.runCode),
    environment: text,
    memory: field(text.pipe(size('memory', '4g or 512m').nullable()), null),
    cpus: field(number.pipe(z.number().min(0.1, 'The number of CPUs should be at least 0.1.').nullable()), null),
    disk: field(text.pipe(size('disk', '2g or 500m').nullable()), null),
    allowWrite: flag(DEFAULT_SETTINGS.allowWrite),
    allowNetwork: flag(DEFAULT_SETTINGS.allowNetwork),
    allowInstalls: flag(DEFAULT_SETTINGS.allowInstalls),
    renderWhereCodeRuns: flag(DEFAULT_SETTINGS.renderWhereCodeRuns),
    runFor: field(z.enum(['nobody', 'own', 'members']), DEFAULT_SETTINGS.runFor).optional().transform((v) => v ?? DEFAULT_SETTINGS.runFor),
    renderFor: field(z.enum(['nobody', 'own', 'members']), DEFAULT_SETTINGS.renderFor).optional().transform((v) => v ?? DEFAULT_SETTINGS.renderFor),
    dataDir: field(text.pipe(whole('The folder for packages and tools').nullable()), null),
    // No `formats` nor `features` (0201): every format and feature a host has is available, each workspace turning
    // features on for itself. A file from before that names them is read without them.
    saveSeconds: seconds('Writing edits to the file', 0.2),
    versionSeconds: seconds('Saving a version', 1),
    workspaces: field(text.pipe(whole('The folder for new workspaces').nullable()), null),
    gitProgram: flag(DEFAULT_SETTINGS.gitProgram),
    deviceName: field(text.pipe(valid((v) => v.length <= DEVICE_NAME_MAX, () => `A device's name should be at most ${DEVICE_NAME_MAX} letters.`).nullable()), null),
    saveBattery: field(z.enum(SAVE_CHOICES), DEFAULT_SETTINGS.saveBattery).optional().transform((v) => v ?? DEFAULT_SETTINGS.saveBattery),
    saveData: field(z.enum(SAVE_CHOICES), DEFAULT_SETTINGS.saveData).optional().transform((v) => v ?? DEFAULT_SETTINGS.saveData),
    // Each a feature's id and true or false; anything else passed over.
    deviceFeatures: z.preprocess(
      (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([id, on]) => FEATURE_ID.test(id) && typeof on === 'boolean')) : {}),
      z.record(z.string(), z.boolean()),
    ),
    personHere: z.preprocess(
      (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([id, on]) => FEATURE_ID.test(id) && typeof on === 'boolean')) : undefined),
      z.record(z.string(), z.boolean()).optional(),
    ),
    // Each a device's slot and what is chosen for it; anything else passed over.
    deviceSlots: z.preprocess((v) => slotChoicesOf(v, isDeviceSlot), z.record(z.string(), z.string())),
    // Each a component's id and its options, each a value an option may have; anything else passed over (checked by its
    // manifest where it is given: component-options.ts).
    componentOptions: z.preprocess(
      (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).flatMap(([id, set]) => {
        if (!FEATURE_ID.test(id) || !set || typeof set !== 'object' || Array.isArray(set)) return [];
        const kept = Object.entries(set as Record<string, unknown>).filter(([name, x]) => OPTION_NAME.test(name) && isOptionValue(x));
        return kept.length ? [[id, Object.fromEntries(kept)]] : [];
      })) : undefined),
      z.record(z.string(), z.record(z.string(), z.custom<OptionValue>(isOptionValue))).optional(),
    ),
    pastVersions: field(z.enum(['kept', 'fetched']).optional(), undefined),
    lookForUpdates: field(z.boolean().optional(), undefined),
    notificationsHere: field(z.boolean().optional(), undefined),
  }));
}
const STRICT = settingsSchema(true);
const LENIENT = settingsSchema(false);
/** The fields this version knows: on saving, a file's others (a newer version's) are kept as they are (1000 S6). */
const KNOWN: ReadonlySet<string> = new Set(Object.keys(LENIENT.out.shape));

/**
 * Settings from untrusted JSON. Leniently (a file on disk), each field is kept
 * only if it is the right kind, else its default. Strictly (what the app saves),
 * a value that is there but wrong is refused, with what is wrong in plain words.
 */
export function settingsFrom(v: unknown, strict = false): Settings {
  const r = (strict ? STRICT : LENIENT).safeParse(v);
  if (!r.success) throw new HttpError(400, r.error.issues[0]?.message ?? 'These settings cannot be kept.');
  return r.data;
}

/** Settings from a file: what is wrong in it, or a file that cannot be read, is the default. */
export function readSettings(file: string): Settings {
  return readSettingsSaying(file).settings;
}

/** Settings from a file, and whether a file there could not be read (0809: set aside before one is written there). */
function readSettingsSaying(file: string): { settings: Settings; unreadable: boolean } {
  // None only where there is no such file (0832): one that cannot be looked at now is as one that cannot be read, set
  // aside before one is written there, never taken for none and written over with the defaults.
  let there: boolean;
  try {
    there = isThereFollowing(file);
  } catch {
    return { settings: { ...DEFAULT_SETTINGS }, unreadable: true };
  }
  if (!there) return { settings: { ...DEFAULT_SETTINGS }, unreadable: false };
  try {
    return { settings: settingsFrom(JSON.parse(readFileSync(file, 'utf8'))), unreadable: false };
    // eslint-disable-next-line kuraa/read-not-absent -- handled (unreadable flag, set aside)
  } catch {
    return { settings: { ...DEFAULT_SETTINGS }, unreadable: true };
  }
}

/**
 * Keep the settings: whole or not at all (0136). Written to a file of this write's own (two writes at
 * once, in one program or two, never share one), on the disk for sure before it takes the settings'
 * name: a computer that stops just after is left with the old settings or the new, never an empty file.
 */
export async function writeSettings(file: string, s: Settings): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeAtomic(file, `${JSON.stringify(s, null, 2)}\n`);
}

/**
 * A folder may hold packages and tools if it is new, empty, the app's own data
 * folder, or already holds them (it has the marker, or only what packages and
 * tools put there): never a folder with other things in it, which the app would
 * fill and could clear. Marked once accepted (and by the runner when packages or
 * tools first use a folder).
 */
export async function checkDataDir(dir: string, defaultDir: string): Promise<void> {
  const folder = resolve(dir);
  if (folder === resolve(defaultDir)) return;
  if (isThereFollowing(folder)) {
    let entries: string[];
    try {
      entries = await readdir(folder);
    } catch (e) {
      throw new HttpError(400, `${folder} cannot be used for packages and tools: ${(e as Error).message}`);
    }
    if (!entries.includes(DATA_MARKER) && !entries.every((e) => DATA_ENTRIES.has(e))) {
      throw new HttpError(400, `${folder} is not empty. Choose an empty folder, or one Kuraa already uses for packages and tools.`);
    }
  }
  try {
    await markDataDir(folder);
  } catch (e) {
    throw new HttpError(400, `${folder} cannot be used for packages and tools: ${(e as Error).message}`);
  }
}

/**
 * The settings a hub keeps: a JSON file, and the flags given at start, which win.
 * `current` is what applies.
 */
export class SettingsStore {
  private stored: Settings;
  /** The file was there and could not be read as settings when this store began: set aside before it is written (0809). */
  private unreadable: boolean;

  constructor(
    /** The file they are kept in. */
    readonly file: string,
    /** Those set by flags at start: they win, and the app says so. */
    readonly flags: Partial<Settings> = {},
    /** Where packages and tools are kept when no folder is chosen (accepted without the marker). */
    readonly defaultDataDir: string = hostDataDir(),
  ) {
    ({ settings: this.stored, unreadable: this.unreadable } = readSettingsSaying(file));
  }

  /** The file read again, as a carry changed it while the hub started (0754): what applies is then what it holds. */
  reread(): void {
    ({ settings: this.stored, unreadable: this.unreadable } = readSettingsSaying(this.file));
  }

  /** What is saved, without the flags. */
  get saved(): Settings {
    return this.stored;
  }

  /** What applies: what is saved, with the flags winning. */
  get current(): Settings {
    return { ...this.stored, ...this.flags };
  }

  get fromFlags(): (keyof Settings)[] {
    return (Object.keys(this.flags) as (keyof Settings)[]).filter((k) => this.flags[k] !== undefined);
  }

  /**
   * Check and keep new settings; whether what applies changed. A wrong value is refused (HttpError 400) and nothing is
   * kept. A setting a flag gives keeps what was saved for it, whatever is sent: the flag wins for as long as the host runs
   * (0047), and no longer. Preferences sends back every setting as it showed them, the flags' among them, so taking
   * them would keep --allow-network or --allow-write for every later start without the flag. What the file holds that
   * this version does not know (a newer version's fields, or a value of a field it cannot read and did not change) is
   * written back as it was (1000 S6): an older version run once after a newer one leaves the newer's settings be.
   */
  save(v: unknown): Promise<boolean> {
    // In the file's turn (JsonStore): two saves at once kept in the order asked, the file and what applies saying the same.
    // What applies is the new settings from within the turn, so a save after this one starts from them; back as it was
    // where they could not be written.
    let changed = false;
    let was: Settings | null = null;
    let next: Settings | null = null;
    return this.kept
      .change(async (raw) => {
        const kept = Object.fromEntries(this.fromFlags.map((k) => [k, this.stored[k]]));
        next = settingsFrom({ ...(v && typeof v === 'object' ? v : {}), ...kept }, true);
        if (next.dataDir && next.dataDir !== this.stored.dataDir) await checkDataDir(next.dataDir, this.defaultDataDir);
        const before = JSON.stringify(this.current);
        was = this.stored;
        this.stored = next;
        changed = JSON.stringify(this.current) !== before;
        return withOthers(raw, next);
      })
      .then(
        () => {
          this.unreadable = false;
          return changed;
        },
        (e: unknown) => {
          if (was && this.stored === next) this.stored = was;
          throw e;
        },
      );
  }

  /**
   * The file as it is, a JSON object, changed in its turn. A file that could not be read is kept beside, never written
   * over (0809): one that is not settings now, or that this store could not read as it began, whatever it holds by the
   * time it is saved (what applied was not what it held).
   */
  private readonly kept = new JsonStore<Record<string, unknown>>(() => this.file, {
    read: (text) => {
      if (text === null) return {};
      if (this.unreadable) throw new Error('not read as it began');
      const v = JSON.parse(text) as unknown;
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not settings');
      return v as Record<string, unknown>;
    },
    write: (v) => `${JSON.stringify(v, null, 2)}\n`,
  });
}

/**
 * Settings as written over what the file held (`raw`): the fields this version knows as `next` says, but a value it
 * could not read and that `next` leaves as it read it (its default), kept as the file had it; and the file's other
 * fields, a newer version's, as they are (1000 S6).
 */
function withOthers(raw: Record<string, unknown>, next: Settings): Record<string, unknown> {
  let was: Settings;
  try {
    was = settingsFrom(raw);
  } catch {
    was = { ...DEFAULT_SETTINGS };
  }
  const out: Record<string, unknown> = {};
  for (const k of KNOWN) {
    const now = (next as unknown as Record<string, unknown>)[k];
    const unchanged = Object.hasOwn(raw, k) && JSON.stringify(now) === JSON.stringify((was as unknown as Record<string, unknown>)[k]);
    if (unchanged) out[k] = raw[k];
    else if (now !== undefined) out[k] = now;
  }
  for (const [k, x] of Object.entries(raw)) if (!KNOWN.has(k)) out[k] = x;
  return out;
}

/** What runs, the timings and syncing, for every host of a hub, from its settings. */
export interface FromSettings {
  run: RunOptions;
  timings: Partial<HostTimings>;
  peers: { bootstrap?: string[]; relays?: string[] };
}

/**
 * Host options from settings. `fixed` is what only flags set (the components,
 * --allow-unsandboxed, engines named with --engine) and timings that win over the
 * settings (tests), and the engines and environments the host has (`engines`,
 * `environments`): with running code on, every engine on for the device runs
 * (1000 M1: the core names none). An environment the host does not have is passed
 * over, not an error at every start. The components' options are the hub's to give
 * (component-options.ts, runOptionsOf).
 */
export function fromSettings(
  s: Settings,
  fixed: { run?: Partial<RunOptions>; timings?: Partial<HostTimings>; engines?: string[]; environments?: string[] } = {},
): FromSettings {
  const environment = s.environment && (!fixed.environments || fixed.environments.includes(s.environment)) ? s.environment : undefined;
  const r = fixed.run ?? {};
  return {
    run: {
      ...r,
      engines: (r.engines ?? (s.runCode ? [...(fixed.engines ?? [])] : [])).filter((e) => e !== 'none'),
      environment,
      allowInstalls: s.allowInstalls,
      renderWhereCodeRuns: s.renderWhereCodeRuns,
      runFor: s.runFor,
      renderFor: s.renderFor,
      allowWorkspaceWrite: s.allowWrite,
      allowNetwork: s.allowNetwork,
      dataDir: s.dataDir ?? r.dataDir,
      memory: s.memory ?? undefined,
      cpus: s.cpus ?? undefined,
      disk: s.disk ?? undefined,
      ...(r.options ? { options: r.options } : {}),
    },
    timings: {
      ...(s.saveSeconds !== null ? { flushMs: Math.round(s.saveSeconds * 1000) } : {}),
      ...(s.versionSeconds !== null ? { idleCommitMs: Math.round(s.versionSeconds * 1000) } : {}),
      ...fixed.timings,
    },
    peers: { ...(s.bootstrap.length ? { bootstrap: s.bootstrap } : {}), ...(s.relays.length ? { relays: s.relays } : {}) },
  };
}
