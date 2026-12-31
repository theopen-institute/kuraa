// A hub's own device (0831 R10e, L8; 0332, 0389, 0417, 0742, 0756, 0964): its name and the release it runs, what it
// saves and takes on the disk, past versions of large files, whether it looks for updates on its own, the features for
// you and for it with no workspace open, its own features and slots, and its components' options (1000 M1). The host's hub-routes.ts answers them (changed by the owner alone), the page's hubDevice.ts
// asks them.
import type { FeatureStatus, SaveChoices } from '@kuraa-writer/feature-kit';
import type { HubWorkspace } from './hub-workspaces.js';
import { BYTES, coreRoute, wire } from './route.js';

/** What a folder takes on the disk (0742): bytes, and how many files. */
export interface DiskTaken {
  bytes: number;
  files: number;
}

/** What one workspace here takes on the disk (0742); a part null where it is not to be found. */
export interface WorkspaceDiskUse {
  id: string;
  name: string;
  /** Its folder: your files. */
  folder: DiskTaken | null;
  /** Its history (its git folder, without Kuraa's records); `versions`: those its history holds. */
  history: (DiskTaken & { versions: number | null }) | null;
  /** Kuraa's records for it; `records`: how many this device holds. */
  records: (DiskTaken & { records: number | null }) | null;
}

/** A history kept beside its folder (0700) whose folder is gone, and which no workspace listed has (1066). */
export interface LeftHistory extends DiskTaken {
  id: string;
  /** The folder it was of: its name, and where it was. */
  name: string;
  folder: string;
  /** How many versions it holds, and when the last was made (ms since 1970); null where it holds none, or cannot be read. */
  versions: number | null;
  last: number | null;
}

/** A workspace deleted, or taken off with its folder, kept a while where there is no Trash (0545): its folder's name before, and the day (1131). */
export interface KeptWorkspace extends DiskTaken {
  id: string;
  name: string;
  day: string;
}

/** What the workspaces here take on the disk, and what is free on the disk new ones go to (0742). */
export interface DiskUse {
  workspaces: WorkspaceDiskUse[];
  /** What is kept of workspaces deleted or taken off, where there is no Trash (a phone): thirty days (0900). */
  kept?: DiskTaken | null;
  /** The workspaces among it, each put back from there (1131). */
  deleted?: KeptWorkspace[];
  /** Histories whose folder is gone (1066). */
  left?: LeftHistory[];
  /** The packages and tools Kuraa fetched, with its caches. */
  tools?: DiskTaken | null;
  disk: { free: number; size: number } | null;
}

/** Past versions of large files on this device (0756): kept here, or fetched when opened; each workspace open, as it stands. */
export interface PastVersions {
  fetched: boolean;
  /** `versions`, `bytes`: what this device let go of; `opened`: what it fetched when opened and keeps, as in a cache (0769). */
  workspaces: { id: string; name: string; versions: number; bytes: number; opened: { versions: number; bytes: number } }[];
}

/** Looking for updates on this device (0964): on its own, or only when its person asks; `components`: the hub reads Kuraa's catalogue (0944). */
export interface UpdateLooks {
  on: boolean;
  components: boolean;
}

/** A value an option of a component may have (1000 M1): words, a number, true or false, or a list of words. */
export type ComponentOptionValue = string | number | boolean | string[];

/** An option of a device's component (1000 M1), as its manifest says it: what Settings › Components draws it as. */
export interface ComponentOption {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array';
  title?: string;
  description?: string;
  default?: ComponentOptionValue;
  enum?: (string | number)[];
  minimum?: number;
  maximum?: number;
}

/**
 * The device's components' options (1000 M1), each component that has some (an engine's images): its options as its
 * manifest says them (but a program's, given only where Kuraa starts), those its owner set, and those given where it
 * started, which win (shown, not changed here).
 */
export interface ComponentOptionsView {
  components: { id: string; options: { [name: string]: ComponentOption }; set: { [name: string]: ComponentOptionValue }; given: { [name: string]: ComponentOptionValue } }[];
}

/** This device's features as switched here (0417 §10), by id. */
const FEATURES = wire<{ features: Record<string, boolean> }>();
/** What this device chose for its slots (0417 §7), by slot. */
const SLOTS = wire<{ slots: Record<string, string> }>();

