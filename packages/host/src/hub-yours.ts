// Your workspaces as a hub holds and offers them (hub.ts): those it holds, as your other computers are told of them
// (0376), those a computer of yours holds and this one does not, with how far it has heard from them (0461), and one of
// them copied here from your computers or its personal backup (0445). On a seat (0467), your computers asked for them as
// you confirm in your browser, and on your computers, such an ask answered only where it is truly yours. A seat keeps
// the list it was last given across its restarts (0649), so its page offers them by name at once.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import hcrypto from 'hypercore-crypto';
import { HttpError } from './errors.js';
import { writeAtomic } from './files.js';
import { NON_INTERACTIVE } from './git.js';
import { repositoryAt } from './repositoryAt.js';
import { copyFromBackup, Unreached } from './peers/join.js';
import { NOT_A_COMPUTER, yoursAskMessage, yoursNonce, type YoursAsk } from './peers/yoursAsk.js';
import { backupSignIn } from './shared-credentials.js';
import { readSeatEntry, readSeatOffered, shownBackup, type HeldHere, type Offered, type SeatEntry, type SeatOffered, type YourWorkspaces, type YoursNow } from './yourWorkspaces.js';
import type { DeviceSource, Entry, HubOptions, HubWorkspace, JoinStatus } from './hub.js';
import type { KeptHost } from './index.js';
import type { PeerNode } from './peers/node.js';
import type { PeerOptions } from './peers/peers.js';
import type { PersonAt } from './peers/person.js';
import type { YouKeeper } from './youStore.js';

/** How long a copy of one of your workspaces waits for a computer of yours to answer, where a backup is there to fall back on (0445). */
const YOURS_REACH_MS = 15_000;
/** How old a seat's ask for your workspaces may be when a computer of yours answers it (0467): its passkey waited for too. */
const SEAT_ASK_MS = 5 * 60_000;
/** A seat with no present key of its person's (0174): it cannot ask your computers in your name (0467). */
const SEAT_NO_PRESENT_KEY = 'This browser has no key of yours to confirm with, so your other devices cannot be asked from here. Sign in here again from the Kuraa app.';
/** A seat no computer of its person's is connected to now (0467). */
const SEAT_NONE_CONNECTED = 'None of your computers is connected now. Open Kuraa on one, then ask again.';

/** What your workspaces here are given of the hub. */
export interface HubYoursPort {
  readonly o: HubOptions;
  /** Whose hub this is, and their keys (person.ts). */
  readonly personFile: string;
  readonly keys: PersonAt;
  /** The workspaces' hosts open now, by id. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  /** The workspaces being joined or copied here, by their own ids: not offered again. */
  readonly joiningWorkspaces: ReadonlySet<string>;
  /** Said as the hub closes: a copy under way stops. */
  readonly signal: AbortSignal;
  /** The workspaces on its list. */
  entries(): Entry[];
  /** Your settings' keeper (0205) and your workspaces' list (0376), where the hub keeps them. */
  you(): YouKeeper | null;
  yours(): YourWorkspaces | null;
  /** Syncing: the settings' servers to find computers through, else the hub's. */
  peerOptions(): PeerOptions;
  /** What this hub's device is called in a workspace it copies. */
  joinName(): string | undefined;
  /** A new copy's git folder kept beside its folder (0700), where the hub keeps them so. */
  apart(): ((dir: string) => Promise<void>) | undefined;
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
    copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<{ node?: PeerNode | undefined; backup?: string }>,
  ): Promise<{ added: HubWorkspace; backup: string | null }>;
  /** A copy from a device of it, its node kept for the host; `reachMs`: how long to wait for one to answer. */
  copyFromDevices(dir: string, id: string, src: DeviceSource, also: { key: string; name: string }[], reachMs?: number, tell?: (p: JoinStatus) => void): Promise<PeerNode | undefined>;
  log(m: string): void;
}

export class HubYours {
  constructor(private readonly p: HubYoursPort) {}

