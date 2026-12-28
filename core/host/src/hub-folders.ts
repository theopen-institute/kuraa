// A hub's workspaces' folders and their histories (hub.ts; 0792 R5): one hub to a folder (0479); a listed workspace's
// history kept beside its folder (0700), checked, moved home and noted as it opens; its folder found again where it
// moved (its bookmark, or Find it…: step 3); a folder opened as a workspace (Open a folder…), a copy of another
// device's or a duplicate asked about first (0696); the computer's folders listed for the owner to choose one; and a
// workspace moved out of a folder a cloud storage service keeps (0103); a folder Kuraa named called by its workspace's
// name, and moved as it is renamed (0847).
import { existsSync, realpathSync } from 'node:fs';
import { copyInUse, isThereFollowing, reservedName } from './base/files.js';
import { cp, lstat, mkdir, readdir, realpath, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import type { Platform } from '@kuraa-writer/platform-kit';
import { HttpError } from './base/errors.js';
import { initWorkspace, inspectFolder, readWorkspaceName } from './workspace.js';
import { copiedFolder, makeCopyOurs, putBackAs, type CopiedAs, type ThisComputer } from './copiedFolder.js';
import { dropPointer, followMove, moveRepositoryOut, pointBack, pointerFromElsewhere, recordsFolder, removeWithHistory, repositoryState, separateRepository } from './repositoryHome.js';
import { notWhole } from './history-check.js';
import { repositoryAt } from './repositoryAt.js';
import { cloudService } from './cloud.js';
import { Identity, letGoListFor, loadGoingOn, madeWhole, type PeerOptions, type PersonKeys } from './peers/index.js';
import { takeDeviceKey } from './storedKeys.js';
import { leaveSealed } from './sealedLeft.js';
import { stateDirOf } from './stateDir.js';
import type { KeptHost } from './host-start.js';
import type { SerialQueue, Turn } from './base/serial.js';
import type { HubNodes } from './hub-nodes.js';
import { DUPLICATE, NOWHERE, TakenElsewhere, type WorkspaceTable } from './hub-workspaces.js';
import type { Entry, FolderListing, HubWorkspace } from './hub-types.js';
import type { HubProfile } from './hub-profile.js';
import type { PutBack } from './leftHistories.js';
import type { YourWorkspaces } from './yourWorkspaces.js';
import { workspaceIdAt } from './base/workspaceFile.js';

/** The folders the hubs of this process have open, each by the hub that last opened it (0479: one hub to a folder). */
const heldFolders = new Map<string, HubFolders>();
/** A folder as one, however it was named. */
function folderKey(dir: string): string {
  try {
    return realpathSync(dir);
  } catch {
    return resolve(dir);
  }
}

/** An id and folder name from a name: lowercase letters, digits and hyphens. */
export function slugOf(name: string): string {
  const slug = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  // A folder Windows could not make (con, nul, …) gets a word more.
  return !slug ? 'workspace' : reservedName(slug) ? `${slug}-workspace` : slug;
}

/** What a hub's folders are given of it. */
export interface HubFoldersPort {
  /** What kind of hub (hub-profile.ts): whether it keeps the histories of those it makes beside them, and uses bookmarks. */
  readonly profile: Pick<HubProfile, 'keepsHistoryApart' | 'usesDeviceServices' | 'isServer' | 'oneFolder'>;
  /** Where the git folders of the workspaces this hub makes are kept, on the computer's own disk (0700). */
  readonly repositories: string;
  /** Whose keys (person.ts): whose a folder held by another hub is, and whether a copy is of a workspace you are in. */
  readonly keys: PersonKeys;
  /** What the device's app offers (0391): its bookmarks of folders (0700 step 3). */
  readonly platform: Platform;
  /** The hub's workspaces (hub-workspaces.ts): one at a folder that moved closed first, and followed there. */
  readonly table: Pick<WorkspaceTable, 'entries' | 'get' | 'hostOf' | 'opening' | 'inTurnOnceOpen' | 'save' | 'closeHost' | 'relocate'>;
  /** What the workspaces here say of themselves (hub-nodes.ts): which holds a workspace already. */
  readonly nodes: Pick<HubNodes, 'heldWorkspace'>;
  /** The list's turn: adding and removing, one at a time. */
  readonly serial: SerialQueue;
  closing(): boolean;
  /** Where new workspaces go. */
  root(): string;
  list(): HubWorkspace[];
  /** A listed workspace's host started (Hub.open). */
  open(e: Entry): Promise<void>;
  /** A workspace put on the list and its opening begun (Hub.add), in the list's turn, by an id free for it (Hub.freeId). */
  add(e: Entry): Promise<void>;
  /** A workspace's row once it has opened, outside the list's turn (Hub.whenOpen, 0831 R10d). */
  whenOpen(id: string): Promise<HubWorkspace>;
  freeId(name: string): string;
  /** The folders of workspaces being joined or copied here, not on the list yet (HubJoins: `reserved`, `copying`). */
  folderBeingMade(dir: string): boolean;
  mayOwn(): void;
  mayAdd(): void;
  peerOptions(): PeerOptions;
  /** Where the device's one key is taken from for a workspace (hub.ts, deviceKeyFrom: 1040); none, a key of its own. */
  deviceKeyFrom(workspace: string): Promise<string | undefined>;
  /** Your workspaces' list (0376), where the hub keeps one. */
  yours(): Pick<YourWorkspaces, 'openedAgain'> | null;
  /** Workspaces about to be closed and opened again (Hub.reopening). */
  reopening(ids: string[]): { one(id: string): void; all(): void };
  /** A copy on the list backed up as the workspace it came of is, or its person asked where (Hub.copyBackedUp, 1077). */
  copyBackedUp(from: Entry, id: string): Promise<void>;
  log(m: string): void;
}

export class HubFolders {
  constructor(private readonly p: HubFoldersPort) {}

  /** Whether it has a workspace open, or opening, in this folder (0479: one hub to a folder). */
  holdsFolder(dir: string): boolean {
    if (this.p.closing()) return false;
    const key = folderKey(dir);
    return this.p.table.entries().some((e) => folderKey(e.dir) === key && (!!this.p.table.hostOf(e.id) || this.p.table.opening(e.id)));
  }

  /**
   * This folder's workspace opened by this hub alone (0479): refused where another hub in this process (another person
   * signed in on this device) has it open, saying whose, as two hubs in one folder was what 0136 ended.
   */
  async claimFolder(dir: string): Promise<void> {
    const key = folderKey(dir);
    const other = heldFolders.get(key);
    if (other && other !== this && other.holdsFolder(dir)) {
      const name = (await other.p.keys.readPerson().catch(() => null))?.name;
      throw new Error(`This folder is open in ${name ? `${name}’s` : 'someone else’s'} Kuraa on this device: one person’s at a time works in a folder`);
    }
    heldFolders.set(key, this);
  }

  /**
   * The folders whose history a move left behind followed now, before the device's carries read them (1040): an
   * iPhone's app is given new folders at each update, so the carry of that update met every workspace with its
   * history where it was, could not read it, and passed over it, until the next start. The rest is said as each opens.
   */
  async followMoved(dirs: readonly string[]): Promise<void> {
    for (const dir of dirs) {
      try {
        const state = await repositoryState(dir, this.p.repositories);
        if (state.kind !== 'moved') continue;
        await followMove(dir);
        this.p.log(`${dir}: its folder was moved, from ${state.from}: its history follows`);
      } catch {
        // Not this one's to say: checked, and said, as the workspace opens (repositoryChecked).
      }
    }
  }

  /**
   * A listed workspace's history, kept beside its folder (0700), checked as it opens: a record left behind by a move
   * followed; a folder on another's history, or whose history is not here, not opened, saying why. Where its history is
   * here as its entry noted, and the folder points to another computer's (1000 B8: a cloud storage service brought that
   * one's pointer), said so: two computers cannot work in one folder.
   */
  async repositoryChecked(e: Entry): Promise<void> {
    const state = await repositoryState(e.dir, this.p.repositories);
    if (state.kind === 'moved') {
      await followMove(e.dir);
      this.p.log(`[${e.id}] its folder was moved, from ${state.from}: its history follows`);
    } else if (state.kind === 'duplicate') {
      throw new Error(`${DUPLICATE} ${state.of}, on the same history: open it with Open a folder… to make it a workspace of its own`);
    } else if (state.kind === 'nowhere') {
      if (e.repository && isThereFollowing(e.repository) && (await pointerFromElsewhere(state.pointer, this.p.repositories))) {
        const service = await cloudService(e.dir);
        const wrong = await this.notToTakeBack(e, e.repository);
        throw new TakenElsewhere(`${service ? `, synced there by ${service}` : ''}. Two computers cannot work in one folder: share the workspace with the other through Kuraa instead. ${wrong ? `(${wrong})` : `(Its history here is whole, in ${e.repository})`}`, !wrong);
      }
      throw new Error(`${NOWHERE}${state.pointer ? ` (it was kept in ${state.pointer})` : ''}`);
    }
  }

  /** Why a listed workspace's folder may not be pointed to its own history here again (1000 B8), looked at now; null where it may. */
  private async notToTakeBack(e: Entry, repository: string): Promise<string | null> {
    if (!(await recordsFolder(repository, e.dir))) return `The history in ${repository} is not this folder’s`;
    const wrong = await notWhole(repositoryAt(repository), repository);
    return wrong && `Its history here, in ${repository}, is not whole: ${wrong}`;
  }

  /**
   * A listed workspace's folder another computer's Kuraa took, taken back (1000 B8), as its owner asks: its pointer
   * written again to this computer's own history of it, and it opened; what differs in its files comes in as any change
   * made outside the app. Only ever asked for: two computers doing it by themselves would take it from each other in
   * turn. Refused, nothing written, unless the folder points to another computer's history and its own is here, whole.
   */
  async takeBack(id: string): Promise<HubWorkspace> {
    // In the list's turn once it is not opening, and opened again after it (0831 R10d): a slow one holds no other change.
    await this.p.table.inTurnOnceOpen(this.p.serial, id, async () => {
      this.p.mayOwn();
      this.p.mayAdd();
      const e = this.p.table.get(id);
      if (!e) throw new HttpError(404, `No workspace ${id}`);
      if (this.p.table.hostOf(id)) return; // open: taken back already (asked twice)
      const state = await repositoryState(e.dir, this.p.repositories);
      if (state.kind !== 'nowhere' || !(await pointerFromElsewhere(state.pointer, this.p.repositories))) throw new HttpError(409, `No other computer has taken ${e.name}’s folder`);
      if (!e.repository || !isThereFollowing(e.repository)) throw new HttpError(409, `${e.name}’s history is not on this computer`);
      const wrong = await this.notToTakeBack(e, e.repository);
      if (wrong) throw new HttpError(409, wrong);
      await pointBack(e.dir, e.repository);
      this.p.log(`[${e.id}] its folder taken back from another computer: it pointed to ${state.pointer}, now to ${e.repository}`);
      void this.p.open(e);
    });
    return this.p.whenOpen(id);
  }

  /**
   * Where an open workspace's git folder is (0700), and a bookmark of its folder (step 3, where the device makes them:
   * a Mac's), kept in its entry: the bookmark made once, and again after its folder moved. Saved where either changed.
   */
  async notePlace(e: Entry): Promise<void> {
    try {
      const state = await repositoryState(e.dir, this.p.repositories);
      const repository = state.kind === 'here' ? state.gitDir : undefined;
      const bookmarks = this.p.profile.usesDeviceServices ? this.p.platform.get('bookmarks') : null;
      const bookmark = e.bookmark ?? (bookmarks ? await bookmarks.make(e.dir).catch(() => undefined) : undefined);
      if (e.repository === repository && e.bookmark === bookmark) return;
      if (repository) e.repository = repository;
      else delete e.repository;
      if (bookmark) e.bookmark = bookmark;
      await this.p.table.save();
    } catch (err) {
      this.p.log(`[${e.id}] where its folder is could not be noted: ${(err as Error).message}`);
    }
  }

  /**
   * Whether a folder is a listed workspace's, moved (0700 step 3): its history beside it records the workspace's old
   * folder, or is the one its entry noted.
   */
  async isItsFolder(e: Entry, dir: string): Promise<boolean> {
    const state = await repositoryState(dir, this.p.repositories);
    const noted = async (gitDir: string) => !!e.repository && (await realpath(gitDir).catch(() => gitDir)) === (await realpath(e.repository).catch(() => e.repository));
    if (state.kind === 'moved') return resolve(state.from) === resolve(e.dir) || (await noted(state.gitDir));
    if (state.kind === 'here') return noted(state.gitDir);
    return false;
  }

  /**
   * A listed workspace whose folder is gone, found where the system's bookmark of it says it is now (0700 step 3: a
   * folder moved or renamed on its disk, on a Mac), and its entry made to follow. Whether it was.
   */
  async foundByBookmark(e: Entry): Promise<boolean> {
    const bookmarks = e.bookmark ? this.p.platform.get('bookmarks') : null;
    if (!bookmarks || !e.bookmark) return false;
    const found = await bookmarks.resolve(e.bookmark).catch(() => null);
    // eslint-disable-next-line kuraa/read-not-absent -- not followed: the folder asked about again
    if (!found || !existsSync(found.path) || this.p.table.entries().some((x) => x !== e && sameFolder(x.dir, found.path))) return false;
    if (!(await this.isItsFolder(e, found.path))) return false;
    const from = e.dir;
    e.dir = found.path;
    // Made again once it is open (notePlace), for where it is now.
    delete e.bookmark;
    // Where the person put it, called what they called it: no longer by its name (0847).
    e.follows = false;
    await this.p.table.save();
    this.p.log(`[${e.id}] its folder was moved, from ${from} to ${found.path}: found by its bookmark, and followed`);
    return true;
  }

  /**
   * A listed workspace whose folder is gone, found again where the person says it went (0700 step 3: Find it…): the
   * folder chosen is its own (isItsFolder), and its entry follows; else refused, saying why.
   */
  async found(id: string, path: string): Promise<HubWorkspace> {
    // In the list's turn once it is not opening, and opened again after it (0831 R10d): a slow one holds no other change.
    await this.p.table.inTurnOnceOpen(this.p.serial, id, async () => {
      this.p.mayOwn();
      this.p.mayAdd();
      const e = this.p.table.get(id);
      if (!e) throw new HttpError(404, `No workspace ${id}`);
      const dir = resolve(String(path ?? ''));
      // eslint-disable-next-line kuraa/read-not-absent -- refused: the person names it again
      if (!isAbsolute(String(path ?? '')) || !existsSync(dir)) throw new HttpError(400, `There is no folder at ${path}`);
      if (sameFolder(dir, e.dir)) return;
      if (isThereFollowing(e.dir)) throw new HttpError(409, `${e.name}’s folder is where it was: ${e.dir}`);
      const other = this.p.table.entries().find((x) => x !== e && sameFolder(x.dir, dir));
      if (other) throw new HttpError(409, `That folder is ${other.name}, on the list already`);
      if (!(await this.isItsFolder(e, dir))) throw new HttpError(409, `That folder is not ${e.name}: its history is not ${e.name}’s`);
      await this.p.table.closeHost(id).catch(() => undefined);
      const from = e.dir;
      delete e.bookmark;
      // Where the person put it, called what they called it: no longer by its name (0847).
      e.follows = false;
      await this.p.table.relocate(id, dir);
      this.p.log(`[${e.id}] its folder was moved, from ${from} to ${dir}: found, and followed`);
      void this.p.open(e);
    });
    return this.p.whenOpen(id);
  }

  /**
   * A folder that is already there (Open a folder…, or `pnpm dev`'s Scratch): added as it is, made a git repository first if `init`, called
   * `name` (default: the folder's name). `sealed` (0914): founded sealed, on sealed refs (0868), once it is shared; unsealed otherwise.
   */
  async addFolder(folder: string, init = false, name?: string, sealed = false): Promise<HubWorkspace> {
    // Listed in the list's turn, opened after it (0831 R10d): the same folder added twice is one workspace, opened once.
    return this.p.whenOpen(await this.p.serial(async () => {
      this.p.mayAdd();
      const info = await inspectFolder(folder);
      // Asked to make it a repository (`init`), a folder inside another repository is made one of its own:
      // pnpm dev's Scratch, in a checkout of Kuraa, is never the checkout (a git worktree's, above all).
      const own = !!info.repoRoot && sameFolder(info.repoRoot, info.dir);
      if (init && info.repoRoot && !own) info.repoRoot = null;
      const dir = info.repoRoot ?? info.dir;
      // Windows' folder names ignore case: C:\Users\Ann\notes is c:\users\ann\Notes.
      const same = (a: string) => (process.platform === 'win32' ? resolve(a).toLowerCase() === resolve(dir).toLowerCase() : resolve(a) === resolve(dir));
      const known = this.p.table.entries().find((e) => same(e.dir));
      if (known) return known.id;
      // Open in another person's hub on this device (0479): refused, saying whose, before it is listed here.
      await this.claimFolder(dir).catch((e: Error) => {
        throw new HttpError(409, e.message, e);
      });
      if (!info.repoRoot) {
        await this.notAnotherComputers(dir);
        if (!init) throw new HttpError(400, `${dir} is not a git repository`);
        // A pointer to a history that is not here (0700: a copy from elsewhere): its files made a workspace as any.
        await dropPointer(dir, this.p.repositories);
        await initWorkspace(dir, name?.trim() || basename(dir));
        await this.repositoryBeside(dir);
      }
      // One of yours that you deleted (0545), its folder taken back from the Trash and opened: deleted no longer, or it
      // would be put away again as it opens (1000 B10).
      const workspace = await workspaceIdAt(repositoryAt(dir));
      if (workspace) {
        await this.p.yours()?.openedAgain(workspace).catch((e: Error) => {
          throw new HttpError(409, e.message, e);
        });
      }
      const label = name?.trim() || basename(dir);
      const id = this.p.freeId(label);
      await this.p.add({ id, name: label, dir, added: new Date().toISOString(), ...(sealed ? { sealedRefs: true as const } : {}) });
      return id;
    }));
  }

  /**
   * A folder another computer's Kuraa works in, brought here by a cloud storage service, refused (1000 B8): opened here,
   * it would be given a history of this computer's, and the service would take that pointer back to the other, whose
   * workspace would then open no more. One no service keeps (a copy sent, or carried here) is its files, as any folder.
   */
  private async notAnotherComputers(dir: string): Promise<void> {
    const state = await repositoryState(dir, this.p.repositories);
    if (state.kind !== 'nowhere' || !(await pointerFromElsewhere(state.pointer, this.p.repositories))) return;
    const service = await cloudService(dir);
    if (!service) return;
    throw new HttpError(409, `“${basename(dir)}” is open in Kuraa on another computer, and ${service} syncs it here. Two computers cannot work in one folder: share it from that computer through Kuraa instead. To use only its files here, move it out of ${service} first.`);
  }

  /**
   * Open any folder on this computer as a workspace (the owner's Open a folder…).
   * A folder that is not yet a git repository is made one only if `init`; else the
   * answer says so (409), with what the app asks before making it one. `sealed` (0914): a copy opened as a workspace
   * of your own (`own`) is founded sealed, once it is shared; unsealed otherwise. `without`: as copiedWhole's.
   */
  async openFolder(path: unknown, init: boolean, as?: unknown, sealed = false, without: readonly string[] = []): Promise<HubWorkspace> {
    this.p.mayOwn();
    this.p.mayAdd();
    if (typeof path !== 'string' || !isAbsolute(path)) throw new HttpError(400, 'Choose a folder on this computer');
    if (as !== undefined && as !== 'device' && as !== 'own' && as !== 'claim') throw new HttpError(400, 'Open a copy as a device of yours (device), as a copy of your own (own), or to claim ownership of (claim)');
    let isDir = false;
    try {
      isDir = (await lstat(path)).isDirectory();
      // eslint-disable-next-line kuraa/read-not-absent -- refused
    } catch { /* not there */ }
    if (!isDir) throw new HttpError(400, `There is no folder at ${path}.`);
    const info = await inspectFolder(path);
    // Inside another repository or not: the folder chosen is what is opened.
    if (info.repoRoot !== info.dir) await this.notAnotherComputers(info.dir);
    if (!info.repoRoot && !init) {
      throw Object.assign(new HttpError(409, `${info.dir} does not keep versions yet`), { notRepository: { name: basename(info.dir), path: info.dir, entries: info.entries } });
    }
    if (info.repoRoot) {
      // Its history beside it (0700): a folder moved by hand found again on the list, a duplicate asked about.
      const followed = await this.repositoryFollowed(info.repoRoot, as, without);
      if (followed) return followed;
      await this.copyMadeOurs(info.repoRoot, as);
    }
    const added = await this.addFolder(info.repoRoot ?? info.dir, !info.repoRoot, undefined, as === 'own' && sealed);
    // To claim ownership of (0738, 0753): opened as this device's copy; the claim is the app's dialog's, on it.
    return added;
  }

  /**
   * Duplicate… (0914): a workspace's folder copied beside it, once its open edits are written and committed, and the
   * copy opened as a workspace of your own (0696's `own`): its files and history, a history of its own, nothing of the
   * workspace's sync, called `<name> copy`. `sealed`: founded sealed, once it is shared; unsealed otherwise. `without`:
   * as copiedWhole's.
   */
  async duplicate(id: string, sealed: boolean, without: readonly string[] = []): Promise<HubWorkspace> {
    const { e, host } = this.toCopy(id);
    return this.copiedBeside(e, host, async (to) => {
      // Its history inside its folder (not kept beside it, 0700), copied with it: the copy's device and sync let go of
      // here, as Open a folder… does for a duplicate of a history kept beside.
      if ((await repositoryState(to, this.p.repositories)).kind !== 'duplicate') {
        await makeCopyOurs(to, 'own');
        await leaveSealed(await stateDirOf(repositoryAt(to)));
      }
      return this.openFolder(to, false, 'own', sealed, without);
    }, without);
  }

  /**
   * A workspace forked beside itself (1070): its folder copied as Duplicate… copies it, and the copy begun as a fork of
   * it (1069), a workspace of its own with this person its owner. Its permissions and spaces are as they were, and the
   * places of the people in it are kept for whoever joins. Nobody leaves the workspace forked, so its owner may fork it
   * too; and its maker, in both, is who tells each of the other (hub-forks.ts). `without`: as copiedWhole's.
   */
  async fork(id: string, without: readonly string[] = []): Promise<HubWorkspace> {
    const { e, host } = this.toCopy(id);
    const { peers } = host;
    if (!peers) throw new HttpError(409, 'Turn syncing on to keep everyone’s place in the copy');
    if (!(await peers.node.policy()).policy.founded) throw new HttpError(409, `Who is in ${e.name} is not known here yet: copy it without keeping everyone’s place`);
    const f = await peers.founding({ beside: true });
    const by = await peers.forking();
    return this.copiedBeside(e, host, async (to) => {
      // As a workspace of your own that is in none yet; what its sealed history opens with stays with it.
      if ((await repositoryState(to, this.p.repositories)).kind === 'duplicate') await this.repositoryFollowed(to, 'own', without, { fork: true });
      else await makeCopyOurs(to, 'own');
      const git = repositoryAt(to);
      const stateDir = await stateDirOf(git);
      const oneKey = await this.p.deviceKeyFrom(f.workspace);
      if (oneKey) await takeDeviceKey(stateDir, oneKey, this.p.keys.file);
      const { beginForkIn } = await loadGoingOn();
      await beginForkIn(new Identity(git, stateDir, this.p.keys.file), peers.node.identity, git, f, { ...by, oneKey: !!oneKey });
      return this.addFolder(to);
    }, without);
  }

  /** An open workspace to copy beside itself, and its host. */
  private toCopy(id: string): { e: Entry; host: KeptHost['host'] } {
    this.p.mayOwn();
    this.p.mayAdd();
    const e = this.p.table.get(id);
    if (!e) throw new HttpError(404, `No workspace ${id}`);
    const host = this.p.table.hostOf(id)?.host;
    if (!host) throw new HttpError(409, `${e.name} is not open yet. Try again in a moment.`);
    return { e, host };
  }

  /**
   * `copy` run once the history of the folder at `dir` is whole (1071), in the turn of the `host` that has it open, if one
   * does. A device that lets past versions of large files go (0756) fetches them when they are read, from the workspace's
   * other devices; a copy that is a workspace of its own has no such devices, and would lack them for good. So they are
   * fetched back first, and the copy refused (409), with nothing copied, where they can't be. Asked
   * again where the device let some go before the copy's turn came.
   *
   * They may be nowhere any more (1074): the refusal says of which files (`lacking`), and the copy is made all the same
   * once asked again `without` those, and no others. It lists them as not on this device, as the original does.
   */
  private async copiedWhole(name: string, dir: string, host: KeptHost['host'] | undefined, without: readonly string[], copy: (turn?: Turn) => Promise<void>): Promise<void> {
    const repo = host?.git ?? repositoryAt(dir);
    const list = letGoListFor(await repo.gitDir());
    const changing = new HttpError(409, `The past versions of large files in ${name} are changing on this device. Try again in a moment.`);
    for (let tries = 0; tries < 3; tries++) {
      const { lacking: left, noRoom } = await madeWhole(repo, dir, (said) => this.p.log(`${dir}: ${said}`));
      const lacking = [...left.values()].some((path) => !without.includes(path)) ? left.size : 0;
      if (lacking) {
        const what = `This device doesn’t keep ${lacking === 1 ? 'one past version' : `${lacking} past versions`} of large files in ${name}, and a copy would lack ${lacking === 1 ? 'it' : 'them'}.`;
        if (noRoom) throw new HttpError(409, `${what} There isn’t enough room on the disk to fetch ${lacking === 1 ? 'it' : 'them'}. Free some, then try again.`);
        throw Object.assign(new HttpError(409, `${what} ${host ? 'Try' : `Open ${name}, and try`} again while a device that keeps the full history is online.`), { lacking: [...new Set(left.values())].sort() });
      }
      const more = async () => (await list.entries()).some(([oid]) => !left.has(oid));
      const copied = async (turn?: Turn) => {
        if (await more()) return false;
        await copy(turn);
        // Some let go of all the same, as it was copied: not a whole copy, which its caller takes away.
        if (await more()) throw changing;
        return true;
      };
      if (await (host ? host.serial(copied) : copied())) return;
    }
    throw changing;
  }

  /** A workspace's folder copied beside it, its open edits written and committed first, and the copy made a workspace by `make`, called `<name> copy`. */
  private async copiedBeside(e: Entry, host: KeptHost['host'], make: (to: string) => Promise<HubWorkspace>, without: readonly string[]): Promise<HubWorkspace> {
    const to = freeFolder(dirname(e.dir), `${basename(e.dir)} copy`);
    let made: HubWorkspace;
    try {
      // In the host's turn: nothing of its files moves while it is copied; its syncing may (copyInUse).
      await this.copiedWhole(e.name, e.dir, host, without, async (turn) => {
        await host.commitAll(turn!);
        await copyInUse(e.dir, to, join(e.dir, '.git'));
      });
      made = await make(to);
    } catch (err) {
      // Not made a workspace: the copy goes, with the history it was given, never one a listed folder is on.
      if (!this.p.table.entries().some((x) => sameFolder(x.dir, to))) {
        await removeWithHistory(to, { others: this.p.table.entries().map((x) => x.dir) }).catch(() => undefined);
      }
      throw err;
    }
    // Called a copy, so the two are told apart on the list: renamed as anyone would rename it.
    const name = `${e.name} copy`;
    await this.p.table.hostOf(made.id)?.host.rename(name).catch((err: Error) => this.p.log(`[${made.id}] the copy could not be called ${name}: ${err.message}`));
    await this.p.copyBackedUp(e, made.id);
    return this.p.list().find((w) => w.id === made.id) ?? made;
  }

  /**
   * A workspace this hub makes keeps its git folder beside its folder (0700), where the hub is so set: not a server's,
   * nor a server device's (0170), whose workspaces are the server's to keep, and never copied by hand.
   */
  apartFor(): ((dir: string) => Promise<void>) | undefined {
    if (!this.p.profile.keepsHistoryApart) return undefined;
    return async (dir) => {
      const to = await moveRepositoryOut(dir, this.p.repositories);
      this.p.log(`${dir}: its git folder kept beside it, in ${to}`);
    };
  }

  /** A workspace this hub made keeps its git folder beside its folder, where the hub keeps them so (apartFor). */
  async repositoryBeside(dir: string): Promise<void> {
    await this.apartFor()?.(dir);
  }

  /**
   * What Open a folder… finds of a folder's history kept beside it (0700): moved by hand, the history's record follows,
   * and the list's entry for where it was, returned; a duplicate refused (409, `copied`) until asked to open it as a
   * workspace of one's own, then given a history of its own and nothing of the workspace's sync (0696's `own`), its
   * sealed copies neither (sealedLeft.ts), but for a `fork`, whose spaces they are.
   */
  async repositoryFollowed(dir: string, as: CopiedAs | undefined, without: readonly string[] = [], o: { fork?: boolean } = {}): Promise<HubWorkspace | null> {
    const state = await repositoryState(dir, this.p.repositories);
    if (state.kind === 'moved') {
      await followMove(dir);
      const was = this.p.table.entries().find((e) => sameFolder(e.dir, state.from) || resolve(e.dir) === resolve(state.from));
      if (!was) return null;
      // In the list's turn once it is not opening, and opened again after it (0831 R10d).
      await this.p.table.inTurnOnceOpen(this.p.serial, was.id, async () => {
        // Taken off the list meanwhile: nothing to follow (whenOpen says so).
        if (this.p.table.get(was.id) !== was) return;
        // A host still at the old place (moved while open) closed first: it is opened where the folder is now.
        await this.p.table.closeHost(was.id).catch(() => undefined);
        await this.p.table.relocate(was.id, dir);
        this.p.log(`[${was.id}] its folder was moved, from ${state.from} to ${dir}: followed`);
        void this.p.open(was);
      });
      return this.p.whenOpen(was.id);
    }
    if (state.kind !== 'duplicate') return null;
    const name = (await readWorkspaceName(dir)) ?? basename(dir);
    if (!as) throw Object.assign(new HttpError(409, `${dir} is a copy of ${state.of}, on the same history`), { copied: { kind: 'duplicate', name, of: state.of, path: dir } });
    if (as !== 'own') throw new HttpError(409, 'A duplicate of a folder on this computer opens as a workspace of your own');
    // Copied in the turn of the host that has the original open, if one does (0832): nothing of it moved meanwhile.
    const original = this.p.table.entries().find((e) => sameFolder(e.dir, state.of));
    const host = original ? this.p.table.hostOf(original.id)?.host : undefined;
    const to = await separateRepository(dir, this.p.repositories, (copy) => this.copiedWhole(original?.name ?? name, original?.dir ?? state.of, host, without, () => copy()));
    await makeCopyOurs(dir, 'own');
    if (!o.fork) await leaveSealed(await stateDirOf(repositoryAt(dir)));
    this.p.log(`${dir}: a duplicate of ${state.of}, given a history of its own (${to}) and opened as a workspace of your own`);
    return null;
  }

  /** Who this computer is, for whose a folder is; `unread`: what an identity that cannot be read now is taken for, or thrown. */
  private async thisComputer(unread: (e: Error) => null): Promise<ThisComputer> {
    const given = this.p.peerOptions();
    const person = given.person === null ? null : (given.person ?? (await this.p.keys.readPerson().catch(unread)) ?? (await this.p.keys.vouchedHere().catch(unread)));
    return { person: person?.id ?? null, signing: (given.signing ?? (await this.p.keys.signingKey())).publicKey.toString('hex') };
  }

  /** The workspace on this hub's list in another folder than `dir`, by the workspace's id. */
  private listedElsewhere(dir: string): (workspace: string) => Promise<{ id: string; name: string } | null> {
    return async (workspace) => {
      const e = await this.p.nodes.heldWorkspace(workspace);
      return e && !sameFolder(e.dir, dir) ? { id: e.id, name: e.name } : null;
    };
  }

  /**
   * A folder made again from a history kept here (1068, leftHistories.ts), whole and pointing to it, opened: the history
   * told it is here, and the workspace gone on with as this device where it is in it still, else as one of your own
   * (putBackAs). An identity that cannot be read now is thrown, never taken for one that is in nothing.
   */
  async openPutBack(dir: string): Promise<PutBack> {
    this.p.mayOwn();
    this.p.mayAdd();
    const as = await putBackAs(dir, await this.thisComputer((e) => {
      throw e;
    }), this.listedElsewhere(dir));
    await followMove(dir);
    if (as) await makeCopyOurs(dir, as);
    return { workspace: await this.addFolder(dir), own: as === 'own' };
  }

  /**
   * A folder that is a copy of another device's workspace (0696), before it is added: refused (409) with what it is,
   * for the app to ask how to open it; made this computer's as `as` says. One already on the list is opened as it is.
   */
  async copyMadeOurs(dir: string, as: CopiedAs | undefined): Promise<void> {
    if (this.p.table.entries().some((e) => sameFolder(e.dir, dir))) return;
    const copied = await copiedFolder(dir, await this.thisComputer(() => null), this.listedElsewhere(dir));
    if (!copied) return;
    if (!as) throw Object.assign(new HttpError(409, `${dir} is a copy of another device’s workspace`), { copied: { ...copied, path: dir } });
    if (as === 'device' && copied.kind !== 'yours') throw new HttpError(409, 'Only a copy of a workspace you are in, and not on your list already, opens as a device of yours');
    if (as === 'claim' && copied.kind !== 'theirs') throw new HttpError(409, 'Only a copy of a workspace you are not in, and not on your list already, is opened to claim ownership of');
    // To claim ownership of (0738, 0753): this device's copy of it first, as a device anew; its workspace kept, to claim.
    await makeCopyOurs(dir, as === 'claim' ? 'device' : as);
    this.p.log(`${dir}: a copy of another device's workspace, opened as ${as === 'device' ? 'a device of yours anew' : as === 'claim' ? 'this device’s copy, to claim ownership of' : 'a workspace of your own'}`);
  }

  /**
   * The folders in a folder of this computer (the owner's folder browser): never
   * links (nothing is followed out of a listing), files, or hidden ones unless
   * asked for. Starts at the home folder.
   */
  async folders(path: string | null, hidden = false): Promise<FolderListing> {
    this.p.mayOwn();
    const home = homedir();
    const dir = resolve(path || home);
    if (path && !isAbsolute(path)) throw new HttpError(400, 'Choose a folder on this computer');
    let entries;
    try {
      if ((await lstat(dir)).isSymbolicLink()) throw new HttpError(400, `${dir} is a link to somewhere else. Kuraa does not follow links.`);
      entries = await readdir(dir, { withFileTypes: true });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, `Cannot look in ${dir}: ${(e as NodeJS.ErrnoException).code === 'ENOENT' ? 'there is no folder there' : (e as Error).message}`);
    }
    const folders = entries
      // Dirents describe the entry itself: a link to a folder is a link, not a folder, and is left out.
      .filter((d) => d.isDirectory() && (hidden || !d.name.startsWith('.')))
      .map((d) => ({ name: d.name, path: join(dir, d.name) }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    const up = dirname(dir);
    return { path: dir, parent: up === dir ? null : up, home, folders };
  }

  /**
   * Move a workspace's folder out of one a cloud storage service keeps (0103),
   * into the folder new workspaces go in (refused if a service keeps that one
   * too). Its host is closed first, writing and committing its edits, and opened
   * again where it now is. Its devices find it as before: what it is, and who,
   * is in its repository, which moves with it.
   */
  async move(id: string): Promise<HubWorkspace> {
    // In the list's turn once it is not opening, and opened again after it (0831 R10d): a slow one holds no other change.
    await this.p.table.inTurnOnceOpen(this.p.serial, id, async () => {
      this.p.mayOwn();
      this.p.mayAdd();
      const e = this.p.table.get(id);
      if (!e) throw new HttpError(404, `No workspace ${id}`);
      const from = e.dir;
      const service = await cloudService(from);
      if (!service) throw new HttpError(400, `${e.name} is not in a cloud storage folder, so it stays where it is`);
      const into = this.p.root();
      const intoService = await cloudService(into);
      if (intoService) throw new HttpError(409, `New workspaces go in ${into}, which ${intoService} syncs too. Choose another folder in Settings, then move ${e.name}.`);
      await mkdir(into, { recursive: true });
      const to = freeFolder(into, basename(from));
      const reopened = this.p.reopening([id]);
      try {
        await this.p.table.closeHost(id);
        try {
          await moveFolder(from, to);
        } catch (err) {
          void this.p.open(e); // where it was, as it was
          throw new HttpError(500, `Could not move ${e.name} to ${to}: ${(err as Error).message}`);
        }
        await this.p.table.relocate(id, to);
        this.p.log(`moved workspace ${e.name} out of ${service}: from ${from} to ${to}`);
        // Its opening takes its reopening's place, which reopened.all() then leaves as it is.
        void this.p.open(e);
      } finally {
        reopened.all();
      }
    });
    return this.p.whenOpen(id);
  }

  /**
   * Where a workspace's folder goes for its name (0847): one that follows it (Entry.follows; not said, one Kuraa named, in
   * the folder new workspaces go in and called by its id) is called by its name, as a new one is (slugOf), or by it and a
   * number where another has that. Null where it stays: one the person chose or moved, one elsewhere, a server's, one
   * whose workspace says no name yet, one called so already (by its name, or by it and a number).
   */
  folderForName(e: Entry, name: string | null): string | null {
    if (!name || this.p.profile.isServer || this.p.profile.oneFolder) return null;
    const root = this.p.root();
    if (!sameFolder(dirname(e.dir), root)) return null;
    if (!(e.follows ?? basename(e.dir) === e.id)) return null;
    const base = slugOf(name);
    const now = basename(e.dir).toLowerCase();
    if (now === base || (now.startsWith(`${base}-`) && /^\d+$/.test(now.slice(base.length + 1)))) return null;
    const taken = (dir: string) => isThereFollowing(dir) || this.p.folderBeingMade(dir) || this.p.table.entries().some((x) => x !== e && sameFolder(x.dir, dir));
    let to = join(root, base);
    for (let i = 2; taken(to); i++) to = join(root, `${base}-${i}`);
    return to;
  }

  /**
   * A listed workspace whose folder is gone, found under its name in the hub's folder (0847): its folder was called by
   * its name (followName) and Kuraa stopped before its entry followed, as where the app is closed or the phone put
   * away a moment after a workspace is joined (1040: the trials' join killed after that step left it listed and gone
   * for good). Only a folder no entry names whose history is this entry's (isItsFolder). Whether it was.
   */
  async foundByName(e: Entry): Promise<boolean> {
    if (!e.name || this.p.profile.isServer || this.p.profile.oneFolder) return false;
    const root = this.p.root();
    if (!sameFolder(dirname(e.dir), root)) return false;
    const base = slugOf(e.name);
    // eslint-disable-next-line kuraa/read-not-absent -- no folder to look in: not found
    const names = (await readdir(root).catch(() => [] as string[])).filter((n) => n.toLowerCase() === base || (n.toLowerCase().startsWith(`${base}-`) && /^\d+$/.test(n.slice(base.length + 1))));
    for (const n of names) {
      const dir = join(root, n);
      if (this.p.table.entries().some((x) => x !== e && sameFolder(x.dir, dir)) || !(await this.isItsFolder(e, dir).catch(() => false))) continue;
      const from = e.dir;
      e.follows = true;
      delete e.bookmark;
      await this.p.table.relocate(e.id, dir);
      this.p.log(`[${e.id}] its folder was called by its name as Kuraa last stopped, from ${from} to ${dir}: followed`);
      if ((await repositoryState(dir, this.p.repositories)).kind === 'moved') await followMove(dir).catch((err: Error) => this.p.log(`[${e.id}] its history could not be told where its folder is now: ${err.message}`));
      return true;
    }
    return false;
  }

  /**
   * A listed workspace's folder called by its name (0847, folderForName) as it opens, before anything opens in it: renamed
   * where it is, its history told where it is now (0700), its bookmark made again, its entry following. `letGo`: what has it
   * open already (a node that has just joined it), let go of first; whether it was. A folder that cannot be renamed is
   * left as it is, saying why, and tried again as it next opens.
   */
  async followName(e: Entry, letGo?: () => Promise<void>): Promise<boolean> {
    const to = this.folderForName(e, await readWorkspaceName(e.dir));
    if (!to) return false;
    await letGo?.();
    const from = e.dir;
    try {
      await rename(from, to);
    } catch (err) {
      this.p.log(`[${e.id}] its folder could not be called by its name, ${e.name}: it stays ${from} (${(err as Error).message})`);
      return !!letGo;
    }
    e.follows = true;
    delete e.bookmark;
    await this.p.table.relocate(e.id, to);
    this.p.log(`[${e.id}] its folder called by its name, ${e.name}: from ${from} to ${to}`);
    // Its history told it is here now; else, where that fails, as it next opens (repositoryChecked).
    if ((await repositoryState(to, this.p.repositories)).kind === 'moved') {
      await followMove(to).catch((err: Error) => this.p.log(`[${e.id}] its history could not be told where its folder is now: ${err.message}`));
    }
    return !!letGo;
  }

  /**
   * An open workspace renamed (0847), here or on another device: where its folder is to follow, closed (its edits written
   * and committed) and opened again, its opening calling its folder by its new name (followName). In the list's turn once
   * it is not opening, as a move out of a cloud is.
   */
  async reopenForName(id: string): Promise<void> {
    await this.p.table.inTurnOnceOpen(this.p.serial, id, async () => {
      const e = this.p.table.get(id);
      if (!e || this.p.closing() || !this.p.table.hostOf(id) || !this.folderForName(e, e.name)) return;
      const reopened = this.p.reopening([id]);
      try {
        await this.p.table.closeHost(id);
        // Its opening takes its reopening's place, which reopened.all() then leaves as it is.
        void this.p.open(e);
      } finally {
        reopened.all();
      }
    });
  }

  /** Its folders no longer held by it (0613 L22): the module's list keeps no closed hub reachable. */
  release(): void {
    for (const [k, h] of heldFolders) if (h === this) heldFolders.delete(k);
  }
}

/** A folder in `parent` called `name`, or `name 2`, `name 3`… if there is one already. */
export function freeFolder(parent: string, name: string): string {
  let to = join(parent, name);
  for (let i = 2; isThereFollowing(to); i++) to = join(parent, `${name} ${i}`);
  return to;
}

/**
 * Move a folder: renamed, if it stays on the same disk; else copied, and the
 * original removed only once the copy is whole (a copy that fails is removed instead).
 */
async function moveFolder(from: string, to: string): Promise<void> {
  try {
    return await rename(from, to);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
  }
  try {
    await cp(from, to, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true, verbatimSymlinks: true });
  } catch (e) {
    await rm(to, { recursive: true, force: true }).catch(() => undefined);
    throw e;
  }
  await rm(from, { recursive: true, force: true, maxRetries: 5 });
}

/** Whether two paths are the same folder (links followed; on Windows, case aside). */
function sameFolder(a: string, b: string): boolean {
  const real = (p: string) => {
    try {
      return realpathSync(p);
    } catch {
      return resolve(p);
    }
  };
  const [x, y] = [real(a), real(b)];
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
}
