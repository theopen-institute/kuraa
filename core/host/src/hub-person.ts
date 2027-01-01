// The hub's person across their workspaces (hub.ts; 0613 2G): who acts for them in every workspace here and their
// settings' store (PersonScope, given each workspace's host, and PersonHere, for their identity's routes on the hub with
// none open), their identity named as their settings name them (0292), what their workspaces know of their keys and
// computers (0433, 0454, 0464), and their keys let go of, counted, and signed in with again (0402, step 3).
import { dirname, join } from 'node:path';
import { HttpError } from './base/errors.js';
import { WORDS_SHOWN_HERE } from './pairing-routes.js';
import { recoveringHere } from './person-acts.js';
import { recoverIdentity } from './recovery.js';
import { credentialsIn, forgetCredentials } from './credentials.js';
import { askMeetingAt, askMeetingPoint, type BackupKeys, decodeLink, eventHash, isPairCode, type KeyEvent, type KeyNaming, type KeysKnown, keepBackupHalf, keysOut, keysTogether, LINE_RETIRED, meetKeyAt, type MemberRecord, type MetAt, nameXwing, type OpaqueRunner, type PeerOptions, type Person, type PersonKeys, readRecoveryLine, recoveryKeyOf, type Revoked, revokedFile, revokedKeys, together, type XwingStatement, xwingWordHolds } from './peers/index.js';
import type { FoundYours } from './hub-yours.js';
import { recoveryChoice, type RecoveryChoice } from './recoveryChoice.js';
import type { Host } from './host.js';
import type { HubOptions, Left } from './hub-types.js';
import type { KeptHost } from './host-start.js';
import type { PersonHere, PersonScope } from './person-scope.js';
import { Pairings } from './pairings.js';
import type { SettingsKeys } from './settingsKeys.js';
import { metIn, type ComputersKnown, type WhereAt } from './yourWorkspaces.js';
import type { YourServers } from './yourServers.js';
import type { YouKeeper } from './youStore.js';
import { carryOver, earlierPlaces, readSucceeds, writeSucceeds, type SucceedsInfo } from './succession.js';
import type { RecoveryChoiceFrom } from './recoveryChoice.js';

/**
 * What a recovery reads of the workspaces, with the log kept for someone signing in again heard too (0761): their
 * recovery key carries no log, and their workspaces here are not open until they are back.
 */
function heardWith(scope: RecoveryChoiceFrom['scope'], events: readonly KeyEvent[]): RecoveryChoiceFrom['scope'] {
  return {
    // Theirs alone: a key of another identity is refused before (`as`), and resolve keeps to the identity asked for.
    identityLog: async (id) => [...events, ...(await scope.identityLog(id))],
    knownKeys: (id) => scope.knownKeys(id),
    keysSeen: (id) => scope.keysSeen(id),
    vouchesOf: (id) => scope.vouchesOf(id),
  };
}

/** What the hub's person is given of the hub. */
export interface HubPersonPort {
  readonly o: Pick<HubOptions, 'people'>;
  /** Whose hub this is (HubOptions.personFile), and their keys (person.ts). */
  readonly personFile: string;
  readonly keys: PersonKeys;
  /** The workspaces' hosts open now, by id. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  /** Where your recovery key is, as just read: said in the device's list while it is on this device only. */
  recoverySeen(state: 'here' | 'saved' | 'missing' | null): void;
  /** Your settings' keeper (0205), your settings key (0454) and your servers (0442), where the hub keeps them. */
  you(): YouKeeper | null;
  settingsKeys(): SettingsKeys | null;
  servers(): YourServers | null;
  /** Syncing: the settings' servers to find computers through, else the hub's. */
  peerOptions(): PeerOptions;
  /** Where pairing words' OPAQUE steps run (0171), where not here. */
  opaque(): OpaqueRunner | undefined;
  /** This device's name (0332). */
  deviceName(): Promise<{ name: string; chosen: boolean }>;
  /** Where new workspaces go, following the person's name where it does (0402). */
  rootFollowsPerson(): void;
  /** The server keeping your identity kept among your servers, and handed your workspaces (0697), in the background. */
  accountServer(): void;
  /** The server keeping your identity, by name, where it gives you a workspace to keep (0698). */
  keptBy(workspace: string): Promise<string | null>;
  /** A copy here gone on in a fork (1069: PersonScope.movedTo). */
  movedTo(from: string, to: string, device: string): Promise<void>;
  /** Your workspaces the meeting point found (0806, step 3), offered as on any computer of yours. */
  foundYours(list: readonly FoundYours[]): void;
  log(m: string): void;
}

/** What the meeting point found for a recovery key (0806, step 3), as the welcome shows it before you recover. */
export interface FoundShown extends RecoveryChoice {
  /** Your servers that answered, by name. */
  servers: string[];
  /** The devices of people you work with that answered at a workspace's meeting place (0828), by name. */
  members: string[];
  /** Your workspaces they hold, by id and name. */
  workspaces: { id: string; name: string }[];
  /** Your settings' store is found too (taken from where a server device of yours took it). */
  settings: boolean;
}

