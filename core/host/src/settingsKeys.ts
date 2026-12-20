// The settings key, from one computer of yours to another (decision 0454; 0453, M2 and M3). What is sealed in your
// settings' store (credentials, your workspaces, your servers) is sealed with one key, the settings key (sealing.ts),
// which no server device, server or backup has. Each computer of yours says in the store where to seal it to it: its box key
// (X25519), signed by its signing key; any computer that has the key seals it to every box of a signing key your
// identity vouched for, held by no server, so the key reaches each without the identity's key.
//
// - Made anew (`anew`) when a device of yours is removed as lost or stolen, and in a recovery: sealed to each device
//   kept, not to the one removed; what was sealed with the key before is sealed again, by each computer that opens it
//   (the old key is kept on each, to open it until then). The device removed keeps what it could already read.
// - Two computers making one at once: the store's says which (the later), and the other takes it once it is sealed to
//   it, sealing again what it sealed with its own.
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
//   So no one, not even a computer of yours whose key is behind, brings back a key a lost device had.
//
// The key to seal with, and a new one asked for (0660):
// - Which key anything is sealed with now is this class's to say (`sealKeyNow`): the key the store says, where this
//   computer has it; a first key, made here, only where the store says none yet; else none, and nothing is sealed
//   until the key is sealed to this computer (a key of its own would be one the others cannot open).
// - A new key asked for (a device of yours removed as lost or stolen, a recovery) is kept: in a file here until your
//   store is open (`settings-key-anew.json`), then in the store (`settings-key-anew`), signed by the computer asking, or
//   unsigned where a server device asks (a browser's removal there). It is made in turn with the store's other changes, by any
//   computer of yours that has the store open, and asked again until it is made: done once the key said now is said
//   after it. A server device's is taken only where each device it names is known here to be yours no longer, so a server device can ask
//   for nothing a removal did not.
//
// Sealed to your backup too (0806, step 1): to your backup key's X-Wing half, where it is named (backupXwing.ts), as the
// key said now changes, by any computer of yours that has it, signed as what is sealed to a computer is
// (`settings-key-backup`). So your recovery key alone opens any copy of your store (openWithBackup): never a key sealed
// to it by any but a computer of yours.
import crypto from 'hypercore-crypto';
import { randomBytes } from './base/crypto.js';
import { boxText, sealedForText, settingsKeyAnewText, settingsKeyNowText } from '@kuraa-writer/kernel/signed';
import { boxKeys, openSealedTo, sealToKey, xwingKeys } from './boxKey.js';
import { xwingWord } from './peers/xwingNamed.js';
import { ensureSealKey, forgetAnew, keepAnew, keepSealKey, keyId, readAnew, readSealKey, sealKeys } from './settingsRing.js';
import type { AnewEntry, BoxSaid, KeysChange, SealedFor, StoredKeys } from './you.js';
import { signHex, type SigningKey } from './signer.js';

/** What a computer's signing key signs to say its box key is where to seal to it. */
export const boxMessage = (box: string) => Buffer.from(boxText(box));

/** What a computer's signing key signs to say which settings key is sealed with now (0655). */
export const keyNowMessage = (id: string, by: string, at: number) => Buffer.from(settingsKeyNowText(id, by, at));

/** What a computer's signing key signs to ask your computers for a new settings key (0660). */
export const anewMessage = (except: readonly string[], by: string, at: number) => Buffer.from(settingsKeyAnewText(except, by, at));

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
 * Where the settings key is sealed to each computer of yours (0755). To the X-Wing key your identity named for it, safe
 * from a quantum computer, once every computer of yours says one in your store (`quantum`): until then a Kuraa from
 * before, which reads no key sealed so, is among them, and would seal it again to the box key. Then a computer whose
 * X-Wing key is not named yet waits (null), sealed to in your identity's next act. Else to its box key.
 */
interface Seals {
  quantum: boolean;
  /** The key to seal to for each signing key, null to wait. */
  to: Map<string, string | null>;
  /**
   * The X-Wing key what is sealed to each may already be sealed to (sealedBy's `xwing`): the one your identity named for
   * it, else the one it says, as a computer of yours that knew it named sealed it (one whose view here is behind takes it).
   */
  accept: ReadonlyMap<string, string>;
}

/**
 * Whether a request for a new key (0660) is still to be made, and may be: not yet done (the key said now is said after
 * it, by a computer of yours), and asked by this computer or one of yours, or, unsigned (a server device's), naming only devices
 * known here to be yours no longer (`cut`).
 */
