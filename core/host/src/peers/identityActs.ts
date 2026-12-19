// The person's presence for an act (0578, 0743): an act the person started, in which their identity's key may be read
// from the key store, the keys the signer holds for it until it ends, and what runs while the key is held for one. Its
// state (the act in hand, how many acts hold each key, what each hub runs in them) is the signer's, one per process, in
// an object of its own (IdentityActs, 0792 R3), out of person.ts, which reads the identity's key for an act through it.
//
// Where the identity's key is in the system's key store, it is read only for an act the person has just started
// (adding a device, Move…, approving a sign-in, removing a device, copying the identity's line…), and the app asks
// them first that it is them (Touch ID or the Mac's password, Face ID or the passcode, Windows Hello: the platform's
// `keyStore.unlock`), its dialog saying what the act is. Read once for the act, held for it alone (identityAct), then
// let go of: the host keeps it in memory no longer. What runs without the person (syncing, saying this device's key in
// a workspace, asking your servers) never reads it: this device's own signing key says it, vouched for by the identity
// once (vouchOwn), as a device vouched for by the holder does.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { SecretPair } from '../base/keys.js';
import { HttpError } from '../base/errors.js';
import { personStore } from '../base/personStore.js';
import { ownSigningKeys } from '../storedKeys.js';
import { checkActs, hold, signer, type HeldKey, type SigningKey } from '../signer.js';
import { actPermits, actWords, type ActSaid } from '../signerActs.js';
import type { Person } from './person.js';

/**
 * Said where an act needs the identity's key and this device does not hold it (0702: one holder, its key never copied
 * nor pasted): done on the device that holds it. 428, saying `needIdentity`, which an account's grant answers (the
 * server signing the act itself) and nothing else does.
 */
export class IdentityKeyNeeded extends HttpError {
  readonly needIdentity = true;
  constructor(message = 'Your identity key is on another device of yours. Do this there.') {
    super(428, message);
  }
}

/**
 * Asked for the identity's key in the key store outside an act the person started (0578): something that runs without
 * them, which must say what it says another way (this device's vouched key), never ask.
 */
export class IdentityNotAsked extends Error {
  constructor() {
    super('Your identity’s key is read only for something you do yourself');
  }
}

/** Whether this device holds the identity's key: in hand (file, memory), or in the key store (`inStore`). */
export const holdsIdentity = (p: Person): boolean => !!p.secretKey || !!p.inStore;

/**
 * An act the person started (identityAct): what the system's dialog says of it, and the identity keys read for it, which
 * the signer holds for it alone (0743, step 1c), by their public halves.
 */
export interface Act {
  reason: string;
  held: Set<string>;
  over: boolean;
  /** Whether what runs while the key is held for an act (whileIdentityHeld) ran in it: once an act. */
  heldRan?: boolean;
  /** What it is, declared (0743, step 5): the dialog's words made from it, and what the identity's key signs in it. */
  said?: ActSaid;
  /** The identity's keys read for it from the key store (identityKey), which sign only what it signs. */
  read: Set<string>;
}

/** An act as declared: what it said, else this device's own word alone, in the host's words. */
export const saidOf = (a: Act): ActSaid => a.said ?? { t: 'own', what: a.reason };

/** The acts the person starts in this process (0578, 0743), and what runs while their identity's key is held for one. */
export class IdentityActs {
  private readonly acting = new AsyncLocalStorage<Act>();
  /** How many acts in hand hold each key the signer holds for acts: let go of as the last of them ends. */
  private readonly heldForActs = new Map<string, number>();
  /**
   * What else is done while the identity's key is held for an act, whatever the act: your devices' X-Wing keys named
   * (0755: hub-person.ts, nameXwings), which the signer signs only with each device's own word for its key; the holder's
   * carries (0754). Each hub adds its own, and takes them away as it closes. Once an act, the first time the key is had
   * in it; what they sign with it, any act's words permit.
   */
  private readonly whileHeld = new Set<(p: Person) => Promise<unknown>>();

  /**
   * Do `act`, which the person has just started, in which the identity's key may be read from the key store (identityKey),
   * asking for their presence at most once, the system's dialog saying `reason` (it finishes "Kuraa is trying to …").
   * Whatever was read is let go of as it ends, never kept for another (0702, low: keys lent from one request to the next
   * went with the approvals that lent them).
   */
  async run<T>(reason: string, act: () => Promise<T>, said?: ActSaid): Promise<T> {
    const a: Act = { reason, held: new Set(), over: false, read: new Set(), ...(said ? { said } : {}) };
    try {
      return await this.acting.run(a, act);
    } finally {
      a.over = true;
      for (const pub of a.held) {
        const left = (this.heldForActs.get(pub) ?? 1) - 1;
        if (left > 0) this.heldForActs.set(pub, left);
        else {
          this.heldForActs.delete(pub);
          signer().forget('sign', pub);
        }
      }
      a.held.clear();
    }
  }

