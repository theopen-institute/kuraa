// Your workspaces as a hub holds and offers them (hub.ts): those it holds, as your other computers are told of them
// (0376), those a computer of yours holds and this one does not, with how far it has heard from them (0461), and one of
// them copied here from your computers or its personal backup (0445). On a server device (0467), your computers asked for them as
// you confirm in your browser, and on your computers, such an ask answered only where it is truly yours. A server device keeps
// the list it was last given across its restarts (0649), so its page offers them by name at once.
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import hcrypto from 'hypercore-crypto';
import { HttpError } from './base/errors.js';
import { writeAtomic } from './base/files.js';
import { NON_INTERACTIVE } from './git.js';
import { copyFromBackup, NOT_A_COMPUTER, type PeerNode, type PeerOptions, type PersonKeys, type ServersToCopyFrom, Unreached, type YoursAsk, yoursAskMessage, yoursNonce } from './peers/index.js';
import { backupSignIn } from './shared-credentials.js';
import { shownBackup } from './sites.js';
import { namedOnce, readServerDeviceEntry, readServerDeviceOffered, type HeldHere, type Offered, type ServerDeviceEntry, type ServerDeviceOffered, type Taken, type YourWorkspace, type YourWorkspaces, type WhereAt, type YoursNow } from './yourWorkspaces.js';
import type { Copied, CopiedHere, DeviceSource, Entry, HubOptions, JoinStatus } from './hub-types.js';
import type { HubProfile } from './hub-profile.js';
import type { KeptHost } from './host-start.js';
import type { YouKeeper } from './youStore.js';
import { signHex } from './signer.js';
import type { HubNodes } from './hub-nodes.js';

/** How long a copy of one of your workspaces waits for a computer of yours to answer, where a backup is there to fall back on (0445). */
const YOURS_REACH_MS = 15_000;
/**
 * The same where none of the computers that hold it has been seen in the last minute (0782): most likely off, so the
 * backup is not kept waiting for them; a moment still, for one that has only just come online.
 */
const YOURS_UNSEEN_MS = 5_000;
/**
 * How long a copy of one of your workspaces waits for one of its servers to answer (0789), where none of your computers
 * did: a server is on, so it answers within this or is not there to.
 */
const SERVERS_REACH_MS = 20_000;
/** How old a server device's ask for your workspaces may be when a computer of yours answers it (0467): its passkey waited for too. */
const SERVER_DEVICE_ASK_MS = 5 * 60_000;
/** A server device no computer of its person's is connected to now (0467). */
const SERVER_DEVICE_NONE_CONNECTED = 'None of your computers is connected. Open Kuraa on one, then try again.';

