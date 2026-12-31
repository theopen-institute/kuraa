// A workspace's space keys on this device (0073, step 2): the epochs and lockboxes it holds (spaceKeys.ts), kept in
// space-keys.json beside its records, and passed on to the devices that are to have them. Part of a workspace's node
// (node.ts), which it reaches through KeyringContext.
//
// - **Who reads, for sealing:** a space's audience alone (Policy.audienceReaders: its readers; never a server; the
//   owner only where named, or by their rule that they read everything, as readers agreed: 0073 step 5). A reader's
//   device seals each epoch's key once for each reader, to the person's own key (1041), which every device of theirs
//   has and their backup key opens; and to a server's device of theirs by its own key. What was sealed to each device
//   before still opens.
// - **Made as a space is sealed:** before sealedPacks.ts appends a pack of a space this device's person reads (the
//   everyone-space's too, in a sealed workspace: 0757), it asks for the epoch to seal under (prepare): a new one where a
//   key the latest was sealed for reads no more, so nothing written after someone stops reading is sealed under a key
//   they held. And as the members change (sealToNamed), as a newcomer opens what its invite link was given
//   (sealForLink, fromLink), and after a recovery (recover).
// - **Passed among readers' devices:** a device says to each device whose person reads a space a hash of what it
//   holds of it, and sends its records where the other's differ (as gossip.ts does for the workspace's records); it
//   takes them from such a device.
// - **Kept by carriers too, against a quantum computer** (0755): in a sealed workspace, epochs and lockboxes sealed to
//   X-Wing keys (carriable) go to and from every device, as packs do (sealedPacks.ts, 0073 step 6): a carrier (a server, a
//   computer of full history) keeps those of the spaces its person does not read, made by a reader's key, and passes
//   them on; a reader takes them from it as from a reader, judged by who made them (SpaceKeys). So a reader whose
//   epoch changed while it was away takes its new key from any carrier. X25519 lockboxes still go among readers alone.
// - **Keys opened, never written:** an epoch's key is the signer's (0743); this keyring keeps only the names of those
//   opened here, in memory.
import { readIfThere, setAsideUnreadable } from '../base/files.js';
import { writePrivate } from '../base/keys.js';
import { serialQueue } from '../base/serial.js';
import type { Identity } from './identity.js';
import type { ControlMessage, PeerLink } from './link.js';
import type { Policy } from './policy.js';
import { carriable, lockboxFor, makeEpoch, makeLockbox, readSpaceKeyRecord, spaceDigest, spaceKeyRecordKey, SpaceKeys, type BoxPair, type Lockbox, type SpaceKeyRecord } from './spaceKeys.js';
import type { Sealing } from './identity.js';
import type { EpochKey } from '../signer.js';
import type { SigningKey } from '../signer.js';
import { XWING_PUBLIC } from '../signerCore.js';
import { inState } from '../base/stateFolder.js';

/** The most records taken from one message: a space's for some hundreds of epochs and devices. */
export const MOST_SPACE_KEY_RECORDS = 20_000;

/** Records sent in one message at most: well under what a connection carries (link.ts, MAX_FRAME), at about 400 bytes each. */
const PART = 2000;

/** What the keyring reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface KeyringContext {
  stateDir(): string;
  workspace(): string;
  readonly identity: Identity;
  /** Whose a device is (its person's identity ID), as the records said when the members last changed. */
  personOfDevice(device: string): string | null;
  /** The devices let in that may be told of keys: none while this device reads itself as out and listens. */
  links(): Iterable<PeerLink>;
  /** Whether this device reads itself as out and listens still (nodeMembership.ts, listenOut): no device told or answered anything meanwhile. */
  listeningOut(): boolean;
  signingKeyNow(): Promise<SigningKey>;
  /** This device's box key (boxKey.ts). */
  box(): Promise<BoxPair>;
  /** This device's X-Wing key (boxKey.ts, 0755); null where it has none. */
  xwing(): Promise<BoxPair | null>;
  /** Its person's own key as this device has it, and those it had before (personKey.ts, 1041); none where it has none. */
  personKeys(): Promise<BoxPair[]>;
  /** Whether the workspace is sealed (0073), and whether this device carries in it (any device there: 0829). */
  /** Whether anything in the workspace is sealed (Policy.someSealed): it alone, or some of its spaces (0938). */
  sealed(): boolean;
  /** Whether a space is sealed (Policy.spaceSealed): what carriers keep of it is passed on beyond its readers. */
  sealedSpace(space: string): boolean;
  carries(): boolean;
  /** Records came or were made here: what waited for a key may open now (sealedPacks.ts). */
  changed?(): void;
  log(m: string): void;
}

