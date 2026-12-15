// The owner's settings of a hub, as its API asks of them (the host's settings.ts; 0196, 0267): Preferences, the
// components added from folders, the open-source projects they rest on. One area of HubApi (hubApi.ts), as
// `hub.hostSettings` (0792 R8). Each route asked as its definition says (core-routes' HUB_SETTINGS: 0831 L8).
import { HUB_SETTINGS, type HubSettings } from '@kuraa-writer/core-routes';
import type { HubAsk } from './hostApi.js';
export type { ComponentInfo, HubSettings, SettingsView } from '@kuraa-writer/core-routes';

/** A hub's own settings, its owner's (`hub.hostSettings`). */
export class HubHostSettings {
  constructor(private readonly hub: HubAsk) {}

  /** The open-source projects the components loaded rest on (0267), for Settings › Acknowledgments. */
  acknowledgments() { return this.hub.call(HUB_SETTINGS.acknowledgments); }

  /** The owner's settings, for Preferences. */
  settings() { return this.hub.call(HUB_SETTINGS.get); }

  /** Save the settings; answers once every workspace has reopened with them. */
  saveSettings(s: HubSettings) { return this.hub.call(HUB_SETTINGS.save, { body: s }); }

  /** Add a component from a folder of the host's computer (0196, step 8): answers once every workspace has reopened with it. */
  addComponent(path: string) { return this.hub.call(HUB_SETTINGS.addComponent, { body: { path } }); }

  /** Take a component out of the Components folder: in use until the app starts again. */
  removeComponent(id: string) { return this.hub.call(HUB_SETTINGS.removeComponent, { params: { id } }); }
}
