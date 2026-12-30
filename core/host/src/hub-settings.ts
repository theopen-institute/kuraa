// The hub's settings as Preferences shows and keeps them (hub.ts; 0792 R5): the settings, which flags set, the defaults,
// the environments and whether code can run there, the formats, features and components (0196); kept as a page sends
// them, never undoing what this device's own settings keep apart (0332, 0389, 0417, 0756), and applied by every
// workspace opened again. The owner's alone (0047).
import { resolve } from 'node:path';
import { DEFAULT_POLICY } from '@kuraa-writer/run-kit';
import { DEFAULT_TIMINGS, type HostOptions } from './host.js';
import { HttpError } from './base/errors.js';
import { knownFeatures } from './feature-shape.js';
import { gitInUse, libgitHere } from './repositoryAt.js';
import type { SettingsView } from './settings.js';
import type { SerialQueue } from './base/serial.js';
import type { HubComponents } from './hub-components.js';
import type { HubOptions } from './hub-types.js';

/** What Preferences are given of the hub. */
export interface HubSettingsPort {
  readonly o: Pick<HubOptions, 'settings' | 'hosts' | 'componentsDir' | 'withoutComponents' | 'filesShows'>;
  /** The list's turn: settings kept and applied in it. */
  readonly serial: SerialQueue;
  mayOwn(): void;
  /** What runs code, as every workspace's host is given it (Hub.hostOptions). */
  run(): HostOptions['run'];
  /** The components loaded, so that a setting naming an environment no longer there is passed over (hub-components.ts). */
  loadComponents: HubComponents['loadComponents'];
  /** The components as Settings shows them: where each came from, and its update (0925). */
  shownComponents?: HubComponents['shown'];
  /** How the host stands with Kuraa's catalogue (0944), where it reads one. */
  catalogue?: HubComponents['catalogueStanding'];
  /** Where new workspaces go by default. */
  defaultRoot(): string;
  /** People may add workspaces: not to a hub of one folder. */
  canAdd(): boolean;
  /** Every workspace closed and opened again with the options as they now are. */
  reconfigure(): Promise<void>;
}

export class HubSettings {
  constructor(private readonly p: HubSettingsPort) {}

  /** What the Preferences dialog shows: the settings, which flags set, the defaults, and whether code can run. */
  async settingsView(): Promise<SettingsView> {
    this.p.mayOwn();
    const store = this.p.o.settings;
    if (!store) throw new HttpError(404, 'This host is set up with flags when it starts');
    const run = this.p.run();
    const loaded = await this.p.loadComponents();
    const environments: SettingsView['environments'] = await Promise.all([...(loaded?.environments.values() ?? [])].map(async (e) => {
      try {
        return { id: e.id, label: e.label, ...(await e.check(run?.options?.[e.id])) };
      } catch (err) {
        return { id: e.id, label: e.label, available: false, message: (err as Error).message };
      }
    }));
    return {
      settings: store.current,
      fromFlags: store.fromFlags,
      defaults: {
        memory: DEFAULT_POLICY.memory, cpus: DEFAULT_POLICY.cpus, disk: DEFAULT_POLICY.disk,
        saveSeconds: DEFAULT_TIMINGS.flushMs / 1000, versionSeconds: DEFAULT_TIMINGS.idleCommitMs / 1000,
      },
      defaultWorkspaces: resolve(this.p.defaultRoot()),
      defaultDataDir: store.defaultDataDir,
      environments,
      formats: (this.p.o.hosts?.types ?? []).map((t) => ({ id: t.id, label: t.label })),
      // A server's (1001) runs in a server's own process alone: never switched in an app's Settings.
      features: knownFeatures(this.p.o.hosts?.features, this.p.o.hosts?.manifests).flatMap((f) => (f.scope === 'server' ? [] : [{ id: f.id, label: f.label, description: f.description ?? '', ...(f.scope !== 'workspace' ? { scope: f.scope } : {}), ...(f.category ? { category: f.category } : {}), ...(f.listedWith ? { listedWith: f.listedWith } : {}), ...(f.settingsTopic ? { settingsTopic: f.settingsTopic } : {}) }])),
      canAdd: this.p.canAdd(),
      ...(this.p.o.filesShows ? { workspacesFixed: true as const } : {}),
      components: this.p.shownComponents ? await this.p.shownComponents(this.p.o.hosts?.components ?? []) : this.p.o.hosts?.components ?? [],
      componentsFolder: this.p.o.componentsDir ?? null,
      withoutComponents: !!this.p.o.withoutComponents,
      catalogue: this.p.catalogue?.() ?? null,
      git: { libgit2: libgitHere(), inUse: gitInUse(store.current.gitProgram) },
    };
  }

  /**
   * Keep new settings (refused, with what is wrong, if a value is), and apply
   * them: every workspace's host is closed, writing and committing its edits,
   * and opened again with them. The address and access code stay the same.
   */
  saveSettings(v: unknown): Promise<SettingsView> {
    return this.p.serial(async () => {
      this.p.mayOwn();
      const store = this.p.o.settings;
      if (!store) throw new HttpError(404, 'This host is set up with flags when it starts');
      // This device's name is PUT /hub/api/device's alone (0332), what it saves PUT /hub/api/saving's (0389), its
      // features and slots PUT /hub/api/device-features' and device-slots' (0417 §10, §7), a person's features set
      // otherwise here PUT /hub/api/person-here's (1000 R7), and whether it looks for updates PUT /hub/api/update-looks'
      // (0964), whether it interrupts its person PUT /hub/api/notifications/here's (1114 §7), and its components' options PUT /hub/api/component-options' (1000 M1): a page's settings, loaded before a
      // change of one, never undo it.
      const { deviceName, saveBattery, saveData, deviceFeatures, personHere, deviceSlots, pastVersions, lookForUpdates, notificationsHere, componentOptions } = store.saved;
      if (await store.save({ ...(v && typeof v === 'object' ? v : {}), deviceName, saveBattery, saveData, deviceFeatures, personHere, deviceSlots, pastVersions, lookForUpdates, notificationsHere, componentOptions })) {
        // The workspaces opened again: each one's repository made anew, with the program or without (hostOptions).
        await this.p.reconfigure();
      }
      return this.settingsView();
    });
  }
}
