// A workspace's space keys on this device (0073, step 2): the epochs and lockboxes it holds (spaceKeys.ts), kept in
// space-keys.json beside its records, and passed only among the devices of each space's readers. Part of a workspace's
// node (node.ts), which it reaches through KeyringContext.
//
// - **Who reads, for sealing:** a space's audience alone (Policy.audienceReaders: readers only, no server, the owner
//   where named), as 0073 decided; not today's reading, where the owner and servers read every space (0110), which
//   step 5 replaces. A reader's device seals for every device of every reader, as each person's statements for their
//   devices name their box keys, and for each reader's backup key.
// - **Passed only among readers' devices:** a device says to each device whose person reads a space a hash of what it
//   holds of it, and sends its records where the other's differ (as gossip.ts does for the workspace's records); it
//   takes them only from such a device. A carrier needs none.
// - **Made only when asked** (prepare): before sealing, by a reader's device. Nothing seals with them yet (step 3), so
//   nothing asks in the app: until then they are made by the tests alone.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writePrivate } from '../keys.js';
import { serialQueue } from '../serial.js';
import type { Identity } from './identity.js';
import type { ControlMessage, PeerLink } from './link.js';
import type { Policy } from './policy.js';
import { makeEpoch, makeLockbox, readSpaceKeyRecord, spaceDigest, spaceKeyRecordKey, SpaceKeys, type BoxPair, type SpaceKeyRecord } from './spaceKeys.js';
import type { EpochKey } from '../signer.js';
import type { SigningKey } from '../signer.js';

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
  links(): Iterable<PeerLink>;
  signingKeyNow(): Promise<SigningKey>;
  /** This device's box key (boxKey.ts). */
  box(): Promise<BoxPair>;
  /** Records came or were made here: what waited for a key may open now (sealedPacks.ts). */
  changed?(): void;
  log(m: string): void;
}

type KeysMessage = Extract<ControlMessage, { type: 'space-keys' }>;

/** Who reads each space for sealing, and who each signing key is: worked out once for each question. */
interface Readers {
  policy: Policy;
  people: Map<string, { boxes: string[]; backup: string | null }>;
  personOfKey: Map<string, string>;
}

export class SpaceKeyring {
  private held: Map<string, SpaceKeyRecord> | null = null;
  /** Keys opened here, by epoch: never written down (0073: they open what is sealed, and are opened again in microseconds). */
  private readonly opened = new Map<string, EpochKey>();
  private readonly serial = serialQueue();

  constructor(private readonly ctx: KeyringContext) {}

  private get file(): string {
    return join(this.ctx.stateDir(), 'space-keys.json');
  }

