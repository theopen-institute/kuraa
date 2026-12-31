// A person's backups of a workspace, kept by its host (0422; 1000 S4: out of host.ts): what Backups (backups.ts) is given
// of the host, and the clock they sync by on their own, as the device's budget allows (0389).
import { Backups, type BackupStore } from './backups.js';
import { askForBackup, backupWanted } from './copyBackups.js';
import { paced, SAVING_BATTERY, type Paced } from './budget.js';
import { BACKUP_TOKENS, siteSignIn, tokensAt } from './credentialed.js';
import { NON_INTERACTIVE } from './git.js';
import type { HostPorts } from './host-ports.js';
import { syncGitOf } from './syncGit.js';
import { workspaceIdAt } from './base/workspaceFile.js';

/** What the host gives of its own beside its ports. */
export interface BackupsKeptPort {
  /** Whether this host keeps its person's backups (HostOptions.manageOnline). */
  managed(): boolean;
  /** Where their settings keep them (HostOptions.yourBackups). */
  store(): BackupStore | null;
  /** Syncing with devices turned on, where it is not. */
  startSyncing(): Promise<unknown>;
  /** A backup's branches, fetched, brought in (bring-in.ts). */
  bringInFrom(remote: string): Promise<string>;
}

export class BackupsKept {
  /** Its person's backups of this workspace (0422), where this host keeps them; null elsewhere. */
  backups: Backups | null = null;
  /** Synced on their own (0389: paced by the budget), and what stops it. */
  private clock: Paced | undefined;
  private stopBudget: (() => void) | undefined;
  private stopTokens: (() => void) | undefined;

  constructor(
    private readonly host: Pick<HostPorts, 'git' | 'options' | 'features' | 'keys' | 'timings' | 'log' | 'serial' | 'budget' | 'device' | 'linkChanged' | 'peers' | 'onRefsChanged'>,
    private readonly port: BackupsKeptPort,
  ) {}

  /**
   * Its person's backups (0422): the core copies the workspace to those their settings keep for it, of the kinds the
   * features on for them describe. Each takes what was committed, a while after; and, at start, whatever was committed
   * while the host was away. Synced on their own as the device's budget allows (0389).
   */
  start(): void {
    if (this.port.managed()) {
      const backups = new Backups({
        // The person's token for a backup's site, where the host keeps its person's credentials (0285), or a server device keeps
        // its person's tokens (0382).
        git: syncGitOf(this.host.git, this.host.options.managePerson || this.host.options.deviceBackups ? (url) => siteSignIn(this.host, url) : undefined, !!this.host.options.deviceBackups, () => tokensAt(this.host)),
        workspaceId: () => workspaceIdAt(this.host.git),
        startSyncing: async () => void (await this.port.startSyncing()),
        store: () => this.port.store(),
        // Of the features on here, for you too (1000 R7: as the page reads your choices, with this workspace's exceptions;
        // the host keeps them off, so none of theirs is listed); every one this host has, where it serves no one person.
        kinds: async () => this.host.features.gitSites(),
        serverDevice: !!this.host.options.deviceBackups,
        nonInteractive: NON_INTERACTIVE,
        delayMs: this.host.timings.onlineMs,
        log: (m) => this.host.log(m),
        serial: (fn) => this.host.serial(fn),
        bringIn: (remote) => this.port.bringInFrom(remote),
        // Spaces sealed on a backup before 0757 (0073, step 4c): the pack logs of those its person reads, taken from it.
        packs: () => {
          const packs = this.host.peers?.node.sealedPacks;
          return packs ? { take: (remote) => packs.fromBackup(remote) } : null;
        },
        // A repository Kuraa made, deleted with its backup where asked (0544): with the site's token, on a computer of
        // the person's own (not a server device's, on a server).
        ...(this.host.options.managePerson ? { siteToken: (site: string) => siteSignIn(this.host, `https://${site.replace(/_(\d+)$/, ':$1')}/`) } : {}),
        // Said on the change feed (0622), for a page showing them to read them again.
        standing: () => this.host.linkChanged('backups'),
        savingData: () => this.host.budget.budget().data === 'save',
        // Asked for by a copy of a workspace that was backed up (1077).
        wanted: { read: (has) => backupWanted(this.host.git, has), met: () => askForBackup(this.host.git, null) },
      });
      this.backups = backups;
      // Opened while the app is away (0984): nothing begun until it is back.
      if (this.host.options.away?.()) backups.away();
      this.host.onRefsChanged(() => backups.changed());
      // A site's token given here, or taken from your other computers (0440): each backup there that it may let in
      // tried again at once, not at the next round.
      this.stopTokens = this.host.device.credentialChanges.on((name) => {
        if (name.startsWith(`${BACKUP_TOKENS}/`)) void backups.retryFailed().catch(() => undefined);
      });
      backups.refresh();
    }
    // Backups synced on their own (0389): every `onlineSyncMs`, every 30 minutes while saving battery; on no clock
    // while saving data, nor offline, and at once when the network is back or data may be spent again. A push after a
    // commit goes as it did: the person's work leaves the device as soon as it can.
    const backups = this.backups;
    if (backups && this.host.timings.onlineSyncMs) {
      const pace = (): number | null => {
        const b = this.host.budget.budget();
        if (!b.online || b.data === 'save') return null;
        return b.battery === 'save' ? Math.max(SAVING_BATTERY.onlineSyncMs, this.host.timings.onlineSyncMs) : this.host.timings.onlineSyncMs;
      };
      // Put off while the app is away (0984).
      const syncAll = () => backups.syncDue().catch(() => undefined);
      const clock = paced(syncAll, pace, this.host.timings.onlineSyncMs);
      this.clock = clock;
      let was = pace() !== null;
      this.stopBudget = this.host.budget.onBudget(() => {
        const now = pace() !== null;
        if (now && !was) void syncAll();
        was = now;
        clock.again();
      });
    }
  }

  /**
   * A round in the background (a phone woken to sync, 0327): synced with its personal backups within `ms`, once its
   * devices have had their turn (0383's Not done, 0861). Fetched, merged and pushed, as the backups' clock does; only
   * pushed while saving data, as that clock then stops and a save's push still goes; nothing while offline. Null where
   * this workspace keeps no backup here.
   */
  async round(ms: number): Promise<{ backups: number; synced: number } | null> {
    if (!this.backups || ms <= 0) return null;
    const b = this.host.budget.budget();
    if (!b.online) return null;
    const r = await this.backups.syncWithin(ms, b.data !== 'save');
    return r.backups ? r : null;
  }

  /** Whether this workspace keeps a personal backup here (a round in the background leaves it time: 0861). */
  async any(): Promise<boolean> {
    return !!this.backups && (await this.backups.names().catch(() => [])).length > 0;
  }

  /** Stopped: nothing synced on its own any more, and the backups closed. */
  close(): void {
    this.clock?.stop();
    this.stopBudget?.();
    this.stopTokens?.();
    this.backups?.close();
  }
}
