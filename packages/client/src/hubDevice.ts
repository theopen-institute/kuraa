// This device, as its hub's API asks of it (0332, 0389, 0417, 0742, 0756): its name, what it saves and takes on the
// disk, past versions of large files, its features and slots. One area of HubApi (hubApi.ts), as `hub.thisDevice`
// (0792 R8).
import type { FeatureStatus, SaveChoices } from '@kuraa-writer/feature-kit';
import { ApiError, type HubAsk } from './hostApi.js';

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

/** What the workspaces here take on the disk, and what is free on the disk new ones go to (0742). */
export interface DiskUse {
  workspaces: WorkspaceDiskUse[];
  disk: { free: number; size: number } | null;
}

/** Past versions of large files on this device (0756): kept here, or fetched when opened; each workspace open, as it stands. */
export interface PastVersions {
  fetched: boolean;
  /** `versions`, `bytes`: what this device let go of; `opened`: what it fetched when opened and keeps, as in a cache (0769). */
  workspaces: { id: string; name: string; versions: number; bytes: number; opened: { versions: number; bytes: number } }[];
}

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
      return await this.hub.json<{ name: string; chosen: boolean; release?: string | null }>('/hub/api/device');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Name this device (0332): in every workspace, at once for those open. */
  setDeviceName(name: string) {
    return this.hub.json<{ name: string; chosen: boolean }>('/hub/api/device', { method: 'PUT', body: JSON.stringify({ name }) });
  }

  /** What this device saves (0389): its person's choices; null where the hub keeps no settings or the page is not its owner's. */
  async saveChoices(): Promise<SaveChoices | null> {
    try {
      return await this.hub.json<SaveChoices>('/hub/api/saving');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** What the workspaces here take on the disk (0742); null where the hub does not say (an older one) or the page is not its owner's. */
  async diskUse(): Promise<DiskUse | null> {
    try {
      return await this.hub.json<DiskUse>('/hub/api/disk');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Change what this device saves (0389): kept at once. */
  setSaveChoices(choices: Partial<SaveChoices>) {
    return this.hub.json<SaveChoices>('/hub/api/saving', { method: 'PUT', body: JSON.stringify(choices) });
  }

  /** Past versions of large files here (0756); null where the hub does not say (an older one) or the page is not its owner's. */
  async pastVersions(): Promise<PastVersions | null> {
    try {
      return await this.hub.json<PastVersions>('/hub/api/past-versions');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Fetched when opened, or kept on this device (0756): kept at once. */
  setPastVersions(fetched: boolean) {
    return this.hub.json<PastVersions>('/hub/api/past-versions', { method: 'PUT', body: JSON.stringify({ fetched }) });
  }

  /** A workspace's versions fetched when opened let go of now (0769), as Settings › Host's *Let them go now*. */
  letGoOpened(workspace: string) {
    return this.hub.json<PastVersions>('/hub/api/past-versions/let-go-opened', { method: 'POST', body: JSON.stringify({ workspace }) });
  }

  /**
   * How the features for you and for this device stand with no workspace open (0417 §10); null where the hub does not
   * say (an older one).
   */
  async scopedFeatures(): Promise<FeatureStatus[] | null> {
    try {
      return (await this.hub.json<{ features: FeatureStatus[] }>('/hub/api/features')).features;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** This device's features as switched here (0417 §10), by id; null where the hub keeps no settings or the page is not its owner's. */
  async deviceFeatures(): Promise<Record<string, boolean> | null> {
    try {
      return (await this.hub.json<{ features: Record<string, boolean> }>('/hub/api/device-features')).features;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Switch one of this device's features on or off (0417 §10): kept at once; the choices as they are then. */
  async setDeviceFeature(id: string, on: boolean): Promise<Record<string, boolean>> {
    return (await this.hub.json<{ features: Record<string, boolean> }>('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id, on }) })).features;
  }

  /** What this device chose for its slots (0417 §7), by slot; null where the hub keeps no settings or the page is not its owner's. */
  async deviceSlots(): Promise<Record<string, string> | null> {
    try {
      return (await this.hub.json<{ slots: Record<string, string> }>('/hub/api/device-slots')).slots;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }

  /** Choose what one of this device's slots takes (0417 §7), or (null) Kuraa's own: kept at once; the choices as they are then. */
  async setDeviceSlot(slot: string, chosen: string | null): Promise<Record<string, string>> {
    return (await this.hub.json<{ slots: Record<string, string> }>('/hub/api/device-slots', { method: 'PUT', body: JSON.stringify({ slot, chosen }) })).slots;
  }
}
