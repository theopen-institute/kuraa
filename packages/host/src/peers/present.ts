// A key the person holds where they are, not here (docs/decisions/0174-keys-a-server-holds-change-no-one.md,
// step 2): a seat's person's present key, kept in their browser, sealed by their passkey. A change to the
// workspace the seat makes for them is built here (its parents, as any), and signed there: the seat asks, the
// page signs once the person has used their passkey, and the seat goes on with the signature it was given,
// checked. Nothing here can sign with it.
import { randomBytes } from 'node:crypto';
import crypto from 'hypercore-crypto';

/** Signs with a key held elsewhere: for whom (its public key), and asked for each signature. */
export interface PresentSigner {
  /** The key, hex: vouched for by the person's identity, unmarked. */
  readonly key: string;
  /** A signature over `message` by the key, hex; `what`: the change, in words, for the person to confirm. */
  sign(message: Buffer, what: string): Promise<string>;
}

/** A present key's vouch, as its person's identity and the key itself signed it (a vouch record's fields). */
export interface PresentVouch {
  key: string;
  person: string;
  personKey: string;
  name: string;
  proof: string;
  keyProof: string;
}

/** A seat's person's present key: who signs for it (the page, once they confirm), and their identity's word for it. */
export interface PresentOptions {
  signer: WaitingSigner;
  vouch: PresentVouch;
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
    default: return 'Change the workspace';
  }
}

/** A signature asked for and not yet given. */
export interface Asked {
  id: string;
  /** What is to be signed, hex. */
  message: string;
  what: string;
  /** When it stops waiting (ms). */
  until: number;
}

/** How long a change waits for its person to confirm it. */
export const WAIT_MS = 2 * 60_000;

/** Said when the person did not confirm (cancelled, or not in time). */
export const NOT_CONFIRMED = 'Not confirmed with your passkey, so nothing was changed';

/**
 * A present key's signer for a seat: each signature waits for the person's page to give it (`answer`), which is
 * checked against the key, or to refuse it, or for its time to pass.
 */
export class WaitingSigner implements PresentSigner {
  private readonly waiting = new Map<string, Asked & { done(sig: string | null): void }>();

  constructor(readonly key: string, private readonly waitMs = WAIT_MS) {
    if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Not a key');
  }

  sign(message: Buffer, what: string): Promise<string> {
    const id = randomBytes(12).toString('base64url');
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => finish(null), this.waitMs);
      timer.unref?.();
      const finish = (sig: string | null) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        if (sig) resolve(sig);
        else reject(new Error(NOT_CONFIRMED));
      };
      this.waiting.set(id, { id, message: message.toString('hex'), what, until: Date.now() + this.waitMs, done: finish });
    });
  }

  /** What is waiting to be signed, oldest first. */
  asked(): Asked[] {
    return [...this.waiting.values()].map(({ id, message, what, until }) => ({ id, message, what, until }));
  }

  /** The page's signature for what was asked: taken only if it is the key's over that message. */
  answer(id: string, signature: string): boolean {
    const w = this.waiting.get(id);
    if (!w || !/^[0-9a-f]{128}$/.test(signature)) return false;
    if (!crypto.verify(Buffer.from(w.message, 'hex'), Buffer.from(signature, 'hex'), Buffer.from(this.key, 'hex'))) return false;
    w.done(signature);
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