/** What your workspaces here are given of the hub. */
export interface HubYoursPort {
  readonly o: Pick<HubOptions, 'deviceKeyFor' | 'serverDeviceListed' | 'serversReachMs' | 'yoursReachMs'>;
  /** What kind of hub (hub-profile.ts): a server device's asks your computers for your workspaces (0467). */
  readonly profile: Pick<HubProfile, 'isServerDevice'>;
  /** Where the device's one key is taken from for a workspace (hub.ts, deviceKeyFrom: 1040); none, a key of its own. */
  deviceKeyFrom(workspace: string): Promise<string | undefined>;
  /** Whose hub this is, and their keys (person.ts). */
  readonly personFile: string;
  readonly keys: PersonKeys;
  /** Where a token for a site is added (1000 K9: the git site's label that keeps them), said where a site asks for one. */
  tokensAt?(): string | null;
  /** The workspaces' hosts open now, by id. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  /** The workspaces being joined or copied here, by their own ids: not offered again. */
  readonly joiningWorkspaces: ReadonlySet<string>;
  /** Said as the hub closes: a copy under way stops. */
  readonly signal: AbortSignal;
  /** The workspaces on its list, and which each is by its own ID (hub-nodes.ts). */
  entries(): Entry[];
  readonly nodes: Pick<HubNodes, 'held'>;
  /** Your settings' keeper (0205) and your workspaces' list (0376), where the hub keeps them. */
  you(): YouKeeper | null;
  yours(): YourWorkspaces | null;
  /** A workspace here could not be told of now (heldHere): your list looked at again a while on, as nothing else may ask (1088). */
  lookAgain?(): void;
  /** Syncing: the settings' servers to find computers through, else the hub's. */
  peerOptions(): PeerOptions;
  /** What this hub's device is called in a workspace it copies. */
  joinName(): string | undefined;
  /** A new copy's git folder kept beside its folder (0700), where the hub keeps them so. */
  apart(): ((dir: string) => Promise<void>) | undefined;
  /** Your other computers each workspace open here has met lately, by its id on the list (1025). */
  metIn(): Promise<ReadonlyMap<string, WhereAt[]>>;
  /** Once every workspace that was opening has opened (or could not). */
  opened(): Promise<void>;
  /** Workspaces may be added (not to a hub of one folder; not while it closes). */
  mayAdd(): void;
  /** A workspace on the list as its device here knows it: null where it is not open, or does not sync. */
  sourceOf(e: Entry): Promise<DeviceSource | null>;
  /** A workspace copied into a new folder here by `copy`, and opened. */
  copyHere(
    workspace: DeviceSource['workspace'],
    name: string,
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<Copied>,
  ): Promise<CopiedHere>;
  /**
   * A copy from a device of it, its node kept for the host; `reachMs`: how long to wait for one to answer. `servers`: from
   * the workspace's servers instead (0789).
   */
  copyFromDevices(
    dir: string, id: string, src: DeviceSource, also: { key: string; name: string }[], reachMs?: number, tell?: (p: JoinStatus) => void, servers?: ServersToCopyFrom, fromHere?: boolean,
  ): Promise<{ node: PeerNode | undefined; sealedWait: boolean }>;
  log(m: string): void;
}

/** A workspace of yours found at the meeting point (0806, step 3): copied from the server that told of it, or the others. */
export interface FoundYours {
  src: DeviceSource;
  also: { key: string; name: string }[];
}

export class HubYours {
  constructor(private readonly p: HubYoursPort) {}

  /**
   * The workspaces of yours the meeting point found after a recovery here (0806, step 3), by id: offered beside those
   * your settings list, as on any computer of yours, until your settings list them or one is copied; kept until the hub
   * closes.
   */
  private readonly found = new Map<string, FoundYours>();

  /** Those found at the meeting point, offered from now on (0806, step 3). */
  foundAt(list: readonly FoundYours[]): void {
    for (const w of list) this.found.set(w.src.workspace.id, w);
  }

  /** Those found at the meeting point that are not here, nor listed by your settings (`listed`) or deleted (0545), nor on their way. */
  private async foundOffered(listed: ReadonlySet<string>): Promise<Offered[]> {
    const deleted = (await this.p.yours()?.deletedIds()) ?? new Set<string>();
    const held = await this.heldWorkspaceIds();
    return [...this.found.entries()]
      .filter(([id]) => !held.has(id) && !listed.has(id) && !deleted.has(id) && !this.p.joiningWorkspaces.has(id))
      .map(([id, w]) => ({ id, name: w.src.name, on: [w.src.from.name, ...w.also.map((d) => d.name)] }));
  }

