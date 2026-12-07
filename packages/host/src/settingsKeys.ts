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
import crypto from 'hypercore-crypto';
import { signedText } from '@kuraa-writer/kernel';
import type { KeyPair } from './keys.js';
import { boxKeys, keepSealKey, keyId, newSealKey, openSealedTo, readSealKey, sealKeys, sealTo } from './sealing.js';
import type { KeysChange, StoredKeys } from './you.js';

/** What a computer's signing key signs to say its box key is where to seal to it. */
export const boxMessage = (box: string) => Buffer.from(signedText('kuraa-box', box));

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
    const change: KeysChange = {};
    // Where to seal to this computer.
    if (stored.boxes[me]?.box !== boxHex) change.boxes = { [me]: { box: boxHex, proof: crypto.sign(boxMessage(boxHex), signing.secretKey).toString('hex') } };
    let key = await readSealKey(this.o.person);
    if (!stored.current) {
      // None said yet: this computer's, where it has one (made as it first sealed, or before 0454's).
      if (key) change.current = { id: keyId(key), by: me };
    } else if (!key || keyId(key) !== stored.current.id) {
      // Another key is sealed with now: one this computer had, or the one sealed to it.
      key = await this.take(stored, me, box);
    }
    if (key) Object.assign(change, { sealedFor: await this.sealedFor(stored, key, me, boxHex) });
    if (change.boxes || change.current || Object.keys(change.sealedFor ?? {}).length) await store.changeKeys(change);
  }

  /** The key the store says is sealed with now, taken here, where this computer has it or it is sealed to it; else null. */
  private async take(stored: StoredKeys, me: string, box: Awaited<ReturnType<typeof boxKeys>>): Promise<Buffer | null> {
    const id = stored.current!.id;
    const had = (await sealKeys(this.o.person)).find((k) => keyId(k) === id);
    const sealed = stored.sealedFor[me];
    const key = had ?? (sealed?.id === id ? openSealedTo(box, sealed.sealed) : null);
    if (!key || keyId(key) !== id) {
      this.o.log(`your settings' key: another computer of yours made a new one; waiting for one that has it to seal it to this one`);
      return null;
    }
    await keepSealKey(key.toString('hex'), this.o.person);
    this.o.log(`your settings' key: taken from your other computers`);
    await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
    return key;
  }

  /** The key sealed to each box of yours that lacks it (this computer's too). */
  private async sealedFor(stored: StoredKeys, key: Buffer, me: string, myBox: string): Promise<Record<string, { id: string; sealed: string }>> {
    const id = keyId(key);
    const out: Record<string, { id: string; sealed: string }> = {};
    if (stored.sealedFor[me]?.id !== id) out[me] = { id, sealed: sealTo(Buffer.from(myBox, 'hex'), key) };
    const mine = await this.o.mine();
    if (!mine) return out;
    for (const [sig, b] of Object.entries(stored.boxes)) {
      if (sig === me || stored.sealedFor[sig]?.id === id || !mine.has(sig)) continue;
      if (!crypto.verify(boxMessage(b.box), Buffer.from(b.proof, 'hex'), Buffer.from(sig, 'hex'))) continue;
      out[sig] = { id, sealed: sealTo(Buffer.from(b.box, 'hex'), key) };
    }
    return out;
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
    const gone = new Set(except);
    const sealedFor: Record<string, { id: string; sealed: string } | null> = {};
    // Every copy sealed with the key before taken away: the one removed has it, and the rest have this one.
    for (const sig of Object.keys(stored.sealedFor)) sealedFor[sig] = null;
    const box = await boxKeys(this.o.person);
    sealedFor[me] = { id, sealed: sealTo(box.publicKey, key) };
    for (const [sig, b] of Object.entries(stored.boxes)) {
      if (sig === me || gone.has(sig) || !mine.has(sig)) continue;
      if (!crypto.verify(boxMessage(b.box), Buffer.from(b.proof, 'hex'), Buffer.from(sig, 'hex'))) continue;
      sealedFor[sig] = { id, sealed: sealTo(Buffer.from(b.box, 'hex'), key) };
    }
    await store.changeKeys({ current: { id, by: me }, sealedFor, boxes: { [me]: { box: box.publicKey.toString('hex'), proof: crypto.sign(boxMessage(box.publicKey.toString('hex')), signing.secretKey).toString('hex') } } });
    this.o.log(`your settings' key: made anew (${id}), sealed to ${Object.values(sealedFor).filter(Boolean).length} computer${Object.values(sealedFor).filter(Boolean).length === 1 ? '' : 's'} of yours`);
    await this.o.changed().catch((e: Error) => this.o.log(`your settings' key: sealing again: ${e.message}`));
    return id;
  }
}
