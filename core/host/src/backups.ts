// Personal backups (0422; before it the online copy, 0039, 0059, 0115): one person's copies of this workspace on a git
// server (GitHub, GitLab, any git host, or a folder), through which their own computers meet when they cannot reach
// each other directly. The core's: a component only describes a kind of them (`kuraa.git-sites`, host-kit's
// `GitSite`), and the person's settings say which there are, by the workspace's own id, so that each of their
// computers keeps the same ones (you.ts, `backup:<workspace>/<name>`).
//
// - Each save is pushed to every backup (a while after the last), and so is everything at start.
// - On Sync, and every few minutes as the budget paces it (the host's clock), each is fetched from, its branches merged
//   in (the same merges every device makes), and the result pushed.
// - A push refused because the backup moved (another computer of theirs pushed first) is followed by the same: fetch,
//   merge, push. Never forced.
// - What comes in is judged as work from one of the person's own devices, this one (`bringIn`, 0115).
// - A backup is a copy of the device (0757, *What it decides* 7): the spaces its person reads go on it as the branches
//   do, plain (`refs/spaces/<id>/…`), fetched back and brought in as the branches are. Before, they went only sealed
//   (0073, step 4c: each device's pack logs of them), which its other devices still take in from a backup holding them.
// - An address keeps one workspace (1077), as what is there is merged in: one another workspace of the person's is backed
//   up at is refused, and a copy of a workspace has a repository of its own (copyBackups.ts).
//
// The repository's git config is a cache of the settings: each backup has a remote, the one already at its address or
// one made for it (marked `remote.<name>.kuraaonline`, and taken away with it). Network calls run outside the host's
// queue of git work, with the token the person gave Kuraa for an https address's site, or on a computer of theirs their
// own git sign-in; only the merge runs in the queue.
import type { GitSite } from '@kuraa-writer/host-kit';
import { BACKUP_NAME, shownUrl, type BackupChange, type MadeRepository, type StoredBackup } from './you.js';
import { deletableOn, deleteMade } from './backupMaking.js';
import { oddAddress, sameAddress } from './sites.js';
import { serverDeviceAddressRefused, type SyncGit } from './syncGit.js';
import { errorKind, type ErrorKind } from './error-kinds.js';
import type { BackupWanted } from './copyBackups.js';

/** Your settings, as far as backups go (the hub's YouKeeper). */
export interface BackupStore {
  backups(): Promise<StoredBackup[] | null>;
  changeBackups(change: readonly BackupChange[], message?: string): Promise<void>;
}

/** A kind of backup offered here: from a feature on for the person, by its key (`sync-git.git`). */
export interface OfferedKind {
  key: string;
  feature: string;
  kind: GitSite;
}

/** How one backup stands, as the app shows it. */
export interface BackupStanding {
  /** Its name among the workspace's backups (and its remote's, where one was made for it). */
  name: string;
  /** Its kind's key (`sync-git.git`), and what people call it. */
  kind: string;
  label: string;
  /** Where, with no password in it. */
  url: string;
  /** When this device and it last had the same work (ISO), if they have. */
  lastSync: string | null;
  /** Why the last sync with it did not go through, if it did not. */
  error: string | null;
  /** What kind of error that is (0325: a sign-in refused, the server not reached …), where it is one the page has words for. */
  errorKind?: ErrorKind;
  /**
   * Failing: since when its syncs have failed (ms since 1970), and how many in a row (0782), so the page can tell a
   * failure being tried again from one that lasts.
   */
  failingSince?: number;
  failures?: number;
  /** Syncing with it now. */
  busy: boolean;
  /** Commits here it does not have yet, as far as this device knows (from its last fetch or push); null if unknown. */
  pending: number | null;
  /** Its repository Kuraa made, and may delete from here as it is removed (0544): on which site. */
  made?: { site: string };
  /** Where what is sent to it goes instead, where the repository's git settings, or this computer's, rewrite its address (1157). */
  goesTo?: string;
}

/**
 * Where git sends what is pushed to an address (1157): rewritten by the longest `url.<to>.pushInsteadOf` it begins with,
 * else by the longest `url.<to>.insteadOf`, as both gits do. The address itself where none is.
 */