  /** The act in hand, if any and not over. */
  now(): Act | null {
    const a = this.acting.getStore();
    return a && !a.over ? a : null;
  }

  /**
   * What the act in hand is, said where it is known only once the act has begun (a key made for it): before the
   * identity's key is read for it, which is then held for what it says.
   */
  declare(said: ActSaid): void {
    const a = this.now();
    if (a && !a.read.size) a.said = said;
  }

  /** A key the signer holds for `a`, until it ends: given to it here, or read into it by the app's key store (0743). */
  holdFor(a: Act, key: SecretPair | HeldKey): void {
    if (key.secretKey) hold('sign', { publicKey: key.publicKey, secretKey: key.secretKey });
    const pub = key.publicKey.toString('hex');
    if (a.held.has(pub)) return;
    a.held.add(pub);
    this.heldForActs.set(pub, (this.heldForActs.get(pub) ?? 0) + 1);
  }

  /** A key in hand for the act in hand (made, recovered, lent by a server, read): not asked for again in it. */
  remember(key: SecretPair): void {
    const a = this.now();
    if (a) this.holdFor(a, key);
  }

  /**
   * The identity's key where it is in hand without asking: its file or memory (its secret with it), or read for the act in
   * hand (held by the signer, its public half alone). Null where not.
   */
  inHand(p: Person): SigningKey | null {
    if (p.secretKey) return { publicKey: p.publicKey, secretKey: p.secretKey };
    return this.now()?.held.has(p.publicKey.toString('hex')) ? { publicKey: p.publicKey } : null;
  }

  /** `f` run in each act while the identity's key is held for it (whileHeld), until the function returned is called. */
  addWhileHeld(f: (p: Person) => Promise<unknown>): () => void {
    this.whileHeld.add(f);
    return () => this.whileHeld.delete(f);
  }

  /** What runs while the identity's key is held, run in the act in hand, once in it. */
  async runWhileHeld(p: Person): Promise<void> {
    const a = this.now();
    if (!a || a.heldRan || !this.whileHeld.size) return;
    a.heldRan = true;
    for (const f of [...this.whileHeld]) await f(p).catch((e: Error) => personStore().systemKeyStore()?.log(`identity: what runs while its key is held did not: ${e.message}`));
  }
}

const acts = new IdentityActs();

/** This process's acts (IdentityActs): the signer's, one per process. */
export const identityActs = (): IdentityActs => acts;

// What a key read for an act signs, checked here as the app's signer checks it (signerActs.ts), whichever signer
// answers: an act declared wrongly is refused in development and the tests, not first by a person's app.
checkActs((key, message) => {
  const a = acts.now();
  if (!a?.read.has(key)) return null;
  const said = saidOf(a);
  return actPermits(said, message, (k) => ownSigningKeys.has(k)) ? null : `your identity's key was read to ${actWords(said)}, which signs no such message`;
});

/** Do `act`, which the person has just started, the identity's key read for it at most once (IdentityActs.run). */
export function identityAct<T>(reason: string, act: () => Promise<T>, said?: ActSaid): Promise<T> {
  return acts.run(reason, act, said);
}

/** What the act in hand is, said once the act has begun (IdentityActs.declare). */
export function declareAct(said: ActSaid): void {
  acts.declare(said);
}

/** The identity's key where it is in hand without asking (IdentityActs.inHand). */
export function identityInHand(p: Person): SigningKey | null {
  return acts.inHand(p);
}

/**
 * The identity's key pair, in hand, to sign with; IdentityKeyNeeded where this computer has not its secret half, and
 * IdentityNotAsked where it is in the key store, not read for an act (0578: identityKey, unlocked).
 */
export function identityKeyOf(p: Person): SigningKey {
  const inHand = acts.inHand(p);
  if (!inHand) throw p.inStore ? new IdentityNotAsked() : new IdentityKeyNeeded();
  return inHand;
}

/** `f` run in each act while the identity's key is held for it; the function returned takes it away (IdentityActs.addWhileHeld). */
export function whileIdentityHeld(f: (p: Person) => Promise<unknown>): () => void {
  return acts.addWhileHeld(f);
}
