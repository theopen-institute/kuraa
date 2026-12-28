// The settings key, from one computer of yours to another (decision 0454; 0453, M2 and M3). What is sealed in your
// settings' store (credentials, your workspaces, your servers) is sealed with one key, the settings key (sealing.ts),
// which no server device, server or backup has. Each computer of yours says in the store where to seal it to it: its box key
// (X25519), signed by its signing key; any computer that has the key seals it to every box of a signing key your
// identity vouched for, held by no server, so the key reaches each without the identity's key.
//
// - It stays: no removal and no recovery makes it anew (1058), so a device of yours removed keeps the key as it had it.
//   One is made where your store says none yet, and by a device recovered with nothing that could not take the one
//   said with your backup key in time (takeWithBackup): it has no other way to a key.
// - Where the store says another key than this computer's (two made one at once; a Kuraa from before made one anew
//   after a removal), the store's says which (the later), and the other takes it once it is sealed to it, sealing
//   again what it sealed with its own; the old key is kept on each (the ring), to open what it sealed until then.
// - A computer whose box the store has none of yet, or that no computer has sealed the key to yet (its signing key not
//   yet known to any workspace here as yours), waits: each computer seals as your settings change.
//
// Who says so (0655). A server device writes to your settings' store too, and its server could write anything there; so what is
// taken from the store is a computer of yours' word, checked here against your keys now (`mine`), never the store's:
// - The key sealed with now is signed by the computer that said so, with the time it is dated by: taken only where
//   that computer is this one or yours. One said by another is not taken. It is written over with this computer's
//   (0661) where it is surely no computer's word: its signature not its key's, or its key known here to be no computer
//   of yours (a server's, cut, revoked). Else (where your keys here are behind, it may be a computer of yours this one
//   does not know yet) this computer waits. One from before 0655, unsigned, is signed again where it names this
//   computer's key, written over where it is dated since your computers sign what they write (0661), else waited on.
// - What is sealed to a computer is signed by the computer that sealed it, with the box it was sealed to: opened only
//   where that computer is this one or yours, and sealed again where it was sealed to a box no longer the computer's.
// - A key this computer replaced is never taken again: where the store names one, this computer says its own, later.
//   So a computer of yours whose key is behind brings no key back.
//
// The key to seal with (0660):
// - Which key anything is sealed with now is this class's to say (`sealKeyNow`): the key the store says, where this
//   computer has it; a first key, made here, only where the store says none yet; else none, and nothing is sealed
//   until the key is sealed to this computer (a key of its own would be one the others cannot open).
//
// Sealed to your backup too (0806, step 1): to your backup key's X-Wing half, where it is named (backupXwing.ts), as the
// key said now changes, by any computer of yours that has it, signed as what is sealed to a computer is
// (`settings-key-backup`). So your recovery key alone opens any copy of your store (openWithBackup): never a key sealed
// to it by any but a computer of yours.
import crypto from 'hypercore-crypto';
import { randomBytes } from './base/crypto.js';
import { boxText, sealedForText, settingsKeyNowText } from '@kuraa-writer/kernel/signed';
import { boxKeys, openSealedTo, sealToKey, xwingKeys } from './boxKey.js';
import { xwingWord } from './peers/index.js';
import { ensureSealKey, keepSealKey, keyId, readSealKey, sealKeys } from './settingsRing.js';
import type { BoxSaid, KeysChange, SealedFor, StoredKeys } from './you.js';
import { signHex, type SigningKey } from './signer.js';

/** What a computer's signing key signs to say its box key is where to seal to it. */
export const boxMessage = (box: string) => Buffer.from(boxText(box));

/** What a computer's signing key signs to say which settings key is sealed with now (0655). */
export const keyNowMessage = (id: string, by: string, at: number) => Buffer.from(settingsKeyNowText(id, by, at));

/** What a computer's signing key signs for the settings key it sealed to another's box (0655). */
export const sealedForMessage = (to: string, box: string, id: string, sealed: string) => Buffer.from(sealedForText(to, box, id, sealed));

const verify = (message: Buffer, sig: string, key: string) => crypto.verify(message, Buffer.from(sig, 'hex'), Buffer.from(key, 'hex'));