type KeysMessage = Extract<ControlMessage, { type: 'space-keys' }>;

/** Who reads each space for sealing, and who each signing key is: worked out once for each question. */
interface Readers {
  policy: Policy;
  people: Map<string, Sealing>;
  personOfKey: Map<string, string>;
  sealOfKey: Map<string, string>;
  /** Whom this device seals nothing of a space, though the policy says they read it (1039: Identity.withheldReaders). */
  withheld: Map<string, Set<string>>;
  /** Whose each key was that is no one's now (revoked, or left behind in a recovery: who.ts, cut). None: none known. */
  onceOfKey?: Map<string, string>;
}

export class SpaceKeyring {
  private held: Map<string, SpaceKeyRecord> | null = null;
  /** Keys opened here, by epoch: never written down (0073: they open what is sealed, and are opened again in microseconds). */
  private readonly opened = new Map<string, EpochKey>();
  private readonly serial = serialQueue();
  /** Spaces this device could seal nothing of, as no key to seal under opens here (prepare), each since when (0868, step 7). */
  private readonly waiting = new Map<string, number>();

  constructor(private readonly ctx: KeyringContext) {}

  /**
   * Since when this device has been unable to seal its work in some space its person reads, its key not come (prepare):
   * the earliest; null where none waits. Counted from this start of the app, as the other waits for a key are (0777).
   */
  async keyAwaitedSince(): Promise<number | null> {
    if (!this.waiting.size) return null;
    const r = await this.readers();
    const mine = r.personOfKey.get((await this.ctx.signingKeyNow()).publicKey.toString('hex'));
    const since = [...this.waiting].filter(([space]) => !!mine && r.policy.audienceReaders(space).has(mine)).map(([, at]) => at);
    return since.length ? Math.min(...since) : null;
  }

  /** A space this device cannot seal in for want of its key: noted since when, and said in the log once. */
  private waits(space: string): null {
    if (!this.waiting.has(space)) {
      this.waiting.set(space, Date.now());
      this.ctx.log(`peers: nothing sealed in space ${space.slice(0, 8)}… yet: its key is not open on this device`);
    }
    return null;
  }

  private get file(): string {
    return inState(this.ctx.stateDir(), 'space-keys.json');
  }

  private async load(): Promise<Map<string, SpaceKeyRecord>> {
    if (this.held) return this.held;
    const held = new Map<string, SpaceKeyRecord>();
    // None only where there is no file: one that cannot be read now is thrown, and read again when next asked, never
    // taken for none and written over with what comes after (0832). One that is not JSON is set aside, and said.
    const text = await readIfThere(this.file);
    let raw: { records?: unknown[] } | null = null;
    if (text !== null) {
      try {
        raw = JSON.parse(text) as { records?: unknown[] };
      } catch (e) {
        const aside = await setAsideUnreadable(this.file);
        this.ctx.log(`peers: the space keys kept here could not be read (${(e as Error).message}): set aside as ${aside}`);
      }
    }
    // Read again as any is: checked for its shape and signature.
    for (const v of Array.isArray(raw?.records) ? raw.records : []) {
      const r = readSpaceKeyRecord(v);
      if (r && r.workspace === this.ctx.workspace()) held.set(spaceKeyRecordKey(r), r);
    }
    return (this.held ??= held);
  }

  private async keep(records: SpaceKeyRecord[]): Promise<SpaceKeyRecord[]> {
    const held = await this.load();
    const added = records.filter((r) => !held.has(spaceKeyRecordKey(r)));
    if (!added.length) return [];
    for (const r of added) held.set(spaceKeyRecordKey(r), r);
    await writePrivate(this.file, JSON.stringify({ records: [...held.values()] }));
    this.ctx.changed?.();
    return added;
  }

  /** The records held of a space (of every space, with none named). */
  async records(space?: string): Promise<SpaceKeyRecord[]> {
    return [...(await this.load()).values()].filter((r) => !space || r.space === space);
  }

