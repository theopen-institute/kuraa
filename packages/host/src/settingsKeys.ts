// The settings key, from one computer of yours to another (decision 0454; 0453, M2 and M3). What is sealed in your
// settings' store (credentials, your workspaces, your servers) is sealed with one key, the settings key (sealing.ts),
// which no seat, server or backup has. Each computer of yours says in the store where to seal it to it: its box key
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
// Who says so (0655). A seat writes to your settings' store too, and its server could write anything there; so what is
// taken from the store is a computer of yours' word, checked here against your keys now (`mine`), never the store's:
// - The key sealed with now is signed by the computer that said so, with the time it is dated by: taken only where
//   that computer is this one or yours. One said by another (a seat, a key no longer yours) is not taken, nor written
//   over (where your keys here are behind, it may be a computer of yours this one does not know yet): this computer
//   waits. One from before 0655, unsigned, is signed again where it names this computer's key, and else waited on.
// - What is sealed to a computer is signed by the computer that sealed it, with the box it was sealed to: opened only
//   where that computer is this one or yours, and sealed again where it was sealed to a box no longer the computer's.
// - A key this computer replaced is never taken again: where the store names one, this computer says its own, later.
//   So no one, not even a computer of yours whose key is behind, brings back a key a lost device had.
import crypto from 'hypercore-crypto';
import { boxText, sealedForText, settingsKeyNowText } from '@kuraa-writer/kernel/signed';
import type { KeyPair } from './keys.js';
import { boxKeys, keepSealKey, keyId, newSealKey, openSealedTo, readSealKey, sealKeys, sealTo } from './sealing.js';
import type { KeysChange, SealedFor, StoredKeys } from './you.js';

/** What a computer's signing key signs to say its box key is where to seal to it. */
export const boxMessage = (box: string) => Buffer.from(boxText(box));

/** What a computer's signing key signs to say which settings key is sealed with now (0655). */
export const keyNowMessage = (id: string, by: string, at: number) => Buffer.from(settingsKeyNowText(id, by, at));

/** What a computer's signing key signs for the settings key it sealed to another's box (0655). */
export const sealedForMessage = (to: string, box: string, id: string, sealed: string) => Buffer.from(sealedForText(to, box, id, sealed));

const verify = (message: Buffer, sig: string, key: string) => crypto.verify(message, Buffer.from(sig, 'hex'), Buffer.from(key, 'hex'));

/** A signing key that is this computer's, or yours now (`mine`; null: not known here, so none but this computer's). */
const ours = (key: string, me: string, mine: Set<string> | null) => key === me || !!mine?.has(key);

/** Whether the key the store says is sealed with now is a computer of yours' word (0655): signed, by this one or yours. */
export function currentSaid(current: StoredKeys['current'], me: string, mine: Set<string> | null): boolean {
  return !!current?.sig && ours(current.by, me, mine) && verify(keyNowMessage(current.id, current.by, current.at), current.sig, current.by);
}

/**
 * Whether what is sealed to `to` is the key `id`, sealed to `box` (the box `to` says now) by a computer of yours (0655):
 * signed by the computer that sealed it, this one or yours.
 */
export function sealedBy(entry: SealedFor | undefined, to: string, box: string | undefined, id: string, me: string, mine: Set<string> | null): boolean {
  if (!entry || !box || entry.id !== id || entry.box !== box || !entry.by || !entry.sig) return false;
  return ours(entry.by, me, mine) && verify(sealedForMessage(to, box, id, entry.sealed), entry.sig, entry.by);
}

/** Your settings' store, as far as the settings key goes (the hub's YouKeeper): null where it is not open here. */
export interface KeyStore {
  keys(): Promise<StoredKeys | null>;
  changeKeys(change: KeysChange): Promise<void>;
}

export interface SettingsKeysOptions {
  store: () => KeyStore | null;
  /** This computer's signing key (as you, here). */
  signing: () => Promise<KeyPair>;
  /** Whose keys these are, by their identity's file (person.ts; 0479: each hub's own). Default: personFile(). */
  person?: string;
  /**
   * The signing keys that are yours now: vouched for by your identity, not revoked nor cut, held by no server (a seat's
   * key is the server's to use). Null where your identity is not here.
   */
  mine: () => Promise<Set<string> | null>;
  /** The key changed here: what this computer opens sealed again with it. */
  changed: () => Promise<void>;
  log: (m: string) => void;
}