/** How long what the meeting point found is kept for the recovery to follow (0806, step 3). */
const FOUND_MS = 30 * 60_000;
/** How long your backup key's halves are held after a recovery on a device that had nothing, opening what arrives. */
const HELD_MS = 30 * 60_000;
/** How often, meanwhile, your sealed spaces are opened again with them, as your workspaces arrive. */
const REOPEN_MS = 30_000;
const NOT_FOUND = 'None of your servers knew this recovery key. Enter a server’s address, or a link to one of your workspaces.';

export class HubPerson {
  constructor(private readonly p: HubPersonPort) {}

  /** Your identity being named as your settings say (nameIdentity): one after another. */
  naming: Promise<void> = Promise.resolve();

  /** Your identity changed (made, imported, a key revoked): every workspace that syncs says so to its other devices now. */
  async personChanged(): Promise<void> {
    const you = this.p.you();
    await Promise.all([...this.p.hosts.values(), ...(you?.host ? [you.host] : [])].map((h) => h.host.peers?.node.signingKey().catch(() => undefined)));
    await this.p.you()?.personChanged().catch((e: Error) => this.p.log(`your settings: ${e.message}`));
    // Your backup key's X-Wing half named since (0806): your settings key sealed to it.
    void this.p.settingsKeys()?.sync();
    // Made in a lost identity's place (0752): what is yours carried over now that the identity is here, where the store is open.
    void this.carryOver();
    // A person added to a device (0402): their new workspaces go in a folder by their name, now that it is known.
    this.p.rootFollowsPerson();
    // Whose this hub is, named or made (0479, step 5): the app's windows and menus say the name.
    this.p.o.people?.named?.();
  }

  /** Carrying over from a lost identity (carryOver), one run at a time. */
  private carrying: Promise<void> | null = null;

  /**
   * What is yours carried over from the lost identity whose place this one took on this device (0752: succession.ts),
   * once: as your settings' store opens or changes here, once your identity is made. Nothing where it took none's place.
   */
  carryOver(): Promise<void> {
    return (this.carrying ??= (async () => {
      try {
        const dir = dirname(this.p.personFile);
        const s = await readSucceeds(dir);
        if (!s || s.carried) return;
        const you = this.p.you();
        if (!you?.host || !(await this.p.keys.readPerson())) return;
        const carried = await carryOver(join(dirname(dir), s.folder), s.folder, { dir, fill: (from) => you.fillFrom(from), host: you.host.host, log: (m) => this.p.log(m) }, s.name);
        await writeSucceeds(dir, { ...s, carried });
        this.p.log(`carried over from ${s.name}: ${carried.settings} settings, ${carried.themes} themes, ${carried.credentials} credentials (0752)`);
      } catch (e) {
        this.p.log(`could not carry over from your earlier identity: ${(e as Error).message}`);
      } finally {
        this.carrying = null;
      }
    })());
  }

  /** The lost identity this one succeeds here (0752), for Settings › You; null where none. */
  async succeeds(): Promise<SucceedsInfo | null> {
    const s = await readSucceeds(dirname(this.p.personFile));
    return s ? { name: s.name, carried: s.carried ?? null, workspaces: await earlierPlaces(s, (await this.p.keys.readPerson())?.id ?? null) } : null;
  }

  /**
   * Your identity named as your settings name you (0292): where they differ, the identity kept here takes the
   * settings' name, and every workspace says it again, so People, comments and history show the name you chose.
   * One at a time; nothing where no name is set or no identity is kept here.
   */
  nameIdentity(): void {
    this.naming = this.naming.then(async () => {
      // Only read here (0582): the process keeping your settings names your identity.
      if (!this.p.you()?.host) return;
      const name = (await this.p.you()?.read())?.name?.trim();
      if (!name) return;
      const before = await this.p.keys.readPerson();
      if (!before || before.name === name) return;
      await this.p.keys.renamePerson(name);
      this.p.log(`your identity is now named ${name}`);
      await this.personChanged();
    }).catch((e: Error) => this.p.log(`could not name your identity as your settings do: ${e.message}`));
  }