  private async readers(): Promise<Readers> {
    const [policy, sealing, withheld] = await Promise.all([this.ctx.identity.policy(), this.ctx.identity.sealing(), this.ctx.identity.withheldReaders()]);
    const r = { policy, ...sealing, withheld };
    if (withheld.size) await this.shown(r);
    return r;
  }

  /**
   * Those withheld from (Readers.withheld) whom a reader this device knew has sealed a space's latest key: withheld
   * from no longer (1039). A lockbox of one of the space's latest epochs, for a key of theirs, made by the key of
   * someone else who reads the space and is not withheld from: a reader this device knew, or one shown so before.
   * Someone named by a state alone has no such lockbox, and can make none that counts: theirs are their own.
   */
  private async shown(r: Readers): Promise<void> {
    for (const [space, people] of r.withheld) {
      const records = await this.records(space);
      const heads = new Set(this.keysOf(r, space, records).heads().map((h) => h.id));
      const boxes = records.filter((x): x is Lockbox => x.kind === 'lockbox' && heads.has(x.epoch));
      for (let more = true; more; ) {
        more = false;
        for (const p of [...people]) {
          const theirs = this.boxesOf(r, p);
          const by = boxes.find((l) => theirs.has(l.for) && ((q) => !!q && q !== p && !people.has(q) && r.policy.audienceReaders(space).has(q))(r.personOfKey.get(l.by)));
          if (!by) continue;
          people.delete(p);
          more = true;
          await this.ctx.identity.letRead(space, [p]);
          this.ctx.log(`peers: a reader of a sealed space this device did not know to read it has its key from one it knew: no longer withheld from`);
        }
      }
      if (!people.size) r.withheld.delete(space);
    }
  }

  /** What a person's lockboxes name their keys by: what is sealed for them is sealed to (1041; Sealing.seals). */
  private boxesOf(r: Readers, person: string): Set<string> {
    return new Set((r.people.get(person)?.seals ?? []).map((k) => lockboxFor(k)));
  }

  /** The keys of those a space's key is not sealed to by this device, though they read it (Readers.withheld). */
  private notSealedTo(r: Readers, space: string): Set<string> {
    return new Set([...(r.withheld.get(space) ?? [])].flatMap((p) => [...this.boxesOf(r, p)]));
  }

  /** The keys a space's key is sealed for, by what their lockboxes name them by (lockboxFor): each reader's own key (1041; Sealing.seals). */
  private sealFor(r: Readers, space: string): Map<string, string> {
    const out = new Map<string, string>();
    for (const person of r.policy.audienceReaders(space)) for (const s of r.people.get(person)?.seals ?? []) out.set(lockboxFor(s), s);
    return out;
  }

  /**
   * The keys of a space's readers that are sealed to no more and still read: each device's own X-Wing key, and the
   * backup key with its X-Wing half, sealed to before a person had a key of their own (1041). An epoch sealed to one
   * is not made anew for it (as for a key that reads no more), only sealed to the person's key too. A device removed
   * is none of them from then on, so the next sealing is under a new epoch.
   */
  private still(r: Readers, space: string): Set<string> {
    const out = new Set<string>();
    for (const person of r.policy.audienceReaders(space)) {
      const p = r.people.get(person);
      for (const k of [...(p?.xwings ?? []), p?.backup, p?.backupXwing]) if (k) out.add(lockboxFor(k));
    }
    return out;
  }

  /**
   * What this device seals a key to for itself: its person's own key (1041), or its own X-Wing key where it is a
   * server's device, or its person has no key named yet (it opens what is sealed to it all the same). Null where it
   * has no X-Wing key.
   */
  private sealOfMine(r: Readers, me: { publicKey: Buffer }, boxes: BoxPair[]): string | null {
    const k = me.publicKey.toString('hex');
    const own = r.sealOfKey.get(k) ?? boxes.find((b) => b.publicKey.length === XWING_PUBLIC)?.publicKey.toString('hex') ?? null;
    const seals = r.people.get(r.personOfKey.get(k) ?? '')?.seals ?? [];
    return own && seals.includes(own) ? own : (seals.find((x) => boxes.some((b) => b.publicKey.toString('hex') === x)) ?? own);
  }

