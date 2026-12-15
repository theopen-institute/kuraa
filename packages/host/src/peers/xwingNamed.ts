// A device's X-Wing key named by its identity (0755, step 2b), as its box key is in its statement (0708): the device
// says its X-Wing key with its signing key (xwingKeyMessage, its word), and its person's identity names it (xwingStatement:
// the word inside what it signs, which its signer checks before signing). Only the statement counts (who.ts, xwings),
// never the word alone. The statement for this device's own key is kept beside its person's file (`xwing-named.json`)
// and said in each of its workspaces (self.ts), as its vouch is (vouched.json).
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isHexKey, isSignature } from './shapes.js';
import type { Person } from './person.js';
import { identityKeyOf } from './identityActs.js';
import { personStore } from '../base/personStore.js';
import { statementNumber, xwingKeyMessage, xwingStatementMessage } from './records.js';
import { verifyHex } from './keyKinds.js';
import { writePrivate } from '../base/keys.js';
import { signHex, type SigningKey } from '../signer.js';

/** A device's X-Wing key as its identity named it (0755): what a record of kind `xwing` carries. */
export interface XwingStatement {
  /** The device's signing key. */
  key: string;
  /** Its person's identity (its ID), and the identity's key that signed (`proof`). */
  person: string;
  personKey: string;
  /** The X-Wing key's public half, hex. */
  xwing: string;
  /** The device's word for it (xwingKeyMessage, by `key`). */
  keyProof: string;
  /** The identity's (xwingStatementMessage), numbered `n`. */
  proof: string;
  n: number;
}

const XWING = /^[0-9a-f]{2432}$/;

/** A device's own word for its X-Wing key: its signing key's signature over it. */
export const xwingWord = (signing: SigningKey, xwing: string): string => signHex('device', signing, xwingKeyMessage(signing.publicKey.toString('hex'), xwing));

/** Whether `keyProof` is `key`'s word for `xwing`. */
export const xwingWordHolds = (key: string, xwing: string, keyProof: string): boolean =>
  XWING.test(xwing) && isSignature(keyProof) && verifyHex(key, xwingKeyMessage(key, xwing), keyProof);

/**
 * `key`'s X-Wing key named by this identity (its key in hand, or held for the act in hand: identityKeyOf), with the
 * device's word for it, numbered past `after`.
 */
export function nameXwing(p: Person, key: string, xwing: string, keyProof: string, after = 0): XwingStatement {
  if (!isHexKey(key) || !xwingWordHolds(key, xwing, keyProof)) throw new Error('Not a device’s word for its X-Wing key');
  const n = statementNumber(after);
  const proof = signHex('identity', identityKeyOf(p), xwingStatementMessage(key, p.id, xwing, n, keyProof));
  return { key, person: p.id, personKey: p.publicKey.toString('hex'), xwing, keyProof, proof, n };
}

/** A statement read, its signatures checked (whether the identity's key counts is who.ts's to say); null if it is not one. */
export function readXwingStatement(v: unknown): XwingStatement | null {
  const x = v as Partial<XwingStatement> | null;
  if (!x || !isHexKey(x.key) || !isHexKey(x.person) || typeof x.personKey !== 'string' || typeof x.xwing !== 'string' || typeof x.keyProof !== 'string' || !isSignature(x.proof)) return null;
  if (!Number.isSafeInteger(x.n) || x.n! < 1 || !xwingWordHolds(x.key, x.xwing, x.keyProof)) return null;
  try {
    if (!verifyHex(x.personKey, xwingStatementMessage(x.key, x.person, x.xwing, x.n!, x.keyProof), x.proof)) return null;
  } catch {
    return null;
  }
  return { key: x.key, person: x.person, personKey: x.personKey, xwing: x.xwing, keyProof: x.keyProof, proof: x.proof, n: x.n! };
}

/** Where the statement for this device's own X-Wing key is kept, beside its person's file. */
export const xwingNamedFile = (person = personStore().personFile()) => join(dirname(person), 'xwing-named.json');

/** The statement kept for this device's X-Wing key: null where none, or not for `key` and `xwing` (its keys now). */
export async function xwingNamedHere(key: string, xwing: string, file = personStore().personFile()): Promise<XwingStatement | null> {
  try {
    const s = readXwingStatement(JSON.parse(await readFile(xwingNamedFile(file), 'utf8')));
    return s && s.key === key && s.xwing === xwing ? s : null;
    // eslint-disable-next-line kuraa/read-not-absent -- re-signed, numbered by time
  } catch {
    return null;
  }
}

/** Keep the statement for this device's X-Wing key, where it is for its keys now and later than the one kept. */
export async function keepXwingNamed(s: XwingStatement, file = personStore().personFile()): Promise<boolean> {
  const now = await xwingNamedHere(s.key, s.xwing, file);
  if (now && (now.proof === s.proof || (now.personKey === s.personKey && now.n >= s.n))) return false;
  await writePrivate(xwingNamedFile(file), JSON.stringify(s));
  return true;
}
