// The devices in git config (0028, 0072, 0112, 0136): each device in the workspace a git remote whose URL is
// `kuraa://<device key>`, the remotes following the records (syncRemotesNow), a remote added for a device to fetch
// from, those of devices not in let go of (a server's), and removals from before applied. Which devices are in is the
// records' to say (who.ts, devicesFrom); git config is them applied (config.ts). Part of Identity (identity.ts), which
// it reaches through RemotesContext.
import type { Repository } from '../repository.js';
import type { SerialQueue } from '../serial.js';
import { KURAA_SCHEME, hex, remoteName, type Member, type WorkspaceConfig, type WorkspaceIdentity } from './config.js';
import type { KeyPair } from '../keys.js';
import type { DevicesInOut } from './who.js';

/** What the remotes reach of the Identity they are part of (identity.ts builds it): each read when asked. */
export interface RemotesContext {
  readonly git: Repository;
  readonly settings: WorkspaceConfig;
  /** Changes to the members, one at a time (Identity's). */
  readonly serial: SerialQueue;
  workspace(): Promise<WorkspaceIdentity | null>;
  deviceKey(): Promise<KeyPair>;
  devices(): Promise<DevicesInOut>;
  removed(): Promise<string[]>;
  devicesOf(workspace: string): Promise<Set<string>>;
}

export class Remotes {
  constructor(private readonly ctx: RemotesContext) {}

  /** The devices in the workspace, this one aside (0072): as the records say, each by its remote's name. */
  async members(): Promise<Member[]> {
    const { in: inside } = await this.ctx.devices();
    return (await this.ctx.settings.remotes()).filter((m) => inside.has(m.key));
  }

  /**
   * The devices this one syncs or fetches with: those in the workspace, and, for
   * a fork, those of the workspace it came from (0072: as the records of that
   * one here say), each by its remote's name.
   */
  async devicesToMeet(): Promise<Member[]> {
    const members = await this.members();
    const ws = await this.ctx.workspace();
    const origin = ws?.forkedFrom?.split('@')[0];
    if (!origin) return members;
    const theirs = await this.ctx.devicesOf(origin);
    return [...members, ...(await this.ctx.settings.remotes()).filter((r) => theirs.has(r.key) && !members.some((m) => m.key === r.key))];
  }

  /**
   * A remote for a device to fetch from (under a free name), unless it is out;
   * its name. Says nothing of whether it is in: a device joining fetches from the
   * device that lets it in before it holds the records that say so.
   */
  addRemote(key: string, name: string): Promise<string | null> {
    return this.ctx.serial(() => this.addRemoteNow(key, name));
  }

  private async addRemoteNow(key: string, name: string): Promise<string | null> {
    if (!hex.test(key) || key.length !== 64) throw new Error('Not a device key');
    if ((await this.ctx.removed()).includes(key)) return null;
    const remotes = await this.ctx.settings.remotes();
    const known = remotes.find((m) => m.key === key);
    if (known) return known.name;
    const names = await this.ctx.git.remotes();
    const base = remoteName(name);
    let pick = base;
    for (let i = 2; names.includes(pick); i++) pick = `${base}-${i}`;
    await this.ctx.settings.write((g) => g.addRemote(pick, `${KURAA_SCHEME}${key}`));
    return pick;
  }

  /** A removal from before (0072: none made now), applied: never accepted again. */
  async removeMemberNow(key: string): Promise<void> {
    // Recorded as removed before it is forgotten: stopped in between, the device is still never
    // accepted again, and whoever sees its remote gone can rely on the record being there.
    if (!(await this.ctx.settings.getAll('kuraa.removed')).includes(key)) await this.ctx.settings.write((g) => g.addSetting('kuraa.removed', key));
    const m = (await this.ctx.settings.remotes()).find((x) => x.key === key);
    if (m) await this.ctx.settings.write((g) => g.removeRemote(m.name));
  }

  /**
   * Let go of the remotes of devices that are not in (0112): one let in by a link
   * whose join never came. `keep`: devices let in a moment ago, whose join may
   * still come. Only for a server, which forks nothing (a fork keeps the remotes
   * of the workspace it came from).
   */
  pruneRemotes(keep: Set<string>): Promise<number> {
    return this.ctx.serial(async () => {
      if (!(await this.ctx.workspace())) return 0;
      const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
      const { in: inside } = await this.ctx.devices();
      let n = 0;
      for (const r of await this.ctx.settings.remotes()) {
        if (r.key === self || inside.has(r.key) || keep.has(r.key)) continue;
        await this.ctx.settings.write((g) => g.removeRemote(r.name));
        n++;
      }
      return n;
    });
  }

  /** Make the remotes what the records say (0072): one for each device in, none for a device out. */
  async syncRemotesNow(): Promise<void> {
    if (!(await this.ctx.workspace())) return;
    const self = (await this.ctx.deviceKey()).publicKey.toString('hex');
    const { in: inside, out } = await this.ctx.devices();
    const remotes = await this.ctx.settings.remotes();
    for (const r of remotes) if (out.has(r.key)) await this.ctx.settings.write((g) => g.removeRemote(r.name));
    const have = new Set(remotes.map((r) => r.key));
    for (const [key, d] of inside) {
      if (key === self || have.has(key)) continue;
      // One device's name never stands in the way of the rest (0136): a name git will not have as a
      // remote's gives way to a plain one. Git's settings held by another writer: later, as ever.
      try {
        await this.addRemoteNow(key, d.name || 'device');
      } catch (e) {
        if (/could not lock config file/.test((e as Error).message)) throw e;
        await this.addRemoteNow(key, 'device');
      }
    }
  }
}
