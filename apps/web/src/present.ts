// Signing with this browser's present key, in the app's page (0174, steps 2 and 3): a change to the workspace the
// person's seat has built waits for one of their present keys, one in each browser they sign in from. This
// browser's: sealed by a passkey on the server, opened with the passkey (its PRF secret, their touch, fingerprint or
// screen lock); or, where it could not be sealed (a shared computer, a passkey without PRF), kept for this tab
// alone. Opened keys are kept in this page's memory for a few minutes, so several changes in a row ask once; never
// in the browser's storage beyond this tab.
import { browserStorage } from '@kuraa/feature-kit/storage';
import { isUnsealed, keyFromSecret, sealingKey, sign, unlock, unseal, type KeyHex, type Sealed, type Unsealed } from './identity.js';

/** How long opened keys are kept in the page's memory. */
const KEPT_MS = 5 * 60_000;
/** Where keys this browser could not seal are kept, for this tab (0173: the seat's own tab storage). */
export const TAB_KEYS = 'kuraa:keys';

let opened: { present: KeyHex; until: number } | null = null;

const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

/** Keys kept for this tab, if any. */
export function tabKeys(storage = browserStorage().tab): Unsealed | null {
  try {
    const v = JSON.parse(storage.get(TAB_KEYS) ?? 'null') as unknown;
    return isUnsealed(v) ? v : null;
  } catch {
    return null;
  }
}

/** This browser's keys: those kept for this tab, else those sealed by a passkey, opened with it. */
export async function openKeys(tab = browserStorage().tab): Promise<Unsealed> {
  const res = await fetch('/auth/api/vault', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Your keys could not be fetched: sign in again');
  const { present, sealed } = (await res.json()) as { present: string[]; sealed: Record<string, Sealed> };
  const kept = tabKeys(tab);
  if (kept && present.includes((await keyFromSecret(kept.present)).publicKey)) return kept;
  const ids = Object.keys(sealed ?? {});
  if (!ids.length) throw new Error('This browser has no key of yours for changing the workspace. Sign out, and sign in again with “I use the Kuraa app”, or approved from a browser that has one.');
  const got = await unlock(ids);
  if (!got) throw new Error('That passkey cannot open your keys here: use the one you signed in with here, or one you gave your keys to');
  return unseal(await sealingKey(got.prf), sealed[got.credential]!);
}

async function presentKey(): Promise<KeyHex> {
  if (opened && opened.until > Date.now()) return opened.present;
  opened = null;
  const key = await keyFromSecret((await openKeys()).present);
  opened = { present: key, until: Date.now() + KEPT_MS };
  return key;
}

/** Sign, with this browser's present key, what the seat asked that key to sign (`messages`: by key, hex). */
export async function signPresent(messages: Record<string, string>): Promise<{ key: string; signature: string }> {
  const key = await presentKey();
  const message = messages[key.publicKey];
  if (!message) {
    opened = null;
    throw new Error('This browser’s key is not one your place here knows (your identity was recovered since): sign out, and sign in again');
  }
  return { key: key.publicKey, signature: await sign(unhex(message), key) };
}