export class SettingsKeys {
  private running: Promise<void> = Promise.resolve();
  private again = false;
  private busy = false;
  /** A new key asked for while your store was not open here (`except`): made as it opens. */
  private pending: string[] | null = null;

  constructor(private readonly o: SettingsKeysOptions) {}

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
          await this.syncNow().catch((e: Error) => this.o.log(`your settings' key: ${e.message}`));
        } while (this.again);
      } finally {
        this.busy = false;
      }
    })();
    return this.running;
  }

  private async syncNow(): Promise<void> {
    const store = this.o.store();
    const stored = await store?.keys();
    if (!store || !stored) return;
    if (this.pending) {
      const except = this.pending;
      this.pending = null;
      await this.makeAnew(store, stored, except);
      return;
    }
    const signing = await this.o.signing();
    const me = signing.publicKey.toString('hex');
    const box = await boxKeys(this.o.person);
    const boxHex = box.publicKey.toString('hex');
    const mine = await this.o.mine();
    const change: KeysChange = {};
    // Where to seal to this computer.
    if (stored.boxes[me]?.box !== boxHex) change.boxes = { [me]: { box: boxHex, proof: crypto.sign(boxMessage(boxHex), signing.secretKey).toString('hex') } };
    const ring = await sealKeys(this.o.person);
    let key = (await readSealKey(this.o.person)) ?? null;
    const replaced = new Set(ring.slice(key ? 1 : 0).map((k) => keyId(k)));
    const current = stored.current;
    const sayOurs = () => {
      if (key) change.current = this.keyNow(key, signing, stored);
    };
    if (!current) {
      // None said yet (or none of its form): this computer's, where it has one (made as it first sealed, or before 0454's).
      sayOurs();
    } else if (!current.sig) {
      // Said before 0655, unsigned: this computer's own signed again; another waited on, never taken on the store's word.
      if (key && keyId(key) === current.id) sayOurs();
      else this.o.log(`your settings' key: the one said now is not signed; waiting for a computer of yours to say it`);
    } else if (!currentSaid(current, me, mine)) {
      // Said by no computer of yours this one knows: not taken, nor written over (it may be one this computer does not know yet).
      this.o.log(`your settings' key: the one said now is not said by a computer of yours this one knows; waiting`);
    } else if (key && keyId(key) === current.id) {
      // As here.
    } else if (replaced.has(current.id)) {
      // One this computer replaced: never again. Its own said after it.
      this.o.log(`your settings' key: the one said now was replaced here; this computer's said again`);
      sayOurs();
    } else {
      // Another key is sealed with now: the one a computer of yours sealed to this one.
      key = await this.take(stored, me, box, mine);
    }
    if (key) Object.assign(change, { sealedFor: await this.sealedFor(stored, key, signing, boxHex, mine) });
    if (change.boxes || change.current || Object.keys(change.sealedFor ?? {}).length) await store.changeKeys(change);
  }

  /** This computer's word that `key` is sealed with now (0655): dated after what the store has, signed with that date. */
  private keyNow(key: Buffer, signing: KeyPair, stored: StoredKeys): NonNullable<KeysChange['current']> {
    const id = keyId(key);
    const by = signing.publicKey.toString('hex');
    const at = Math.max(Date.now(), stored.currentAt + 1);
    return { id, by, at, sig: crypto.sign(keyNowMessage(id, by, at), signing.secretKey).toString('hex') };
  }

  /** The key `seal` sealed to `to`'s box, signed by this computer (0655). */
  private sealedEntry(to: string, box: string, key: Buffer, signing: KeyPair): Required<SealedFor> {
    const id = keyId(key);
    const sealed = sealTo(Buffer.from(box, 'hex'), key);
    return { id, sealed, box, by: signing.publicKey.toString('hex'), sig: crypto.sign(sealedForMessage(to, box, id, sealed), signing.secretKey).toString('hex') };
  }

  /** The key the store says is sealed with now, taken here, where a computer of yours sealed it to this one; else null. */
  private async take(stored: StoredKeys, me: string, box: Awaited<ReturnType<typeof boxKeys>>, mine: Set<string> | null): Promise<Buffer | null> {
    const id = stored.current!.id;
    const entry = stored.sealedFor[me];
    const key = sealedBy(entry, me, box.publicKey.toString('hex'), id, me, mine) ? openSealedTo(box, entry!.sealed) : null;
    if (!key || keyId(key) !== id) {
      this.o.log(`your settings' key: another computer of yours made a new one; waiting for one that has it to seal it to this one`);
      return null;
    }
    await keepSealKey(key.toString('hex'), this.o.person);
    this.o.log(`your settings' key: taken from your other computers`);
    await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
    return key;
  }

  /** The key sealed to each box of yours that lacks it, as sealed by a computer of yours to the box it says now (this computer's too). */
  private async sealedFor(stored: StoredKeys, key: Buffer, signing: KeyPair, myBox: string, mine: Set<string> | null): Promise<Record<string, Required<SealedFor>>> {
    const me = signing.publicKey.toString('hex');
    const id = keyId(key);
    const out: Record<string, Required<SealedFor>> = {};
    if (!sealedBy(stored.sealedFor[me], me, myBox, id, me, mine)) out[me] = this.sealedEntry(me, myBox, key, signing);
    if (!mine) return out;
    for (const [sig, b] of this.boxesOf(stored, mine, me)) {
      if (!sealedBy(stored.sealedFor[sig], sig, b, id, me, mine)) out[sig] = this.sealedEntry(sig, b, key, signing);
    }
    return out;
  }

  /** Each box of a computer of yours but this one, as that computer's signing key signed it. */
  private boxesOf(stored: StoredKeys, mine: Set<string>, me: string, except: ReadonlySet<string> = new Set()): [string, string][] {
    return Object.entries(stored.boxes)
      .filter(([sig, b]) => sig !== me && !except.has(sig) && mine.has(sig) && verify(boxMessage(b.box), b.proof, sig))
      .map(([sig, b]) => [sig, b.box]);
  }

  /**
   * A new key (0454): a device of yours removed as lost or stolen (`except`, its signing keys), or a recovery. Sealed to
   * each computer of yours but those; what this computer opens sealed again with it. Null where your store is not here.
   */
  async anew(except: readonly string[] = []): Promise<string | null> {
    await this.running;
    const store = this.o.store();
    const stored = await store?.keys();
    if (!store || !stored) {
      this.pending = [...(this.pending ?? []), ...except];
      this.o.log(`your settings' key: to be made anew once your settings are open here`);
      return null;
    }
    return this.makeAnew(store, stored, except);
  }

  private async makeAnew(store: KeyStore, stored: StoredKeys, except: readonly string[]): Promise<string> {
    const signing = await this.o.signing();
    const me = signing.publicKey.toString('hex');
    const key = await newSealKey(this.o.person);
    const id = keyId(key);
    const mine = (await this.o.mine()) ?? new Set<string>();
    const sealedFor: Record<string, Required<SealedFor> | null> = {};
    // Every copy sealed with the key before taken away: the one removed has it, and the rest have this one.
    for (const sig of Object.keys(stored.sealedFor)) sealedFor[sig] = null;
    const box = (await boxKeys(this.o.person)).publicKey.toString('hex');
    sealedFor[me] = this.sealedEntry(me, box, key, signing);
    for (const [sig, b] of this.boxesOf(stored, mine, me, new Set(except))) sealedFor[sig] = this.sealedEntry(sig, b, key, signing);
    await store.changeKeys({ current: this.keyNow(key, signing, stored), sealedFor, boxes: { [me]: { box, proof: crypto.sign(boxMessage(box), signing.secretKey).toString('hex') } } });
    this.o.log(`your settings' key: made anew (${id}), sealed to ${Object.values(sealedFor).filter(Boolean).length} computer${Object.values(sealedFor).filter(Boolean).length === 1 ? '' : 's'} of yours`);
    await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
    return id;
  }
}