  /**
   * Who acts for this hub's person across their workspaces (0613 2G: PersonScope): in every workspace here and your
   * settings' store. Given each workspace's host (HostOptions.person), and your identity's routes on the hub itself.
   */
  readonly personScope: PersonScope = {
    pairings: new Pairings(),
    personChanged: () => this.personChanged(),
    recoverySeen: (state) => this.p.recoverySeen(state),
    knownKeys: (id) => this.knownKeys(id),
    keysSeen: (id) => this.keysSeen(id),
    removedHere: () => this.removedHere(),
    keptKeys: () => this.keptKeys(),
    keptRelays: () => this.keptRelays(),
    nameKey: (...a) => this.nameKey(...a),
    recovered: () => this.recoveredHere(),
    lostKey: (r) => this.lostKey(r),
    comeBack: () => this.comeBack(),
    // In every workspace here (0806, step 0): your settings' store seals with your settings key, not by spaces.
    backupsHeld: (backups) => this.holdBackups(backups, true),
    spacesReopened: async (backups) => (await Promise.all(this.allHosts().map(async (h) => (await h.peers?.node.reopenWith(backups).catch((e: Error) => {
      this.p.log(`your sealed spaces: ${e.message}`);
      return 0;
    })) ?? 0))).reduce((a, b) => a + b, 0),
    identityLog: async (id) => {
      const all = (await Promise.all(this.allHosts().map(async (h) => (await h.peers?.node.identity.identityEvents(id).catch(() => [])) ?? []))).flat();
      return [...new Map(all.map((e) => [eventHash(e), e])).values()];
    },
    vouchesOf: async (id) => {
      const all = (await Promise.all(this.allHosts().map(async (h) => (await h.peers?.node.identity.vouchesOf(id).catch(() => [])) ?? []))).flat();
      const first = new Map<string, { key: string; by: string; at: number }>();
      for (const v of all) {
        const had = first.get(`${v.key}\0${v.by}`);
        if (!had || v.at < had.at) first.set(`${v.key}\0${v.by}`, v);
      }
      return [...first.values()];
    },
    youSource: async () => (await this.p.you()?.source()) ?? null,
    succeeds: () => this.succeeds(),
    youJoin: async (src) => this.p.you()?.join(src),
    youHanded: async (src, person) => this.p.you()?.handed(src, person),
    youUnhanded: async () => this.p.you()?.unhanded(),
    deviceName: async () => (await this.p.deviceName()).name,
    accountServer: () => this.p.accountServer(),
    keepServerDevice: async (line) => void (await this.p.servers()?.keepDevice(line)),
    openServerDevice: async (serverKey) => {
      const servers = this.p.servers();
      if (!servers) throw new Error('This computer keeps no servers of yours');
      return servers.openDevice(serverKey);
    },
    keptBy: (workspace) => this.p.keptBy(workspace),
    movedTo: (from, to, device) => this.p.movedTo(from, to, device),
  };

  /**
   * What answers your identity's routes on the hub itself (personRequest): no workspace's host, but whose identity it
   * is, this hub's PersonScope, and its log, as each workspace's host has them.
   */
  personHere(): PersonHere {
    const opaque = this.p.opaque();
    return {
      keys: this.p.keys,
      options: {
        managePerson: true,
        peers: this.p.peerOptions(),
        // Pairing words' OPAQUE steps in the render page where this host has no WebAssembly (an iPhone's, 0430), as each
        // workspace's host is given them: otherwise the words a phone with no workspace yet shows were never offered.
        ...(opaque ? { opaque } : {}),
      },
      person: this.personScope,
      log: (m: string) => this.p.log(m),
    };
  }

  /** The signing keys any of this hub's workspaces knows to be this identity's. */
  private async knownKeys(id: string): Promise<string[]> {
    const you = this.p.you();
    const all = await Promise.all([...this.p.hosts.values(), ...(you?.host ? [you.host] : [])].map(async (h) =>
      (await h.host.peers?.node.identity.people().catch(() => []) ?? []).find((p) => p.key === id)?.keys ?? []));
    return [...new Set(all.flat())];
  }

  /** Relays that keep their key, as any workspace here names them in its links (0850), for pairing words of your own (0867). */
  private async keptRelays(): Promise<string[]> {
    const all = await Promise.all(this.allHosts().map(async (h) => (await h.peers?.node.linkHints().catch(() => null))?.relays ?? []));
    return [...new Set(all.flat())];
  }

  /** The running hosts that may sync: every workspace's, and your settings' store's. */
  private allHosts(): Host[] {
    const you = this.p.you();
    return [...this.p.hosts.values(), ...(you?.host ? [you.host] : [])].map((h) => h.host);
  }

  /**
   * Your computers as this one knows them (0464), for which of them a workspace of yours is offered from: this one's
   * signing key, those your identity removed (here, or as any workspace here says), and when your workspaces here last
   * saw each. Null without your identity here.
   */
  async yourComputers(): Promise<ComputersKnown | null> {
    const o = this.p.peerOptions();
    const person = o.person === null ? null : (o.person ?? (await this.p.keys.readPerson()));
    if (!person) return null;
    const node = this.p.you()?.host?.host.peers?.node;
    const self = node ? (await node.signingKeyNow()).publicKey.toString('hex') : undefined;
    const about = await this.keysSeen(person.id);
    return {
      now: Date.now(),
      self,
      cut: keysOut(await revokedKeys(o.revokedFile ?? revokedFile(this.p.personFile)).catch(() => []), about),
      seen: new Map(about.keys.map((k) => [k.key, k.seen])),
    };
  }

