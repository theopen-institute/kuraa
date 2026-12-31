// This device, as its hub's API asks of it (0332, 0389, 0417, 0742, 0756, 0964): its name, what it saves and takes on
// the disk, past versions of large files, whether it looks for updates, its features and slots, its components' options. One area of HubApi (hubApi.ts), as `hub.thisDevice`
// (0792 R8). Each route asked as its definition says (core-routes' HUB_DEVICE: 0831 L8).
import type { FeatureStatus, SaveChoices } from '@kuraa-writer/feature-kit';
import { HUB_DEVICE, type ComponentOptionsView, type ComponentOptionValue, type DiskUse, type LeftHistory, type PastVersions, type ReportAsked, type UpdateLooks } from '@kuraa-writer/core-routes';
import { ApiError, type HubAsk } from './hostApi.js';
export type { ComponentOption, ComponentOptionsView, ComponentOptionValue, DiskTaken, DiskUse, KeptWorkspace, LeftHistory, PastVersions, UpdateLooks, WorkspaceDiskUse } from '@kuraa-writer/core-routes';

/** A hub's own device (`hub.thisDevice`). */
export class HubDevice {
  constructor(private readonly hub: HubAsk) {}

  /**
   * This device's name (0332): as its person gave it (chosen), else what its workspaces call it; null where the hub
   * keeps no settings or the page is not its owner's. `release`: the release the hub runs, null from the repository
   * (pnpm dev); left out by an older hub.
   */
  async device(): Promise<{ name: string; chosen: boolean; release?: string | null } | null> {
    try {
      return await this.hub.call(HUB_DEVICE.name);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Name this device (0332): in every workspace, at once for those open. */
  setDeviceName(name: string) {
    return this.hub.call(HUB_DEVICE.setName, { body: { name } });
  }

  /** What this device saves (0389): its person's choices; null where the hub keeps no settings or the page is not its owner's. */
  async saveChoices(): Promise<SaveChoices | null> {
    try {
      return await this.hub.call(HUB_DEVICE.saving);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** What the workspaces here take on the disk (0742); null where the hub does not say (an older one) or the page is not its owner's. */
  async diskUse(): Promise<DiskUse | null> {
    try {
      return await this.hub.call(HUB_DEVICE.disk);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** A history whose folder is gone put away (1066): those left. */
  async removeHistory(id: string): Promise<LeftHistory[]> {
    return (await this.hub.call(HUB_DEVICE.removeHistory, { body: { id } })).left;
  }

  /** A history whose folder is gone put back as a folder in `into`, and opened (1068); `own`: a copy of your own now, syncing with no one. */
  putBackHistory(id: string, into?: string) {
    return this.hub.call(HUB_DEVICE.putBackHistory, { body: { id, ...(into === undefined ? {} : { into }) } });
  }

  /** A workspace deleted here, and kept a while, put back in `into` and opened (1131). */
  putBackDeleted(id: string, into?: string) {
    return this.hub.call(HUB_DEVICE.putBackDeleted, { body: { id, ...(into === undefined ? {} : { into }) } });
  }

  /** Change what this device saves (0389): kept at once. */
  setSaveChoices(choices: Partial<SaveChoices>) {
    return this.hub.call(HUB_DEVICE.setSaving, { body: choices });
  }

  /** Past versions of large files here (0756); null where the hub does not say (an older one) or the page is not its owner's. */
  async pastVersions(): Promise<PastVersions | null> {
    try {
      return await this.hub.call(HUB_DEVICE.pastVersions);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Fetched when opened, or kept on this device (0756): kept at once. */
  setPastVersions(fetched: boolean) {
    return this.hub.call(HUB_DEVICE.setPastVersions, { body: { fetched } });
  }

  /** Whether this device looks for updates on its own (0964); null where the hub does not say (an older one, or one with no settings) or the page is not its owner's. */
  async updateLooks(): Promise<UpdateLooks | null> {
    try {
      return await this.hub.call(HUB_DEVICE.updateLooks);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Looking for updates turned on or off (0964): kept at once. */
  setUpdateLooks(on: boolean) {
    return this.hub.call(HUB_DEVICE.setUpdateLooks, { body: { on } });
  }

  /** A report sent where your settings say (0936): where, and the id it was kept by. ApiError (400) with why, where not sent. */
  sendReport(asked: ReportAsked) {
    return this.hub.call(HUB_DEVICE.sendReport, { body: asked });
  }

  /** Where reports may go (0936): your servers that take them, and where yours go now. */
  reportPlaces() {
    return this.hub.call(HUB_DEVICE.reportPlaces);
  }

  /** The same report as JSON, not sealed (0936), to save. */
  async reportFile(asked: ReportAsked): Promise<Blob> {
    return (await this.hub.call(HUB_DEVICE.reportFile, { body: asked })).blob();
  }

  /** A workspace's versions fetched when opened let go of now (0769), as Settings › Host's *Let them go now*. */
  letGoOpened(workspace: string) {
    return this.hub.call(HUB_DEVICE.letGoOpened, { body: { workspace } });
  }

  /**
   * How the features for you and for this device stand with no workspace open (0417 §10); null where the hub does not
   * say (an older one).
   */
  async scopedFeatures(): Promise<FeatureStatus[] | null> {
    try {
      return (await this.hub.call(HUB_DEVICE.features)).features;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** This device's features as switched here (0417 §10), by id; null where the hub keeps no settings or the page is not its owner's. */
  async deviceFeatures(): Promise<Record<string, boolean> | null> {
    try {
      return (await this.hub.call(HUB_DEVICE.deviceFeatures)).features;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /**
   * The device's components' options (1000 M1: an engine's images), its owner's; null where the hub keeps no settings
   * or the page is not its owner's.
   */
  async componentOptions(): Promise<ComponentOptionsView | null> {
    try {
      return await this.hub.call(HUB_DEVICE.componentOptions);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** A device's component's options set (1000 M1), each to a value or (null) unset: kept at once; the options as they are then. */
  setComponentOptions(id: string, options: Record<string, ComponentOptionValue | null>): Promise<ComponentOptionsView> {
    return this.hub.call(HUB_DEVICE.setComponentOptions, { body: { id, options } });
  }

  /** Switch one of this device's features on or off (0417 §10): kept at once; the choices as they are then. */
  async setDeviceFeature(id: string, on: boolean): Promise<Record<string, boolean>> {
    return (await this.hub.call(HUB_DEVICE.setDeviceFeature, { body: { id, on } })).features;
  }

  /**
   * A person's features set otherwise on this device (0657), as its hub keeps them (1000 R7), by id; null where the hub
   * keeps no settings or the page is not its owner's.
   */
  async personHere(): Promise<Record<string, boolean> | null> {
    try {
      return (await this.hub.call(HUB_DEVICE.personHere)).features;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** A person's feature set otherwise on this device, or (null) as elsewhere (0657): kept at once; the choices as they are then. */
  async setPersonHere(id: string, on: boolean | null): Promise<Record<string, boolean>> {
    return (await this.hub.call(HUB_DEVICE.setPersonHere, { body: { id, on } })).features;
  }

  /** What this device chose for its slots (0417 §7), by slot; null where the hub keeps no settings or the page is not its owner's. */
  async deviceSlots(): Promise<Record<string, string> | null> {
    try {
      return (await this.hub.call(HUB_DEVICE.deviceSlots)).slots;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Choose what one of this device's slots takes (0417 §7), or (null) Kuraa's own: kept at once; the choices as they are then. */
  async setDeviceSlot(slot: string, chosen: string | null): Promise<Record<string, string>> {
    return (await this.hub.call(HUB_DEVICE.setDeviceSlot, { body: { slot, chosen } })).slots;
  }
}