  /** This device's own X-Wing key, and what a lockbox names it by; null where it has none. */
  private async deviceSeal(): Promise<{ id: string; key: string } | null> {
    const key = (await this.ctx.xwing().catch(() => null))?.publicKey.toString('hex');
    return key ? { id: lockboxFor(key), key } : null;
  }

  /** What opens a lockbox here: this device's box key and X-Wing key (0755), and its person's own key, with those before it (1041). */
  private async mine(): Promise<BoxPair[]> {
    const [box, xwing, person] = await Promise.all([this.ctx.box(), this.ctx.xwing().catch(() => null), this.ctx.personKeys()]);
    return [box, ...(xwing ? [xwing] : []), ...person];
  }

  private keysOf(r: Readers, space: string, records: SpaceKeyRecord[]): SpaceKeys {
    const readers = r.policy.audienceReaders(space);
    const keys = new SpaceKeys(records, (k) => readers.has(r.personOfKey.get(k) ?? ''));
    return keys;
  }

  private keyOf(keys: SpaceKeys, epoch: string, boxes: BoxPair[]): EpochKey | null {
    const known = this.opened.get(epoch);
    if (known) return known;
    const key = keys.keyOf(epoch, boxes);
    if (key) this.opened.set(epoch, key);
    return key;
  }

  /**
   * The epoch to seal a space's next pack under, and its key (0073: *A new epoch before the next sealing*), made ready
   * by this device: a first where there is none; a new one where every head this device opens is sealed for a box key
   * that reads no more (a reader or a device gone), or where several heads open here, so that they come together, or
   * where no epoch's maker reads now (a new one following the latest it opens, whoever made them); and
   * lockboxes for each box key that reads and has none of it. Null where this device's person does not read the space,
   * or none of the latest epochs opens here yet (its lockbox not come: noted, keyAwaitedSince).
   *
   * One sealed for no one, as far as is known here, is not waited for (0868, step 7): from 0871 until then a device
   * whose identity had named no X-Wing key made such epochs, and lost their keys as it stopped, so that every device
   * waited for good. A new one is made, following the latest that open here, as where no maker reads now. Should its
   * lockboxes come after all, both are heads, and the next follows both.
   */
  prepare(space: string): Promise<{ epoch: string; key: EpochKey } | null> {
    return this.serial(async () => {
      const r = await this.readers();
      const me = await this.ctx.signingKeyNow();
      const mine = r.personOfKey.get(me.publicKey.toString('hex'));
      if (!mine || !r.policy.audienceReaders(space).has(mine)) return null;
      const want = this.sealFor(r, space);
      const boxes = await this.mine();
      const keys = this.keysOf(r, space, await this.records(space));
      const lost = (e: { id: string }) => keys.sealedForNone(e.id) && !this.keyOf(keys, e.id, boxes);
      const heads = keys.heads().filter((e) => !lost(e));
      const allTips = keys.tips();
      let tips = allTips.filter((e) => !lost(e));
      // Only such epochs left: from the latest that open here, if any does.
      if (!heads.length && !tips.length && allTips.length) {
        const open = keys.allEpochs().filter((e) => this.keyOf(keys, e.id, boxes));
        const followed = new Set(open.flatMap((e) => e.after));
        tips = open.filter((e) => !followed.has(e.id));
        if (!tips.length) return this.waits(space);
        this.ctx.log(`peers: the latest key of space ${space.slice(0, 8)}… is sealed for no one: a new one made`);
      }
      const openAll = (list: { id: string }[]) => list.map((h) => ({ id: h.id, key: this.keyOf(keys, h.id, boxes) })).filter((h): h is { id: string; key: EpochKey } => !!h.key);
      const opened = openAll(heads);
      const openedTips = openAll(tips);
      // Its lockbox not come yet: waited for, not a new start that would leave the history behind.
      if (heads.length && !opened.length) return this.waits(space);
      if (!heads.length && tips.length && !openedTips.length) return this.waits(space);
      const still = this.still(r, space);
      // Not to those withheld from (1039); they count as readers still for whether a new epoch is due, below.
      const not = this.notSealedTo(r, space);
      // This device's own key, of a reader's device whether its identity has named it or not (below).
      const device = await this.deviceSeal();
      const fresh = opened.filter((h) => [...keys.sealedFor(h.id)].every((b) => want.has(b) || still.has(b) || b === device?.id));
      const made: SpaceKeyRecord[] = [];
      let chosen: { id: string; key: EpochKey; sealed: Set<string> };
      if (!heads.length || !fresh.length || (heads.length > 1 && opened.length === heads.length)) {
        // Never an epoch this device could not open once the app starts again: where nothing it is sealed to is a key
        // this device has (its identity has named none yet, or it waits for its person's), sealed to its own key too.
        const opens = boxes.some((b) => ((id) => want.has(id) && !not.has(id))(lockboxFor(b.publicKey.toString('hex'))));
        if (!opens && !device) return this.waits(space);
        const earlier = [...new Map([...opened, ...openedTips].map((e) => [e.id, e])).values()];
        const { epoch, key } = makeEpoch(this.ctx.workspace(), space, me, earlier);
        made.push(epoch);
        this.opened.set(epoch.id, key);
        chosen = { id: epoch.id, key, sealed: new Set() };
        if (!opens && device) {
          made.push(makeLockbox(this.ctx.workspace(), space, epoch.id, key, device.key, me));
          chosen.sealed.add(device.id);
        }
      } else chosen = { ...fresh[0]!, sealed: keys.sealedFor(fresh[0]!.id) };
      for (const [id, b] of want) if (!chosen.sealed.has(id) && !not.has(id)) made.push(makeLockbox(this.ctx.workspace(), space, chosen.id, chosen.key, b, me));
      if ((await this.keep(made)).length) this.sayAll();
      this.waiting.delete(space);
      return { epoch: chosen.id, key: chosen.key };
    });
  }