  /**
   * The workspaces this computer holds that sync, as your other computers are told of them (0376): each as its
   * device here knows it, and whether its policy has you in it (out only where it has a policy that does not).
   */
  async heldHere(): Promise<HeldHere[]> {
    const out: HeldHere[] = [];
    for (const e of [...this.p.entries()]) {
      try {
        const src = await this.p.sourceOf(e);
        const node = this.p.hosts.get(e.id)?.host.peers?.node;
        if (!src || !node) continue;
        const { policy, me } = await node.policy();
        const signer = (await node.signingKeyNow()).publicKey.toString('hex');
        out.push({ workspace: src.workspace, name: e.name, key: src.from.key, device: src.from.name, signer, inside: !policy.founded || (!!me && !!policy.role(me)) });
      } catch (err) {
        this.p.log(`[${e.id}] not listed for your other computers: ${(err as Error).message}`);
      }
    }
    return out;
  }

  /** The workspaces you are in that a computer of yours holds and this one does not (0376); null where your settings are not kept here. */
  async offered(): Promise<Offered[] | null> {
    await this.p.opened();
    // One being copied or joined here already is not offered again: it is listed as opening.
    return (await this.p.yours()?.offered())?.filter((w) => !this.p.joiningWorkspaces.has(w.id)) ?? null;
  }

  /**
   * What is offered here (offered), with how far this computer has heard from your others (0461): whether your
   * settings are still being brought from one of them, and each of them by name, connected now or when last. So a
   * list that lacks a workspace can say why it may: not heard from where it is. Null where your settings are not kept
   * here and none are on their way.
   */
  async yoursNow(): Promise<YoursNow | null> {
    const arriving = !!this.p.you()?.arriving;
    const workspaces = this.p.o.you?.seat ? await this.seatOffers() : await this.offered();
    if (!workspaces) return arriving ? { workspaces: [], arriving, computers: [] } : null;
    const status = await this.p.you()?.peers()?.status().catch(() => null);
    const computers = (status?.devices ?? [])
      .filter((d) => !d.thisComputer && !d.server)
      .map((d) => ({ name: d.name, online: d.online, lastSeen: d.lastSeen }));
    if (!this.p.o.you?.seat) return { workspaces, arriving, computers };
    // A seat (0467): the list comes only by asking your computers, or opening it in your browser (0583), as you confirm
    // with your passkey; once given, kept (0649).
    return { workspaces, arriving, computers, ask: !this.p.o.peers?.present ? 'no-key' : (await this.seatListed()) ? 'asked' : 'ask' };
  }

  /** The workspaces this hub holds, by their own ids (shared or not). */
  async heldWorkspaceIds(): Promise<Set<string>> {
    const ids = await Promise.all(this.p.entries().map((e) => (existsSync(e.dir) ? repositoryAt(e.dir).setting('kuraa.workspace').catch(() => null) : null)));
    return new Set(ids.filter((id): id is string => !!id));
  }

  /**
   * On a seat (0467): your workspaces as your computers last answered it, or your browser opened them (0583); null: never
   * given. Read once from where it is kept (0649); undefined until then.
   */
  private listed: SeatOffered[] | null | undefined;

  /** On a seat: the list last given it (0649: kept across its restarts), read where it is kept the first time; null: never given. */
  private async seatListed(): Promise<SeatOffered[] | null> {
    if (this.listed !== undefined) return this.listed;
    const file = this.p.o.seatListed;
    let kept: SeatOffered[] | null = null;
    if (file) {
      try {
        kept = readSeatOffered((JSON.parse(await readFile(file, 'utf8')) as { workspaces?: unknown }).workspaces);
        if (!kept) this.p.log('your workspaces as last listed here could not be read: asked again');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') this.p.log(`your workspaces as last listed here could not be read: ${(e as Error).message}`);
      }
    }
    // Given meanwhile (asked as it was read): that one stands.
    if (this.listed === undefined) this.listed = kept;
    return this.listed;
  }

  /** On a seat: the list as now given it (0467, 0583), by name; kept (0649), so it is had after the seat starts again. */
  async seatListedNow(list: SeatOffered[]): Promise<void> {
    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    this.listed = sorted;
    const file = this.p.o.seatListed;
    if (!file) return;
    try {
      await mkdir(dirname(file), { recursive: true });
      await writeAtomic(file, JSON.stringify({ workspaces: sorted }));
    } catch (e) {
      // Still listed until the seat stops; asked again after.
      this.p.log(`your workspaces as listed here could not be kept: ${(e as Error).message}`);
    }
  }

  /** On a seat (0467): those your computers answered with that it does not hold now, nor is copying; none before it asks. */
  private async seatOffers(): Promise<Offered[]> {
    await this.p.opened();
    const held = await this.heldWorkspaceIds();
    return ((await this.seatListed()) ?? []).filter((w) => !held.has(w.id) && !this.p.joiningWorkspaces.has(w.id));
  }

