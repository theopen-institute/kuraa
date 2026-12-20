// `platform.keyStore` (0391, step 4; 1.1 unlock, 0578; 1.2 hold, make, unlockHold, 0743; 1.3 X-Wing keys, 0755): the
// system's store of secrets, and the person declining to say it is them. A file for each point since 0792 R7; the kit's entry gives them all.

/**
 * The system's store of secrets (0391, step 4: the Keychain on a Mac and an iPhone, Credential Manager on Windows, the
 * Secret Service on Linux), the app's own: each secret by a name. The host keeps the person's credentials in it rather
 * than in files where the app offers it. The host's side only.
 */
export interface KeyStoreService {
  /** The secret kept by this name; null where none is. */
  get(name: string): Promise<string | null>;
  /**
   * Kept by this name, in place of any kept by it before. Refused for this device's keys the app's signer holds (they are
   * put there by `make` alone), and, where one is kept, for an identity's or a recovery key's name (never written over;
   * the same secret again is nothing to do): 0968.
   */
  set(name: string, secret: string): Promise<void>;
  /** Taken out; nothing where none was. */
  remove(name: string): Promise<void>;
  /**
   * The secret kept by this name once the person has said it is them (0578: Touch ID or the Mac's password, Face ID,
   * Touch ID or the passcode on an iPhone, Windows Hello), the system's dialog saying `reason`, which finishes the
   * sentence "Kuraa is trying to …" ("add Ada's iPhone to your devices"); null where none is kept. Refused with
   * `PresenceDeclined` where they do not; given without asking where the device has no way to ask (no password set, a
   * Linux desktop). Only the recovery key (`recovery/<public key>`) is given this way, in the app's words, whatever
   * `reason` says (0968); the identity's key is read only into the app's signer (`unlockHold`), and `get` refuses both.
   * @since platform.keyStore 1.1
   */
  unlock?(name: string, reason: string): Promise<string | null>;
  /**
   * The key kept by this name read into the app's signer (0743, step 2), never given to the host: a signing key (an
   * Ed25519 secret key, its 64 bytes as hex) or a box key (an X25519 secret key, its 32 bytes as hex), whose public half
   * is `publicKey` (hex). True where it is held now; false where the key kept is not that public half's; null where none
   * is kept. The identity's key is not held this way (`unlockHold`). An X-Wing key (`xwing`, its seed of 32 bytes as hex,
   * 0755) from 1.3.
   * @since platform.keyStore 1.2
   */
  hold?(name: string, kind: 'sign' | 'box' | 'xwing', publicKey: string): Promise<boolean | null>;
  /**
   * A new key made by the app's signer (0743, step 2), held there and kept as `prefix` then its public half (hex): its
   * public half. An X-Wing key (`xwing`, 0755) from 1.3, kept as `prefix` then its public half's first 64 hex digits
   * (the whole would be longer than some stores take a name).
   * @since platform.keyStore 1.2
   */
  make?(prefix: string, kind: 'sign' | 'box' | 'xwing'): Promise<string>;
  /**
   * The identity's signing key kept by this name read into the app's signer once the person says it is them, as
   * `unlock` asks (0578), never given to the host: true where it is held now; false where the key kept is not
   * `publicKey`'s; null where none is kept; refused with `PresenceDeclined` where they do not say it is them. `act`: the
   * act it is read for, declared (JSON, the host's signerActs.ts): the app words its dialog from it, not from `reason`,
   * and its signer signs with the key, for that act, only what the act signs (0743, step 5). Refused without one, or
   * with one that is not an act, before anything is asked (0968).
   * @since platform.keyStore 1.2
   */
  unlockHold?(name: string, reason: string, publicKey: string, act?: string): Promise<boolean | null>;
}

/** The person did not say it was them when the system asked (0578: KeyStoreService.unlock): nothing is given. */
export class PresenceDeclined extends Error {
  readonly presenceDeclined = true;
  constructor(message = 'You did not confirm it was you') {
    super(message);
    this.name = 'PresenceDeclined';
  }
}
