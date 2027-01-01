// The owner's settings of a hub, as its API asks of them (the host's settings.ts; 0196, 0267): Preferences, the
// components added from folders, the open-source projects they rest on. One area of HubApi (hubApi.ts), as
// `hub.hostSettings` (0792 R8). Each route asked as its definition says (core-routes' HUB_SETTINGS: 0831 L8).
import { HUB_SETTINGS, type ComponentFrom, type HubSettings } from '@kuraa-writer/core-routes';
import type { HubAsk } from './hostApi.js';
export type { ComponentFrom, ComponentInfo, ComponentSource, ComponentUpdate, HubSettings, SettingsView } from '@kuraa-writer/core-routes';

/** A hub's own settings, its owner's (`hub.hostSettings`). */
export class HubHostSettings {
  constructor(private readonly hub: HubAsk) {}

  /** The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments. */
  acknowledgments() { return this.hub.call(HUB_SETTINGS.acknowledgments); }

  /** The owner's settings, for Preferences. */
  settings() { return this.hub.call(HUB_SETTINGS.get); }

  /** Save the settings; answers once every workspace has reopened with them. */
  saveSettings(s: HubSettings) { return this.hub.call(HUB_SETTINGS.save, { body: s }); }

  /**
   * Add a component (0196, step 8; 0925): from a folder of the host's computer (its path), a git repository or a zip
   * file; answers once every workspace has reopened with it. A zip file that `replace`s one is its update.
   */
  addComponent(from: string | ComponentFrom) { return this.hub.call(HUB_SETTINGS.addComponent, { body: typeof from === 'string' ? { path: from } : from }); }

  /** The components from repositories looked at for a newer version (0925): `force`, now. */
  checkComponents(force = false) { return this.hub.call(HUB_SETTINGS.checkComponents, { body: { force } }); }

  /** A component from a repository updated to the newer version found (0925): in use when the app starts again. */
  updateComponent(id: string, version?: string | null) { return this.hub.call(HUB_SETTINGS.updateComponent, { params: { id }, body: { version } }); }

  /** Take a component out of the Components folder: in use until the app starts again. */
  removeComponent(id: string) { return this.hub.call(HUB_SETTINGS.removeComponent, { params: { id } }); }
}