  /**
   * The workspaces this computer holds that sync, as your other computers are told of them (0376): each as its
   * device here knows it, and whether its policy has you in it (out only where it has a policy that does not).
   */
  async heldHere(): Promise<HeldHere[]> {
    const out: HeldHere[] = [];
    for (const e of [...this.p.entries()]) {
      try {
        const src = await this.p.sourceOf(e);
        const host = this.p.hosts.get(e.id)?.host;
        const node = host?.peers?.node;
        if (!src || !node) continue;
        // Leaving for a fork of it (1069), as it waits for the others to have heard: not said to be out of the one before,
        // which would mark that one out, where it stays listed as it was; said of the fork once gone on in (1088).
        if (host?.leavingForFork) continue;
        const { policy, me } = await node.policy();
        const signer = (await node.signingKeyNow()).publicKey.toString('hex');
        // Its servers, for a copy where none of your computers answers (0789).
        const servers = [...(await node.identity.devices()).in].filter(([, d]) => policy.isServer(d.person)).map(([key, d]) => {
          const tcp = node.tcpOf(key);
          return { key, name: d.name || 'its server', ...(tcp.length ? { tcp } : {}) };
        });
        out.push({
          workspace: src.workspace, name: e.name, key: src.from.key, device: src.from.name, signer, inside: !policy.founded || (!!me && !!policy.role(me)),
          ...(servers.length ? { servers } : {}), ...(policy.sealed ? { sealed: true } : {}),
        });
      } catch (err) {
        this.p.log(`[${e.id}] not listed for your other computers: ${(err as Error).message}`);
        this.p.lookAgain?.();
      }
    }
    return out;
  }

  /**
   * What your list says of a workspace open here, weighed against the copy (1029), nothing of it taken (1040, 3d: a
   * secret made anew comes sealed to your own key, 1041). This computer's own is the one to list (`ours`) where it is
   * the one listed or the last removal's; else what is listed stays (`listed`), so that a computer behind does not
   * write its old one over the new. `claimed` (1030): the one listed is your claim of it, and the copy here what you
   * left by claiming.
   */
  async take(w: YourWorkspace['workspace']): Promise<Taken> {
    let taken: Taken = 'ours';
    for (const h of this.p.hosts.values()) {
      const node = h.host.peers?.node;
      if ((await node?.identity.workspace())?.id !== w.id) continue;
      // TRANSITION(1069, until 0.41): claimed here since, or there (0753), before a fork had an ID of its own: another workspace by the same one, nothing of which is taken.
      if (!(await node!.identity.sameLog(w))) {
        const me = await node!.me();
        if (me && (await node!.identity.claimedElsewhere(w, me.id))) taken = 'claimed';
        continue;
      }
      if ((await node!.identity.workspace())?.secret !== w.secret && !(await node!.identity.secretCounts())) taken = 'listed';
    }
    return taken;
  }

  /** The workspaces you are in that a computer of yours holds and this one does not (0376); null where your settings are not kept here. */
  async offered(): Promise<Offered[] | null> {
    await this.p.opened();
    // One being copied or joined here already is not offered again: it is listed as opening.
    const all = (await this.p.yours()?.offered()) ?? null;
    const listed = all?.filter((w) => !this.p.joiningWorkspaces.has(w.id)) ?? null;
    // And those the meeting point found (0806, step 3), which your settings may not list yet, or ever (none reached).
    const found = this.found.size ? await this.foundOffered(new Set(all?.map((w) => w.id) ?? [])) : [];
    return listed || found.length ? [...(listed ?? []), ...found] : null;
  }

  /**
   * What is offered here (offered), with how far this computer has heard from your others (0461): whether your
   * settings are still being brought from one of them, and each of them by name, connected now or when last. So a
   * list that lacks a workspace can say why it may: not heard from where it is. Null where your settings are not kept
   * here and none are on their way.
   */
  async yoursNow(): Promise<YoursNow | null> {
    const arriving = !!this.p.you()?.arriving;
    const workspaces = this.p.profile.isServerDevice ? await this.serverDeviceOffers() : await this.offered();
    if (!workspaces) return arriving ? { workspaces: [], arriving, computers: [], ...(this.p.you()?.stalled ? { stalled: true } : {}) } : null;
    const status = await this.p.you()?.peers()?.status().catch(() => null);
    const computers = (status?.devices ?? [])
      .filter((d) => !d.thisComputer && !d.server)
      .map((d) => ({ name: d.name, online: d.online, lastSeen: d.lastSeen }));
    if (!this.p.profile.isServerDevice) {
      const where = await this.where();
      return { workspaces, arriving, computers, ...(where ? { where } : {}) };
    }
    // A server device (0467): the list comes only by asking your computers, as the device of yours it is (0702); once given,
    // kept (0649).
    return { workspaces, arriving, computers, ask: (await this.serverDeviceListed()) ? 'asked' : 'ask' };
  }