/** Each box key your store says, by the signing key that signed it, where its signature holds (0702: a device's statement names it). */
export function boxesSaid(stored: StoredKeys): Record<string, string> {
  return Object.fromEntries(Object.entries(stored.boxes).filter(([sig, b]) => verify(boxMessage(b.box), b.proof, sig)).map(([sig, b]) => [sig, b.box]));
}

/** A signing key that is this computer's, or yours now (`mine`; null: not known here, so none but this computer's). */
const ours = (key: string, me: string, mine: Set<string> | null) => key === me || !!mine?.has(key);

/** Whether the key the store says is sealed with now is a computer of yours' word (0655): signed, by this one or yours. */
export function currentSaid(current: StoredKeys['current'], me: string, mine: Set<string> | null): boolean {
  return !!current?.sig && ours(current.by, me, mine) && verify(keyNowMessage(current.id, current.by, current.at), current.sig, current.by);
}

/**
 * Whether what is sealed to `to` is the key `id`, sealed to `box` (the box `to` says now), or to `xwing` (the X-Wing key
 * your identity named for it: 0755), by a computer of yours (0655): signed by the computer that sealed it, this one or yours.
 */
export function sealedBy(entry: SealedFor | undefined, to: string, box: string | undefined, id: string, me: string, mine: Set<string> | null, xwing?: string | null): boolean {
  if (!entry || !box || entry.id !== id || !entry.box || !(entry.box === box || (!!xwing && entry.box === xwing)) || !entry.by || !entry.sig) return false;
  return ours(entry.by, me, mine) && verify(sealedForMessage(to, entry.box, id, entry.sealed), entry.sig, entry.by);
}

/**
 * Where the settings key is sealed to each computer of yours (0755, 0871): to the X-Wing key your identity named for it,
 * safe from a quantum computer; a computer whose X-Wing key is not named yet waits (null), sealed to in your identity's
 * next act.
 */
interface Seals {
  /** The key to seal to for each signing key, null to wait. */
  to: Map<string, string | null>;
  /**
   * The X-Wing key what is sealed to each may already be sealed to (sealedBy's `xwing`): the one your identity named for
   * it, else the one it says, as a computer of yours that knew it named sealed it (one whose view here is behind takes it).
   */
  accept: ReadonlyMap<string, string>;
}

/** What `settings-key-backup` is signed as (sealedForMessage's `to`): your backup, no computer. */
const BACKUP = 'backup';

/** Whether what is sealed to your backup is the key `id`, sealed to `xwing`, by a computer of yours (0806). */
export function backupSealedBy(entry: StoredKeys['backup'], xwing: string, id: string, me: string, mine: Set<string> | null): boolean {
  if (!entry || entry.id !== id || entry.box !== xwing) return false;
  return ours(entry.by, me, mine) && verify(sealedForMessage(BACKUP, entry.box, id, entry.sealed), entry.sig, entry.by);
}

/**
 * The settings key said now, opened with your backup key's X-Wing half in hand (0806: made again from the recovery key),
 * where a computer of yours (`mine`) sealed it there; null where none did, or it does not open.
 */
export function openWithBackup(stored: StoredKeys, backup: { publicKey: Buffer; secretKey: Buffer }, mine: Set<string>): Buffer | null {
  const id = stored.current?.id;
  if (!id || !backupSealedBy(stored.backup, backup.publicKey.toString('hex'), id, '', mine)) return null;
  const key = openSealedTo(backup, stored.backup!.sealed, 'kuraa-settings-key');
  return key && keyId(key) === id ? key : null;
}

/** Your settings' store, as far as the settings key goes (the hub's YouKeeper): null where it is not open here. */
export interface KeyStore {
  keys(): Promise<StoredKeys | null>;
  changeKeys(change: KeysChange): Promise<void>;
}