  /** What your settings know of your keys, and each workspace open here, by its id on the list, with this computer's own key (1025); null where your settings are not kept here. */
  private async keysApart(): Promise<{ settings: KeysKnown; workspaces: Map<string, KeysKnown>; self: string } | null> {
    const given = this.p.peerOptions().person;
    const p = given === null ? null : (given ?? (await this.p.keys.readPerson()));
    const you = this.p.you()?.host?.host.peers;
    if (!p || !you) return null;
    const nothing: KeysKnown = { keys: [], cut: [] };
    const workspaces = await Promise.all([...this.p.hosts].map(async ([id, h]) => [id, (await h.host.peers?.keysOf(p.id).catch(() => nothing)) ?? nothing] as const));
    return { settings: await you.keysOf(p.id).catch(() => nothing), workspaces: new Map(workspaces), self: (await you.node.signingKeyNow()).publicKey.toString('hex') };
  }

  /** Your other computers each workspace open here has met lately, by its id on the list (yourWorkspaces.ts, metIn: 1025). */
  async metIn(): Promise<Map<string, WhereAt[]>> {
    const k = await this.keysApart();
    return new Map([...(k?.workspaces ?? [])].map(([id, known]) => [id, metIn(known, k!.self)]));
  }

  /**
   * Your signing keys now (0454: whom your settings key is sealed to): this computer's, and those your workspaces know
   * your identity vouched for, a server device's too (0709), but those revoked or cut. Null without your identity.
   */
  async yourKeysNow(): Promise<Set<string> | null> {
    const given = this.p.peerOptions().person;
    const p = given === null ? null : (given ?? (await this.p.keys.readPerson()));
    if (!p) return null;
    const out = new Set([...(await this.knownKeys(p.id)), (await this.p.keys.signingKey()).publicKey.toString('hex')]);
    for (const k of await this.keysOutOf(p.id)) out.delete(k);
    return out;
  }

  /**
   * Where to seal to each of your keys now (yourKeysNow): the box keys your identity named for it in its statements as
   * a device (0708), as the workspaces here have them; never one a device says of itself. Null where your identity is
   * not here.
   */
  async yourBoxesNow(): Promise<Map<string, ReadonlySet<string>> | null> {
    const mine = await this.yourKeysNow();
    if (!mine) return null;
    const given = this.p.peerOptions().person;
    const p = given === null ? null : (given ?? (await this.p.keys.readPerson()));
    if (!p) return null;
    const out = new Map<string, ReadonlySet<string>>();
    for (const k of (await this.keysSeen(p.id)).keys) if (mine.has(k.key) && k.boxes?.length) out.set(k.key, new Set(k.boxes));
    return out;
  }

  /**
   * The X-Wing key your identity named for each of your signing keys now (yourKeysNow; 0755: who.ts's xwings), as the
   * workspaces here have it; never one a device says of itself. Null without your identity.
   */
  async yourXwingsNow(): Promise<Map<string, string> | null> {
    const mine = await this.yourKeysNow();
    if (!mine) return null;
    const given = this.p.peerOptions().person;
    const p = given === null ? null : (given ?? (await this.p.keys.readPerson()));
    if (!p) return null;
    const out = new Map<string, string>();
    const seen = await Promise.all(this.allHosts().map((h) => h.peers?.node.identity.sealing().catch(() => null) ?? null));
    for (const s of seen) {
      if (!s) continue;
      for (const [key, seal] of s.sealOfKey) if (mine.has(key) && s.personOfKey.get(key) === p.id && seal.length === 2432) out.set(key, seal);
    }
    return out;
  }

  /**
   * Your other devices' X-Wing keys named by your identity (0755), its key held for the act in hand: each your settings
   * say with its device's word for it, for a device of yours whose box key your identity states as said there, and not
   * yet named by your identity's key now. Signed in the act, and said after it in every workspace here, your settings
   * among them, where each device finds its own (self.ts) and says it in its other workspaces. Whatever the act: the
   * signer signs each only with the device's word inside, so it asks nothing of its own. How many were named.
   */
  async nameXwings(p: Person): Promise<number> {
    const given = this.p.peerOptions().person;
    if (given === null || p.id !== (given ?? (await this.p.keys.readPerson()))?.id) return 0;
    const stored = await this.p.you()?.keys().catch(() => null);
    if (!stored) return 0;
    const [mine, stated] = await Promise.all([this.yourKeysNow(), this.yourBoxesNow()]);
    const self = (await this.p.keys.signingKey()).publicKey.toString('hex');
    const pk = p.publicKey.toString('hex');
    const named: XwingStatement[] = [];
    for (const [key, b] of Object.entries(stored.boxes)) {
      if (key === self || !b.xwing || !b.xwingProof || !mine?.has(key) || !stated?.get(key)?.has(b.box) || !xwingWordHolds(key, b.xwing, b.xwingProof)) continue;
      const had = (await Promise.all(this.allHosts().map((h) => h.peers?.node.identity.xwingSaid(key, b.xwing!).catch(() => null) ?? null))).filter((s) => s?.person === p.id);
      if (had.some((s) => s!.personKey === pk)) continue;
      named.push(nameXwing(p, key, b.xwing, b.xwingProof, Math.max(0, ...had.map((s) => s!.n))));
    }
    if (!named.length) return 0;
    // Said after: the act may hold a workspace's turn (its serial), which saying a record waits for.
    void (async () => {
      for (const s of named) await Promise.all(this.allHosts().map((h) => h.peers?.node.identity.xwingNamed(s).catch((e: Error) => this.p.log(`a device’s X-Wing key: ${e.message}`))));
      this.p.log(`your identity named ${named.length} device${named.length === 1 ? '’s' : 's’'} X-Wing key${named.length === 1 ? '' : 's'} (0755)`);
    })();
    return named.length;
  }