export function pushedTo(url: string, settings: readonly (readonly [string, string])[]): string {
  const by = (which: string) => {
    let best: { from: string; to: string } | null = null;
    for (const [key, from] of settings) {
      const to = key.startsWith('url.') && key.toLowerCase().endsWith(`.${which}`) ? key.slice(4, -which.length - 1) : null;
      if (to !== null && from && url.startsWith(from) && from.length > (best?.from.length ?? 0)) best = { from, to };
    }
    return best && best.to + url.slice(best.from.length);
  };
  return by('pushinsteadof') ?? by('insteadof') ?? url;
}

/** A repository Kuraa made that could not be deleted (0544): the backup is kept, and this says why. */
export class RepositoryNotDeleted extends Error {}

export interface BackupsOptions {
  git: SyncGit;
  /** The workspace's own id, the same on each of the person's computers; null where it does not sync. */
  workspaceId(): Promise<string | null>;
  /** Turn syncing on (as a first invitation does), so that the workspace has an id to keep backups by. */
  startSyncing?(): Promise<void>;
  /** The person's settings; null where this host keeps none of theirs (a server's own, the command line). */
  store: () => BackupStore | null;
  /** The kinds offered here: each feature on for the person that contributes one. */
  kinds(): Promise<OfferedKind[]>;
  /** A server device's (0382): https addresses on the internet alone. */
  serverDevice: boolean;
  /** Environment for git talking to other computers: never a prompt for a password or a host key. */
  nonInteractive: Record<string, string>;
  /** Push this long after the last commit. */
  delayMs: number;
  log(message: string): void;
  /** Run in turn with the host's commits and merges (reading which commits the branches are at, so none is half made). */
  serial<T>(fn: () => Promise<T>): Promise<T>;
  /** Bring the branches fetched into refs/remotes/<remote>/ into the workspace's, as every device merges; what the merge into the open branch kept, to say. */
  bringIn(remote: string): Promise<string>;
  /**
   * The token kept for a site (`github.com`), to delete a repository Kuraa made there (0544): on a computer of the
   * person's own alone. Absent: none is deleted from here.
   */
  siteToken?(site: string): Promise<{ username: string; password: string } | null>;
  /**
   * How the backups stand may have changed (0622): one syncing, synced or failing, one added or removed, a commit not
   * yet in them. The host says so on its change feed, for a page showing them to read them again.
   */
  standing?(): void;
  /** Whether data is being saved (0389): what was put off while the app was away is then only pushed, as after a save. */
  savingData?(): boolean;
  /**
   * The sealed pack logs a backup holds from before 0757 (0073, step 4c), where this workspace syncs with its devices:
   * taken in once fetched (to BACKUP_PACKS here). None is put on a backup any more: its spaces go on it plain.
   */
  packs?(): { take(remote: string): Promise<void> } | null;
  /** The note of the backups its person is asked to give an address for (1077): the next, with as many as there are; let go of once each has one. */
  wanted?: { read(has: number): Promise<BackupWanted | null>; met(): Promise<void> };
}

/** An address as a remote's name: github.com/ada/notes → online-ada-notes. */
export function backupName(url: string): string {
  const tail = shownUrl(url).replace(/\.git$/, '').split(/[/:]/).filter(Boolean).slice(-2).join('-');
  const slug = tail.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `online-${slug || 'copy'}`;
}

/** A backup of `workspace` to add to those your settings keep (`all`), under a name none of its others has: `base`, else one from its address. */
export function backupToAdd(all: readonly StoredBackup[], workspace: string, b: { kind: string; url: string; made?: MadeRepository }, base = backupName(b.url)): BackupChange & { name: string } {
  const taken = new Set(all.filter((x) => x.workspace === workspace).map((x) => x.name));
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}-${i}`;
  return { workspace, name, backup: { kind: b.kind, url: b.url, ...(b.made ? { made: b.made } : {}) } };
}

/** Whether another workspace than `workspace` is backed up at the address `url`, by what your settings keep (1077). */
const anothersAt = (all: readonly StoredBackup[], workspace: string, url: string): boolean => {
  const at = sameAddress(url);
  return all.some((b) => b.workspace !== workspace && sameAddress(b.url) === at);
};

/** A backup's sealed pack logs (0073, step 4c; sealedPacks.ts' PACKS and BACKUP_PACKS): fetched here, never into a branch. */
const PACKS_SPEC = (remote: string) => `+refs/kuraa/packs/*:refs/kuraa/backup-packs/${remote}/*`;
/** A backup's spaces, plain (0757): fetched here apart from this device's own, then brought in (integrate.ts). */
export const BACKUP_SPACES = (remote: string) => `refs/kuraa/backup-spaces/${remote}/`;
const SPACES_SPEC = (remote: string) => `+refs/spaces/*:${BACKUP_SPACES(remote)}*`;

