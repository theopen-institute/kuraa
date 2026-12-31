// A device's own settings as its hub keeps them (hub.ts): its name (0332), what it saves (0389), whether it looks for
// updates on its own (0964), and its features and slots switched here (0417 §7, §10), with whether a feature's
// contributions to what runs code are read here (0427 §6), and its components' options (1000 M1: an engine's images).
// Each kept at once in the hub's settings, in the list's turn; none where the hub keeps no settings of its own.
import { z } from 'zod';
import { CODE_POINTS } from '@kuraa-writer/run-kit';
import { DEFAULT_SAVE_CHOICES, SAVE_CHOICES, isDeviceSlot, onForYou, type FeatureStatus, type PersonChoices, type SaveChoices } from '@kuraa-writer/feature-kit';
import { HttpError } from './base/errors.js';
import { HostFeatures } from './features.js';
import { knownFeatures, withOptions, type WithOptions } from './feature-shape.js';
import { keptOptions, optionProblem, optionsFor } from './component-options.js';
import type { OptionsSchema, OptionValue } from './manifest-schema.js';
import type { ComponentOption, ComponentOptionsView } from '@kuraa-writer/core-routes';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { deviceLabel, letGoListFor, openedListFor, PastVersionsSetting, unnamedDevice } from './peers/index.js';
import type { DeviceBudget } from './budget.js';
import type { SerialQueue } from './base/serial.js';
import type { HubOptions } from './hub-types.js';
import type { KeptHost } from './host-start.js';
import type { YouKeeper } from './youStore.js';

/** Past versions of large files on this device (0756), as Settings › Host shows them. */
export interface PastVersions {
  /** Fetched when opened (let go of where a whole copy proves it holds them); else kept on this device. */
  fetched: boolean;
  /**
   * Each workspace open: what this device let go of (whole copies are said in its Health alone, 0756), and what it
   * fetched when opened and keeps as in a cache (`opened`, 0769).
   */
  workspaces: { id: string; name: string; versions: number; bytes: number; opened: { versions: number; bytes: number } }[];
}

/** Looking for updates on this device (0964), as Settings › Host shows it. */
export interface UpdateLooks {
  /** It looks on its own; off, only when its person asks. */
  on: boolean;
  /** This hub reads Kuraa's catalogue of components (0944): there is something here to look for, besides an app's own release. */
  components: boolean;
}

/** What a device's settings are given of the hub that keeps them. */
export interface DeviceSettingsPort {
  readonly o: Pick<HubOptions, 'hosts' | 'settings' | 'keptComponentOptions' | 'componentsDir' | 'withoutComponents'>;
  /** The hub's turn: adding, removing and saving its settings, one at a time. */
  readonly serial: SerialQueue;
  /** The workspaces' hosts open now, by id: each told the device's new name. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  /** Your settings' keeper (0205), where the hub keeps it: told the device's new name too. */
  you(): YouKeeper | null;
  /** What the device saves (0389), given its person's choices. */
  readonly budget: DeviceBudget;
  /** Every workspace opened again with the options as they now are. */
  reconfigure(): Promise<void>;
  /** *Notifications on this device* changed: the number on the app's icon counted again (1114 §7). */
  interruptsChanged?(): void;
  /** The device's components' options given where the hub started (1000 M1), which win over those set here. */
  optionsGiven(): Record<string, FeatureSettings>;
  log(m: string): void;
}

export class DeviceSettings {
  /**
   * Past versions fetched when opened or kept (0756), as its person chose: given to every workspace's host and node of
   * the hub, and to those joining or copying, which follow it as it changes. The hub's own, never the process's: where
   * one process holds the hubs of several people (0479), each one's choice holds for their workspaces alone.
   */
  readonly pastVersionsSetting: PastVersionsSetting;

  constructor(private readonly p: DeviceSettingsPort) {
    this.pastVersionsSetting = new PastVersionsSetting(this.fetched());
  }

  /** The device's mode (0073, step 6): current content where its person chose it; else, as unset, full history (0756). */
  private fetched(): boolean {
    return this.p.o.settings?.current.pastVersions === 'fetched';
  }

  /** Past versions of large files (0756): the device's choice, and how each workspace open stands. */
  async pastVersions(): Promise<PastVersions> {
    const workspaces: PastVersions['workspaces'] = [];
    for (const [id, { host }] of this.p.hosts) {
      const gitDir = await host.git.gitDir();
      const all = await letGoListFor(gitDir).entries().catch(() => []);
      const opened = await openedListFor(gitDir).held().catch(() => ({ versions: 0, bytes: 0 }));
      workspaces.push({ id, name: host.name, versions: all.length, bytes: all.reduce((n, [, item]) => n + item.size, 0), opened });
    }
    return { fetched: this.fetched(), workspaces };
  }