  private sayingDevices: Promise<void> | null = null;
  private carryAgain = false;

  /**
   * What each workspace open here has of your devices, said in the others that lack it (1041, step 4: keyRecords.ts,
   * carry): a device of yours is in every workspace a device of yours holds, by your identity's statement, and one
   * removed is out of each. As any of them hears of a device (PeerOptions.whoseChanged); one at a time.
   */
  carryDevices(): void {
    if (this.sayingDevices) return void (this.carryAgain = true);
    this.sayingDevices = (async () => {
      do {
        this.carryAgain = false;
        const nodes = this.allHosts().flatMap((h) => (h.peers ? [h.peers.node] : []));
        const said = await Promise.all(nodes.map((n) => n.yoursSaid().catch(() => [])));
        await Promise.all(nodes.map((n, i) => n.carry(said.flatMap((s, j) => (j === i ? [] : s))).catch((e: Error) => this.p.log(`your devices, said in a workspace: ${e.message}`))));
      } while (this.carryAgain);
    })().finally(() => (this.sayingDevices = null));
  }

  /**
   * The signing keys known here to have been your identity's and to be yours no longer (0660): cut, revoked. Empty where
   * your identity is not here.
   */
  async yourKeysCut(): Promise<Set<string>> {
    const given = this.p.peerOptions().person;
    const p = given === null ? null : (given ?? (await this.p.keys.readPerson()));
    if (!p) return new Set();
    return this.keysOutOf(p.id);
  }

  /** Which of this identity's keys are out, by this device's word or any workspace's here (person.ts, keysOut). */
  private async keysOutOf(id: string): Promise<Set<string>> {
    return keysOut(await this.p.keys.revokedKeys(), await this.keysSeen(id));
  }

  /** What any of this hub's workspaces knows of this identity's keys (0433: your devices in Account), together. */
  private async keysSeen(id: string): Promise<KeysKnown> {
    // A workspace that cannot say is said in the log, not taken for one that knows nothing of your keys (the iPhone of
    // 21 December: removed, and Settings › You never said so).
    const unread = (e: Error) => (this.p.log(`your keys, as a workspace knows them, not read: ${e.message}`), null);
    return keysTogether(await Promise.all(this.allHosts().map(async (h) => (await h.peers?.keysOf(id).catch(unread)) ?? { keys: [], cut: [] })));
  }

  /**
   * Your devices a recovery took back knowingly (1156), as your settings say; those of a recovery on this device said
   * there first, where they are kept here and do not say them yet (its settings may come only after it).
   */
  private async keptKeys(): Promise<string[]> {
    const you = this.p.you();
    try {
      const said = (await you?.read())?.keptKeys ?? {};
      const unsaid = (await this.p.keys.undoneKeys()).filter((k: string) => !said[k]);
      if (unsaid.length && you?.host) await you.change(unsaid.map((k: string) => ({ path: ['keptKeys', k], now: true })));
      return Object.keys(said).filter((k) => said[k]);
    } catch (e) {
      this.p.log(`the devices a recovery kept, in your settings: ${(e as Error).message}`);
      return [];
    }
  }

  /** Whether a workspace here says this device was removed by its own person and may come back (PersonScope.removedHere). */
  private async removedHere(): Promise<boolean> {
    const unread = (e: Error) => (this.p.log(`whether this device was removed, as a workspace says, not read: ${e.message}`), false);
    const said = await Promise.all(this.allHosts().map(async (h) => (await h.peers?.mayComeBack().catch(unread)) ?? false));
    return said.some(Boolean);
  }

  /** What one of a person's keys is (0550), said in each workspace and your settings' store that has its vouch: how many. */
  private async nameKey(person: string, personKey: string, key: string, name: string, server: string | null, naming: KeyNaming): Promise<number> {
    const said = await Promise.all(this.allHosts().map((h) => h.peers?.node.identity.nameKey(person, personKey, key, name, server, naming).catch((e: Error) => (this.p.log(`a key's name: ${e.message}`), false)) ?? false));
    return said.filter(Boolean).length;
  }

  /**
   * Your identity recovered here (0454: a recovery's clean-up): each server of yours told its log now, as it checks who
   * asks, so the key the recovery replaced is refused there from then on, not only once you next use it.
   */
  async recoveredHere(): Promise<void> {
    const r = await this.p.servers()?.tellAll();
    if (r?.missed.length) this.p.log(`your servers not reached to tell them of your recovery: ${r.missed.join(', ')} (told the next time you use each)`);
  }

