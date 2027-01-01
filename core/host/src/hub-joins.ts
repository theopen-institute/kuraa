// Joining and copying, as a hub does them (hub.ts; 0792 R5): a workspace joined by an invite link or a pairing code's
// words into a new folder (0061, 0171), its copy here going on there where the link is for it founded again (0688) or
// taking the place of one out of it (0730); a workspace copied from a device of it (0170, 0376) or from a git repository
// (0788); each listed as opening while it is under way, said how it is going (joinStatus), and stopped and waited for
// as the hub closes (0613 M7).
import { mkdir, readdir, rm } from 'node:fs/promises';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { HttpError, LinkRefused } from './base/errors.js';
import { hashing, randomBytes } from './base/crypto.js';
import { readIfThere, writeAtomic } from './base/files.js';
import { LINK_ENDED_HERE, type ClaimShown, decodeLink, deviceFor, isPairCode, type OpaqueRunner, type PastVersionsSetting, type PeerNode, type PeerOptions, type PersonKeys, type ServersToCopyFrom } from './peers/index.js';
import { redeemed } from './pairing-routes.js';
import { joinWorkspace, copyFromDevice, type KeptHost } from './host-start.js';
import { cleanName, readWorkspaceName } from './workspace.js';
import { copyRepository, repositoryAddress, repositoryName } from './fromRepository.js';
import { bringRepositoryIn } from './repositoryHome.js';
import { backupSignIn } from './shared-credentials.js';
import { shownBackup } from './sites.js';
import type { YourWorkspaces } from './yourWorkspaces.js';
import { NON_INTERACTIVE } from './git.js';
import type { SerialQueue } from './base/serial.js';
import type { YouKeeper } from './youStore.js';
import type { HubNodes } from './hub-nodes.js';
import type { HubProfile } from './hub-profile.js';
import type { WorkspaceTable } from './hub-workspaces.js';
import type { Copied, CopiedHere, DeviceSource, Entry, HubOptions, HubWorkspace, JoinStatus } from './hub-types.js';

/** What begins the name of the mark a server's join under way leaves beside its folder (0832): `.joining-<id>`. */
export const JOINING_MARK = '.joining-';

/**
 * A join under way, marked beside its folder until it is listed or its folder taken away (0832; every hub's since
 * 1040): a start removes a folder its list does not name only where this mark says it is a join cut short. Written
 * before the folder is made; where the mark could not be written, the join does not go on. With the link it is by, on
 * a device of a person's, read by it alone: a join cut short is tried again as the device starts (HubJoins.resumeLeft).
 * A copy of one of your workspaces cut short (no link) has what it left taken away, and is offered to copy as before.
 */
async function markJoining(isServer: boolean, root: string, id: string, invitation?: string): Promise<() => Promise<void>> {
  const mark = join(root, `${JOINING_MARK}${id}`);
  await mkdir(root, { recursive: true });
  await writeAtomic(mark, isServer ? `${new Date().toISOString()}\n` : `${JSON.stringify({ at: new Date().toISOString(), ...(invitation ? { invitation } : {}) })}\n`, { mode: 0o600 });
  return () => rm(mark, { force: true }).then(() => undefined, () => undefined);
}

/**
 * A join cut short being gone on with (HubJoins.goOnWith), noted beside the folders by its link until it is joined or
 * refused for good: `.joining-again.<the link's hash>`, a name no join's own mark has (a workspace's id holds no dot).
 */
const AGAIN = /^again\.[0-9a-f]{16}$/;
/** Where joins given up are kept, beside the folders, until they are too old to say (keepGivenUp). */
const GAVE_UP = '.joins-given-up.json';
const GAVE_UP_KEPT_MS = 7 * 24 * 3600_000;
/**
 * How long a join by a link with no end date is gone on with (goOnWith) from when it was begun: such a link's topic is
 * announced for as long, and a join by one whose maker's device never came back was tried for ever, every start.
 */
const AGAIN_FOR_MS = 7 * 24 * 3600_000;
/** What a join gone on with is said to wait for before its first try has answered. */
const LOOKING = 'Looking for a device that can let you in.';
/** What a join's mark or note says (markJoining, againNote): its link, and when the join was begun; null where it is not read. */
async function noteIn(file: string): Promise<{ invitation: string; at?: string } | null> {
  try {
    const v = JSON.parse((await readIfThere(file)) ?? 'null') as { invitation?: unknown; at?: unknown } | null;
    if (typeof v?.invitation !== 'string') return null;
    return { invitation: v.invitation, ...(typeof v.at === 'string' && !Number.isNaN(Date.parse(v.at)) ? { at: v.at } : {}) };
  } catch {
    // Not read: taken away, not tried again.
    return null;
  }
}
const againNote = (root: string, invitation: string): string => join(root, `${JOINING_MARK}again.${hashing('sha256').update(invitation).digest('hex').slice(0, 16)}`);

/**
 * What a join cut short left: its folder, and its git folder where that is kept beside it (0700), as the folder's `.git`
 * says. Every failed join or copy clears up by this (the review of 26 December: four of them removed the folder alone,
 * and each try gone on with left another history folder apart, its device.json in it).
 */
