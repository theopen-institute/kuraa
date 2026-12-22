// Who an identity goes on as (docs/decisions/1010-an-identity-retired-without-a-new-rule.md), as a device of theirs says it
// to the retiring one: whose they are (their log), that device's signing key vouched for by their identity, with the
// key's own word, and its X-Wing key and their backup key's, as their identity and backup key named them. Everything a
// workspace needs to know them by before they are in it, so that the retiring identity's device puts it on record there
// itself (KeyRecords.introduce), and wraps the spaces' keys for them once they have its place, without them being there. Each
// part is signed for any workspace, as what a device says of itself is; nothing in it is secret.
import { boxKeys, xwingKeys } from '../boxKey.js';
import { signHex } from '../signer.js';
import { readVouched } from './approvals.js';
import { backupNamed } from './backupKey.js';
import { backupXwingHere, readBackupXwing, type BackupXwing } from './backupXwing.js';
import { verifyHex } from './keyKinds.js';
import { lineOf, readLine } from './lines.js';
import { holdsIdentity, identityAct, IdentityKeyNeeded, readPerson, signingFile, signingKey, unlocked, vouchedHere, vouchFor, type Vouched } from './person.js';
import { vouchMessage } from './records.js';
import { isHexKey, isSignature } from './shapes.js';
import { nameXwing, readXwingStatement, xwingNamedHere, xwingWord, type XwingStatement } from './xwingNamed.js';

/** A device of the successor's, as it says who they are. */
export interface Successor {
  /** Its signing key, and what it is called. */
  key: string;
  device: string;
  /** Their identity's word for the key, with their log and name. */
  vouched: Vouched;
  /** The key's own word for them (vouchMessage). */
  keyProof: string;
  xwing: XwingStatement | null;
  backup: BackupXwing | null;
}

/** Said where the successor's device has no word of their identity's for its key, and has not their identity to give it. */
const NOT_VOUCHED = 'This device is not yet known as one of yours. Open Kuraa on the device with your identity key, then try again.';

/**
 * This device's person, as they are said to an identity retiring into them: with the word their identity gave for this
 * device's key where it is kept here, else given now, in an act of theirs (only where this device holds their identity).
 */
export async function successorSaid(device: string, file: string): Promise<Successor> {
  const p = await readPerson(file);
  if (!p) throw new Error('Make your identity on this device first');
  const signing = await signingKey(signingFile(file));
  const key = signing.publicKey.toString('hex');
  const box = (await boxKeys(file)).publicKey.toString('hex');
  const xwing = (await xwingKeys(file)).publicKey.toString('hex');
  const pk = p.publicKey.toString('hex');
  const kept = async () => {
    const v = await vouchedHere(file);
    const x = await xwingNamedHere(key, xwing, file);
    return { v: v && v.id === p.id && v.personKey === pk && v.box === box && !v.held ? v : null, x: x?.person === p.id && x.personKey === pk ? x : null };
  };
  let { v, x } = await kept();
  if ((!v || !x) && holdsIdentity(p)) {
    await identityAct('say which device of yours this is', async () => {
      const q = await unlocked(p);
      v ??= vouchFor(q, key, q.name, { box });
      x ??= nameXwing(q, key, xwing, xwingWord(signing, xwing));
    });
  }
  if (!v) throw new IdentityKeyNeeded(NOT_VOUCHED);
  const backup = backupNamed(p.events);
  return {
    key, device, vouched: { ...v, events: p.events }, xwing: x,
    keyProof: signHex('device', signing, vouchMessage(key, v.id, v.name, false, v.box)),
    backup: backup ? await backupXwingHere(p.id, backup, file).catch(() => null) : null,
  };
}

/** What a successor's device said, read: every signature checked; null where any does not hold. */
export function readSuccessor(v: unknown): Successor | null {
  const x = v as Partial<Successor> | null;
  if (!x || !isHexKey(x.key) || typeof x.device !== 'string' || !isSignature(x.keyProof)) return null;
  const vouched = readVouched(x.vouched, x.key);
  if (!vouched || vouched.held || vouched.box === undefined) return null;
  if (!verifyHex(x.key, vouchMessage(x.key, vouched.id, vouched.name, false, vouched.box), x.keyProof)) return null;
  const xwing = x.xwing ? readXwingStatement(x.xwing) : null;
  if (xwing && (xwing.key !== x.key || xwing.person !== vouched.id)) return null;
  const backup = x.backup ? readBackupXwing(x.backup) : null;
  return { key: x.key, device: x.device.slice(0, 200), vouched, keyProof: x.keyProof, xwing, backup: backup?.person === vouched.id ? backup : null };
}

/** The line a successor's device shows as four words (PairKind `succeed`), and one read. */
export const successorLine = (s: Successor): string => lineOf('kuraa-succeed', { ...s });
export function readSuccessorLine(line: string): Successor {
  const s = readSuccessor(readLine(line, 'kuraa-succeed'));
  if (!s) throw new Error('Those words are not from an identity taking over from this one');
  return s;
}

