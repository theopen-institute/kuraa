// The key a workspace's folder had before it took the device's one key (1037, carries/device-one-key.ts), shown to a
// device that does not know the new one yet. Carried, the device is a device anew of the same person, and says so in
// the records under its new key; but one carried while it was behind (off as someone was removed and the workspace's
// secret made anew) can no longer show the secret, and no one knows its new key, so every device would turn it away
// for good. So its hello carries the key of before with that key's signature over the new key and the device it is
// said to: who holds the key of a device in the workspace is heard as that device is, secret or none, as that device
// connecting under its key of before would be.
// TRANSITION(1037, until 0.40): the key of before shown in a hello (hellos.ts, hearing.ts wasIn) and on a connection (deviceSwarm.ts, NOW).
import { deviceWasText } from '@kuraa-writer/kernel/signed';
import { isHexKey } from './shapes.js';
import { verifyHex } from './keyKinds.js';
import { signHex, type SigningKey } from '../signer.js';

export interface WasSaid {
  key: string;
  signature: string;
}

/** The key of before's word, for the device `to`, that it is `now`. */
export const wasFor = (before: SigningKey, now: string, to: string): WasSaid => {
  const key = before.publicKey.toString('hex');
  return { key, signature: signHex('device', before, Buffer.from(deviceWasText(key, now, to))) };
};

/** The key a hello shows its device had before, where its word holds for `now`, said to `to`; else null. */
export const wasShown = (said: unknown, now: string, to: string): string | null => {
  const w = said as Partial<WasSaid> | undefined;
  if (!w || typeof w.key !== 'string' || !isHexKey(w.key) || typeof w.signature !== 'string') return null;
  return verifyHex(w.key, Buffer.from(deviceWasText(w.key, now, to)), w.signature) ? w.key : null;
};