  /**
   * The servers a workspace open here syncs with, as it knows them now (1085): each once, by the key it signs with, by the
   * device of it met last (one taken out and joined again, or carried to another key, leaves the one before in the
   * records, by the name it had then). Never as your settings list them, whose names are as they were when written.
   */
  private async serversOf(id: string): Promise<WhereAt[]> {
    const node = this.p.hosts.get(id)?.host.peers?.node;
    if (!node) return [];
    const { policy } = await node.policy();
    const met = (key: string) => (node.links.get(key)?.accepted ? Infinity : node.lastSeen(key) ?? 0);
    const devices = [...(await node.identity.devices()).in].filter(([, d]) => policy.isServer(d.person) && d.name);
    const all = await Promise.all(devices.map(async ([key, d]) => ({ key: (await node.identity.signingKeyOf(key)) ?? key, name: d.name, met: met(key) })));
    return all.sort((a, b) => b.met - a.met).map(({ key, name }) => ({ key, name }));
  }

  /** Where else each workspace on this hub's list is (1025), by its id here, by name, each computer and server once (1085); none said of one that does not sync. */
  private async where(): Promise<Record<string, string[]> | null> {
    const held = (await this.p.nodes.held()).map((h) => [h.entry.id, h.workspace] as const);
    const where = await this.p.yours()?.where(held.map(([, id]) => id));
    if (!where) return null;
    // And as the workspace itself has met them: your settings may not have met a computer it syncs with.
    const met = await this.p.metIn();
    const said = await Promise.all(held.map(async ([here, id]) => {
      const listed = where.get(id);
      const seen = met.get(here) ?? [];
      const servers = await this.serversOf(here).catch(() => []);
      // By the name each says itself in your settings before the one the workspace has for it.
      return listed || seen.length || servers.length ? ([here, namedOnce(listed ?? [], seen, servers)] as const) : null;
    }));
    return Object.fromEntries(said.filter((x) => x !== null));
  }

  /** The workspaces this hub holds, by their own ids (shared or not). */
  async heldWorkspaceIds(): Promise<Set<string>> {
    return new Set((await this.p.nodes.held()).map((h) => h.workspace));
  }

  /**
   * On a server device (0467): your workspaces as your computers last answered it, or your browser opened them (0583); null: never
   * given. Read once from where it is kept (0649); undefined until then.
   */
  private listed: ServerDeviceOffered[] | null | undefined;

  /** On a server device: the list last given it (0649: kept across its restarts), read where it is kept the first time; null: never given. */
  private async serverDeviceListed(): Promise<ServerDeviceOffered[] | null> {
    if (this.listed !== undefined) return this.listed;
    const file = this.p.o.serverDeviceListed;
    let kept: ServerDeviceOffered[] | null = null;
    if (file) {
      try {
        kept = readServerDeviceOffered((JSON.parse(await readFile(file, 'utf8')) as { workspaces?: unknown }).workspaces);
        if (!kept) this.p.log('your workspaces as last listed here could not be read: asked again');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') this.p.log(`your workspaces as last listed here could not be read: ${(e as Error).message}`);
      }
    }
    // Given meanwhile (asked as it was read): that one stands.
    if (this.listed === undefined) this.listed = kept;
    return this.listed;
  }

  /** On a server device: the list as now given it (0467, 0583), by name; kept (0649), so it is had after the server device starts again. */
  async serverDeviceListedNow(list: ServerDeviceOffered[]): Promise<void> {
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    this.listed = sorted;
    const file = this.p.o.serverDeviceListed;
    if (!file) return;
    try {
      await mkdir(dirname(file), { recursive: true });
      await writeAtomic(file, JSON.stringify({ workspaces: sorted }));
    } catch (e) {
      // Still listed until the server device stops; asked again after.
      this.p.log(`your workspaces as listed here could not be kept: ${(e as Error).message}`);
    }
  }

