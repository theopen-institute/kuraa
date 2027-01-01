// A hub's own settings, its owner's (0831 R10e, L8; the host's settings.ts, 0196, 0267): Preferences, the components
// added from folders and taken out, the open-source projects they rest on. The host's hub-routes.ts answers them, the
// page's hubHostSettings.ts asks them.
import type { Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import type { FeatureCategory } from '@kuraa-writer/feature-kit';
import { coreRoute, wire } from './route.js';

/** The owner's settings (the host's settings.ts), as the Preferences dialog edits them. */
export interface HubSettings {
  bootstrap: string[];
  /** Relays to go through to computers that cannot be reached directly, by key. */
  relays: string[];
  runCode: boolean;
  environment: string | null;
  memory: string | null;
  cpus: number | null;
  disk: string | null;
  allowWrite: boolean;
  allowNetwork: boolean;
  allowInstalls: boolean;
  renderWhereCodeRuns: boolean;
  /** Whom this computer runs code for besides you (0368). */
  runFor?: 'nobody' | 'own' | 'members';
  renderFor?: 'nobody' | 'own' | 'members';
  dataDir: string | null;
  saveSeconds: number | null;
  versionSeconds: number | null;
  workspaces: string | null;
  /** The git program beside libgit2, for what it does better (0283); off, libgit2 alone. */
  gitProgram: boolean;
}

/** A component from a package, as Settings shows it (the host's component-packages.ts). */
export interface ComponentInfo {
  id: string | null;
  label: string;
  version: string | null;
  description: string | null;
  author: string | null;
  homepage: string | null;
  funding: string | null;
  from: 'flag' | 'folder';
  path: string;
  /** What it brings, by kind, as its manifest says (loaded or not). */
  brings: ('feature' | 'format' | 'theme' | 'style' | 'export-style' | 'language' | 'block' | 'client')[];
  /** Its manifest's points (0403), each `major.minor`. */
  requires: { [point: string]: string };
  uses: { [point: string]: string };
  provides: { [point: string]: string };
  /** What it may do, apart from points. */
  may: string[];
  /** Where its host half runs; null where it has none. */
  runtimes: ('node' | 'bare')[] | null;
  problem: string | null;
  removed?: boolean;
  /** Where it came from, as the host keeps it (0925): a repository, a zip file or a folder; none for one named as the host started. */
  source?: ComponentSource;
  /** A newer version on its repository's branch (0925): offered, or why it is not; null where it is up to date. */
  update?: ComponentUpdate | null;
  /** When its repository was last looked at for a newer version (ms since 1970). */
  checked?: number;
  /** The versions its repository has (its tags, newest first), to choose one to keep (1155). */
  versions?: string[];
  /** An update installed, in use when the app starts again (0925): its version. */
  updated?: string;
}

/**
 * How the host stands with Kuraa's catalogue of components (0944 §2, §4): the one it has, when it last fetched it, why
 * that failed, and each component of its own or added that has a newer version listed: offered, or why it may not run
 * here.
 */
export interface CatalogueStanding {
  serial: number | null;
  fetched: number | null;
  expired: boolean;
  problem: string | null;
  offered: { [id: string]: { version: string; problem?: string } };
  /** Kuraa's own components running in a version from the catalogue (step 4): that version, and the one carried. */
  inUse: { [id: string]: { version: string; carried: string } };
  /** Versions fetched, in use once the host starts again (§5). */
  ready: { [id: string]: string };
  /** Why the newest version of a component could not be fetched, until it is. */
  unfetched: { [id: string]: string };
  /** Versions that failed their trial here (§4), each with why: not run here again. */
  failed: { [id: string]: { [version: string]: string } };
}

/** Where a component of the Components folder came from (0925), kept by the host, never said by the component. */
export type ComponentSource =
  // `tag`: the version it is held to (1155), in place of its branch's newest.
  | { kind: 'git'; url: string; branch: string; tag?: string; folder?: string; commit: string }
  | { kind: 'zip'; name: string }
  | { kind: 'folder'; path: string };

/** A newer commit found on a component's branch (0925): its version, offered; or why it is not. */
export type ComponentUpdate = { commit: string; version: string } | { commit: string; problem: string };

/**
 * How a component is added (0925): from a folder of the host's computer; from a git repository (its address, a branch or a tag,
 * the folder in it); or from a zip file (its name, and its bytes as base64), `replace` naming the component it updates.
 */
export type ComponentFrom =
  | { path: string }
  | { git: { url: string; branch?: string; folder?: string } }
  | { zip: { name: string; data: string }; replace?: string };

/** What the Preferences dialog shows. */
export interface SettingsView {
  settings: HubSettings;
  /** Those set by flags, which win over the settings, by name: those above, and the device's own Preferences does not show (`saveBattery`). */
  fromFlags: string[];
  defaults: { memory: string; cpus: number; disk: string; saveSeconds: number; versionSeconds: number };
  defaultWorkspaces: string;
  defaultDataDir: string;
  environments: { id: string; label: string; available: boolean; message: string }[];
  formats: { id: string; label: string }[];
  /** The features the host has loaded (0082). */
  features: { id: string; label: string; description: string; scope?: 'person' | 'device'; category?: FeatureCategory; listedWith?: string; settingsTopic?: string }[];
  /** New workspaces can be added (where they go is a setting). */
  canAdd: boolean;
  /** Where they go is the app's to say, not a setting (a phone's: Documents, the one folder its Files app shows). */
  workspacesFixed?: true;
  /** Components from packages (0196, step 8), loaded or not, as each says it is. */
  components: ComponentInfo[];
  /** The Components folder, which Add from a folder… adds to; null where the host has none. */
  componentsFolder: string | null;
  /** Started without components from elsewhere (0196, §7). */
  withoutComponents: boolean;
  /** Kuraa's catalogue of components (0944), as the host stands with it; null where it reads none (no Components folder). */
  catalogue: CatalogueStanding | null;
  /** The host's git: whether libgit2 loads (where not, the git program is its git), and the git in use, in words. */
  git: { libgit2: boolean; inUse: string };
}

const VIEW = wire<SettingsView>();

export const HUB_SETTINGS = {
  /** The owner's settings, for Preferences. */
  get: coreRoute({ method: 'GET', path: '/hub/api/settings', reply: VIEW }),
  /** The settings saved, whole: answered once every workspace has reopened with them. */
  save: coreRoute({ method: 'PUT', path: '/hub/api/settings', body: wire<HubSettings>(), reply: VIEW }),
  /** The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments. */
  acknowledgments: coreRoute({ method: 'GET', path: '/hub/api/acknowledgments', reply: wire<{ acknowledgments: Acknowledgment[] }>() }),
  /** A component added (0196, step 8; 0925: from a folder, a git repository or a zip file): answered once every workspace has reopened with it. */
  addComponent: coreRoute({ method: 'POST', path: '/hub/api/components', body: wire<ComponentFrom>(), reply: VIEW }),
  /** The components from repositories looked at for a newer version (0925): `force`, now, else where not looked at for ten minutes. */
  checkComponents: coreRoute({ method: 'POST', path: '/hub/api/components/check', body: wire<{ force?: boolean }>(), reply: VIEW }),
  /** A component from a repository updated to the newer version found (0925): in use when the app starts again. Its id, encoded. */
  updateComponent: coreRoute({ method: 'POST', path: '/hub/api/components/:id/update', params: { id: '.*' }, body: wire<{ version?: string | null }>(), reply: VIEW }),
  /** A component taken out of the Components folder: in use until the app starts again. Its id, encoded (400 where it is not UTF-8). */
  removeComponent: coreRoute({ method: 'DELETE', path: '/hub/api/components/:id', params: { id: '.*' }, reply: VIEW }),
} as const;