export interface SettingsKeysOptions {
  store: () => KeyStore | null;
  /** This computer's signing key (as you, here). */
  signing: () => Promise<SigningKey>;
  /** Whose keys these are, by their identity's file (person.ts; 0479: each hub's own). Default: personFile(). */
  person?: string;
  /**
   * The signing keys that are yours now: vouched for by your identity, not revoked nor cut, held by no server (a server device's
   * key is the server's to use). Null where your identity is not here.
   */
  mine: () => Promise<Set<string> | null>;
  /**
   * Where to seal to each of those keys (0708): the box keys your identity named for it in its statement as a device.
   * A box a computer says in the store is sealed to only where its statement names it, so a signing key alone (taken
   * from a device, or a server's) cannot name a box of its own choosing and be sealed the key. Null: none known.
   */
  stated: () => Promise<ReadonlyMap<string, ReadonlySet<string>> | null>;
  /**
   * The X-Wing key your identity named for each of your signing keys (0755: who.ts's xwings), as the workspaces here have
   * it; never one a device says of itself. None: none known (sealed to box keys alone).
   */
  xwings?: () => Promise<ReadonlyMap<string, string> | null>;
  /**
   * The signing keys known here to have been yours and to be yours no longer, or never yours to seal to: held by a
   * server (a server device's), cut, revoked (0661: a key said by one of them is written over; 0806: what one of them
   * sealed to your backup while yours is taken). None: an empty set.
   */
  cut?: () => Promise<Set<string>>;
  /**
   * Your backup key's X-Wing half (0806), as your backup key named it for the backup key your identity's log names now:
   * the settings key is sealed to it too. None, or null: not named (yet), sealed to your computers alone.
   */
  backup?: () => Promise<string | null>;
  /** The key changed here: what this computer opens sealed again with it. */
  changed: () => Promise<void>;
  log: (m: string) => void;
}

/** How long after a sync that failed it is tried again (0660). */
const RETRY_MS = 60_000;
/** How long your backup key's half is held after a recovery, for your store to arrive (0806, step 3). */
const BACKUP_HELD_MS = 30 * 60_000;

export class SettingsKeys {
  private running: Promise<void> = Promise.resolve();
  private again = false;
  private busy = false;
  /** A sync that failed (the store not written), tried again (0660). */
  private retry: ReturnType<typeof setTimeout> | undefined;
  /** Your backup key's X-Wing half after a recovery here (recoveredWith), and until when it is held. */
  private recovered: { pair: { publicKey: Buffer; secretKey: Buffer }; until: number } | null = null;

  constructor(private readonly o: SettingsKeysOptions) {}

  /**
   * The key to seal with now (0660), or null: none where your store is not open here, or where it says a key this
   * computer has not (yet): sealed to it, it is taken as the store changes, and what waits is sealed then (`changed`).
   * Where the store says none yet, this computer's, made where it has none, and said there. Never waits for `sync`,
   * which may be what asks (its `changed`).
   */
  async sealKeyNow(): Promise<Buffer | null> {
    const store = this.o.store();
    const stored = await store?.keys();
    if (!store || !stored) return null;
    const key = await readSealKey(this.o.person);
    if (!stored.current) {
      if (key) return key;
      const made = await ensureSealKey(this.o.person);
      this.o.log(`your settings' key: made here, the first of your computers to seal anything`);
      void this.sync();
      return made;
    }
    return key && keyId(key) === stored.current.id ? key : null;
  }