  /**
   * On a seat (0467): your computers connected to it through your settings asked for your workspaces, each that answers
   * adding those it knows of; confirmed in your browser first, with your passkey (what is asked, said in `what`).
   */
  async seatAskYours(): Promise<YoursNow | null> {
    if (!this.p.o.you?.seat) throw new HttpError(404, 'Only a browser signed in to a server asks your other devices for your workspaces: here they are listed already');
    await this.p.opened();
    const answers = await this.askYourComputers('list', null, 'Ask your other devices which workspaces they have');
    const all = new Map<string, SeatOffered>();
    for (const a of answers) {
      for (const w of readSeatOffered(a) ?? []) {
        const had = all.get(w.id);
        all.set(w.id, had ? { ...had, on: [...new Set([...had.on, ...w.on])] } : w);
      }
    }
    await this.seatListedNow([...all.values()]);
    return this.yoursNow();
  }

  /**
   * Ask your computers connected to this seat through your settings (0467), signed by your present key in your browser
   * once you confirm there: what each that answered said. None answering: why, as an HttpError.
   */
  private async askYourComputers(op: YoursAsk['op'], workspace: string | null, what: string): Promise<unknown[]> {
    const signer = this.p.o.peers?.present?.signer;
    if (!signer) throw new HttpError(409, SEAT_NO_PRESENT_KEY);
    const peers = this.p.you()?.peers();
    if (!peers) throw new HttpError(409, 'Your settings have not reached this server yet, so your other devices cannot be asked. Open Kuraa on one of them, then try again.');
    const links = [...peers.node.links.values()].filter((l) => l.accepted);
    if (!links.length) throw new HttpError(409, SEAT_NONE_CONNECTED);
    const held = [...(await this.heldWorkspaceIds())];
    const at = Date.now();
    const nonce = yoursNonce();
    const message = yoursAskMessage(peers.node.myKey, { op, workspace, at, nonce });
    let signed: { key: string; signature: string };
    try {
      signed = await signer.sign(() => message, what);
    } catch (e) {
      throw new HttpError(409, (e as Error).message);
    }
    const ask: YoursAsk = { op, workspace, held, at, nonce, ...signed };
    const settled = await Promise.allSettled(links.map((l) => peers.yours.ask(l, ask)));
    const answered = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
    if (answered.length) return answered;
    const why = [...new Set(settled.map((s) => (s.status === 'rejected' ? (s.reason as Error).message : '')).filter((w) => w && w !== NOT_A_COMPUTER))];
    throw new HttpError(409, why.length ? `None of your other devices could answer: ${why.join('; ')}` : SEAT_NONE_CONNECTED);
  }

  /**
   * On a seat (0467): one of the workspaces your computers answered with, copied here from those that hold it, as any
   * device of yours copies one (0376); what it is copied by asked of them, confirmed in your browser first.
   */
  private async seatOpenYours(workspace: string, given?: unknown): Promise<{ added: HubWorkspace; backup: string | null }> {
    this.p.mayAdd();
    await this.p.opened();
    const offer = (await this.seatOffers()).find((w) => w.id === workspace);
    if (!offer) throw new HttpError(404, 'That workspace is not among those your other devices answered with, or is here already: ask them again');
    // Opened in your browser (0583), its entry given with the ask: else your computers asked for it, as you confirm.
    const opened = given === undefined ? null : readSeatEntry(given, workspace);
    if (given !== undefined && !opened) throw new HttpError(400, 'That is not what the workspace is copied by');
    const answers = opened ? [] : await this.askYourComputers('entry', workspace, `Copy “${offer.name}” here from your other devices`);
    const entry = opened ?? answers.map((a) => readSeatEntry(a, workspace)).find((e): e is SeatEntry => !!e);
    if (!entry) throw new HttpError(409, 'None of your other devices said how to copy that workspace: ask them again');
    return this.p.copyHere(entry.src.workspace, entry.src.name, async (dir, id, tell) => ({ node: await this.p.copyFromDevices(dir, id, entry.src, entry.also, undefined, tell) }));
  }

  /** Asks of seats answered here lately (0467), by nonce, with when: each answered once. */
  private readonly seatAsks = new Map<string, number>();
  /** When this hub started: an ask dated before may have been answered before it started again (0473, L7). */
  private readonly askedAfter = Date.now();