  /** On a server device (0467): those your computers answered with that it does not hold now, nor is copying; none before it asks. */
  private async serverDeviceOffers(): Promise<Offered[]> {
    await this.p.opened();
    const held = await this.heldWorkspaceIds();
    return ((await this.serverDeviceListed()) ?? []).filter((w) => !held.has(w.id) && !this.p.joiningWorkspaces.has(w.id));
  }

  /**
   * On a server device (0467): your computers connected to it through your settings asked for your workspaces, each that answers
   * adding those it knows of; confirmed in your browser first, with your passkey (what is asked, said in `what`).
   */
  async serverDeviceAskYours(): Promise<YoursNow | null> {
    if (!this.p.profile.isServerDevice) throw new HttpError(404, 'Only a browser signed in to a server asks your other devices for your workspaces: here they are listed already');
    await this.p.opened();
    const answers = await this.askYourComputers('list', null);
    const all = new Map<string, ServerDeviceOffered>();
    for (const a of answers) {
      for (const w of readServerDeviceOffered(a) ?? []) {
        const had = all.get(w.id);
        all.set(w.id, had ? { ...had, on: [...new Set([...had.on, ...w.on])] } : w);
      }
    }
    await this.serverDeviceListedNow([...all.values()]);
    return this.yoursNow();
  }

  /**
   * Ask your computers connected to this server device through your settings (0467), signed by this server device's own key, a device of
   * yours (0702: a key a server holds for you is answered by none): what each that answered said. None answering: why,
   * as an HttpError.
   */
  private async askYourComputers(op: YoursAsk['op'], workspace: string | null): Promise<unknown[]> {
    const peers = this.p.you()?.peers();
    if (!peers) throw new HttpError(409, 'Your settings have not reached this server yet. Open Kuraa on another device, then try again.');
    const links = [...peers.node.links.values()].filter((l) => l.accepted);
    if (!links.length) throw new HttpError(409, SERVER_DEVICE_NONE_CONNECTED);
    const held = [...(await this.heldWorkspaceIds())];
    const at = Date.now();
    const nonce = yoursNonce();
    const message = yoursAskMessage(peers.node.myKey, { op, workspace, at, nonce });
    const key = await peers.node.signingKeyNow();
    const signed = { key: key.publicKey.toString('hex'), signature: signHex('device', key, message) };
    const ask: YoursAsk = { op, workspace, held, at, nonce, ...signed };
    const settled = await Promise.allSettled(links.map((l) => peers.yours.ask(l, ask)));
    const answered = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
    if (answered.length) return answered;
    const why = [...new Set(settled.map((s) => (s.status === 'rejected' ? (s.reason as Error).message : '')).filter((w) => w && w !== NOT_A_COMPUTER))];
    throw new HttpError(409, why.length ? `None of your other devices could answer: ${why.join('; ')}` : SERVER_DEVICE_NONE_CONNECTED);
  }

  /**
   * On a server device (0467): one of the workspaces your computers answered with, copied here from those that hold it, as any
   * device of yours copies one (0376); what it is copied by asked of them, confirmed in your browser first.
   */
  private async serverDeviceOpenYours(workspace: string): Promise<CopiedHere> {
    this.p.mayAdd();
    await this.p.opened();
    const offer = (await this.serverDeviceOffers()).find((w) => w.id === workspace);
    if (!offer) throw new HttpError(404, 'That workspace was not offered, or is here already. Ask again.');
    // Your computers asked for it, as you confirm.
    const answers = await this.askYourComputers('entry', workspace);
    const entry = answers.map((a) => readServerDeviceEntry(a, workspace)).find((e): e is ServerDeviceEntry => !!e);
    if (!entry) throw new HttpError(409, 'No device said how to copy that workspace. Ask again.');
    return this.p.copyHere(entry.src.workspace, entry.src.name, async (dir, id, tell) => ({ node: (await this.p.copyFromDevices(dir, id, entry.src, entry.also, undefined, tell)).node }));
  }