/** How long one fetch or push may take. */
const NETWORK_MS = 10 * 60_000;
/** How many times a push refused because the backup moved is tried again (after fetching and merging). */
const TRIES = 3;
/** Said where this host keeps no settings of the person's. */
const NOT_HERE = 'Backups need your settings, which this computer does not have.';

/** One backup of this workspace, as the settings keep it and the remote it is copied through here. */
interface Target {
  backup: StoredBackup;
  kind: OfferedKind;
  remote: string;
}

export class Backups {
  private readonly status = new Map<string, { lastSync: string | null; error: string | null; busy: boolean; failingSince?: number; failures?: number }>();
  /** One sync per backup at a time. */
  private readonly running = new Map<string, Promise<string | null>>();
  /** The backups as last read, by name; made again as the settings change. */
  private targets: Promise<Map<string, Target>> | null = null;
  private timer: NodeJS.Timeout | undefined;
  private closed = false;
  /** The app is away (a phone's, in the background: 0984): nothing started by a save or by the clock until it is back. */
  private held = false;
  /** What was put off while it was away: a push (a save's), or a whole sync (the clock's); null, nothing. */
  private owed: 'push' | 'sync' | null = null;
  /** Whether the sync the timer waits for fetches first. */
  private timerFetches = false;

  constructor(private readonly o: BackupsOptions) {}

  /** The person's settings opened or changed, here or on another computer of theirs: the backups read again. */
  youChanged(): void {
    if (this.closed) return;
    this.refresh();
  }

  /** The backups of this workspace, read again; one new here (added on another computer, or its kind turned on) synced with at once. */
  refresh(): void {
    const before = this.targets;
    this.targets = null;
    void Promise.all([before?.catch(() => null) ?? null, this.current()])
      .then(([was, now]) => {
        // The first read (as the host starts): what was committed while it was away pushed, a while after, as after a save.
        if (!was) return now.size ? this.changed() : undefined;
        for (const name of now.keys()) if (!was.has(name) && !this.putOff()) void this.sync(name).catch(() => undefined);
      })
      .catch((e: Error) => this.o.log(`backups: ${e.message}`));
  }

  private async current(): Promise<Map<string, Target>> {
    const reading = (this.targets ??= this.read().catch((e: Error) => {
      this.targets = null;
      throw e;
    }));
    const now = await reading;
    if (await this.ours([...now.values()][0])) return now;
    // Gone on in a fork since they were read (1069): the fork's are read instead, not the workspace's before.
    if (this.targets === reading) this.targets = null;
    return this.current();
  }

  /** Whether a backup is of the workspace this copy is in now, not of one it left for a fork (1069). */
  private async ours(t: Target | undefined): Promise<boolean> {
    return !t || t.backup.workspace === (await this.o.workspaceId());
  }

  /**
   * The backups the settings keep for this workspace, each of a kind offered here, with its remote (made where none is at
   * its address). One read at a time: two at once (a backup added, listed at once, while the settings' commit has every
   * workspace read them again) would each find no remote at a new backup's address and both make it, and the second fail.
   */
  private read(): Promise<Map<string, Target>> {
    const next = this.reading.then(() => this.readNow());
    this.reading = next.catch(() => undefined);
    void next.then(() => this.standing(), () => undefined);
    return next;
  }

  private standing(): void {
    if (!this.closed) this.o.standing?.();
  }

  /** The reads of the settings, one after another (read). */
  private reading: Promise<unknown> = Promise.resolve();