  /**
   * A key revoked as lost or stolen, said in one of the workspaces here (0454): said in each of them, where this device
   * is that person's, and the links it may hold closed there. Neither a workspace's secret (1056) nor your settings'
   * key (1058) is made anew for it.
   */
  private lostSaid = new Set<string>();
  private async lostKey(r: MemberRecord): Promise<void> {
    if (this.lostSaid.has(r.subject)) return;
    this.lostSaid.add(r.subject);
    await Promise.all(this.allHosts().map((h) => h.peers?.lostHere(r).catch((e: Error) => this.p.log(`a device lost: ${e.message}`))));
  }

  /** Syncing being started again here (comeBack), for what reads whose keys are yours to wait for (1110); null where none is. */
  startingAgain: Promise<void> | null = null;

  /**
   * Every workspace's syncing started again, and your settings' store's, as this device now signs (0433: signed in
   * again). Your settings are not to be read meanwhile (youStore.ts, keysKnown); your pages told once they are.
   */
  private async comeBack(): Promise<void> {
    const now = (this.startingAgain ?? Promise.resolve()).then(async () => {
      await Promise.all(this.allHosts().map((h) => h.comeBack().catch((e: Error) => this.p.log(`syncing again: ${e.message}`))));
    });
    this.startingAgain = now;
    await now;
    // Asked for again meanwhile: told once that is done.
    if (this.startingAgain !== now) return;
    this.startingAgain = null;
    this.p.you()?.told();
  }

  /**
   * This device's signing key revoked by its person's identity, said now in every workspace (each keeps the word, and
   * gives it to the devices it reaches as it next syncs; kept with their name too, said everywhere once they are back),
   * and their credentials forgotten. Who they were; none where no identity is kept here.
   */
  async letKeysGo(given?: Revoked): Promise<NonNullable<Left['away']> | undefined> {
    const p = await this.p.keys.readPerson();
    const revoked = given ?? (await this.p.keys.ownRevocation());
    if (!p || !revoked) return undefined;
    await this.p.keys.keepRevoked(revoked);
    await this.personChanged();
    const dir = dirname(this.p.personFile);
    const credentials = await credentialsIn(dir);
    await forgetCredentials(credentials);
    this.p.log(`your keys: this device's revoked in every workspace; ${credentials.length} credential${credentials.length === 1 ? '' : 's'} forgotten`);
    return { name: p.name, id: p.id, revoked: [revoked], events: p.events };
  }

  /**
   * What deleting the keys here would cost (0402, step 3): whether the recovery key is still here only (it goes with
   * them), how many other devices or server devices are known to hold the identity's keys, and the credentials kept here that do
   * not come back from the person's other devices (not taken from their settings' store).
   */
  async keysHere(): Promise<{ identity: boolean; recovery: 'here' | 'saved' | 'missing' | null; others: number; credentials: { name: string; account: string | null }[] }> {
    const p = await this.p.keys.readPerson();
    if (!p) {
      this.p.recoverySeen(null);
      return { identity: false, recovery: null, others: 0, credentials: [] };
    }
    const mine = (await this.p.keys.signingKey()).publicKey.toString('hex');
    const out = await this.keysOutOf(p.id);
    const others = (await this.knownKeys(p.id)).filter((k) => k !== mine && !out.has(k)).length;
    const credentials = (await credentialsIn(dirname(this.p.personFile))).filter((c) => !c.fromStore).map((c) => ({ name: c.name, account: c.account }));
    const recovery = await this.p.keys.recoveryState();
    this.p.recoverySeen(recovery);
    return { identity: true, recovery, others, credentials };
  }

  /** What the meeting point found for a recovery key (0806, step 3), until the recovery that follows, or a while. */
  private found: { id: string; at: number; met: MetAt[] } | null = null;
  /** Your backup key's halves after a recovery here (0806, step 3), and the timer opening your sealed spaces with them. */
  private held: { pairs: BackupKeys[]; timer: ReturnType<typeof setInterval>; until: number } | null = null;