async function removeHalfJoined(dir: string): Promise<void> {
  const at = /^gitdir:\s*(.+)$/m.exec((await readIfThere(join(dir, '.git')).catch(() => null)) ?? '')?.[1]?.trim();
  if (at) await rm(isAbsolute(at) ? at : resolve(dir, at), { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
  await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
}

/**
 * A link for a workspace this hub holds a copy of, a claim of ownership of it (0688, 0753): the page asks whether that
 * copy joins it (the join asked again, `goOn`), by the copy's name and, where its notice is here, the claim. `keepBoth`:
 * it may be joined beside that copy instead, which stays where it is (asked again, `beside`: 1075).
 */
export class FoundedAgainHere extends HttpError {
  /** `link`: the invite link, where it was fetched by a code's words (spent once fetched): asked again with it, not them. */
  constructor(readonly foundedAgain: string, readonly link?: string, readonly claim?: ClaimShown | null, readonly keepBoth = false) {
    super(409, `This link is for a claim of ownership of ${foundedAgain}. Your copy here can join it.`);
  }
}

/** What joining and copying are given of the hub. */
export interface HubJoinsPort {
  readonly o: Pick<HubOptions, 'deviceKeyFor' | 'forgetDeviceKey' | 'joinPace' | 'peers'>;
  /** What kind of hub (hub-profile.ts): a server's joins by links for a server, and makes nothing of its own. */
  readonly profile: Pick<HubProfile, 'isServer' | 'mayCreate'>;
  /** Whose hub this is (HubOptions.personFile), and their keys (person.ts): the device joining is theirs. */
  readonly personFile: string;
  /** Where the device's one key is taken from for a workspace (hub.ts, deviceKeyFrom: 1040); none, a key of its own. */
  deviceKeyFrom(workspace: string): Promise<string | undefined>;
  /** The device's one key was turned away from a workspace as removed (hub.ts, deviceKeyOut). */
  deviceKeyOut(workspace: string): Promise<void>;
  readonly keys: PersonKeys;
  /** Where a token for a site is added (1000 K9: the git site's label that keeps them), said where a site asks for one. */
  tokensAt?(): string | null;
  /** The hub's workspaces (hub-workspaces.ts): one joined but not kept on the list dropped. */
  readonly table: Pick<WorkspaceTable, 'entries' | 'get' | 'hostOf' | 'closeHost' | 'drop'>;
  /** What the workspaces here say of themselves (hub-nodes.ts): which holds a workspace already. */
  readonly nodes: Pick<HubNodes, 'heldWorkspace'>;
  /** Says stop to the joins and copies under way as the hub closes (0613 M7). */
  readonly signal: AbortSignal;
  /** The list's turn: adding and removing, one at a time. */
  readonly serial: SerialQueue;
  /** Where new workspaces go. */
  root(): string;
  you(): YouKeeper | null;
  yours(): YourWorkspaces | null;
  mayAdd(): void;
  notClosing(): void;
  opened(): Promise<void>;
  list(): HubWorkspace[];
  /** An id and folder for a new workspace, free on the list and in the hub's folder. */
  freeId(name: string): string;
  /** A workspace put on the list and its opening begun, in the list's turn, its host going on with `joined`. */
  add(e: Entry, joined?: PeerNode): Promise<void>;
  /** A workspace's row once it has opened, outside the list's turn (Hub.whenOpen, 0831 R10d). */
  whenOpen(id: string): Promise<HubWorkspace>;
  /** A workspace taken off the list (Hub.remove), in a turn of its own once it is not opening. */
  remove(id: string, o?: { putAway?: boolean }): Promise<unknown>;
  peerOptions(): PeerOptions;
  /** The device's setting for past versions (0756), the hub's: a node joining or copying follows it from the first fetch. */
  pastVersions(): PastVersionsSetting;
  joinName(): string | undefined;
  apartFor(): ((dir: string) => Promise<void>) | undefined;
  opaque(): OpaqueRunner | undefined;
  /** Relays that keep their key, as this person's workspaces here know them (0867): words typed name one too. */
  relays(): Promise<string[]>;
  /** One of your workspaces copied here (hub-yours.ts). */
  openYours(workspace: string): Promise<CopiedHere>;
  /** A copy on the list backed up as the workspace it came of is, or its person asked where (Hub.copyBackedUp, 1077). */
  copyBackedUp(from: Entry, id: string): Promise<void>;
  log(m: string): void;
}

export class HubJoins {
  constructor(private readonly p: HubJoinsPort) {}

  /** Joins under way, by the id the app gave to ask how each is going. */
  readonly joins = new Map<string, JoinStatus>();
  /** Folders chosen for joins under way (freeId passes them over), and the workspaces being joined (one join each). */
  readonly reserved = new Set<string>();
  readonly joiningWorkspaces = new Set<string>();
  /**
   * Copies under way (copyFrom), by id: listed as opening, and what is asked of one meanwhile (it chosen in the menu, or
   * the app's list read again as another copy ends) waits until it is here (`done`), as a workspace opening at start does.
   */
  readonly copying = new Map<string, { id: string; name: string; dir: string; workspace: string; done: Promise<void>; status?: JoinStatus }>();
  /** The copies here under way (copyHere), by workspace. */
  private readonly copiesUnderWay = new Map<string, Promise<CopiedHere>>();
  /** Joins and copies under way (join, copyHere): stopped and waited for as the hub closes, so none opens a host after (0613 M7). */
  readonly underWay = new Set<Promise<unknown>>();
  /** How many joins are under way (a server's update waits for them: 0099). */
  joiningNow = 0;

  /** A join or copy, kept among those under way until it is over (0613 M7). */
  private keptUnderWay<T>(p: Promise<T>): Promise<T> {
    this.underWay.add(p);
    void p.then(() => this.underWay.delete(p), () => this.underWay.delete(p));
    return p;
  }

  /**
   * The host of a workspace held here, found again after the list's turn that found it: one closed meanwhile (Settings
   * saved, the workspace removed, its folder following a rename) said so (1000 B10).
   */
  private hostAgain(e: Entry): KeptHost['host'] {
    const kept = this.p.table.hostOf(e.id);
    if (!kept) throw new HttpError(409, `${e.name} was closed meanwhile. Try again.`);
    return kept.host;
  }

  /**
   * A workspace joined by a link to it, on purpose: one you had deleted (0545) is deleted no longer (1000 B10). Where that
   * could not be said, the join stands, and the log says so.
   */
  private async openedAgain(workspace: string): Promise<void> {
    await this.p.yours()?.openedAgain(workspace).catch((e: Error) => this.p.log(`your workspaces: ${workspace.slice(0, 8)}…: ${e.message}`));
  }

  /**
   * A workspace joined from an invite link, into a new folder in the hub's
   * folder. Its host goes on with the connections the join made. `progress`: an
   * id the app asks how it is going by (joinStatus) until it is done. It is
   * called what it calls itself (0061), known once it is copied; a workspace
   * that names itself nowhere (shared before 0061) is "Shared workspace" until
   * someone renames it. `replaces` (0730): the listed workspace this join is to stand for, joined again from its own
   * People: the link must be for it, and a copy of it out of the workspace (removed) is taken off the list once the new
   * one is in, its folder left as it is. `beside` (1075): a fork of a workspace held here joined into a folder of its
   * own, the copy here staying where it is.
   */
  join(invitation: string, progress?: string, goOn = false, replaces?: string, beside = false): Promise<HubWorkspace> {
    return this.keptUnderWay(this.joinNow(invitation, progress, goOn, replaces, beside));
  }

  /**
   * Joins cut short as this device last stopped (1040: the app closed or the phone put away while a workspace was being
   * let in or copied), gone on with as it starts: what each left taken away (its folder was the join's own, made empty,
   * and never listed), and the workspace joined again by the link kept in its mark. The device that let it in lets it
   * in again by that link, though it is for one person and used: it was used by this very person (Identity.usedBy).
   * Not on a server, whose start takes them away itself, to be joined again by its owner (hub-server.ts, recover).
   */
  async resumeLeft(): Promise<void> {
    if (this.p.profile.isServer) return;
    const root = this.p.root();
    await this.readGivenUp();
    // eslint-disable-next-line kuraa/read-not-absent -- no folder yet: no join was begun in it
    const marks = (await readdir(root).catch(() => [] as string[])).filter((n) => n.startsWith(JOINING_MARK));
    const linkIn = async (file: string): Promise<string | null> => (await noteIn(file))?.invitation ?? null;
    for (const name of marks) {
      const id = name.slice(JOINING_MARK.length);
      const mark = join(root, name);
      // A join being gone on with as Kuraa last stopped (goOnWith): gone on with still.
      if (AGAIN.test(id)) {
        const invitation = await linkIn(mark);
        if (invitation && againNote(root, invitation) === mark) void this.goOnWith(invitation, 0);
        else await rm(mark, { force: true }).catch(() => undefined);
        continue;
      }
      // A join begun since this hub started, under way now under that id: its own mark and folder, not ones left.
      if (!/^[a-z0-9-]+$/.test(id) || this.reserved.has(id)) continue;
      const invitation = await linkIn(mark);
      // Listed after all (stopped between the list's saving and the mark's going): nothing to do but the mark. Told by
      // its folder, not the mark's id: a workspace joined is listed under what it calls itself, its folder named as the
      // join began (killed there, the folder of a workspace just joined was taken away, and it stayed on the list).
      const dir = join(root, id);
      const listed = !!this.p.table.get(id) || this.p.table.entries().some((e) => resolve(e.dir) === resolve(dir));
      if (!listed) await removeHalfJoined(dir);
      if (!listed && invitation) {
        this.p.log(`[${id}] a join cut short as Kuraa last stopped: what it left taken away, and joined again`);
        // Noted as one being gone on with before its own mark goes: stopped between the two, it is found by either.
        // Dated as the join was begun, not as it is gone on with: how long it has waited is counted from then.
        await writeAtomic(againNote(root, invitation), `${JSON.stringify({ at: (await noteIn(mark))?.at ?? new Date().toISOString(), invitation })}\n`, { mode: 0o600 });
        void this.goOnWith(invitation, 0);
      }
      await rm(mark, { force: true }).catch(() => undefined);
    }
  }

  /** The links whose joins are being gone on with now (goOnWith). */
  private readonly goingOn = new Set<string>();
  /** The same, for the list (1040): whose device made each link, and what its join waits for, as its last try said. */
  readonly again = new Map<string, { from?: string; waits: string }>();
  /** Joins gone on with and given up, for a reason that will not change: for the page to say once, the last few. */
  readonly gaveUp: { id: string; from?: string; why: string; at: string; added?: true }[] = [];

  /**
   * A join given up, kept beside the folders (GAVE_UP) before its note goes: the page reads the list now and then, and
   * Kuraa stopped before it next did would else never say it. The last few, each for a week.
   */
  private async keepGivenUp(g: { id: string; from?: string; why: string; added?: true }): Promise<void> {
    if (this.gaveUp.some((x) => x.id === g.id)) return;
    this.gaveUp.push({ ...g, at: new Date().toISOString() });
    while (this.gaveUp.length > 8) this.gaveUp.shift();
    await writeAtomic(join(this.p.root(), GAVE_UP), `${JSON.stringify(this.gaveUp)}\n`, { mode: 0o600 })
      .catch((e: Error) => this.p.log(`a join given up could not be kept to be said later (${e.message}): said only while Kuraa runs`));
  }

  /**
   * A workspace added as asked (`adding`), a failure kept to be said from the list (1153) where whoever asked is no
   * longer there to be told (`gone`): a proxy's timeout on a long request, a page closed or a phone put away. It had
   * been said only by the workspace's disappearing from the menu. Not where Kuraa is closing, which is no failure of it.
   */
  async saidLater<T>(gone: () => boolean, adding: Promise<T>): Promise<T> {
    try {
      return await adding;
    } catch (e) {
      if (gone() && !this.p.signal.aborted) await this.keepGivenUp({ id: randomBytes(12).toString('hex'), why: (e as Error).message.split('\n')[0]!, added: true });
      throw e;
    }
  }

  private async readGivenUp(): Promise<void> {
    try {
      const kept = JSON.parse((await readIfThere(join(this.p.root(), GAVE_UP))) ?? '[]') as { id?: unknown; from?: unknown; why?: unknown; at?: unknown; added?: unknown }[];
      for (const k of Array.isArray(kept) ? kept : []) {
        if (typeof k.id !== 'string' || typeof k.why !== 'string' || typeof k.at !== 'string' || Date.now() - Date.parse(k.at) > GAVE_UP_KEPT_MS) continue;
        if (!this.gaveUp.some((x) => x.id === k.id)) this.gaveUp.push({ id: k.id, why: k.why, at: k.at, ...(typeof k.from === 'string' ? { from: k.from } : {}), ...(k.added === true ? { added: true as const } : {}) });
      }
    } catch {
      // Not read: nothing given up to say.
    }
  }

  /**
   * A join cut short gone on with until the workspace is joined, or the link refused for a reason that will not change
   * (LinkRefused.lasting: used by someone else, revoked, expired). Noted beside the folders all the while (againNote),
   * so a start after this one goes on too: the device that lets it in may not be reachable now, which on a phone taken
   * up for a moment is usual, and tried once and forgotten the workspace was never joined and nothing said so. Each try
   * is a join like any other, with its own mark and folder. Tried again in a while, longer each time, while this hub runs.
   */
  private async goOnWith(invitation: string, tries: number): Promise<void> {
    if (this.p.signal.aborted || (tries === 0 && this.goingOn.has(invitation))) return;
    this.goingOn.add(invitation);
    const note = againNote(this.p.root(), invitation);
    const done = async () => {
      this.goingOn.delete(invitation);
      this.again.delete(invitation);
      await rm(note, { force: true }).catch(() => undefined);
    };
    let from: string | undefined;
    try {
      from = decodeLink(invitation).issuer.name || undefined;
    } catch {
      // Not a link that reads: the join says so below, and it is given up.
    }
    const about = from ? { from } : {};
    this.again.set(invitation, { ...about, waits: this.again.get(invitation)?.waits ?? LOOKING });
    try {
      // Joined meanwhile another way (by hand, by another link): nothing left to go on with.
      if (await this.p.nodes.heldWorkspace(decodeLink(invitation).workspace.id)) return await done();
      // By a link with no end date, begun long ago (AGAIN_FOR_MS): given up, and said. One with a date ends at it (the join says so).
      const begun = (await noteIn(note))?.at;
      if (decodeLink(invitation).expires === 0 && begun && Date.now() - Date.parse(begun) > AGAIN_FOR_MS) {
        await this.keepGivenUp({ id: basename(note).slice(JOINING_MARK.length), ...about, why: 'No device that can let you in was online for a week. Ask for a new link.' });
        return await done();
      }
      // Only a join into a folder of its own is ever cut short with a mark (markJoining): asked so before, it is so still.
      await this.join(invitation, undefined, false, undefined, true);
      return await done();
    } catch (e) {
      this.p.log(`joining again by a link, after a join cut short: ${(e as Error).message.split('\n')[0]}`);
      // Kuraa closing: its note stays for the next start.
      if (this.p.signal.aborted) return;
      // Tried again: turned away for now, a join of it under way, or one that failed beneath (no device reached).
      // Not a link for a copy here founded again (FoundedAgainHere): that waits for the person's answer, which no
      // retry gives, and was tried for ever.
      const again = e instanceof LinkRefused ? !e.lasting : e instanceof HttpError && !(e instanceof FoundedAgainHere) && (e.status === 409 || (e.status === 400 && e.cause !== undefined));
      // What it waits for, or why it is given up, as the join said it, without the "Could not join." before it.
      const why = (e as Error).message.split('\n')[0]!.replace(/^Could not join[.:]\s*/, '').replace(/^./, (l) => l.toUpperCase());
      if (!again) {
        await this.keepGivenUp({ id: basename(note).slice(JOINING_MARK.length), ...about, why });
        return await done();
      }
      this.again.set(invitation, { ...about, waits: why });
    }
    const timer = setTimeout(() => void this.goOnWith(invitation, tries + 1), Math.min((this.p.o.joinPace?.againMs ?? 30_000) * 2 ** tries, 15 * 60_000));
    timer.unref?.();
    this.p.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  }

  /**
   * Which of `entries` a link for a workspace not held here is a fork of (1069), by what its copy says of itself: one
   * whose people said the fork there, before one that only came of the same first workspace. Null where none, or the
   * link's is no fork.
   */
  private async forkOf(link: { id: string; forkedFrom: string | null }, entries: Iterable<Entry>): Promise<Entry | null> {
    if (!link.forkedFrom) return null;
    let of: Entry | null = null;
    for (const e of entries) {
      const peers = this.p.table.hostOf(e.id)?.host.peers;
      if (!peers || (await peers.mayGoOnIn({ workspace: link.id, forkedFrom: link.forkedFrom, genesis: link.id })) !== null) continue;
      if (await peers.claimOf({ workspace: link.id, genesis: link.id }).catch(() => null)) return e;
      of ??= e;
    }
    return of;
  }

  private async joinNow(invitation: string, progress?: string, goOn = false, replaces?: string, asBeside = false): Promise<HubWorkspace> {
    const tell = (s: JoinStatus) => {
      if (progress) this.joins.set(progress, s);
    };
    // A pairing code's words (0171): the link fetched first from the computer showing them, then joined by.
    const words = isPairCode(invitation);
    if (words) {
      tell({ step: 'pairing', slowNetwork: false });
      try {
        invitation = await redeemed({ bootstrap: this.p.peerOptions().bootstrap, opaque: this.p.opaque(), relays: await this.p.relays() }, invitation, 'invite');
      } catch (e) {
        if (progress) this.joins.delete(progress);
        // Said whole in the log (0836), what was seen of the network with it.
        this.p.log(`joining by pairing words: ${(e as Error).message.replace(/\n+/g, '. ')}`);
        throw e;
      }
    }
    tell({ step: 'waiting', slowNetwork: false });
    this.joiningNow++;
    try {
      // The list's turn only for what is quick (0099): which folder, whether held already; the copy, which may be
      // long, is made outside it, so it holds up no other join, nor taking a workspace off the list. Which holds the
      // workspace is known once those opening have opened: waited for before the turn (0831 R10d), so that a slow one
      // holds no one else's turn; in it, only one begun meanwhile.
      await this.p.opened();
      const prep = await this.p.serial(async (): Promise<{ held: HubWorkspace } | { goOn: Entry; workspace: string } | { inPlace: Entry; workspace: string } | { id: string; dir: string; workspace: string; old: Entry | null; of: Entry | null; by: string }> => {
        this.p.mayAdd();
        let link: ReturnType<typeof decodeLink>;
        try {
          link = decodeLink(invitation);
        } catch (e) {
          throw new HttpError(400, (e as Error).message, e);
        }
        // A server joins by a link for a server, as no person (0099).
        if (this.p.profile.isServer && link.grant?.role !== 'server') throw new HttpError(400, 'A server needs an invite link for a server. Ask the workspace’s owner for one.');
        const workspace = link.workspace.id;
        if (this.joiningWorkspaces.has(workspace)) throw new HttpError(409, 'This workspace is already being joined. Wait for that to finish.');
        // Joined again from its own People (0730): by a link for it, and nothing else.
        let old: Entry | null = null;
        if (replaces !== undefined && !this.p.profile.isServer) {
          const e = this.p.table.get(replaces);
          if (!e) throw new HttpError(404, `No workspace ${replaces}`);
          await this.p.opened();
          if ((await this.p.nodes.heldWorkspace(workspace))?.id !== e.id && !(await this.forkOf(link.workspace, [e]))) throw new HttpError(400, `That invite link is for another workspace. Ask for a link to ${e.name}.`);
          // Out of it, this copy (removed): the new one takes its place on the list. In still, or waiting (0712), it stays.
          const node = this.p.table.hostOf(e.id)?.host.peers?.node;
          if (node && (await node.identity.removed()).includes(node.myKey)) old = e;
        }
        // A copy of it here, and the link is for it founded again (0688): that copy goes on there, once asked. Not one
        // removed (0730): its device key is refused there as here, so it joins into a new folder, as any removed copy.
        if (!this.p.profile.isServer) {
          await this.p.opened();
          // That very workspace; else one it is a fork of (1069), whose copy may go on in it. Not for a fork made beside
          // it (1070), which no one left it for, nor where asked to keep both (1075): joined beside the copy here, unless
          // told to go on or take one's place.
          const held = await this.p.nodes.heldWorkspace(workspace);
          const beside = (link.beside || asBeside) && !goOn && replaces === undefined;
          const here = held ?? (beside ? null : await this.forkOf(link.workspace, this.p.table.entries()));
          const peers = here ? this.p.table.hostOf(here.id)?.host.peers : undefined;
          const out = !!peers && (await peers.node.identity.removed()).includes(peers.node.myKey);
          const why = here && peers && !out ? await peers.mayGoOnIn({ workspace, forkedFrom: link.workspace.forkedFrom, genesis: link.grant?.genesis ?? null }) : undefined;
          // Made before the workspace's record was last begun again (1065): it lets no one in any more, and was taken for a claim's.
          if (why === LINK_ENDED_HERE) throw new HttpError(409, why);
          if (here && peers && why === null) {
            // Of the same workspace, its record begun again and not followed here (1020): nothing to leave, so not asked.
            const begun = !!held && !!link.grant?.genesis && (await peers.linkGenesis(link.grant.genesis)) === 'begun';
            if (!goOn && !begun) {
              const claim = link.grant?.genesis ? await peers.claimOf({ workspace, genesis: link.grant.genesis }).catch(() => null) : null;
              // Both kept (1075) only of a fork with an ID of its own, this copy taking no other's place; and not where
              // sealed spaces wait for this person to move over, which come along with their copy alone (0753).
              throw new FoundedAgainHere(here.name, words ? invitation : undefined, claim, !held && replaces === undefined && !claim?.waitsForYou?.length);
            }
            this.joiningWorkspaces.add(workspace);
            return { goOn: here, workspace };
          }
          // A copy of it here, in it (0883): that copy is let in by the link where it is, as any device joining is, so
          // its join by it counts (into a group: 0729, every link for someone who may change puts them in one). Not a
          // second copy, as before, whose join counted for nothing (no device let in one in already: hearing.ts).
          // Syncing off there, nothing lets it in: said, rather than a second copy made.
          if (held && !out) {
            if (!peers) throw new HttpError(409, `${held.name} is here already. Turn its syncing on to join.`);
            this.joiningWorkspaces.add(workspace);
            return { inPlace: held, workspace };
          }
          // A copy of it here that is out: it listens a while still, in case the others read otherwise (1039, 3), under
          // the device's key and on the connections this join needs. Joined again by a link, the others have answered:
          // it is closed first, as it was at its removal before it listened, or the two would ask for one workspace on
          // one connection and neither be linked.
          if (held && peers && out) await peers.node.close().catch((e: Error) => this.p.log(`[${held.id}] its copy out of the workspace not closed before joining again: ${e.message}`));
        }
        // A server holding the workspace already (0099): in it, that one; taken out since, or not open here, joined again,
        // and the old copy put away once it is in: as the same device (deviceKeyFor) where that one is not out, as a join
        // cut short; as a new one where it is (0933), as every member's firewall refuses the device out before its
        // hello, as a removed copy's on a computer (0730).
        if (this.p.profile.isServer) {
          await this.p.opened();
          const held = await this.p.nodes.heldWorkspace(workspace);
          if (held) {
            const peers = this.p.table.hostOf(held.id)?.host.peers;
            const { policy, me } = peers ? await peers.node.policy() : { policy: null, me: null };
            if (policy?.isServer(me)) return { held: this.p.list().find((w) => w.id === held.id)! };
            const out = !!peers && (await peers.node.identity.removed()).includes(peers.node.myKey);
            this.p.log(`[${held.id}] held, ${peers ? 'but no longer in' : 'but not open here'}: joined again${out ? ', as a new device (its device here is out)' : ''}`);
            // On the list until the new one is in, then put away, its folder kept a while (1065): it may hold work no
            // other device has, and where it could not be opened, whether the server is in it was never known. Closed
            // first, or the two would ask for one workspace on one connection.
            await peers?.node.close().catch((e: Error) => this.p.log(`[${held.id}] its copy not closed before joining again: ${e.message}`));
            if (out) await this.p.o.forgetDeviceKey?.(workspace);
            old = held;
          }
        }
        const id = this.p.freeId('Shared workspace');
        this.reserved.add(id);
        this.joiningWorkspaces.add(workspace);
        // Joined beside a workspace of its family (1070, 1075): which, for its backups.
        const of = this.p.profile.isServer || old ? null : await this.forkOf(link.workspace, this.p.table.entries()).catch(() => null);
        return { id, dir: join(this.p.root(), id), workspace, old, of, by: link.issuer.name };
      });
      if ('held' in prep) return prep.held;
      if ('goOn' in prep) {
        try {
          tell({ step: 'letting-in', slowNetwork: false });
          await this.hostAgain(prep.goOn).goOnIn(invitation, { ...(this.p.o.joinPace?.lookMs ? { timeoutMs: this.p.o.joinPace.lookMs } : {}) });
          await this.openedAgain(prep.workspace);
          return this.p.list().find((w) => w.id === prep.goOn.id)!;
        } catch (err) {
          throw err instanceof HttpError ? err : new HttpError(400, (err as Error).message, err);
        } finally {
          this.joiningWorkspaces.delete(prep.workspace);
        }
      }
      if ('inPlace' in prep) {
        try {
          tell({ step: 'letting-in', slowNetwork: false });
          await this.hostAgain(prep.inPlace).joinInPlace(invitation);
          await this.openedAgain(prep.workspace);
          return this.p.list().find((w) => w.id === prep.inPlace.id)!;
        } catch (err) {
          throw err instanceof HttpError ? err : new HttpError(400, (err as Error).message, err);
        } finally {
          this.joiningWorkspaces.delete(prep.workspace);
        }
      }
      const { id, dir, workspace, old, of, by } = prep;
      let unmark = async (): Promise<void> => undefined;
      try {
        unmark = await markJoining(this.p.profile.isServer, this.p.root(), id, invitation);
        let joined;
        try {
          // With the server's ways in (0053): the node joining goes on as the workspace's, and opens the process's TCP listener and DHT node.
          const given = this.p.peerOptions();
          const { peerPort, publicAddress, dhtPort, serveDht, webOrigin, lan } = given;
          const { deviceKeyFor, forgetDeviceKey } = this.p.o;
          const deviceKey = await deviceKeyFor?.(workspace);
          // Whom it is for (a server device's, 0170: its own person, or their word for its key, never this computer's; and which computer it is).
          const oneKey = deviceKey ? undefined : await this.p.deviceKeyFrom(workspace);
          const joinAs = (as: Pick<Parameters<typeof joinWorkspace>[0], 'deviceKey' | 'deviceKeyFrom'>) => joinWorkspace({ ...as, signal: this.p.signal, dir, invitation, ...(this.p.o.joinPace?.lookMs ? { timeoutMs: this.p.o.joinPace.lookMs } : {}), ...(this.p.joinName() ? { name: this.p.joinName() } : {}), bootstrap: given.bootstrap, relays: given.relays, peerPort, publicAddress, dhtPort, serveDht, webOrigin, ...(given.dialThisComputer ? { dialThisComputer: true } : {}), keep: true, progress: tell, log: (m) => this.p.log(`[${id}] ${m}`), ...deviceFor(given, this.p.keys), ...(lan !== undefined ? { lan } : {}), ...(this.p.o.peers?.maxFetchBytes ? { maxFetchBytes: this.p.o.peers.maxFetchBytes } : {}), apart: this.p.apartFor(), pastVersions: this.p.pastVersions() });
          // Turned away as removed under the device's one key (1040): joined as a new device, under a key of the
          // workspace's own, as a removed copy joined again ever was (0730). Noted, so its other ways in do the same,
          // only on the word of the device that made the link: while joining any device is answered, and the note was
          // kept for good on the word of whichever said so, one taken out itself, or a stranger on the link's topic.
          // One given its key for the workspace (deviceKeyFor: a server, a server device) lets go of that, on the same word.
          joined = await joinAs(deviceKey ? { deviceKey } : oneKey ? { deviceKeyFrom: oneKey } : {}).catch(async (err: Error) => {
            if (!(err instanceof LinkRefused && err.removed) || !(oneKey || (deviceKeyFor && forgetDeviceKey && err.byMaker))) throw err;
            this.p.log(`[${id}] this device's key was said to be removed from the workspace${err.byMaker ? '' : ', by a device that did not make the link'}: joining as a new device`);
            if (oneKey && err.byMaker) await this.p.deviceKeyOut(workspace);
            await removeHalfJoined(dir);
            if (oneKey) return joinAs({});
            await forgetDeviceKey!(workspace);
            return joinAs({ deviceKey: await deviceKeyFor!(workspace) });
          });
        } catch (err) {
          // Leave nothing half-made behind.
          // (On Windows a process that has just ended may hold a file in it for a moment.)
          await removeHalfJoined(dir);
          throw err instanceof HttpError ? err : new HttpError(400, (err as Error).message, err);
        }
        tell({ step: 'opening', slowNetwork: false, from: joined.inviter });
        await this.openedAgain(workspace);
        // Its name is in its history: until that comes (0846, on a slow line or sealed, a while), named by whom the link
        // is from, not as a workspace of its own (0911: "Shared workspace" was taken for the settings'); the list follows
        // its own name once it has come (named).
        const name = (await readWorkspaceName(dir)) ?? (by.trim() ? `Shared by ${by.replace(/\s+/g, ' ').trim().slice(0, 60)}` : 'Shared workspace');
        await this.p.serial(async () => {
          try {
            await this.p.add({ id, name, dir, added: new Date().toISOString() }, joined.node);
          } catch (err) {
            // Joined, but not kept on the list (a full disk, say): let go of, whole, rather than left syncing unlisted. The
            // list saved without it where it can be; what is said is why it was not kept.
            await joined.node?.close().catch(() => undefined);
            await this.p.table.closeHost(id).catch(() => undefined);
            await this.p.table.drop(id).catch(() => undefined);
            await removeHalfJoined(dir);
            throw err;
          }
        });
        // Opened after the list's turn (0831 R10d): a slow one holds no other change meanwhile.
        const added = await this.p.whenOpen(id);
        // The copy it was joined again for, out of the workspace (0730): off the list once the new one is open, its folder
        // as it is; a server's, which no one there looks after, kept thirty days (putAway.ts).
        if (old && this.p.table.entries().includes(old)) {
          await this.p.remove(old.id, { putAway: this.p.profile.isServer }).catch((e: Error) => this.p.log(`[${old.id}] joined again as ${id}, but stays on the list: ${e.message}`));
        }
        if (of) await this.p.copyBackedUp(of, id);
        return added;
      } finally {
        // Listed, or its folder taken away: no longer a join under way.
        await unmark();
        this.reserved.delete(id);
        this.joiningWorkspaces.delete(workspace);
      }
    } finally {
      this.joiningNow--;
      if (progress) this.joins.delete(progress);
    }
  }

  /**
   * A workspace from a git repository, by its address (0788). One of your workspaces' personal backups: that workspace
   * copied here (0445: from your computers that hold it, else the backup), the same workspace, `yours`. Any other: its
   * files and history copied into a new folder in the hub's folder, with the token kept for its site (a private one),
   * added as a folder that keeps versions is, and syncing from the start, as a workspace made here does. With `backup`
   * (1153), the repository is its personal backup from then on; where it could not be, `unbacked` says why.
   */
  async fromRepository(raw: unknown, progress?: string, backup = false): Promise<{ added: HubWorkspace; yours: boolean; unbacked?: string }> {
    if (!this.p.profile.mayCreate) throw new HttpError(403, 'A server can’t add a workspace from a repository. Do that in Kuraa on your own computer.');
    this.p.mayAdd();
    let url: string;
    try {
      url = repositoryAddress(raw);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    await this.p.opened();
    const theirs = await this.p.yours()?.byBackup(url);
    if (theirs?.here) {
      const held = this.p.list().find((w) => w.workspace === theirs.id);
      throw new HttpError(409, `That repository is a backup of ${held?.name ?? 'a workspace'}, which is here already`);
    }
    if (theirs) return { added: (await this.p.openYours(theirs.id)).added, yours: true };
    let label: string;
    try {
      label = cleanName(repositoryName(url));
    } catch {
      label = 'Repository';
    }
    const id = this.p.freeId(label);
    const dir = join(this.p.root(), id);
    this.reserved.add(id);
    try {
      if (progress) this.joins.set(progress, { step: 'copying', slowNetwork: false, from: shownBackup(url) });
      try {
        await copyRepository({
          dir, url, env: NON_INTERACTIVE, signal: this.p.signal, log: (m) => this.p.log(`[${id}] ${m}`),
          login: (u) => backupSignIn(this.p.personFile, this.p.you() ?? null, u), tokensAt: () => this.p.tokensAt?.() ?? null, apart: this.p.apartFor(),
        });
      } catch (e) {
        // Its history beside it (0700) taken back in first, so that nothing of the copy is left anywhere.
        await bringRepositoryIn(dir).catch(() => undefined);
        await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
        throw new HttpError(this.p.signal.aborted ? 503 : 400, (e as Error).message, e);
      }
      await this.p.serial(async () => {
        this.p.mayAdd();
        await this.p.add({ id, name: label, dir, added: new Date().toISOString() });
      });
      const added = await this.p.whenOpen(id);
      // Where your settings are kept (0376): syncing from the start, so that your other computers can copy it.
      const h = this.p.yours() && this.p.table.hostOf(added.id)?.host;
      if (h) {
        if (progress) this.joins.set(progress, { step: 'syncing', slowNetwork: false });
        await h.peersForInvites().then(() => void this.p.yours()?.note(), (e: Error) => this.p.log(`[${id}] could not turn syncing on for your other computers: ${e.message}`));
      }
      let unbacked: string | null = null;
      if (backup) {
        try {
          const kept = this.p.table.hostOf(added.id)?.host.backups;
          const kind = (await kept?.kinds())?.[0]?.key;
          if (!kept || !kind) throw new Error('No personal backup component is on. Turn one on in Settings › Components.');
          await kept.add(kind, url);
        } catch (e) {
          unbacked = (e as Error).message;
          this.p.log(`[${id}] not backed up where it was copied from: ${unbacked}`);
        }
      }
      return { added: this.p.list().find((w) => w.id === added.id) ?? added, yours: false, ...(unbacked ? { unbacked } : {}) };
    } finally {
      this.reserved.delete(id);
      if (progress) this.joins.delete(progress);
    }
  }

  /**
   * A workspace copied from a device of it (0170: a server device, from its server's copy on
   * this computer; 0376: from another computer of yours, or any of `also`), into a
   * new folder here, as this hub's person's device; its host goes on with the
   * connection the copy made. Held already: that one.
   */
  async copyFrom(src: DeviceSource, also: { key: string; name: string }[] = []): Promise<HubWorkspace> {
    return (await this.copyHere(src.workspace, src.name, async (dir, id, tell) => ({ node: (await this.copyFromDevices(dir, id, src, also, undefined, tell, undefined, true)).node }))).added;
  }

  /**
   * A copy from a device of it (copyFromDevice), its node kept for the host; `reachMs`: how long to wait for one to answer.
   * `servers`: from the workspace's servers instead (0789), and whether it waits for its sealed history (`sealedWait`).
   * `fromHere`: `src` is a device on this computer, as copyFrom's is (0170), its TCP address dialled there (0977).
   */
  async copyFromDevices(
    dir: string, id: string, src: DeviceSource, also: { key: string; name: string }[], reachMs?: number, tell?: (p: JoinStatus) => void, servers?: ServersToCopyFrom, fromHere?: boolean,
  ): Promise<{ node: PeerNode | undefined; sealedWait: boolean }> {
    const given = this.p.peerOptions();
    const { bootstrap, relays, lan } = given;
    const deviceKey = this.p.o.deviceKeyFor ? await this.p.o.deviceKeyFor(src.workspace.id) : undefined;
    const deviceKeyFrom = deviceKey ? undefined : await this.p.deviceKeyFrom(src.workspace.id);
    const copied = await copyFromDevice({
      ...(deviceKeyFrom ? { deviceKeyFrom } : {}),
      signal: this.p.signal, dir, workspace: src.workspace, from: src.from, ...(also.length ? { also } : {}), bootstrap, relays, lan, keep: true, log: (m) => this.p.log(`[${id}] ${m}`), ...(this.p.joinName() ? { name: this.p.joinName() } : {}), ...(tell ? { progress: tell } : {}),
      ...deviceFor(given, this.p.keys), ...(deviceKey ? { deviceKey } : {}), ...(reachMs ? { timeoutMs: reachMs } : {}),
      ...(given.branchesSealedOnly ? { branchesSealedOnly: true } : {}), ...(servers ? { servers } : {}),
      ...(given.dialThisComputer ? { dialThisComputer: true } : {}), ...(fromHere ? { fromHere: true } : {}),
      apart: this.p.apartFor(), pastVersions: this.p.pastVersions(),
    });
    return { node: copied.node, sealedWait: !!copied.sealedWait };
  }

  /**
   * A workspace copied into a new folder here by `copy`, and opened, its host going on with the node the copy kept, if
   * any. Held already: that one. Not copied: the folder taken away, and why said. Asked again while it is being copied
   * (Copy here… pressed twice, or from two windows): the copy under way, not an error (0780).
   */
  copyHere(
    workspace: DeviceSource['workspace'],
    name: string,
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<Copied>,
  ): Promise<CopiedHere> {
    const under = this.copiesUnderWay.get(workspace.id);
    if (under) return under;
    const copied = this.keptUnderWay(this.copyHereNow(workspace, name, copy)).finally(() => this.copiesUnderWay.delete(workspace.id));
    this.copiesUnderWay.set(workspace.id, copied);
    return copied;
  }

  private async copyHereNow(
    workspace: DeviceSource['workspace'],
    name: string,
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<Copied>,
  ): Promise<CopiedHere> {
    let arrived!: () => void;
    const done = new Promise<void>((r) => (arrived = r));
    const prep = await this.p.serial(async (): Promise<{ held: HubWorkspace } | { id: string; dir: string }> => {
      this.p.notClosing();
      const held = await this.p.nodes.heldWorkspace(workspace.id);
      if (held) return { held: this.p.list().find((w) => w.id === held.id)! };
      if (this.joiningWorkspaces.has(workspace.id)) throw new HttpError(409, 'This workspace is being opened here already');
      const id = this.p.freeId(name);
      this.reserved.add(id);
      this.joiningWorkspaces.add(workspace.id);
      this.copying.set(id, { id, name, dir: join(this.p.root(), id), workspace: workspace.id, done });
      return { id, dir: join(this.p.root(), id) };
    });
    if ('held' in prep) return { added: prep.held, backup: null };
    const { id, dir } = prep;
    let unmark = async (): Promise<void> => undefined;
    const tell = (p: JoinStatus) => {
      const c = this.copying.get(id);
      if (c) c.status = p;
    };
    try {
      unmark = await markJoining(this.p.profile.isServer, this.p.root(), id);
      let copied: Copied;
      try {
        copied = await copy(dir, id, tell);
      } catch (err) {
        await removeHalfJoined(dir);
        throw new HttpError(400, (err as Error).message, err);
      }
      const shownName = (await readWorkspaceName(dir)) ?? name;
      tell({ step: 'opening', slowNetwork: false });
      await this.p.serial(async () => {
        try {
          await this.p.add({ id, name: shownName, dir, added: new Date().toISOString() }, copied.node);
        } catch (err) {
          // Not kept on the list: let go of whole, as a join is.
          await copied.node?.close().catch(() => undefined);
          await this.p.table.closeHost(id).catch(() => undefined);
          await this.p.table.drop(id).catch(() => undefined);
          await removeHalfJoined(dir);
          throw err;
        }
      });
      // Opened after the list's turn (0831 R10d), what is asked of it meanwhile waiting for it (`done` until then).
      const added = await this.p.whenOpen(id);
      return { added, backup: copied.backup ?? null, ...(copied.waiting ? { waiting: true as const } : {}) };
    } finally {
      // Listed, or its folder taken away: no longer a copy under way.
      await unmark();
      this.reserved.delete(id);
      this.copying.delete(id);
      this.joiningWorkspaces.delete(workspace.id);
      // Here, or not copied: what waited for it is answered (by its host, or as a workspace not here).
      arrived();
    }
  }

  /** How a join from the app is going, by the id it gave; null once it is over, or if there is none. */
  joinStatus(progress: string): JoinStatus | null {
    return this.joins.get(progress) ?? null;
  }
}