  /** The store and this computer made to agree on the key, and it sealed to each computer of yours that lacks it: once at a time. */
  sync(): Promise<void> {
    if (this.busy) {
      this.again = true;
      return this.running;
    }
    this.busy = true;
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.syncNow().catch((e: Error) => {
            this.o.log(`your settings' key: ${e.message}; tried again in a minute`);
            this.retryLater();
          });
        } while (this.again);
      } finally {
        this.busy = false;
      }
    })();
    return this.running;
  }

  private retryLater(): void {
    if (this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = undefined;
      void this.sync();
    }, RETRY_MS);
    this.retry.unref?.();
  }

  /** No more tries (the hub closing). */
  close(): void {
    clearTimeout(this.retry);
    this.retry = undefined;
    this.dropBackup();
  }

  private async syncNow(): Promise<void> {
    const store = this.o.store();
    const stored = await store?.keys();
    if (!store || !stored) return;
    const signing = await this.o.signing();
    const me = signing.publicKey.toString('hex');
    const mine = await this.o.mine();
    // Recovered on a device that had nothing (0806, step 3): the key said now taken with your backup key's X-Wing half,
    // so what was sealed with it opens here. Waited for while your store, or your workspaces saying whose the computer
    // that sealed it was, are still on their way.
    if (!(await this.takeWithBackup(store, stored, signing, mine))) return;
    const cut = (await this.o.cut?.()) ?? new Set<string>();
    const box = await boxKeys(this.o.person);
    const boxHex = box.publicKey.toString('hex');
    const change: KeysChange = {};
    // Where to seal to this computer: its box key, and its X-Wing key with its word for it (0755), for your identity's
    // holder to name.
    const ownBox = await this.boxSaid(signing, stored.boxes[me]);
    if (ownBox) change.boxes = { [me]: ownBox };
    const ring = await sealKeys(this.o.person);
    let key = (await readSealKey(this.o.person)) ?? null;
    const replaced = new Set(ring.slice(key ? 1 : 0).map((k) => keyId(k)));
    const current = stored.current;
    let resealed = false;
    const sayOurs = () => {
      if (key) change.current = this.keyNow(key, signing, stored);
    };
    if (!current) {
      // None said yet (or none of its form: one unsigned, from before 0655, too): this computer's, where it has one.
      sayOurs();
    } else if (!currentSaid(current, me, mine)) {
      // Said by no computer of yours this one knows: not taken. Written over where it is no computer's word (0661): its
      // signature not its signing key's, or that key known here to be no computer of yours (a server's, cut, revoked),
      // which would otherwise hold every computer of yours to a key none has. Else waited on: it may be a computer of
      // yours this one does not know yet.
      const no = !verify(keyNowMessage(current.id, current.by, current.at), current.sig, current.by) || cut.has(current.by);
      if (key && no) {
        this.o.log(`your settings' key: the one said now is said by no computer of yours; this computer's said over it`);
        sayOurs();
      } else this.o.log(`your settings' key: the one said now is not said by a computer of yours this one knows; waiting`);
    } else if (key && keyId(key) === current.id) {
      // As here.
    } else if (replaced.has(current.id)) {
      // One this computer replaced: never again. Its own said after it, and what waited for it sealed (0660).
      this.o.log(`your settings' key: the one said now was replaced here; this computer's said again`);
      sayOurs();
      resealed = true;
    } else {
      // Another key is sealed with now: the one a computer of yours sealed to this one.
      key = await this.take(stored, me, box, mine);
    }
    const seals = await this.seals(stored, mine, me, boxHex, ownBox?.xwing ?? stored.boxes[me]?.xwing);
    if (key) Object.assign(change, { sealedFor: await this.sealedFor(stored, key, signing, boxHex, mine, seals) });
    // To your backup's X-Wing half (0806), where this is the key said now, or said here now.
    if (key && ((current && keyId(key) === current.id && currentSaid(current, me, mine)) || change.current)) {
      const b = await this.backupEntry(stored, key, signing, mine);
      if (b) change.backup = b;
    }
    if (change.boxes || change.current || change.backup || Object.keys(change.sealedFor ?? {}).length) await store.changeKeys(change);
    if (resealed && change.current) await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
  }

  /** This computer's word that `key` is sealed with now (0655): dated after what the store has, signed with that date. */
  private keyNow(key: Buffer, signing: SigningKey, stored: StoredKeys): NonNullable<KeysChange['current']> {
    const id = keyId(key);
    const by = signing.publicKey.toString('hex');
    const at = Math.max(Date.now(), stored.currentAt + 1);
    return { id, by, at, sig: signHex('device', signing, keyNowMessage(id, by, at)) };
  }

  /** The key `seal` sealed to `to`'s box (or its X-Wing key: 0755), signed by this computer (0655). */
  private sealedEntry(to: string, box: string, key: Buffer, signing: SigningKey): Required<SealedFor> {
    const id = keyId(key);
    const sealed = sealToKey(box, key, 'kuraa-settings-key');
    return { id, sealed, box, by: signing.publicKey.toString('hex'), sig: signHex('device', signing, sealedForMessage(to, box, id, sealed)) };
  }

  /** The key sealed to your backup's X-Wing half (0806), where it is named and the store has not that already; else null. */
  private async backupEntry(stored: StoredKeys, key: Buffer, signing: SigningKey, mine: Set<string> | null): Promise<Required<SealedFor> | null> {
    const xwing = await this.o.backup?.().catch((e: Error) => (this.o.log(`your settings' key: your backup key's X-Wing half not read: ${e.message}`), null));
    if (!xwing || xwing.length !== 2432) return null;
    if (backupSealedBy(stored.backup, xwing, keyId(key), signing.publicKey.toString('hex'), mine)) return null;
    return this.sealedEntry(BACKUP, xwing, key, signing);
  }

  /**
   * Your backup key's X-Wing half, in hand after a recovery on a device that held nothing of yours (0806, step 3), until
   * the key your store says now is taken with it (takeWithBackup) or `ms` has passed: the key, opened here, opens what
   * is sealed with it, and this device seals with it from then on.
   */
  recoveredWith(backup: { publicKey: Buffer; secretKey: Buffer }, ms = BACKUP_HELD_MS): void {
    this.dropBackup();
    this.recovered = { pair: { publicKey: Buffer.from(backup.publicKey), secretKey: Buffer.from(backup.secretKey) }, until: Date.now() + ms };
    void this.sync();
  }

  private dropBackup(): void {
    this.recovered?.pair.secretKey.fill(0);
    this.recovered = null;
  }

  /**
   * The key said now taken with the backup key's half held (recoveredWith), where one is held: true to go on with the
   * sync, false to wait (tried again in a minute, and as the store or your workspaces change). Taken only where a
   * computer that is, or was, yours sealed it there: your workspaces say which those are. Not taken in time, this
   * device makes a key and says it, where it has not the one said: the one case of a new key beside a first one, as a
   * device recovered with nothing may be your only one, and with no key it would seal nothing for good. Another
   * device of yours takes it as it is sealed to it, and keeps the one before.
   */
  private async takeWithBackup(store: KeyStore, stored: StoredKeys, signing: SigningKey, mine: Set<string> | null): Promise<boolean> {
    const r = this.recovered;
    if (!r) return true;
    if (Date.now() > r.until) {
      this.dropBackup();
      const said = stored.current?.id;
      if (!said || (await sealKeys(this.o.person)).some((k) => keyId(k) === said)) return true;
      const key = randomBytes(32);
      // Kept here before the store says it, so this computer never lacks the key it said.
      await keepSealKey(key.toString('hex'), this.o.person);
      await store.changeKeys({ current: this.keyNow(key, signing, stored) });
      this.o.log(`your settings' key: not taken with your backup key in time; one made here (${keyId(key)}), and what was sealed before stays shut on this device`);
      await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
      // Again, with the store as it is now: sealed to this computer, your others and your backup.
      this.again = true;
      return false;
    }
    const id = stored.current?.id;
    // Nothing said yet: your store still on its way.
    if (!id) {
      this.retryLater();
      return false;
    }
    if ((await sealKeys(this.o.person)).some((k) => keyId(k) === id)) {
      this.dropBackup();
      return true;
    }
    const once = new Set([...(mine ?? []), ...((await this.o.cut?.()) ?? [])]);
    const key = openWithBackup(stored, r.pair, once);
    if (!key) {
      this.retryLater();
      return false;
    }
    await keepSealKey(key.toString('hex'), this.o.person);
    this.dropBackup();
    this.o.log(`your settings' key: taken with your backup key`);
    return true;
  }

  /** The key the store says is sealed with now, taken here, where a computer of yours sealed it to this one; else null. */
  private async take(stored: StoredKeys, me: string, box: Awaited<ReturnType<typeof boxKeys>>, mine: Set<string> | null): Promise<Buffer | null> {
    const id = stored.current!.id;
    const entry = stored.sealedFor[me];
    // Sealed to this computer's X-Wing key (0755); one sealed to its box key is opened no more (0871).
    const xwing = await xwingKeys(this.o.person).catch(() => null);
    const xwingHex = xwing?.publicKey.toString('hex') ?? null;
    const key = xwing && entry?.box === xwingHex && sealedBy(entry, me, box.publicKey.toString('hex'), id, me, mine, xwingHex) ? openSealedTo(xwing, entry.sealed, 'kuraa-settings-key') : null;
    if (!key || keyId(key) !== id) {
      this.o.log(`your settings' key: another computer of yours made a new one; waiting for one that has it to seal it to this one`);
      return null;
    }
    await keepSealKey(key.toString('hex'), this.o.person);
    this.o.log(`your settings' key: taken from your other computers`);
    await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
    return key;
  }

  /**
   * The key sealed to each box of yours that lacks it, as sealed by a computer of yours to the box it says now (this
   * computer's too), or to the X-Wing key your identity named for it (0755); where it lacks it, sealed as `seals` says.
   */
  private async sealedFor(stored: StoredKeys, key: Buffer, signing: SigningKey, myBox: string, mine: Set<string> | null, seals: Seals): Promise<Record<string, Required<SealedFor>>> {
    const me = signing.publicKey.toString('hex');
    const id = keyId(key);
    const out: Record<string, Required<SealedFor>> = {};
    const add = (sig: string, b: string) => {
      // To its X-Wing key alone (0871): none named, nothing, and the rest sealed all the same.
      const to = seals.to.get(sig) ?? null;
      if (sealedBy(stored.sealedFor[sig], sig, b, id, me, mine, seals.accept.get(sig))) return;
      if (to) out[sig] = this.sealedEntry(sig, to, key, signing);
      else this.o.log(`your settings' key: not sealed to ${sig.slice(0, 8)} until your identity names its X-Wing key`);
    };
    add(me, myBox);
    if (!mine) return out;
    for (const [sig, b] of this.boxesOf(stored, mine, await this.o.stated(), me)) add(sig, b);
    return out;
  }

  /**
   * Where to seal the key to this computer and each of yours (Seals): `myXwing`, the X-Wing key this computer says. The
   * computers counted are those whose box your store says, signed, by a signing key of yours, whatever your identity
   * stated for them: any of them may hold the key, and seal it again as it reads.
   */
  private async seals(stored: StoredKeys, mine: Set<string> | null, me: string, myBox: string, myXwing: string | undefined): Promise<Seals> {
    const named = (await this.o.xwings?.().catch(() => null)) ?? new Map<string, string>();
    const saysOwn = (sig: string) => (sig === me ? myXwing : stored.boxes[sig]?.xwing);
    const to = new Map<string, string | null>();
    const accept = new Map<string, string>();
    const all: [string, string][] = [[me, myBox], ...(mine ? this.boxesOf(stored, mine, await this.o.stated(), me) : [])];
    for (const [sig] of all) {
      const x = named.get(sig);
      // To its X-Wing key alone, as your identity named it and it says it (0871): a computer naming none is sealed nothing.
      to.set(sig, x && x === saysOwn(sig) ? x : null);
      const a = x ?? saysOwn(sig);
      if (a) accept.set(sig, a);
    }
    return { to, accept };
  }

  /**
   * Each box of a computer of yours but this one, as that computer's signing key signed it, and only where your
   * identity's statement for that computer names it (0708: `stated`).
   */
  private boxesOf(stored: StoredKeys, mine: Set<string>, stated: ReadonlyMap<string, ReadonlySet<string>> | null, me: string): [string, string][] {
    return Object.entries(stored.boxes)
      .filter(([sig, b]) => sig !== me && mine.has(sig) && !!stated?.get(sig)?.has(b.box) && verify(boxMessage(b.box), b.proof, sig))
      .map(([sig, b]) => [sig, b.box]);
  }

  /**
   * This computer's box entry as it is to be said (its box key, and its X-Wing key with its word), or null where `now`
   * says it already. Where the X-Wing key cannot be had here, the box alone.
   */
  private async boxSaid(signing: SigningKey, now?: BoxSaid): Promise<BoxSaid | null> {
    const box = (await boxKeys(this.o.person)).publicKey.toString('hex');
    const xwing = await xwingKeys(this.o.person).then((k) => k.publicKey.toString('hex'), (e: Error) => (this.o.log(`your settings' key: no X-Wing key here: ${e.message}`), null));
    if (now?.box === box && (xwing === null || now.xwing === xwing)) return null;
    return {
      box,
      proof: now?.box === box ? now.proof : signHex('device', signing, boxMessage(box)),
      ...(xwing !== null ? { xwing, xwingProof: now?.xwing === xwing && now.xwingProof ? now.xwingProof : xwingWord(signing, xwing) } : {}),
    };
  }
}