  /**
   * "I have my recovery key" (0806, step 3): your servers found at the meeting point made from it, and asked; or the one
   * at `address`, where you give it. What they hold of yours, and the keys to keep, as every recovery shows them first.
   */
  async findByRecoveryKey(typed: string, address?: string): Promise<FoundShown> {
    const given = address?.trim() ?? '';
    const line = typed.trim();
    if (!line.startsWith('kuraa-recovery:')) throw new HttpError(400, isPairCode(line) ? WORDS_SHOWN_HERE : LINE_RETIRED);
    let who: ReturnType<typeof recoveryKeyOf>;
    try {
      who = recoveryKeyOf(line);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    const here = await this.p.keys.readPerson();
    if (here && here.id !== who.id) throw new HttpError(400, `This device keeps ${here.name}’s identity: recover ${who.name || 'another'}’s on a device of theirs, or sign out first`);
    const bootstrap = this.p.peerOptions().bootstrap;
    const o = bootstrap ? { bootstrap } : {};
    const met: MetAt[] = [];
    try {
      if (given.startsWith('kuraa-invite:')) {
        // A link someone you work with gave (0828): its workspace's meeting place asked, beside your own servers'.
        let link: ReturnType<typeof decodeLink>;
        try {
          link = decodeLink(given);
        } catch (e) {
          throw new HttpError(400, (e as Error).message, e);
        }
        const [there, yours] = await Promise.all([askMeetingPoint(who.id, who.key, { ...o, workspace: link.workspace.id }), askMeetingPoint(who.id, who.key, o)]);
        met.push(...there, ...yours);
        if (!met.length) throw new HttpError(404, `No device of that workspace answered for you: ask ${link.issuer.name || 'whoever gave you the link'} to open Kuraa, and see that you are still in it`);
      } else if (given) {
        const at = await meetKeyAt(given);
        if (!at) throw new HttpError(404, `${given} did not answer as a Kuraa server. Check the address, and that it is up to date.`);
        const one = await askMeetingAt(at, who.id, who.key, o);
        if (!one) throw new HttpError(404, `${given} has nothing of yours. Check that it is one of your servers.`);
        met.push({ at, met: one });
      } else {
        met.push(...(await askMeetingPoint(who.id, who.key, o)));
      }
    } finally {
      who.key.secretKey.fill(0);
    }
    const all = together(met);
    if (!all) throw new HttpError(404, NOT_FOUND);
    this.found = { id: who.id, at: Date.now(), met };
    let choice: RecoveryChoice & { heard: KeyEvent[] };
    try {
      choice = await recoveryChoice({ scope: heardWith(this.personScope, all.events), readRecoveryLine, recoveryJudged: this.p.keys.recoveryJudged, readPerson: this.p.keys.readPerson }, line);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    const { heard: _heard, ...shown } = choice;
    return {
      ...shown,
      servers: [...new Set(all.servers.map((s) => s.name))],
      members: [...new Set(all.members.map((s) => s.name))],
      workspaces: all.workspaces.map((w) => ({ id: w.src.workspace.id, name: w.src.name })),
      settings: all.you.length > 0,
    };
  }

  /**
   * Recovering with what the meeting point found for `typed` (0806, step 3): your identity recovered as at every door
   * (0753), with the log your servers gave; then your workspaces offered (0376) to copy from them, your settings' store
   * taken, and your backup key's halves held a while, to open your sealed spaces as they arrive and the settings key
   * your store says now (so what was sealed with it opens here), then let go of.
   */
  async recoverFound(typed: string, o: { keep?: readonly string[]; undo?: readonly string[] } = {}): Promise<{ name: string }> {
    const line = typed.trim();
    if (!line.startsWith('kuraa-recovery:')) throw new HttpError(400, isPairCode(line) ? WORDS_SHOWN_HERE : LINE_RETIRED);
    let who: { id: string; name: string };
    try {
      who = readRecoveryLine(line);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
    const found = this.found && this.found.id === who.id && Date.now() - this.found.at < FOUND_MS ? together(this.found.met) : null;
    if (!found) throw new HttpError(409, 'Find your servers with this recovery key first');
    const before = await this.p.keys.readPerson();
    const here = await recoveringHere(this.personHere());
    let recovered: Awaited<ReturnType<typeof recoverIdentity>>;
    try {
      // Your backup key's halves held from the recovery on (Recovering.backupsHeld), your store's key taken with them where it was found.
      recovered = await recoverIdentity({ ...here, from: { ...here.from, scope: heardWith(here.from.scope, found.events) }, backupsHeld: (pairs) => this.holdBackups(pairs, found.you.length > 0) }, {
        line, ...(o.keep ? { keep: o.keep } : {}), undo: o.undo ?? [], as: before ? { id: before.id, name: before.name } : null,
      });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, (e as Error).message, e);
    }
    this.found = null;
    // Your workspaces offered to copy from your servers; your settings' store taken where it was found.
    this.p.foundYours(found.workspaces);
    // What the keys it let go of signed in your settings, while yours, taken over here meanwhile (0830).
    this.leftBehind = { keys: new Set(recovered.dropped), until: Date.now() + HELD_MS };
    const you = found.you[0];
    if (you) void this.personScope.youJoin(you).catch((e: Error) => this.p.log(`your settings: ${e.message}`));
    const p = await this.p.keys.readPerson();
    this.p.log(`${p?.name ?? who.name} recovered on this device from what ${found.servers.length === 1 ? 'a server' : `${found.servers.length} servers`} of theirs keep`);
    return { name: p?.name ?? who.name };
  }

  /**
   * Your backup key's halves held after a recovery here (0806, step 3), for HELD_MS: your sealed spaces opened with them
   * again every REOPEN_MS, as your workspaces arrive (PeerNode.reopenWith keeps a key once); and, where your store
   * was found, its settings key taken with the X-Wing half (SettingsKeys.recoveredWith). Then let go of.
   */
  private holdBackups(pairs: BackupKeys[], store: boolean): void {
    this.letGoOfBackups();
    // Its X-Wing half kept with your keys (personKey.ts, keepBackupHalf): what a workspace has sealed to it opens as
    // its records come, however late, and after a restart. What is held here opens what is here now, at once.
    for (const pair of pairs) void keepBackupHalf(pair, this.p.personFile).catch((e: Error) => this.p.log(`your backup key: not kept to open what comes later: ${e.message}`));
    const until = Date.now() + HELD_MS;
    if (store) this.p.settingsKeys()?.recoveredWith(pairs[1]!, HELD_MS);
    const reopen = async () => {
      if (!this.held) return;
      if (Date.now() > this.held.until) return this.letGoOfBackups();
      const n = await this.personScope.spacesReopened(this.held.pairs).catch(() => 0);
      if (n) this.p.log(`what is sealed for you: opened with your backup key in ${n} workspace(s) here`);
    };
    const timer = setInterval(() => void reopen(), REOPEN_MS);
    timer.unref?.();
    this.held = { pairs, timer, until };
  }

  private letGoOfBackups(): void {
    if (!this.held) return;
    clearInterval(this.held.timer);
    for (const p of this.held.pairs) p.secretKey.fill(0);
    this.held = null;
  }

  /** The keys a recovery from your recovery key alone let go of here, while its backup key is held (0830). */
  private leftBehind: { keys: Set<string>; until: number } | null = null;

  /**
   * Those keys, for your settings' store to take over what they signed (settingsTaken.ts, Judge.leftBehind), with every
   * key your workspaces here know was yours and is cut: on a computer with nothing of yours, the recovery knew of no key
   * to let go of, and learns of them only as your store comes. None once the backup key is let go of.
   */
  async leftBehindHere(): Promise<Set<string>> {
    if (this.leftBehind && Date.now() > this.leftBehind.until) this.leftBehind = null;
    if (!this.leftBehind) return new Set();
    return new Set([...this.leftBehind.keys, ...(await this.yourKeysCut())]);
  }

  /** The hub closing: what is held after a recovery let go of. */
  close(): void {
    void this.personScope.pairings.close();
    this.letGoOfBackups();
    this.leftBehind = null;
    this.found = null;
  }

  /** What signing in again with `line` would keep as yours (0753: the recovery's choice, shown first at every door). */
  async signInPreview(typed: string): Promise<RecoveryChoice> {
    const away = this.p.o.people?.away;
    if (!away) throw new HttpError(409, 'No one whose keys were deleted is signing in here');
    const line = typed.trim();
    if (!line.startsWith('kuraa-recovery:')) throw new HttpError(400, isPairCode(line) ? WORDS_SHOWN_HERE : LINE_RETIRED);
    try {
      const who = readRecoveryLine(line);
      if (who.id !== away.id) throw new Error(`These are ${who.name || 'someone else'}’s keys, not ${away.name}’s: sign in with ${away.name}’s, or go back and choose another identity already on this computer`);
      const { heard: _heard, ...choice } = await recoveryChoice({ scope: heardWith(this.personScope, away.events), readRecoveryLine, recoveryJudged: this.p.keys.recoveryJudged, readPerson: this.p.keys.readPerson }, line);
      // Those they let go of as they left are never theirs again here.
      const gone = new Set(away.revoked.map((r) => r.key));
      return { ...choice, keys: choice.keys.filter((k) => !gone.has(k)), suggested: choice.suggested.filter((k) => !gone.has(k)) };
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
  }

  /**
   * Signing in again where someone deleted their keys (0402, step 3): with their recovery key, only theirs (0702: never
   * the identity's line), recovered as at every other door (0753: recovery.ts), the keys kept those asked for among those
   * offered, else those suggested, and never those they let go of as they left. Their identity kept here again, a new
   * signing key for this device, and the workspaces kept for them used again; the revocation they left said everywhere.
   * The words their other device shows are shown here instead, not typed.
   */
  async signInAgain(typed: string, o: { keep?: readonly string[]; undo?: readonly string[] } = {}): Promise<{ name: string }> {
    const people = this.p.o.people;
    const away = people?.away;
    if (!people || !away) throw new HttpError(409, 'No one whose keys were deleted is signing in here');
    const line = typed.trim();
    // Words are shown on a device now, not typed for an identity (0454); and no line is taken (0702).
    if (!line.startsWith('kuraa-recovery:')) throw new HttpError(400, isPairCode(line) ? WORDS_SHOWN_HERE : LINE_RETIRED);
    const here = await recoveringHere(this.personHere());
    try {
      await recoverIdentity({
        ...here,
        from: { ...here.from, scope: heardWith(here.from.scope, away.events) },
        // Their workspaces opened as they arrive, then whatever follows them: nothing of theirs syncs here before.
        restart: async () => {
          await people.arrived?.();
          await this.personChanged();
        },
      }, { line, ...(o.keep ? { keep: o.keep } : {}), undo: o.undo ?? [], as: { id: away.id, name: away.name }, besides: away.revoked.map((r) => r.key) });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, (e as Error).message, e);
    }
    const p = await this.p.keys.readPerson();
    this.p.log(`${p?.name ?? away.name} signed in again on this device`);
    return { name: p?.name ?? away.name };
  }
}
