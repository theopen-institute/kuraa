// Keys the person holds where they are, not here (docs/decisions/0174-keys-a-server-holds-change-no-one.md,
// steps 2 and 3): a seat's person's present keys, one made in each browser they sign in from (or handed to it by
// another), kept there, sealed by its passkey. A change to the workspace the seat makes for them is built here
// (its parents, as any), and signed there: the seat asks, with what each key would sign; the page signs with the
// key it holds once the person has used their passkey; the seat goes on with that key and its signature, checked.
// Nothing here can sign with them.
import { randomBytes } from '../crypto.js';
import crypto from 'hypercore-crypto';
import { isHexKey, isSignature } from './shapes.js';

/** Signs with keys held elsewhere: whose (their public keys), and asked for each signature. */
export interface PresentSigner {
  /** The keys, hex: each vouched for by the person's identity, unmarked. */
  readonly keys: readonly string[];
  /**
   * A signature by one of the keys over what that key would sign (`messageFor`: an operation names its signer, so
   * each key signs its own); `what`: the change, in words, for the person to confirm. Which key, and its signature.
   */
  sign(messageFor: (key: string) => Buffer, what: string): Promise<{ key: string; signature: string }>;
}

/** A present key's vouch, as its person's identity and the key itself signed it (a vouch record's fields). */
export interface PresentVouch {
  key: string;
  person: string;
  personKey: string;
  name: string;
  proof: string;
  keyProof: string;
  /**
   * What the key is among its person's devices (a browser, on a server), and the seat it signs in through (its key),
   * as the identity signed them (keyNameMessage), where the device approving it said (0550).
   */
  keyName?: string;
  seat?: string;
  keyNameProof?: string;
}

/** A seat's person's present keys: who signs for them (a page, once they confirm), and their identity's word for each. */
export interface PresentOptions {
  signer: WaitingSigner;
  vouches: PresentVouch[];
}

/** A change to the workspace in words, for its person to confirm: `nameOf` a person's ID (or null), `group:` names kept. */
export function describeChange(op: { t: string; who?: string; role?: string; group?: string; path?: string }, nameOf: (id: string) => string | null): string {
  const who = (w = '') => (w.startsWith('group:') ? `the group ${w.slice(6)}` : nameOf(w) ?? 'someone');
  const group = (g = '') => (g === 'workspace' ? 'the workspace' : `the group ${g}`);
  const path = (p = '') => (p.startsWith('h:') ? 'a private file or folder' : p ? p : 'the whole workspace');
  switch (op.t) {
    case 'grant': return `Make ${who(op.who)} ${op.role === 'admin' ? 'an admin' : 'a member'} of ${group(op.group)}`;
    case 'revoke': return `Take ${who(op.who)} out of ${group(op.group)}`;
    case 'owner': return `Make ${who(op.who)} the workspace’s owner`;
    case 'rule': return `Change who may change ${path(op.path)}`;
    case 'perm': return `Change who reads and changes ${path(op.path)}`;
    case 'space': return 'Change who reads a file or folder';
    case 'unlink': return 'Stop an invite link letting anyone in';
    case 'drop': return 'Block a computer in the workspace';
    case 'invite': return 'Make an invite link';
    case 'publish': return `Publish ${path(op.path)} for anyone with its link`;
    case 'unpublish': return 'Unpublish a page';
    // The one workspace a seat founds (0384): its person's settings.
    case 'genesis': return 'Keep your settings on this server, the same in every browser you sign in from';
    default: return 'Change the workspace';
  }
}

/** A signature asked for and not yet given: what each key would sign, hex. */
export interface Asked {
  id: string;
  messages: Record<string, string>;
  what: string;
  /** When it stops waiting (ms). */
  until: number;
}

/** How long a change waits for its person to confirm it. */
export const WAIT_MS = 2 * 60_000;

/** Said when the person did not confirm (cancelled, or not in time). */
export const NOT_CONFIRMED = 'Not confirmed with your passkey, so nothing was changed';

/**
 * A seat's present keys' signer: each signature waits for one of the person's pages to give it (`answer`), by one
 * of the keys over what it was asked to sign, checked; or to refuse it; or for its time to pass.
 */
export class WaitingSigner implements PresentSigner {
  private readonly waiting = new Map<string, Asked & { done(answer: { key: string; signature: string } | null): void }>();

  constructor(readonly keys: readonly string[], private readonly waitMs = WAIT_MS) {
    if (!keys.length || keys.some((k) => !isHexKey(k))) throw new Error('Not keys');
  }

  sign(messageFor: (key: string) => Buffer, what: string): Promise<{ key: string; signature: string }> {
    const id = randomBytes(12).toString('base64url');
    const messages = Object.fromEntries(this.keys.map((k) => [k, messageFor(k).toString('hex')]));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(null), this.waitMs);
      timer.unref?.();
      const finish = (answer: { key: string; signature: string } | null) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        if (answer) resolve(answer);
        else reject(new Error(NOT_CONFIRMED));
      };
      this.waiting.set(id, { id, messages, what, until: Date.now() + this.waitMs, done: finish });
    });
  }

  /** What is waiting to be signed, oldest first. */
  asked(): Asked[] {
    return [...this.waiting.values()].map(({ id, messages, what, until }) => ({ id, messages, what, until }));
  }

  /** A page's signature for what was asked: taken only if it is by one of the keys, over what that key was asked. */
  answer(id: string, key: string, signature: string): boolean {
    const w = this.waiting.get(id);
    const message = w?.messages[key];
    if (!w || !message || !isSignature(signature)) return false;
    if (!crypto.verify(Buffer.from(message, 'hex'), Buffer.from(signature, 'hex'), Buffer.from(key, 'hex'))) return false;
    w.done({ key, signature });
    return true;
  }

  /** The person did not confirm it. */
  refuse(id: string): boolean {
    const w = this.waiting.get(id);
    if (!w) return false;
    w.done(null);
    return true;
  }
}