  /** Whether a pass of sealToNamed waits its turn: asked again meanwhile, it is that one. */
  private sealingToNamed = false;

  /**
   * Each space's latest epochs this device opens, sealed to a reader's key named since that has none of them (1041, 2a:
   * a person's own key as their identity first names it, or makes it anew; 0871: a key not yet known here as an epoch
   * was made would otherwise wait for the next sealing), as prepare seals them, where every key they are sealed for
   * still reads. Done as the members change (one of them may name a key); how many lockboxes were made.
   */
  async sealToNamed(): Promise<number> {
    if (this.sealingToNamed) return 0;
    this.sealingToNamed = true;
    return this.serial(async () => {
      this.sealingToNamed = false;
      const r = await this.readers();
      const me = await this.ctx.signingKeyNow();
      const mine = r.personOfKey.get(me.publicKey.toString('hex'));
      if (!mine) return 0;
      const boxes = await this.mine();
      // Its own key, which an epoch it made may be sealed to alone until its person's is named (prepare).
      const device = await this.deviceSeal();
      const made: SpaceKeyRecord[] = [];
      for (const space of new Set((await this.records()).map((x) => x.space))) {
        if (!r.policy.audienceReaders(space).has(mine)) continue;
        const want = this.sealFor(r, space);
        const not = this.notSealedTo(r, space);
        const keys = this.keysOf(r, space, await this.records(space));
        const still = this.still(r, space);
        for (const h of keys.heads()) {
          const sealed = keys.sealedFor(h.id);
          if (![...sealed].every((b) => want.has(b) || still.has(b) || b === device?.id)) continue;
          const lacking = [...want].filter(([id]) => !sealed.has(id) && !not.has(id));
          if (!lacking.length) continue;
          const key = this.keyOf(keys, h.id, boxes);
          if (!key) continue;
          for (const [, b] of lacking) made.push(makeLockbox(this.ctx.workspace(), space, h.id, key, b, me));
        }
      }
      if ((await this.keep(made)).length) this.sayAll();
      return made.length;
    });
  }

  /** An epoch's key, opened with this device's box key or X-Wing key (and `also`: a backup key in hand); null where none opens it. */
  async open(space: string, epoch: string, also: BoxPair[] = []): Promise<EpochKey | null> {
    const known = this.opened.get(epoch);
    if (known) return known;
    const r = await this.readers();
    return this.keyOf(this.keysOf(r, space, await this.records(space)), epoch, [...(await this.mine()), ...also]);
  }

