// The device's own state (0831 R7): what belongs to the device rather than to a workspace (Host) or a person
// (PersonScope), held by one object, visible and closed as one thing. The device's app makes one (deviceEntry.ts) and
// its hubs give it to every workspace's host (HostOptions.device), so that a device that runs several people's hubs
// (0479) has one of each thing, outliving each hub; a hub or host made without one (a server, a test) is given the
// process's own (thisDevice), as the state held here was the process's before it was the device's.
//
// What stays module state, and why, is said where it is: per-process locks and memos of pure results (one per file or
// key, whoever asks), and configuration set once at start.
import { DeviceDownloads } from './downloads.js';
import { ToolStores } from './tools.js';
import { CredentialChanges } from './credential-changes.js';
import { PastVersionsFacts } from './peers/index.js';

export class Device {
  /** What components fetch when first needed (downloads.ts, 0625), as each stands on the device: every host's. */
  readonly downloads = new DeviceDownloads();
  /** Tools (tools.ts, 0045): one store per data folder, every host's that keeps its data there. */
  readonly tools = new ToolStores();
  /** Who is told as a credential is entered, changed or removed here (credential-changes.ts, 0417): every host's parts. */
  readonly credentialChanges = new CredentialChanges();
  /** What whole copies last answered for past versions let go of, and what could not come back (peers/letGo.ts, 0756): for Health. */
  readonly pastVersions = new PastVersionsFacts();
  private closed = false;

  /** Whether it was closed: nothing it held is held any more. */
  get isClosed(): boolean {
    return this.closed;
  }

  /** Let go of everything it holds: as the device's app stops, every hub stopped first. Again, nothing. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.downloads.close();
    this.tools.close();
    this.credentialChanges.close();
    this.pastVersions.close();
  }
}

let processDevice: Device | null = null;

/** The process's own device: for a hub or host made without one (a server, the command line, a test). Made once. */
export function thisDevice(): Device {
  return (processDevice ??= new Device());
}
