// The key a device has already, said as it asks to be yours again (1040): its words (holder.ts, deviceRequest) and a
// server's sign-in (the server's accounts) carry it, and whoever answers vouches for that key instead of the one made
// for the request, so the device stays the device it was. One rule for both (keyToVouch): the identity is the
// answerer's, the key kept signed for this very request (so only a device that holds it can have it vouched for, and
// with no box key but its own), and the answerer still counts the key among that identity's devices.
import { keptKeyText } from '@kuraa-writer/kernel/signed';
import { isHexKey } from './shapes.js';
import { verifyHex } from './keyKinds.js';
import { signHex, type SigningKey } from '../signer.js';

/** A device's X-Wing key as it asks with it (0755): the key, and its word for it by a signing key of its own. */
export interface XwingSaid {
  xwing: string;
  proof: string;
}

/**
 * The key a device has already, as it says it when it asks: its signing key, the identity that vouched for it, that
 * key's word for this request (`proof`: keptWord), and its word for the device's X-Wing key.
 */
export interface KeptSaid {
  signing: string;
  id: string;
  proof: string;
  xwing?: XwingSaid;
}

/** The kept key's word for a request: over the key asked with and the box key asked with. */
export const keptWord = (kept: SigningKey, signing: string, box: string): string => signHex('device', kept, Buffer.from(keptKeyText(kept.publicKey.toString('hex'), signing, box)));

/** Whether `proof` is `kept`'s word for a request made with `signing` and `box`. */
export const keptWordHolds = (kept: string, signing: string, box: string, proof: unknown): boolean =>
  typeof proof === 'string' && isHexKey(kept) && isHexKey(signing) && isHexKey(box) && verifyHex(kept, Buffer.from(keptKeyText(kept, signing, box)), proof);

/**
 * Which key to vouch for: the one the device has already, where it is `person`'s identity it says vouched for it, its
 * word for this request holds, and the answerer still counts it a device of theirs (`still`: not removed; on a server,
 * among the account's); else the one made for the request. The same request, with that key as its `signing`.
 */
export function keyToVouch<T extends { signing: string; box: string; xwing?: XwingSaid; kept?: KeptSaid }>(r: T, person: string, still: (key: string) => boolean): T {
  const k = r.kept;
  if (!k || k.id !== person || !keptWordHolds(k.signing, r.signing, r.box, k.proof) || !still(k.signing)) return r;
  const { xwing: _made, ...rest } = r;
  return { ...rest, signing: k.signing, ...(k.xwing ? { xwing: k.xwing } : {}) } as T;
}