  /** Asks of server devices answered here lately (0467), by nonce, with when: each answered once. */
  private readonly serverDeviceAsks = new Map<string, number>();
  /** When this hub started: an ask dated before may have been answered before it started again (0473, L7). */
  private readonly askedAfter = Date.now();

  /**
   * A server device of yours asking this computer for your workspaces (0467). Answered only where the asking device is yours, the
   * ask is signed for that device, lately, by a key your identity vouched for (a server device that is your device, 0702), and
   * not answered before. A key a server keeps for a server device of yours is yours here like any other (0709). Its answer: the
   * names (list), or one workspace's entry; why not, thrown.
   */
  async answerServerDevice(asker: string, ask: YoursAsk): Promise<unknown> {
    const identity = this.p.you()?.peers()?.node.identity;
    const p = this.p.peerOptions().person;
    const me = p === null ? null : (p ?? (await this.p.keys.readPerson()));
    const yours = this.p.yours();
    if (!identity || !me || !yours) throw new Error('this computer does not keep your list of workspaces');
    if ((await identity.personOf(asker))?.key !== me.id) throw new Error('the asking device is not one of yours');
    if ((await identity.personOf(ask.key))?.key !== me.id) throw new Error('it was not confirmed with a key of yours');
    const now = Date.now();
    if (Math.abs(now - ask.at) > SERVER_DEVICE_ASK_MS) throw new Error('it was asked too long ago: ask again');
    if (!hcrypto.verify(yoursAskMessage(asker, ask), Buffer.from(ask.signature, 'hex'), Buffer.from(ask.key, 'hex'))) throw new Error('its signature is not that key’s');
    for (const [n, at] of this.serverDeviceAsks) if (at < now - 2 * SERVER_DEVICE_ASK_MS) this.serverDeviceAsks.delete(n);
    if (this.serverDeviceAsks.has(ask.nonce)) throw new Error('it was answered already');
    // Those answered are kept in memory alone: one dated before this start may be one answered then, replayed.
    if (ask.at < this.askedAfter) throw new Error('it was asked before this computer started again: ask again');
    this.serverDeviceAsks.set(ask.nonce, now);
    this.p.log(`your workspaces: ${ask.op === 'list' ? 'listed' : 'an entry given'} to a browser of yours on a server`);
    return ask.op === 'list' ? yours.forServerDevice(ask.held) : yours.entryForServerDevice(ask.workspace!, ask.held);
  }

  /**
   * One the meeting point found copied here (0806, step 3), from the servers that told of it (0789): sealed to them too,
   * its history then coming as your backup key opens it (or a member's device seals its key for this one).
   */
  private copyFound(w: FoundYours): Promise<CopiedHere> {
    return this.p.copyHere(w.src.workspace, w.src.name, async (dir, id, tell) => {
      const copied = await this.p.copyFromDevices(dir, id, w.src, [], this.p.o.serversReachMs ?? SERVERS_REACH_MS, tell, { sealedToo: true, list: [w.src.from, ...w.also] });
      this.found.delete(w.src.workspace.id);
      return { node: copied.node, ...(copied.sealedWait ? { waiting: true } : {}) };
    });
  }