export const HUB_DEVICE = {
  /**
   * This device's name (0332): as its person gave it (`chosen`), else what its workspaces call it; and the release the
   * hub runs (null from the repository).
   */
  name: coreRoute({ method: 'GET', path: '/hub/api/device', reply: wire<{ name: string; chosen: boolean; release?: string | null }>() }),
  /** This device named (0332): in every workspace, at once for those open. */
  setName: coreRoute({ method: 'PUT', path: '/hub/api/device', body: wire<{ name: string }>(), reply: wire<{ name: string; chosen: boolean }>() }),
  /** What this device saves (0389): its person's choices. */
  saving: coreRoute({ method: 'GET', path: '/hub/api/saving', reply: wire<SaveChoices>() }),
  /** What this device saves changed (0389): kept at once. */
  setSaving: coreRoute({ method: 'PUT', path: '/hub/api/saving', body: wire<Partial<SaveChoices>>(), reply: wire<SaveChoices>() }),
  /** What the workspaces here take on the disk (0742): the owner's, as their folders are (0047). */
  disk: coreRoute({ method: 'GET', path: '/hub/api/disk', reply: wire<DiskUse>() }),
  /** A history whose folder is gone put away (1066): to the Trash, else kept thirty days; those left. 409 where something has it. */
  removeHistory: coreRoute({ method: 'POST', path: '/hub/api/disk/remove-history', body: wire<{ id: string }>(), reply: wire<{ left: LeftHistory[] }>() }),
  /**
   * A history whose folder is gone put back as a folder (1068) in `into` (default: where new workspaces go), and opened:
   * `own`, a copy of your own that syncs with no one, as you or this device are in the workspace no longer, or it is on the
   * list already. 409 where something has it, or it is not whole.
   */
  putBackHistory: coreRoute({ method: 'POST', path: '/hub/api/disk/put-back-history', body: wire<{ id: string; into?: string }>(), reply: wire<{ workspace: HubWorkspace; own: boolean }>() }),
  /** A workspace deleted here put back in `into` (default: where new workspaces go), and opened (1131); `own` as for a history put back. */
  putBackDeleted: coreRoute({ method: 'POST', path: '/hub/api/disk/put-back-deleted', body: wire<{ id: string; into?: string }>(), reply: wire<{ workspace: HubWorkspace; own: boolean }>() }),
  /** Past versions of large files here (0756). */
  pastVersions: coreRoute({ method: 'GET', path: '/hub/api/past-versions', reply: wire<PastVersions>() }),
  /** Fetched when opened, or kept on this device (0756): kept at once. */
  setPastVersions: coreRoute({ method: 'PUT', path: '/hub/api/past-versions', body: wire<{ fetched: boolean }>(), reply: wire<PastVersions>() }),
  /** A workspace's versions fetched when opened let go of now (0769). */
  letGoOpened: coreRoute({ method: 'POST', path: '/hub/api/past-versions/let-go-opened', body: wire<{ workspace: string }>(), reply: wire<PastVersions>() }),
  /** Whether this device looks for updates on its own (0964); 404 where the hub keeps no settings of its own. */
  updateLooks: coreRoute({ method: 'GET', path: '/hub/api/update-looks', reply: wire<UpdateLooks>() }),
  /** Looking for updates turned on or off (0964): kept at once. */
  setUpdateLooks: coreRoute({ method: 'PUT', path: '/hub/api/update-looks', body: wire<{ on: boolean }>(), reply: wire<UpdateLooks>() }),
  /** How the features for you and for this device stand with no workspace open (0417 §10). */
  features: coreRoute({ method: 'GET', path: '/hub/api/features', reply: wire<{ features: FeatureStatus[] }>() }),
  /** This device's features as switched here (0417 §10); 404 where the hub keeps no settings of its own. */
  deviceFeatures: coreRoute({ method: 'GET', path: '/hub/api/device-features', reply: FEATURES }),
  /** One of this device's features switched on or off (0417 §10): kept at once; the choices as they are then. */
  setDeviceFeature: coreRoute({ method: 'PUT', path: '/hub/api/device-features', body: wire<{ id: string; on: boolean }>(), reply: FEATURES }),
  /** A person's features set otherwise on this device (0657), kept by its hub (1000 R7); 404 where it keeps no settings of its own. */
  personHere: coreRoute({ method: 'GET', path: '/hub/api/person-here', reply: FEATURES }),
  /** A person's feature set otherwise on this device, on or off, or (null) as elsewhere: kept at once; the choices as they are then. */
  setPersonHere: coreRoute({ method: 'PUT', path: '/hub/api/person-here', body: wire<{ id: string; on: boolean | null }>(), reply: FEATURES }),
  /** The device's components' options (1000 M1); 404 where the hub keeps no settings of its own. */
  componentOptions: coreRoute({ method: 'GET', path: '/hub/api/component-options', reply: wire<ComponentOptionsView>() }),
  /**
   * A device's component's options set (1000 M1), each to a value or (null) unset: kept at once, every workspace opened
   * again where it gives what runs code; the options as they are then. 400 with why where one may not be so.
   */
  setComponentOptions: coreRoute({ method: 'PUT', path: '/hub/api/component-options', body: wire<{ id: string; options: { [name: string]: ComponentOptionValue | null } }>(), reply: wire<ComponentOptionsView>() }),
  /** What this device chose for its slots (0417 §7); 404 where the hub keeps no settings of its own. */
  deviceSlots: coreRoute({ method: 'GET', path: '/hub/api/device-slots', reply: SLOTS }),
  /** What one of this device's slots takes chosen (0417 §7), or (null) Kuraa's own: kept at once; the choices as they are then. */
  setDeviceSlot: coreRoute({ method: 'PUT', path: '/hub/api/device-slots', body: wire<{ slot: string; chosen: string | null }>(), reply: SLOTS }),
  /**
   * A report of what went wrong (0936), made of this device's logs, its person's words and what the page's console said,
   * sealed and sent to where your settings say: where, and the id it was kept by. 400 with why where it was not sent.
   */
  sendReport: coreRoute({ method: 'POST', path: '/hub/api/report', body: wire<ReportAsked>(), reply: wire<{ to: string; id: string }>() }),
  /** Where reports may go (0936): your servers that take them, and where yours go now (null: nowhere). */
  reportPlaces: coreRoute({ method: 'GET', path: '/hub/api/report/places', reply: wire<{ places: { name: string; to: string }[]; /** Your servers that take none, or did not answer (1026). */ without: { name: string; reached: boolean }[]; to: string | null }>() }),
  /** The same report as JSON, not sealed (0936): for its person to read, save and send as they choose. */
  reportFile: coreRoute({ method: 'POST', path: '/hub/api/report/file', body: wire<ReportAsked>(), reply: BYTES }),
} as const;

/** What a report is asked with (0936): its person's words, and the last lines the page's console said. */
export interface ReportAsked {
  what?: string;
  console?: string[];
}