  /**
   * A seat of yours asking this computer for your workspaces (0467). Answered only where the asking device is yours, the
   * ask is signed for that device, lately, by a key your identity vouched for and no server holds (a present key, which
   * only your browser has: 0174), and not answered before: so a server cannot ask in your name. Its answer: the names
   * (list), or one workspace's entry; why not, thrown.
   */
  async answerSeat(asker: string, ask: YoursAsk): Promise<unknown> {
    const identity = this.p.you()?.peers()?.node.identity;
    const p = this.p.peerOptions().person;
    const me = p === null ? null : (p ?? (await this.p.keys.readPerson()));
    const yours = this.p.yours();
    if (!identity || !me || !yours) throw new Error('this computer does not keep your list of workspaces');
    if ((await identity.personOf(asker))?.key !== me.id) throw new Error('the asking device is not one of yours');
    if ((await identity.personOf(ask.key))?.key !== me.id || (await identity.isHeld(ask.key))) throw new Error('it was not confirmed with a key only you hold');
    const now = Date.now();
    if (Math.abs(now - ask.at) > SEAT_ASK_MS) throw new Error('it was asked too long ago: ask again');
    if (!hcrypto.verify(yoursAskMessage(asker, ask), Buffer.from(ask.signature, 'hex'), Buffer.from(ask.key, 'hex'))) throw new Error('its signature is not that key’s');
    for (const [n, at] of this.seatAsks) if (at < now - 2 * SEAT_ASK_MS) this.seatAsks.delete(n);
    if (this.seatAsks.has(ask.nonce)) throw new Error('it was answered already');
    // Those answered are kept in memory alone: one dated before this start may be one answered then, replayed.
    if (ask.at < this.askedAfter) throw new Error('it was asked before this computer started again: ask again');
    this.seatAsks.set(ask.nonce, now);
    this.p.log(`your workspaces: ${ask.op === 'list' ? 'listed' : 'an entry given'} to a browser of yours on a server`);
    return ask.op === 'list' ? yours.forSeat(ask.held) : yours.entryForSeat(ask.workspace!, ask.held);
  }

  /**
   * One of them copied here (0376), from the computers of yours that hold it, the latest to say so first; where none of
   * them answers within a while (or none holds it), from its personal backup (0445). Where it came from: a backup's
   * address, or null (a computer of yours).
   */
  async openYours(workspace: string, given?: unknown): Promise<{ added: HubWorkspace; backup: string | null }> {
    if (this.p.o.you?.seat) return this.seatOpenYours(workspace, given);
    this.p.mayAdd();
    await this.p.opened();
    const found = await this.p.yours()?.source(workspace);
    if (!found) throw new HttpError(404, 'That workspace is not on another computer of yours or in a backup of yours, or is here already');
    const { entry, devices, backups } = found;
    return this.p.copyHere(entry.workspace, entry.name, async (dir, id, tell) => {
      if (devices) {
        try {
          // With a backup to fall back on, your computers are waited for a while only.
          return { node: await this.p.copyFromDevices(dir, id, devices.src, devices.also, backups.length ? (this.p.o.yoursReachMs ?? YOURS_REACH_MS) : undefined, tell) };
        } catch (e) {
          if (!(e instanceof Unreached) || !backups.length) throw e;
          this.p.log(`[${id}] ${e.message}: copied from its backup instead`);
          await rm(dir, { recursive: true, force: true, maxRetries: 5 });
        }
      }
      const deviceKey = this.p.o.deviceKeyFor ? await this.p.o.deviceKeyFor(entry.workspace.id) : undefined;
      const store = this.p.you() ?? null;
      tell({ step: 'copying', slowNetwork: false, ...(backups[0] ? { from: shownBackup(backups[0].url) } : {}) });
      const copied = await copyFromBackup({
        signal: this.p.signal, dir, workspace: entry.workspace, backups, env: NON_INTERACTIVE, log: (m) => this.p.log(`[${id}] ${m}`),
        login: (url) => backupSignIn(this.p.personFile, store, url), ...(this.p.joinName() ? { name: this.p.joinName() } : {}), ...(deviceKey ? { deviceKey } : {}),
        apart: this.p.apart(),
      });
      return { backup: shownBackup(copied.from) };
    });
  }
}