  /**
   * A space's key sealed for an invite link's own key (0757: the everyone-space's, a link's `historyKey`): the epoch to
   * seal under now, ready as for a pack, given a lockbox for `forKey` (an X-Wing key, so that carriers keep it and pass it
   * on). The next sealing makes a new epoch, as one is sealed for a key that reads nothing (prepare): what is written
   * after the link is not opened by it. Whether it was sealed (this device's person reads the space, and its key is here).
   */
  async sealForLink(space: string, forKey: string): Promise<boolean> {
    const ready = await this.prepare(space);
    if (!ready) return false;
    return this.serial(async () => {
      const made = [makeLockbox(this.ctx.workspace(), space, ready.epoch, ready.key, forKey, await this.ctx.signingKeyNow())];
      if ((await this.keep(made)).length) this.sayAll();
      return true;
    });
  }

  /**
   * A space's key taken from an invite link's own key (0757): each epoch sealed for `link` opened with it, and sealed for
   * this device (its X-Wing key: sealOfMine), so that it opens them, and all before
   * them, from then on, as a reader's device does. Whether any opened.
   */
  fromLink(space: string, link: BoxPair): Promise<boolean> {
    return this.serial(async () => {
      const r = await this.readers();
      const me = await this.ctx.signingKeyNow();
      const mine = r.personOfKey.get(me.publicKey.toString('hex'));
      if (!mine || !r.policy.audienceReaders(space).has(mine)) return false;
      const boxes = await this.mine();
      const mySeal = this.sealOfMine(r, me, boxes);
      if (!mySeal) return false;
      const keys = this.keysOf(r, space, await this.records(space));
      const forLink = lockboxFor(link.publicKey.toString('hex'));
      const made: SpaceKeyRecord[] = [];
      let any = false;
      for (const e of keys.allEpochs()) {
        if (!keys.sealedFor(e.id).has(forLink)) continue;
        const key = this.keyOf(keys, e.id, [link]);
        if (!key) continue;
        any = true;
        if (!keys.sealedFor(e.id).has(lockboxFor(mySeal))) made.push(makeLockbox(this.ctx.workspace(), space, e.id, key, mySeal, me));
      }
      if ((await this.keep(made)).length) this.sayAll();
      return any;
    });
  }

  /**
   * What this device and another share of each space (0755), by space: `true`, all of it, where both their persons read
   * it; `false`, what carriers keep (carriable), where in a sealed workspace one of the two does not (it may carry);
   * none where the workspace is not sealed and they do not both read it. Of the spaces this device holds keys of, or its
   * person reads (holding none yet: so that a device that has just learned of a space asks for what the other holds).
   */
  private async sharedWith(device: string, r: Readers): Promise<Map<string, boolean>> {
    const person = this.ctx.personOfDevice(device);
    const out = new Map<string, boolean>();
    const sealed = this.ctx.sealed();
    if (!person && !sealed) return out;
    const me = r.personOfKey.get((await this.ctx.signingKeyNow()).publicKey.toString('hex'));
    const reads = (who: string | null | undefined, space: string) => !!who && r.policy.audienceReaders(space).has(who);
    const share = (space: string) => {
      if (out.has(space)) return;
      if (reads(person, space) && reads(me, space)) out.set(space, true);
      else if (sealed && this.ctx.sealedSpace(space)) out.set(space, false);
    };
    for (const x of await this.records()) share(x.space);
    for (const space of r.policy.sealedSpaces()) if (reads(me, space)) share(space);
    return out;
  }

  /** What of a space's records goes between two devices: all, or what carriers keep. */
  private async view(space: string, all: boolean): Promise<SpaceKeyRecord[]> {
    const records = await this.records(space);
    return all ? records : records.filter(carriable);
  }

  /** Say to a device let in what this one holds of each space they share (a hash of each). */
  async say(link: PeerLink): Promise<void> {
    if (!link.accepted || link.closed || this.ctx.listeningOut()) return;
    const r = await this.readers();
    const have: Record<string, string> = {};
    for (const [space, all] of await this.sharedWith(link.key, r)) have[space] = spaceDigest(await this.view(space, all));
    if (Object.keys(have).length) link.send({ type: 'space-keys', have });
  }

  /** What each device last said it holds of each space (a hash of each): what `heldBy` goes by. */
  private readonly heard = new WeakMap<PeerLink, Map<string, string>>();