  /**
   * One of them copied here (0376), from the computers of yours that hold it, the latest to say so first; where none of
   * them answers within a while (or none holds it), from its servers, as its records name them (0789); where none of
   * those answers either, or it is sealed to them and a backup is there, from its personal backup (0445). Where it came
   * from: a backup's address, or null (a computer of yours, a server); `waiting` where its history is still to come, as
   * it is copied sealed from a server (0757).
   */
  async openYours(workspace: string): Promise<CopiedHere> {
    if (this.p.profile.isServerDevice) return this.serverDeviceOpenYours(workspace);
    this.p.mayAdd();
    await this.p.opened();
    const found = await this.p.yours()?.source(workspace);
    const met = found || (await this.p.yours()?.deletedIds())?.has(workspace) ? null : this.found.get(workspace);
    if (met) return this.copyFound(met);
    if (!found) throw new HttpError(404, 'That workspace is not on another computer or backup of yours, or is here already');
    const { entry, devices, backups } = found;
    return this.p.copyHere(entry.workspace, entry.name, async (dir, id, tell) => {
      const missed: string[] = [];
      const instead = async (e: unknown, next: string) => {
        if (this.p.signal.aborted) throw e;
        missed.push((e as Error).message);
        this.p.log(`[${id}] ${(e as Error).message}: copied from ${next} instead`);
        await rm(dir, { recursive: true, force: true, maxRetries: 5 });
      };
      if (devices) {
        try {
          // With its servers, and maybe a backup, to fall back on (0789), your computers are waited for a while only where
          // there is a backup or a server, or none of them has been seen lately (0782); else the copy's whole wait, as one
          // is on. (A computer seen lately but closed since kept a phone waiting with only the server on: the trial of 0868.)
          const short = backups.length || !devices.connected || !!entry.servers?.length;
          return { node: (await this.p.copyFromDevices(dir, id, devices.src, devices.also, short ? (this.p.o.yoursReachMs ?? (devices.connected ? YOURS_REACH_MS : YOURS_UNSEEN_MS)) : undefined, tell)).node };
        } catch (e) {
          if (!(e instanceof Unreached)) throw e;
          await instead(e, 'its servers');
        }
      }
      // From its servers (0789), as its entry names them (else as its records do); one sealed to them only where there
      // is no backup: its history then comes once a member's device seals its key for this one, where a backup's comes
      // at once.
      if (!(entry.sealed && backups.length)) {
        try {
          const src = devices?.src ?? { workspace: entry.workspace, from: { key: '', name: '' }, name: entry.name };
          const list = (Array.isArray(entry.servers) ? entry.servers : []).filter((s) => typeof s?.key === 'string' && typeof s.name === 'string')
            .map((s) => ({ key: s.key, name: s.name, ...(Array.isArray(s.tcp) ? { tcp: s.tcp.filter((a): a is string => typeof a === 'string') } : {}) }));
          const copied = await this.p.copyFromDevices(dir, id, src, [], this.p.o.serversReachMs ?? SERVERS_REACH_MS, tell, { sealedToo: !backups.length, ...(list.length ? { list } : {}) });
          return { node: copied.node, ...(copied.sealedWait ? { waiting: true } : {}) };
        } catch (e) {
          if (!backups.length) throw missed.length ? new Error(`${missed.join('. ')}. ${(e as Error).message}`) : e;
          await instead(e, 'its backup');
        }
      }
      const deviceKey = this.p.o.deviceKeyFor ? await this.p.o.deviceKeyFor(entry.workspace.id) : undefined;
      const deviceKeyFrom = deviceKey ? undefined : await this.p.deviceKeyFrom(entry.workspace.id);
      const store = this.p.you() ?? null;
      tell({ step: 'copying', slowNetwork: false, ...(backups[0] ? { from: shownBackup(backups[0].url) } : {}) });
      const copied = await copyFromBackup({
        signal: this.p.signal, dir, workspace: entry.workspace, backups, env: NON_INTERACTIVE, log: (m) => this.p.log(`[${id}] ${m}`),
        login: (url) => backupSignIn(this.p.personFile, store, url), tokensAt: () => this.p.tokensAt?.() ?? null, ...(this.p.joinName() ? { name: this.p.joinName() } : {}), ...(deviceKey ? { deviceKey } : {}),
        ...(deviceKeyFrom ? { deviceKeyFrom, personFile: this.p.personFile } : {}),
        apart: this.p.apart(),
      });
      return { backup: shownBackup(copied.from) };
    });
  }
}