  /** Change it (0756): kept at once, nothing opened again; each workspace's keeping told, to let go or fetch back. */
  async setPastVersions(given: unknown): Promise<PastVersions> {
    if (!this.p.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    const parsed = z.object({ fetched: z.boolean() }).safeParse(given);
    if (!parsed.success) throw new HttpError(400, 'Past versions are fetched when opened (true) or kept on this device (false).');
    const store = this.p.o.settings;
    await this.p.serial(() => store.save({ ...store.saved, pastVersions: parsed.data.fetched ? 'fetched' : 'kept' }));
    this.pastVersionsSetting.set(parsed.data.fetched);
    return this.pastVersions();
  }

  /**
   * The versions a workspace fetched when they were opened let go of now (0769), not 30 days after each was last
   * opened: none kept as opened, and a round of letting go run at once (a version no whole copy proves it holds stays).
   */
  async letGoOpened(given: unknown): Promise<PastVersions> {
    const parsed = z.object({ workspace: z.string().max(200) }).safeParse(given);
    if (!parsed.success) throw new HttpError(400, 'Say which workspace.');
    const kept = this.p.hosts.get(parsed.data.workspace);
    if (!kept) throw new HttpError(404, 'That workspace is not open on this device.');
    await openedListFor(await kept.host.git.gitDir()).clear();
    await kept.host.peers?.node.pastVersionsRound();
    return this.pastVersions();
  }

  /**
   * This device's name (0332): as its person gave it, and whether they have (else what its workspaces call it, from the
   * computer's name, and suggestions are the page's to make).
   */
  async deviceName(): Promise<{ name: string; chosen: boolean }> {
    const chosen = this.p.o.settings?.current.deviceName ?? null;
    if (chosen) return { name: chosen, chosen: true };
    const node = [...this.p.hosts.values()].map((h) => h.host.peers?.node).find(Boolean);
    return { name: node?.name ?? unnamedDevice(), chosen: false };
  }

  /**
   * Name this device (0332): kept in the settings, and taken at once by every workspace open (and your settings'),
   * each telling its devices; those closed take it as they open.
   */
  async setDeviceName(given: string): Promise<{ name: string; chosen: boolean }> {
    if (!this.p.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    const name = deviceLabel(given);
    if (!name) throw new HttpError(400, 'A device needs a name');
    const store = this.p.o.settings;
    await this.p.serial(() => store.save({ ...store.saved, deviceName: name }));
    const nodes = [...this.p.hosts.entries()].map(([id, h]) => [id, h.host.peers] as const);
    await Promise.all([...nodes, ['your settings', this.p.you()?.peers() ?? null] as const].map(async ([id, peers]) => {
      if (!peers || peers.node.name === name) return;
      await peers.rename(name).catch((e: Error) => this.p.log(`[${id}] could not take this device's new name: ${e.message}`));
    }));
    return { name, chosen: true };
  }

  /** What this device saves (0389): its person's choices, each when the system asks (the default), always, or never. */
  saveChoices(): SaveChoices {
    const s = this.p.o.settings?.current;
    return { saveBattery: s?.saveBattery ?? DEFAULT_SAVE_CHOICES.saveBattery, saveData: s?.saveData ?? DEFAULT_SAVE_CHOICES.saveData };
  }

  /** Change what this device saves (0389): kept at once, nothing opened again. */
  async setSaveChoices(given: unknown): Promise<SaveChoices> {
    if (!this.p.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    const parsed = z.object({ saveBattery: z.enum(SAVE_CHOICES).optional(), saveData: z.enum(SAVE_CHOICES).optional() }, { error: 'What this device saves (saveBattery, saveData)' }).safeParse(given);
    if (!parsed.success) throw new HttpError(400, 'Save battery and Save data are each system, always or never.');
    const store = this.p.o.settings;
    await this.p.serial(() => store.save({ ...store.saved, ...parsed.data }));
    this.p.budget.setChoices(this.saveChoices(), this);
    return this.saveChoices();
  }

  /** Whether this device looks for updates on its own (0964): it does, unless its person turned that off. */
  looksForUpdates(): boolean {
    return this.p.o.settings?.current.lookForUpdates !== false;
  }

  /** Whether this device interrupts its person (1114 §7): it does, unless turned off here. */
  interrupts(): boolean {
    return this.p.o.settings?.current.notificationsHere !== false;
  }

  /** *Notifications on this device* as Settings shows it (1114 §7). */
  notificationsHere(): { on: boolean } {
    if (!this.p.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    return { on: this.interrupts() };
  }

  /** *Notifications on this device* turned on or off (1114 §7): kept at once, nothing opened again. */
  async setNotificationsHere(given: unknown): Promise<{ on: boolean }> {
    if (!this.p.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    const parsed = z.object({ on: z.boolean() }).safeParse(given);
    if (!parsed.success) throw new HttpError(400, 'Notifications on this device are on or off (on: true or false).');
    const store = this.p.o.settings;
    await this.p.serial(() => store.save({ ...store.saved, notificationsHere: parsed.data.on }));
    this.p.interruptsChanged?.();
    return this.notificationsHere();
  }

  /** Looking for updates as Settings shows it (0964): on or off, and whether this hub has components to look for. */
  updateLooks(): UpdateLooks {
    if (!this.p.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    return { on: this.looksForUpdates(), components: !!this.p.o.componentsDir && !this.p.o.withoutComponents };
  }

  /** Looking for updates turned on or off (0964): kept at once, nothing opened again. */
  async setUpdateLooks(given: unknown): Promise<UpdateLooks> {
    if (!this.p.o.settings) throw new HttpError(404, 'This host keeps no settings of its own');
    const parsed = z.object({ on: z.boolean() }, { error: 'Whether this device looks for updates (on)' }).safeParse(given);
    if (!parsed.success) throw new HttpError(400, 'Looking for updates is on or off (on: true or false).');
    const store = this.p.o.settings;
    await this.p.serial(() => store.save({ ...store.saved, lookForUpdates: parsed.data.on }));
    return this.updateLooks();
  }

  /**
   * How each person's and device's feature stands with no workspace open (0417 §10): what the page runs, with none
   * open, of those on for you or for this device. Made once for the components the hub has, again as they change.
   */
  scopedFeatures(): FeatureStatus[] {
    const key = [this.p.o.hosts?.features, this.p.o.hosts?.manifests] as const;
    const was = this.scoped;
    if (was && was.key[0] === key[0] && was.key[1] === key[1]) return was.list;
    let list: FeatureStatus[] = [];
    try {
      list = HostFeatures.scoped(this.p.o.hosts?.features ?? [], this.p.o.hosts?.manifests ?? [], (m) => this.p.log(m));
    } catch (e) {
      this.p.log(`could not say how the features for you and this device stand: ${(e as Error).message}`);
    }
    this.scoped = { key, list };
    return list;
  }
  private scoped: { key: readonly [unknown, unknown]; list: FeatureStatus[] } | undefined;

  /**
   * The device's features as switched on or off here (0417 §10: Settings › Components), by id; null where the hub
   * keeps no settings of its own (the page then keeps them).
   */
  deviceFeatures(): Record<string, boolean> | null {
    return this.p.o.settings ? { ...this.p.o.settings.current.deviceFeatures } : null;
  }

  /** What the device chose for its slots here (0417 §7: Settings › Components); null where the hub keeps no settings of its own. */
  deviceSlots(): Record<string, string> | null {
    return this.p.o.settings ? { ...this.p.o.settings.current.deviceSlots } : null;
  }

  /** Choose what one of the device's slots takes here (0417 §7), or (null) Kuraa's own again: kept at once. */
  async setDeviceSlot(slot: string, chosen: string | null): Promise<Record<string, string>> {
    const store = this.p.o.settings;
    if (!store) throw new HttpError(404, 'This host keeps no settings of its own');
    if (!isDeviceSlot(slot)) throw new HttpError(400, `"${slot}" is not one of a device's slots`);
    const next = { ...store.saved.deviceSlots };
    if (chosen === null) delete next[slot];
    else next[slot] = chosen;
    await this.p.serial(() => store.save({ ...store.saved, deviceSlots: next }));
    return this.deviceSlots() ?? {};
  }

  /**
   * A person's features set otherwise on this device (0657), by id; null where the hub keeps no settings of its own (the
   * page then keeps them, as it did before 1000 R7).
   */
  personHere(): Record<string, boolean> | null {
    return this.p.o.settings ? { ...this.p.o.settings.current.personHere } : null;
  }

  /**
   * A person's feature set otherwise on this device (0657), on or off, or (null) as elsewhere: kept at once, and each
   * workspace's features and the parts for you opened or closed to match (1000 R7).
   */
  async setPersonHere(id: string, on: boolean | null): Promise<Record<string, boolean>> {
    const store = this.p.o.settings;
    if (!store) throw new HttpError(404, 'This host keeps no settings of its own');
    const f = knownFeatures(this.p.o.hosts?.features, this.p.o.hosts?.manifests).find((x) => x.id === id);
    // One not here kept all the same, as your settings keep switches for features this device does not have.
    if (f && f.scope !== 'person') throw new HttpError(409, `${f.label} is not switched for a person`);
    const changed = await this.p.serial(() => {
      const next = { ...store.saved.personHere };
      if (on === null) delete next[id];
      else next[id] = on;
      return store.save({ ...store.saved, personHere: next });
    });
    if (changed) for (const { host } of this.p.hosts.values()) await host.personChoicesChanged().catch((e: Error) => host.log(`what you switched for yourself: ${e.message}`));
    return this.personHere() ?? {};
  }

  /**
   * Whether one of the device's features is on here: as switched, else as its manifest's `onByDefault` says; never one
   * not here. A hub that keeps no settings of its own (a server's, a server device's) has no switch: every device's
   * feature it was given is on, as whoever runs it chose them (0874; what runs code is the operator's, run-providers.ts).
   */
  deviceFeatureOn(id: string): boolean {
    const f = knownFeatures(this.p.o.hosts?.features, this.p.o.hosts?.manifests).find((x) => x.id === id && x.scope === 'device');
    if (!f) return false;
    const store = this.p.o.settings;
    if (!store) return true;
    return store.current.deviceFeatures[id] ?? f.onByDefault === true;
  }

  /**
   * Whether a feature's contributions to what runs code are read here (0427 §6): a device's as switched here, any
   * other's where it is loaded.
   */
  runsHere(id: string): boolean {
    const f = knownFeatures(this.p.o.hosts?.features, this.p.o.hosts?.manifests).find((x) => x.id === id);
    return !!f && (f.scope !== 'device' || this.deviceFeatureOn(id));
  }

  /**
   * Whether a feature is on for the person this hub serves, as far as they choose it (1000 R7): a person's, as they
   * switched it (`choices`; null where the hub keeps no settings of theirs, and nothing is off for them); any other's.
   */
  onForYou(id: string, choices: PersonChoices | null): boolean {
    const f = knownFeatures(this.p.o.hosts?.features, this.p.o.hosts?.manifests).find((x) => x.id === id);
    return !!f && (f.scope !== 'person' || !choices || onForYou(f, choices));
  }

  /**
   * Switch one of the device's features on or off here (0417 §10): kept at once. Nothing is opened again, but for one
   * whose host half gives what runs code (0427 §6: an engine, an environment, a tool, a renderer): every workspace, as
   * the runner takes them as it starts.
   */
  async setDeviceFeature(id: string, on: boolean): Promise<Record<string, boolean>> {
    const store = this.p.o.settings;
    if (!store) throw new HttpError(404, 'This host keeps no settings of its own');
    const f = knownFeatures(this.p.o.hosts?.features, this.p.o.hosts?.manifests).find((x) => x.id === id);
    if (!f) throw new HttpError(404, `No feature "${id}" here`);
    if (f.scope !== 'device') throw new HttpError(409, `${f.label} is not switched on for a device`);
    const runs = (this.p.o.hosts?.features ?? []).some((x) => x.id === id && (x.contributes ?? []).some((c) => CODE_POINTS.some((p) => p.point.id === c.point.id)));
    const changed = await this.p.serial(() => {
      // Said only where it differs from the feature's default, as a workspace's file says it (0087); read in its turn,
      // so a switch saved meanwhile is kept. One whose manifest says no default is kept either way: the page may have it
      // on at first for what the device offers (1017).
      const next = { ...store.saved.deviceFeatures };
      if (on === f.onByDefault) delete next[id];
      else next[id] = on;
      return store.save({ ...store.saved, deviceFeatures: next });
    });
    if (changed && runs) await this.reopenSoon();
    return this.deviceFeatures() ?? {};
  }

  /** What here has options its owner sets: the device's features, and formats, that say some in their manifests. */
  private withOptions(): WithOptions[] {
    return withOptions(this.p.o.hosts?.features, this.p.o.hosts?.manifests);
  }

  /** A device's component's options as its manifest says them (1000 M1); undefined for one that says none. */
  optionsSchemaOf(id: string): OptionsSchema | undefined {
    return this.withOptions().find((x) => x.id === id)?.options;
  }

  /** A component's options as they are now: its owner's, those given where the hub started winning, its defaults where neither says. */
  optionsOf(id: string): FeatureSettings {
    const schema = this.optionsSchemaOf(id);
    const kept = this.p.o.settings?.current.componentOptions ?? this.p.o.keptComponentOptions?.();
    return optionsFor(schema, keptOptions(schema, kept?.[id]).kept, this.p.optionsGiven()[id]).options;
  }

  /**
   * The device's components' options, for their pages in Settings › Components (1000 M1): each device's feature and format
   * that has some, its options but a program's (given only where Kuraa starts), as its owner set them and as given where the
   * hub started. Null where the hub keeps no settings of its own.
   */
  componentOptions(): ComponentOptionsView | null {
    const store = this.p.o.settings;
    if (!store) return null;
    const given = this.p.optionsGiven();
    const kept = store.current.componentOptions ?? {};
    const components = this.withOptions().flatMap((f) => {
      const shown = Object.entries(f.options.properties).filter(([, p]) => !p.program);
      if (!shown.length) return [];
      const options = Object.fromEntries(shown.map(([name, p]): [string, ComponentOption] => [name, {
        type: p.type,
        ...(p.title !== undefined ? { title: p.title } : {}),
        ...(p.description !== undefined ? { description: p.description } : {}),
        ...(p.default !== undefined ? { default: p.default } : {}),
        ...(p.enum !== undefined ? { enum: p.enum } : {}),
        ...(p.minimum !== undefined ? { minimum: p.minimum } : {}),
        ...(p.maximum !== undefined ? { maximum: p.maximum } : {}),
      }]));
      const pick = (set: FeatureSettings | undefined) => Object.fromEntries(Object.entries(set ?? {}).filter(([name]) => name in options)) as Record<string, OptionValue>;
      return [{ id: f.id, options, set: pick(kept[f.id]), given: pick(given[f.id]) }];
    });
    return { components };
  }

  /**
   * A device's component's options set by its owner (1000 M1), each to a value or (null) unset: checked by its manifest,
   * kept at once; every workspace opened again where it gives what runs code, as the runner takes them as it starts. A
   * program's path is refused: it is given only where Kuraa starts.
   */
  async setComponentOptions(id: string, change: Record<string, unknown>): Promise<ComponentOptionsView> {
    const store = this.p.o.settings;
    if (!store) throw new HttpError(404, 'This host keeps no settings of its own');
    const f = this.withOptions().find((x) => x.id === id);
    if (!f) throw new HttpError(404, `No component "${id}" with options on this device`);
    for (const [name, v] of Object.entries(change)) {
      const p = f.options.properties[name];
      if (!p) throw new HttpError(400, `${name} is not one of ${f.label}’s options`);
      if (p.program) throw new HttpError(409, `${name} is given only where Kuraa starts (--option ${id}.${name}=…)`);
      const why = v === null ? null : optionProblem(name, p, v);
      if (why) throw new HttpError(400, why);
    }
    const runs = (this.p.o.hosts?.features ?? []).some((x) => x.id === id && (x.contributes ?? []).some((c) => CODE_POINTS.some((p) => p.point.id === c.point.id)));
    const changed = await this.p.serial(() => {
      // Read in its turn, so options saved meanwhile are kept; a component with none set said nowhere.
      const all = { ...store.saved.componentOptions };
      const set: Record<string, OptionValue> = { ...all[id] };
      for (const [name, v] of Object.entries(change)) {
        if (v === null) delete set[name];
        else set[name] = v as OptionValue;
      }
      if (Object.keys(set).length) all[id] = set;
      else delete all[id];
      const { componentOptions: _was, ...rest } = store.saved;
      return store.save(Object.keys(all).length ? { ...rest, componentOptions: all } : rest);
    });
    if (changed && runs) await this.reopenSoon();
    return this.componentOptions()!;
  }

  /** The workspaces' reopening waiting its turn, not begun: a switch saved meanwhile is taken by it too. */
  private reopening: Promise<void> | null = null;

  /**
   * Every workspace opened again in the hub's turn, after what is saved before it (0427 §6): switches made one after
   * another while the workspaces reopen share the next reopening, rather than each closing and opening them all again.
   */
  private reopenSoon(): Promise<void> {
    this.reopening ??= this.p.serial(async () => {
      this.reopening = null;
      await this.p.reconfigure();
    });
    return this.reopening;
  }
}