export function anewToMake(stored: StoredKeys, me: string, mine: Set<string> | null, cut: ReadonlySet<string>): AnewEntry | null {
  const a = stored.anew;
  // No key said now (none yet, or taken away): none to replace, and no telling whether it was answered. The computer
  // that asked keeps asking until it sees it answered.
  if (!a || !stored.current) return null;
  if (currentSaid(stored.current, me, mine) && stored.current.at > a.at) return null;
  if (a.by && a.sig) return ours(a.by, me, mine) && verify(anewMessage(a.except, a.by, a.at), a.sig, a.by) ? a : null;
  return a.except.length > 0 && a.except.every((k) => cut.has(k)) ? a : null;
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
   * server (a server device's), cut, revoked (0660: a server device's request for a new key is taken only for these). None: an empty set.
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
  /** The id of the last key this computer made anew (anew's answer). */
  private made: string | null = null;
  /** A key made anew and kept in the ring, your store not yet written with it (makeAnew): sealed again at the next try. */
  private making: Buffer | null = null;
  /** A sync that failed (a new key half made, the store not written), tried again (0660). */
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
    let stored = await store?.keys();
    if (!store || !stored) return;
    const signing = await this.o.signing();
    const me = signing.publicKey.toString('hex');
    const mine = await this.o.mine();
    // Recovered on a device that had nothing (0806, step 3): the key said now taken with your backup key's X-Wing half,
    // before any made anew, so what was sealed with it before still opens here. Waited for while your store, or your
    // workspaces saying whose the computer that sealed it was, are still on their way.
    if (!(await this.takeWithBackup(stored, mine))) return;
    // A new key asked for here (0660): kept here until it is seen answered (the key said now said after it, by a
    // computer of yours); meanwhile in the store, beside one asked there and not yet made, written again where it is
    // not there (taken away); then made in turn, here or by another computer of yours.
    const here = await readAnew(this.o.person);
    if (here) {
      const now = stored.current;
      const a = stored.anew;
      if (now && currentSaid(now, me, mine) && now.at > here.at) await forgetAnew(this.o.person, here.at);
      else if (!(a && a.by === me && a.at >= here.at && here.except.every((k) => a.except.includes(k)))) {
        const there = anewToMake(stored, me, mine, new Set());
        const except = [...new Set([...here.except, ...(there?.except ?? [])])].sort();
        const at = Math.max(Date.now(), here.at, stored.anewAt + 1);
        await store.changeKeys({ anew: { except, at, by: me, sig: signHex('device', signing, anewMessage(except, me, at)) } });
        // Kept here as the store has it, to be seen answered.
        await keepAnew(except, this.o.person, at);
        stored = (await store.keys()) ?? stored;
      }
    }
    const cut = (await this.o.cut?.()) ?? new Set<string>();
    const asked = anewToMake(stored, me, mine, cut);
    if (asked) {
      this.made = await this.makeAnew(store, stored, asked.except, signing, mine);
      return;
    }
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
    // TRANSITION(0755, until 0.32): the key sealed to box keys before every computer of yours could open what is sealed
    // to an X-Wing key, made anew once they all can, so that no key in use was ever sealed but safe from a quantum computer.
    if (key && current && keyId(key) === current.id && this.toQuantum(stored, seals, current.id)) {
      this.o.log(`your settings' key: every computer of yours now opens what is sealed safe from a quantum computer; made anew, sealed so`);
      this.made = await this.makeAnew(store, stored, [], signing, mine);
      return;
    }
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
    // After a request for a new key too (0660), so that the key made for it is seen to answer it.
    const at = Math.max(Date.now(), stored.currentAt + 1, (stored.anew?.at ?? 0) + 1);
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
   * the key your store says now is taken with it (takeWithBackup) or `ms` has passed: the old key, opened here, lets
   * what was sealed with it be read before a new one is made (a recovery makes it anew, 0454).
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
   * computer that is, or was, yours sealed it there: your workspaces say which those are.
   */
  private async takeWithBackup(stored: StoredKeys, mine: Set<string> | null): Promise<boolean> {
    const r = this.recovered;
    if (!r) return true;
    if (Date.now() > r.until) {
      this.o.log(`your settings' key: not taken with your backup key in time; a new one is made, and what was sealed before stays shut here`);
      this.dropBackup();
      return true;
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
    const yours = Object.keys(stored.boxes).filter((sig) => sig !== me && !!mine?.has(sig) && verify(boxMessage(stored.boxes[sig]!.box), stored.boxes[sig]!.proof, sig));
    const quantum = !!this.o.xwings && !!myXwing && yours.every((sig) => !!saysOwn(sig));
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
    return { quantum, to, accept };
  }

  /**
   * Whether the key `id` is to be made anew to be sealed safe from a quantum computer (0755): every computer of yours
   * sealed to says an X-Wing key your identity named, and the key was sealed to a box key (to any, by anyone).
   */
  private toQuantum(stored: StoredKeys, seals: Seals, id: string): boolean {
    if (!seals.quantum || [...seals.to.values()].some((t) => !t)) return false;
    return Object.values(stored.sealedFor).some((e) => e.id === id && (!e.box || e.box.length !== 2432));
  }

  /**
   * Each box of a computer of yours but this one, as that computer's signing key signed it, and only where your
   * identity's statement for that computer names it (0708: `stated`).
   */
  private boxesOf(stored: StoredKeys, mine: Set<string>, stated: ReadonlyMap<string, ReadonlySet<string>> | null, me: string, except: ReadonlySet<string> = new Set()): [string, string][] {
    return Object.entries(stored.boxes)
      .filter(([sig, b]) => sig !== me && !except.has(sig) && mine.has(sig) && !!stated?.get(sig)?.has(b.box) && verify(boxMessage(b.box), b.proof, sig))
      .map(([sig, b]) => [sig, b.box]);
  }

  /**
   * A new key (0454): a device of yours removed as lost or stolen (`except`, its signing keys), or a recovery. Sealed to
   * each computer of yours but those; what this computer opens sealed again with it. Kept first (0660: a file here, then
   * your store), so it is made however soon this process stops, and asked again until it is: in turn with the store's
   * other changes, here or by another computer of yours. The new key's id where it was made here now; else null (your
   * store not open here: made as it opens).
   */
  async anew(except: readonly string[] = []): Promise<string | null> {
    await keepAnew(except, this.o.person);
    this.made = null;
    await this.sync();
    return this.made;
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

  private async makeAnew(store: KeyStore, stored: StoredKeys, except: readonly string[], signing: SigningKey, mineNow: Set<string> | null): Promise<string> {
    const me = signing.publicKey.toString('hex');
    // Made in memory, and kept in the ring only once it is sealed (the security audit of 2026-12-20, CK-1): a sealing
    // that fails leaves the ring as it was, rather than turning it at each try until the key your store says falls out
    // of it. One kept here by a try whose store change failed is the one sealed again, while it is the ring's now.
    const now = await readSealKey(this.o.person);
    const key = this.making && now?.equals(this.making) ? this.making : randomBytes(32);
    const id = keyId(key);
    const mine = mineNow ?? new Set<string>();
    const sealedFor: Record<string, Required<SealedFor> | null> = {};
    // Every copy sealed with the key before taken away: the one removed has it, and the rest have this one.
    for (const sig of Object.keys(stored.sealedFor)) sealedFor[sig] = null;
    const said = (await this.boxSaid(signing))!;
    const box = said.box;
    // To each X-Wing key named alone, as sealedFor seals (0871): a computer whose X-Wing key is not named, or that says
    // none (a Kuraa from before, or its entry replayed so), is sealed nothing now, and sealed to once it is named.
    const seals = await this.seals(stored, mine, me, box, said.xwing);
    const mineTo = seals.to.get(me);
    if (mineTo) sealedFor[me] = this.sealedEntry(me, mineTo, key, signing);
    for (const [sig] of this.boxesOf(stored, mine, await this.o.stated(), me, new Set(except))) {
      const t = seals.to.get(sig);
      if (t) sealedFor[sig] = this.sealedEntry(sig, t, key, signing);
      else this.o.log(`your settings' key: the new one not sealed to ${sig.slice(0, 8)} until your identity names its X-Wing key`);
    }
    // And the boxes of the devices removed (0660): no computer seals to them again, whatever its list of yours says.
    const boxes: Record<string, BoxSaid | null> = { [me]: said };
    for (const sig of except) if (sig !== me && stored.boxes[sig]) boxes[sig] = null;
    // And to your backup's X-Wing half (0806); where it is not named, what was sealed there with the key before taken away.
    const backup = (await this.backupEntry({ ...stored, backup: null }, key, signing, mine)) ?? (stored.backup ? null : undefined);
    // Kept here before the store says it, so this computer never lacks the key it said.
    await keepSealKey(key.toString('hex'), this.o.person);
    this.making = key;
    await store.changeKeys({ current: this.keyNow(key, signing, stored), sealedFor, boxes, ...(backup !== undefined ? { backup } : {}) });
    this.o.log(`your settings' key: made anew (${id}), sealed to ${Object.values(sealedFor).filter(Boolean).length} computer${Object.values(sealedFor).filter(Boolean).length === 1 ? '' : 's'} of yours`);
    this.making = null;
    await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
    return id;
  }
}