  private async load(): Promise<Map<string, SpaceKeyRecord>> {
    if (this.held) return this.held;
    const held = new Map<string, SpaceKeyRecord>();
    try {
      const raw = JSON.parse(await readFile(this.file, 'utf8')) as { records?: unknown[] };
      // Read again as any is: checked for its shape and signature.
      for (const v of raw.records ?? []) {
        const r = readSpaceKeyRecord(v);
        if (r && r.workspace === this.ctx.workspace()) held.set(spaceKeyRecordKey(r), r);
      }
    } catch {
      // None yet, or not readable: none.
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
    const [policy, sealing] = await Promise.all([this.ctx.identity.policy(), this.ctx.identity.sealing()]);
    return { policy, ...sealing };
  }

  /** The box keys a space's key is sealed for: each reader's devices', and each reader's backup key. */
  private sealFor(r: Readers, space: string): Set<string> {
    const out = new Set<string>();
    for (const person of r.policy.audienceReaders(space)) {
      const p = r.people.get(person);
      for (const b of p?.boxes ?? []) out.add(b);
      if (p?.backup) out.add(p.backup);
    }
    return out;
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
   * or none of the latest epochs opens here yet (its lockbox not come).
   */
  prepare(space: string): Promise<{ epoch: string; key: EpochKey } | null> {
    return this.serial(async () => {
      const r = await this.readers();
      const me = await this.ctx.signingKeyNow();
      const mine = r.personOfKey.get(me.publicKey.toString('hex'));
      if (!mine || !r.policy.audienceReaders(space).has(mine)) return null;
      const want = this.sealFor(r, space);
      const box = await this.ctx.box();
      const keys = this.keysOf(r, space, await this.records(space));
      const heads = keys.heads();
      const tips = keys.tips();
      const openAll = (list: { id: string }[]) => list.map((h) => ({ id: h.id, key: this.keyOf(keys, h.id, [box]) })).filter((h): h is { id: string; key: EpochKey } => !!h.key);
      const opened = openAll(heads);
      const openedTips = openAll(tips);
      // Its lockbox not come yet: waited for, not a new start that would leave the history behind.
      if (heads.length && !opened.length) return null;
      if (!heads.length && tips.length && !openedTips.length) return null;
      const fresh = opened.filter((h) => [...keys.sealedFor(h.id)].every((b) => want.has(b)));
      const made: SpaceKeyRecord[] = [];
      let chosen: { id: string; key: EpochKey; sealed: Set<string> };
      if (!heads.length || !fresh.length || (heads.length > 1 && opened.length === heads.length)) {
        const earlier = [...new Map([...opened, ...openedTips].map((e) => [e.id, e])).values()];
        const { epoch, key } = makeEpoch(this.ctx.workspace(), space, me, earlier);
        made.push(epoch);
        this.opened.set(epoch.id, key);
        chosen = { id: epoch.id, key, sealed: new Set() };
      } else chosen = { ...fresh[0]!, sealed: keys.sealedFor(fresh[0]!.id) };
      for (const b of want) if (!chosen.sealed.has(b)) made.push(makeLockbox(this.ctx.workspace(), space, chosen.id, chosen.key, b, me));
      if ((await this.keep(made)).length) this.sayAll();
      return { epoch: chosen.id, key: chosen.key };
    });
  }

  /** An epoch's key, opened with this device's box key (and `also`: a backup key in hand); null where none opens it. */
  async open(space: string, epoch: string, also: BoxPair[] = []): Promise<EpochKey | null> {
    const known = this.opened.get(epoch);
    if (known) return known;
    const r = await this.readers();
    return this.keyOf(this.keysOf(r, space, await this.records(space)), epoch, [await this.ctx.box(), ...also]);
  }

  /**
   * After a recovery (0073: the backup key): each space's heads opened with the backup key in hand, and sealed for this
   * device's box key where its person reads, so that it opens them, and all before them, from then on. How many spaces.
   */
  recover(backup: BoxPair): Promise<number> {
    return this.serial(async () => {
      const r = await this.readers();
      const me = await this.ctx.signingKeyNow();
      const mine = r.personOfKey.get(me.publicKey.toString('hex'));
      const box = await this.ctx.box();
      const myBox = box.publicKey.toString('hex');
      const made: SpaceKeyRecord[] = [];
      let spaces = 0;
      for (const space of new Set((await this.records()).map((x) => x.space))) {
        if (!mine || !r.policy.audienceReaders(space).has(mine)) continue;
        const keys = this.keysOf(r, space, await this.records(space));
        let any = false;
        for (const h of new Map([...keys.heads(), ...keys.tips()].map((e) => [e.id, e])).values()) {
          const key = this.keyOf(keys, h.id, [box, backup]);
          if (!key) continue;
          any = true;
          if (!keys.sealedFor(h.id).has(myBox)) made.push(makeLockbox(this.ctx.workspace(), space, h.id, key, myBox, me));
        }
        if (any) spaces++;
      }
      if ((await this.keep(made)).length) this.sayAll();
      return spaces;
    });
  }

  /**
   * The spaces a device's person reads that this device holds keys of, or that this device's person reads too (holding
   * none yet: so that a device that has just learned of a space asks for what the other holds of it).
   */
  private async sharedWith(device: string, r: Readers): Promise<Set<string>> {
    const person = this.ctx.personOfDevice(device);
    const out = new Set<string>();
    if (!person) return out;
    const me = r.personOfKey.get((await this.ctx.signingKeyNow()).publicKey.toString('hex'));
    const both = (space: string) => r.policy.audienceReaders(space).has(person);
    for (const x of await this.records()) if (!out.has(x.space) && both(x.space)) out.add(x.space);
    if (me) for (const space of r.policy.spaces.keys()) if (!out.has(space) && both(space) && r.policy.audienceReaders(space).has(me)) out.add(space);
    return out;
  }

  /** Say to a device let in what this one holds of each space its person reads (a hash of each). */
  async say(link: PeerLink): Promise<void> {
    if (!link.accepted || link.closed) return;
    const r = await this.readers();
    const have: Record<string, string> = {};
    for (const space of await this.sharedWith(link.key, r)) have[space] = spaceDigest(await this.records(space));
    if (Object.keys(have).length) link.send({ type: 'space-keys', have });
  }

  /** Say it to every device let in: after this one's records changed. */
  sayAll(): void {
    for (const link of this.ctx.links()) void this.say(link).catch((e: Error) => this.ctx.log(`peers: could not say space keys: ${e.message}`));
  }

  /**
   * What a device said of space keys: records, kept where they are of a space its person reads (and so passed on among
   * readers alone), then said to the others; and what it holds, answered with this device's records where they differ,
   * and with what this one holds where it is not itself an answer.
   */
  take(link: PeerLink, m: KeysMessage): Promise<void> {
    return this.serial(async () => {
      const person = this.ctx.personOfDevice(link.key);
      if (!person) return;
      const r = await this.readers();
      const reads = (space: string) => r.policy.audienceReaders(space).has(person);
      if (m.records?.length) {
        const taken: SpaceKeyRecord[] = [];
        for (const v of m.records.slice(0, MOST_SPACE_KEY_RECORDS)) {
          const x = readSpaceKeyRecord(v);
          if (x && x.workspace === this.ctx.workspace() && reads(x.space)) taken.push(x);
        }
        if ((await this.keep(taken)).length) this.sayAll();
      }
      if (m.have) {
        const differ: Record<string, string> = {};
        const send: SpaceKeyRecord[] = [];
        for (const [space, digest] of Object.entries(m.have).slice(0, 10_000)) {
          if (!/^[0-9a-f]{32}$/.test(space) || !reads(space)) continue;
          const mine = await this.records(space);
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