  private async readNow(): Promise<Map<string, Target>> {
    const out = new Map<string, Target>();
    const store = this.o.store();
    const id = store && (await this.o.workspaceId());
    const kept = id ? ((await store!.backups()) ?? []).filter((b) => b.workspace === id) : [];
    const kinds = new Map((await this.o.kinds()).map((k) => [k.key, k]));
    const remotes = await this.remotes();
    const urls = new Set(kept.map((b) => b.url));
    for (const b of kept) {
      const kind = kinds.get(b.kind);
      if (!kind) continue;
      // A server device's (0382): only those at an https address on the internet; one at SSH or a folder is the person's computers' alone.
      if (this.o.serverDevice && serverDeviceAddressRefused(b.url)) continue;
      let remote = [...remotes].find(([, url]) => shownUrl(url) === b.url)?.[0];
      if (!remote) {
        remote = b.name;
        for (let i = 2; remotes.has(remote); i++) remote = `${b.name}-${i}`;
        await this.o.git.addRemote(remote, b.url);
        await this.o.git.setSetting(`remote.${remote}.kuraaonline`, 'true');
        remotes.set(remote, b.url);
      }
      out.set(b.name, { backup: b, kind, remote });
    }
    // Remotes made for a backup the settings no longer keep: taken away, as the backup was (on another computer, say).
    // One of a kind not offered here now (its feature off for the person) stays, for when it is on again. Only where
    // the settings were read: a host that cannot read them leaves the remotes as they are.
    if (id) {
      const used = new Set([...out.values()].map((t) => t.remote));
      for (const [name, url] of remotes) {
        if (used.has(name) || urls.has(shownUrl(url))) continue;
        if ((await this.o.git.setting(`remote.${name}.kuraaonline`)) === 'true') await this.o.git.removeRemote(name).catch(() => undefined);
      }
    }
    for (const name of [...this.status.keys()]) if (!out.has(name)) this.status.delete(name);
    return out;
  }