  /** Whether a device has said it holds all that this one does of the spaces they share (1132). */
  async heldBy(link: PeerLink): Promise<boolean> {
    const said = this.heard.get(link);
    for (const [space, all] of await this.sharedWith(link.key, await this.readers())) {
      const mine = await this.view(space, all);
      if (mine.length && said?.get(space) !== spaceDigest(mine)) return false;
    }
    return true;
  }

  /** Say it to every device let in: after this one's records changed. */
  sayAll(): void {
    for (const link of this.ctx.links()) void this.say(link).catch((e: Error) => this.ctx.log(`peers: could not say space keys: ${e.message}`));
  }

  /**
   * What a device said of space keys: records, kept where they are of a space this device's person reads, from a device
   * whose person reads it too (and so passed on among readers alone), or carriable ones from any device of a sealed
   * workspace (0755); and carriable ones of the spaces it does not read where it carries, made by a reader's key. Then
   * said to the others. And what it holds, answered with this device's records where they differ (what the two share),
   * and with what this one holds where it is not itself an answer.
   */
  take(link: PeerLink, m: KeysMessage): Promise<void> {
    return this.serial(async () => {
      const person = this.ctx.personOfDevice(link.key);
      const sealed = this.ctx.sealed();
      if (!person && !sealed) return;
      const r = await this.readers();
      const me = r.personOfKey.get((await this.ctx.signingKeyNow()).publicKey.toString('hex'));
      const reads = (who: string | null | undefined, space: string) => !!who && r.policy.audienceReaders(space).has(who);
      const madeByReader = (x: SpaceKeyRecord) => reads(r.personOfKey.get(x.by), x.space);
      // Or by a key a reader's once (0806): what a device made while it was theirs, before it was revoked or left behind in
      // a recovery, which a carrier kept as a reader's then. A reader takes it, so that after a recovery that let go of
      // every device that read a space, the space opens from a carrier; a key no one's opens nothing that is not its
      // epoch's (a lockbox's key is checked against its epoch's name), and makes no head to seal under (SpaceKeys).
      // Carriers keep only what a reader's key made, so nothing it made after reaches a reader through them.
      const madeByReaderOnce = (x: SpaceKeyRecord) => madeByReader(x) || reads(r.onceOfKey?.get(x.by), x.space);
      const keeps = (x: SpaceKeyRecord) => {
        const carried = sealed && this.ctx.sealedSpace(x.space);
        if (reads(me, x.space)) return reads(person, x.space) || (carried && carriable(x) && madeByReaderOnce(x));
        return carried && this.ctx.carries() && carriable(x) && madeByReader(x);
      };
      if (m.records?.length) {
        const taken: SpaceKeyRecord[] = [];
        for (const v of m.records.slice(0, MOST_SPACE_KEY_RECORDS)) {
          const x = readSpaceKeyRecord(v);
          if (x && x.workspace === this.ctx.workspace() && keeps(x)) taken.push(x);
        }
        if ((await this.keep(taken)).length) this.sayAll();
      }
      // Listening as out, this device answers nothing: what was said is asked again once it is in (sayKeys).
      if (m.have && !this.ctx.listeningOut()) {
        const differ: Record<string, string> = {};
        const send: SpaceKeyRecord[] = [];
        const heard = this.heard.get(link) ?? new Map<string, string>();
        this.heard.set(link, heard);
        for (const [space, digest] of Object.entries(m.have).slice(0, 10_000)) {
          if (!/^[0-9a-f]{32}$/.test(space)) continue;
          heard.set(space, digest);
          const all = reads(person, space) && reads(me, space);
          // Not sealed: among readers alone. Sealed: what carriers keep, where this device reads the space or carries.
          if (!all && !(sealed && this.ctx.sealedSpace(space) && (reads(me, space) || this.ctx.carries()))) continue;
          const mine = await this.view(space, all);
          const d = spaceDigest(mine);
          if (d === digest) continue;
          send.push(...mine);
          differ[space] = d;
        }
        for (let i = 0; i < send.length; i += PART) link.send({ type: 'space-keys', records: send.slice(i, i + PART) });
        if (!m.reply && Object.keys(differ).length) link.send({ type: 'space-keys', have: differ, reply: true });
      }
    });
  }
}
