// The owner's settings of a hub, as its API asks of them (the host's settings.ts; 0196, 0267): Preferences, the
// components added from folders, the open-source projects they rest on. One area of HubApi (hubApi.ts), as
// `hub.hostSettings` (0792 R8).
import type { Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import type { FeatureCategory } from '@kuraa-writer/feature-kit';
import type { HubAsk } from './hostApi.js';

/** The owner's settings (the host's settings.ts), as the Preferences dialog edits them. */
export interface HubSettings {
  bootstrap: string[];
  /** Relays to go through to computers that cannot be reached directly, by key. */
  relays: string[];
  runCode: boolean;
  environment: string | null;
  rImages: string[];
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

/** What the Preferences dialog shows. */
export interface SettingsView {
  settings: HubSettings;
  /** Those set by flags, which win over the settings. */
  fromFlags: (keyof HubSettings)[];
  defaults: { memory: string; cpus: number; disk: string; saveSeconds: number; versionSeconds: number };
  defaultWorkspaces: string;
  defaultDataDir: string;
  environments: { id: string; label: string; available: boolean; message: string }[];
  formats: { id: string; label: string }[];
  /** The features the host has loaded (0082). */
  features: { id: string; label: string; description: string; scope?: 'person' | 'device'; category?: FeatureCategory; listedWith?: string }[];
  /** New workspaces can be added (where they go is a setting). */
  canAdd: boolean;
  /** Components from packages (0196, step 8), loaded or not, as each says it is. */
  components: ComponentInfo[];
  /** The Components folder, which Add from a folder… adds to; null where the host has none. */
  componentsFolder: string | null;
  /** Started without components from elsewhere (0196, §7). */
  withoutComponents: boolean;
  /** The host's git: whether libgit2 loads (where not, the git program is its git), and the git in use, in words. */
  git: { libgit2: boolean; inUse: string };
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
  brings: ('feature' | 'format' | 'theme' | 'style' | 'language' | 'device' | 'block' | 'client')[];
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
}

/** A hub's own settings, its owner's (`hub.hostSettings`). */
export class HubHostSettings {
  constructor(private readonly hub: HubAsk) {}

  /** The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments. */
  acknowledgments() { return this.hub.json<{ acknowledgments: Acknowledgment[] }>('/hub/api/acknowledgments'); }

  /** The owner's settings, for Preferences. */
  settings() { return this.hub.json<SettingsView>('/hub/api/settings'); }

  /** Save the settings; answers once every workspace has reopened with them. */
  saveSettings(s: HubSettings) { return this.hub.json<SettingsView>('/hub/api/settings', { method: 'PUT', body: JSON.stringify(s) }); }

  /** Add a component from a folder of the host's computer (0196, step 8): answers once every workspace has reopened with it. */
  addComponent(path: string) { return this.hub.json<SettingsView>('/hub/api/components', { method: 'POST', body: JSON.stringify({ path }) }); }

  /** Take a component out of the Components folder: in use until the app starts again. */
  removeComponent(id: string) { return this.hub.json<SettingsView>(`/hub/api/components/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
}