  private async remotes(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const [key, url] of await this.o.git.settingsMatching('^remote\\..*\\.url$')) {
      const m = /^remote\.(.+)\.url$/.exec(key);
      if (m) out.set(m[1]!, url.trim());
    }
    return out;
  }

  /** The workspace's own id; where it has none, syncing turned on to give it one. */
  private async idToKeepBy(): Promise<string | null> {
    const id = await this.o.workspaceId();
    if (id || !this.o.startSyncing) return id;
    await this.o.startSyncing();
    return this.o.workspaceId();
  }

  /** Whether your settings are kept here, so backups may be added and removed (not `pnpm dev`'s, nor a new computer's). */
  kept(): boolean {
    return !!this.o.store();
  }

  /** The kinds a backup may be added as here. */
  kinds(): Promise<OfferedKind[]> {
    return this.o.kinds();
  }

  /** How each backup of this workspace stands. */
  async list(): Promise<BackupStanding[]> {
    const targets = await this.current();
    const rewritten = await this.o.git.settingsMatching('^url\\..*\\.(push)?insteadof$');
    return Promise.all([...targets.values()].map(async (t) => {
      const s = this.status.get(t.backup.name) ?? { lastSync: null, error: null, busy: false };
      const kind = s.error ? errorKind(s.error) : null;
      const goesTo = pushedTo(t.backup.url, rewritten);
      const site = this.o.siteToken ? deletableOn(t.kind.kind, t.backup.made) : null;
      return {
        name: t.backup.name,
        kind: t.kind.key,
        label: t.kind.kind.label,
        url: t.backup.url,
        ...s,
        ...(kind ? { errorKind: kind } : {}),
        pending: await this.pending(t.remote),
        ...(site ? { made: { site } } : {}),
        // With no password in it, as its own address has none.
        ...(goesTo !== t.backup.url ? { goesTo: goesTo.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^@/]*@/i, '$1') } : {}),
      };
    }));
  }

  /** The backup its person is still to give an address for (copyBackups.ts); null where none is. */
  async wanted(): Promise<BackupWanted | null> {
    if (!this.o.wanted) return null;
    const has = (await this.current()).size;
    const wanted = await this.o.wanted.read(has);
    // Each added since, here or on another computer of theirs: asked for no more, though one be removed later.
    if (!wanted && has) await this.o.wanted.met();
    return wanted;
  }

  /** The names of this workspace's backups. */
  async names(): Promise<string[]> {
    return [...(await this.current()).keys()];
  }

  /** Commits on this device's branches the backup does not have, as far as its remote-tracking branches say; null if git cannot tell. */
  private async pending(remote: string): Promise<number | null> {
    try {
      return await this.o.git.ahead(remote);
    } catch {
      return null;
    }
  }

  /**
   * Add a backup of a kind: an address, or the name of a remote that has one. Kept in the person's settings for this
   * workspace (so each of their computers keeps it), synced with at once. Its name. `made`: its repository was made by
   * Kuraa, as the workspace was (0466), and which it is on its site (0544).
   */
  async add(kind: string, target: string, made?: MadeRepository): Promise<string> {
    const store = this.o.store();
    if (!store) throw new Error(NOT_HERE);
    const offered = (await this.o.kinds()).find((k) => k.key === kind);
    if (!offered) throw new Error(`No backup of the kind "${kind}" here. Is its component on?`);
    const t = target.trim();
    if (!t) throw new Error('Give the address of a git repository (or the name of a remote)');
    const device = 'That is a device of this workspace. Devices sync with each other already.';
    if (t.startsWith('kuraa://')) throw new Error(device);
    const remotes = await this.remotes();
    const url = remotes.get(t) ?? t;
    if (url.startsWith('kuraa://')) throw new Error(device);
    // An address that could be read two ways (0968): a token chosen for one site, sent to another.
    if (oddAddress(url)) throw new Error(`${url} is not a git repository’s address. Paste one like https://github.com/you/notes`);
    if (shownUrl(url) !== url.trim() && !remotes.has(t)) throw new Error('Leave the password out of the address. Add the site’s token in Settings › Workspace instead.');
    // A server device's (0382): an https address on the internet alone, as given: never a remote's name, a folder or the server's network.
    if (this.o.serverDevice) {
      const refused = serverDeviceAddressRefused(t);
      if (refused) throw new Error(refused);
    }
    const id = await this.idToKeepBy();
    if (!id) throw new Error('This workspace could not start syncing, so it can’t be backed up yet.');
    const kept = (await store.backups()) ?? [];
    const same = kept.find((b) => b.workspace === id && b.url === shownUrl(url));
    if (same) return same.name;
    if (anothersAt(kept, id, url)) throw new Error(`Another workspace of yours is backed up at ${shownUrl(url)}. Use a new, empty repository for this one.`);
    const adding = backupToAdd(kept, id, { kind, url, ...(made ? { made } : {}) }, remotes.has(t) && BACKUP_NAME.test(t) ? t : undefined);
    const { name } = adding;
    await store.changeBackups([adding], `Keep a backup of this workspace at ${shownUrl(url)}`);
    this.targets = null;
    void this.sync(name).catch(() => undefined);
    return name;
  }

  /**
   * No longer a backup, on any of the person's computers. A remote made for it goes too; the repository there is not
   * touched, unless `repository` is asked for one Kuraa made (0544): that one is deleted on its site first, by the id
   * the site gave it, and where it could not be (RepositoryNotDeleted), the backup stays.
   */
  async remove(name: string, options: { repository?: boolean } = {}): Promise<void> {
    const store = this.o.store();
    if (!store) throw new Error(NOT_HERE);
    const t = (await this.current()).get(name);
    const id = await this.o.workspaceId();
    if (!t || !id) throw new Error(`No backup called ${name}`);
    let deleted = false;
    if (options.repository) {
      const made = t.backup.made;
      if (anothersAt((await store.backups()) ?? [], id, t.backup.url)) throw new RepositoryNotDeleted(`Nothing was deleted. Another workspace of yours is backed up at ${t.backup.url} too.`);
      const siteToken = this.o.siteToken;
      if (!made || !siteToken || !deletableOn(t.kind.kind, made)) throw new RepositoryNotDeleted(`Nothing was deleted. Kuraa did not make the repository at ${t.backup.url}, or can’t delete it from here.`);
      try {
        await deleteMade({ feature: t.kind.feature, kind: t.kind.kind, made, url: t.backup.url, signIn: siteToken, log: (m) => this.o.log(`backup ${name}: ${m}`) });
      } catch (e) {
        throw new RepositoryNotDeleted((e as Error).message);
      }
      deleted = true;
      this.o.log(`backup ${name}: deleted the repository Kuraa made at ${t.backup.url}`);
    }
    await store.changeBackups([{ workspace: id, name, backup: null }], deleted ? `No longer keep a backup at ${t.backup.url}, its repository deleted` : `No longer keep a backup at ${t.backup.url}`);
    this.targets = null;
    await this.current();
    this.status.delete(name);
  }

  /** Something was committed: push to every backup a while after the last such. */
  changed(): void {
    if (this.closed) return;
    // A commit not in them yet (pending).
    this.standing();
    this.soon(false);
  }

  /** Every backup synced with a while from now (pushed to alone, unless `fetchFirst`); put off while the app is away. */
  private soon(fetchFirst: boolean): void {
    // One waiting already that would fetch too still does (what was put off while away, then a save).
    if (this.timer !== undefined && this.timerFetches) fetchFirst = true;
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.held) {
      this.owed = fetchFirst || this.owed === 'sync' ? 'sync' : 'push';
      return;
    }
    this.timerFetches = fetchFirst;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.names()
        .then((names) => Promise.all(names.map((n) => this.sync(n, fetchFirst))))
        .catch((e: Error) => this.o.log(`backups: not pushed after the save: ${e.message}`));
    }, this.o.delayMs);
    this.timer.unref?.();
  }

  /**
   * The app going away (a phone's, to the background: 0984): no sync is started by a save or by the clock from now. A
   * fetch or push begun as the app is frozen is found dead as it comes back, and holds its repository's git work until
   * its time is up. What is under way goes on; a round in the background syncs as it does (syncWithin).
   */
  away(): void {
    if (this.timer !== undefined) this.owed = this.timerFetches || this.owed === 'sync' ? 'sync' : 'push';
    clearTimeout(this.timer);
    this.timer = undefined;
    this.held = true;
  }

  /** Back: what was put off is done, a while from now as after a save. */
  back(): void {
    if (!this.held) return;
    this.held = false;
    const owed = this.owed;
    this.owed = null;
    if (owed && !this.closed) this.soon(owed === 'sync' && !this.o.savingData?.());
  }

  /** Whether a sync is put off now, the app being away: done as it comes back. */
  private putOff(): boolean {
    if (this.held) this.owed = 'sync';
    return this.held;
  }

  /** The clock's sync with every backup; put off while the app is away. */
  async syncDue(): Promise<void> {
    if (!this.putOff()) await this.syncAll();
  }

  /** Push to every backup that lacks commits made here, waiting at most `ms`: what is left over is pushed at the next start. */
  async pushPending(ms: number): Promise<void> {
    if (this.closed) return;
    const targets = await this.current().catch(() => new Map<string, Target>());
    const pushes = [...targets.values()].map(async (t) => ((await this.pending(t.remote)) !== 0 ? this.sync(t.backup.name, false) : null));
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        this.o.log(`backups: not pushed within ${Math.round(ms / 1000)} s while stopping; pushed at the next start`);
        resolve();
      }, ms);
    });
    try {
      await Promise.race([Promise.allSettled(pushes), late]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Sync with every backup: fetch, merge, push. What each brought (or why it did not go through). */
  async syncAll(): Promise<{ ok: boolean; messages: string[] }> {
    const names = await this.names();
    const said = await Promise.all(names.map(async (name) => ({ name, said: await this.sync(name) })));
    const messages = said.map(({ name, said }) => {
      const s = this.status.get(name);
      return s?.error ? `${name}: ${s.error}` : (said ?? `Synced with ${name}`);
    });
    return { ok: names.every((n) => !this.status.get(n)?.error), messages };
  }

  /**
   * Sync with every backup, waiting at most `ms` (a phone's round in the background, 0327, 0383): fetched, merged and
   * pushed, or only pushed (`fetchFirst` false, while saving data). How many there are, and how many went through in
   * the time: one still going on is left to finish, or to be tried again at the next round or as the app comes back.
   */
  async syncWithin(ms: number, fetchFirst = true): Promise<{ backups: number; synced: number }> {
    if (this.closed) return { backups: 0, synced: 0 };
    const names = await this.names().catch(() => [] as string[]);
    let synced = 0;
    const runs = names.map((n) =>
      this.sync(n, fetchFirst).then(
        (said) => {
          if (said !== null) synced++;
        },
        () => undefined,
      ),
    );
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, ms);
    });
    try {
      await Promise.race([Promise.allSettled(runs), late]);
    } finally {
      clearTimeout(timer);
    }
    return { backups: names.length, synced };
  }

  /** Sync again with each backup whose last sync did not go through (a token for its site given or taken here, 0440). */
  async retryFailed(): Promise<void> {
    if (this.putOff()) return;
    const names = (await this.names()).filter((n) => this.status.get(n)?.error);
    await Promise.all(names.map((n) => this.sync(n)));
  }

  /**
   * Sync with one backup: fetch it and bring its work in (unless only pushing, after a save), then push every branch.
   * A push refused because the backup moved is followed by fetch, merge and push again: never forced. What it said,
   * or null if it did not go through (see list()).
   */
  sync(name: string, fetchFirst = true): Promise<string | null> {
    const before = this.running.get(name) ?? Promise.resolve(null);
    const run = before.catch(() => null).then(() => this.syncNow(name, fetchFirst));
    this.running.set(name, run);
    // Its failure is the caller's to handle (run is returned): not this bookkeeping's, which would leave it unhandled.
    const forget = () => {
      if (this.running.get(name) === run) this.running.delete(name);
    };
    void run.then(forget, forget);
    return run;
  }

  private async syncNow(name: string, fetchFirst: boolean): Promise<string | null> {
    if (this.closed) return null;
    const s = this.status.get(name) ?? { lastSync: null, error: null, busy: false };
    const fail = (why: string) => {
      s.error = why;
      // Since when, and how many in a row (0782): a failure tried again is told apart from one that lasts.
      s.failingSince ??= Date.now();
      s.failures = (s.failures ?? 0) + 1;
      this.status.set(name, s);
      this.o.log(`backup ${name}: ${why}`);
      return null;
    };
    // The backups read (a remote made for a new one) before anything is synced: where that fails, said as any failure
    // is, not lost in the callers' catch, which left a backup never pushed to with nothing said why.
    let t: Target | undefined;
    try {
      t = (await this.current()).get(name);
    } catch (e) {
      return fail((e as Error).message);
    }
    if (!t) return null;
    const remote = t.remote;
    this.status.set(name, s);
    s.busy = true;
    this.standing();
    try {
      let said = '';
      // The sealed pack logs a backup holds from before (0073, step 4c): taken from it, beside the branches and spaces.
      const packs = this.o.packs?.() ?? null;
      for (let i = 0; i < TRIES; i++) {
        if (fetchFirst || i > 0) {
          const f = await this.o.git.fetch(remote, [`+refs/heads/*:refs/remotes/${remote}/*`, SPACES_SPEC(remote), ...(packs ? [PACKS_SPEC(remote)] : [])], this.network());
          if (!f.ok) return fail(gitSays(f));
          if (!(await this.ours(t))) return null;
          said = await this.o.bringIn(remote);
          if (packs) await packs.take(remote).catch((e: Error) => this.o.log(`backup ${name}: its sealed pack logs not taken: ${e.message}`));
        }
        // Which commits the branches are at, and the spaces its person reads (0757: plain, as on this device), read in
        // turn with commits and merges; the push itself holds up no saving.
        // In the workspace the backup is of still (1069): what a fork writes is not for the backup of the one it left.
        const [heads, spaces, ours] = await this.o.serial(async () => [await this.o.git.refs('refs/heads/'), await this.o.git.refs('refs/spaces/'), await this.ours(t)] as const);
        if (!ours || !heads.length) return null;
        const specs = [...heads, ...spaces].map((r) => `${r.oid}:${r.name}`);
        const p = await this.o.git.push(remote, specs, this.network());
        const rejected = p.out.split('\n').filter((l) => l.startsWith('!'));
        if (p.ok && !rejected.length) {
          s.lastSync = new Date().toISOString();
          s.error = null;
          delete s.failingSince;
          delete s.failures;
          return `Synced with ${name}${said}`;
        }
        // Moved since this device last fetched: fetch, merge and push again.
        if (!rejected.length || !rejected.every((l) => /\[rejected\]|non-fast-forward|fetch first/.test(l))) return fail(gitSays(p));
      }
      return fail('It kept changing while this device synced with it; this device tries again after its next save.');
    } catch (e) {
      return fail((e as Error).message);
    } finally {
      s.busy = false;
      this.standing();
    }
  }

  /** How this talks to a git server (the repository turns hooks off): never a prompt for any sign-in, and a time limit. */
  private network() {
    return { timeoutMs: NETWORK_MS, env: this.o.nonInteractive };
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.timer);
  }
}

/**
 * Git's own answer, shortened, and where credentials come from. Where Kuraa can say what to do (a site asking for a
 * token), that comes first, a line of its own, and git's words after it: the page shows the first, the rest under Details.
 */
function gitSays(r: { said: string; hint?: string }): string {
  const lines = r.said.trim().split('\n').filter((l) => !l.startsWith('To ') && l !== 'Done' && l !== r.hint);
  if (r.hint) return `${r.hint}\n${lines.slice(-2).join(' ') || 'It did not go through.'}`;
  const why = lines.slice(-2).join(' ');
  return `${why || 'It did not go through'}. Over https, Kuraa signs in with the token you gave it for the site; on a computer of yours, your own git sign-in (an SSH key, a credential helper) too.`;
}
