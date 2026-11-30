// Signing with the present key, in the app's page (0174, step 2): a change to the workspace the person's seat has
// built waits for it. Their keys, sealed by each passkey on the server, are opened with the passkey (its PRF
// secret, their touch, fingerprint or screen lock), the change signed, and the keys kept in this page's memory
// for a few minutes, so several changes in a row ask once; never in the browser's storage.
import { keyFromSecret, sealingKey, sign, unlock, unseal, type KeyHex, type Sealed } from './identity.js';

/** How long opened keys are kept in the page's memory. */
const KEPT_MS = 5 * 60_000;

let opened: { present: KeyHex; until: number } | null = null;

const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

async function presentKey(): Promise<KeyHex> {
  if (opened && opened.until > Date.now()) return opened.present;
  opened = null;
  const res = await fetch('/auth/api/vault', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Your keys could not be fetched: sign in again');
  const { present, sealed } = (await res.json()) as { present: string | null; sealed: Record<string, Sealed> };
  const ids = Object.keys(sealed ?? {});
  if (!present || !ids.length) throw new Error('No passkey of yours keeps your keys here. Recover with your recovery key on the sign-in page, or make this change in the Kuraa app.');
  const got = await unlock(ids);
  if (!got) throw new Error('That passkey cannot open your keys here: use the one you joined with, or one you gave your keys to');
  const keys = await unseal(await sealingKey(got.prf), sealed[got.credential]!);
  const key = await keyFromSecret(keys.present);
  if (key.publicKey !== present) throw new Error('These keys are not your present key here: recover with your recovery key');
  opened = { present: key, until: Date.now() + KEPT_MS };
  return key;
}

/** Sign `message` (hex) with this person's present key, opened by their passkey: the signature, hex. */
export async function signPresent(message: string): Promise<string> {
  return sign(unhex(message), await presentKey());
}
