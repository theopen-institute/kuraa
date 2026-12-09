// Signing with this browser's present key, in the app's page (0174, steps 2 and 3): a change to the workspace the
// person's seat has built waits for one of their present keys, one in each browser they sign in from. This
// browser's: sealed by a passkey on the server, opened with the passkey (its PRF secret, their touch, fingerprint or
// screen lock); or, where it could not be sealed (a shared computer, a passkey without PRF), kept for this tab
// alone. Opened keys are kept in this page's memory for a few minutes, so several changes in a row ask once; never
// in the browser's storage beyond this tab.
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { hex, unhex } from './bytes.js';
import { isUnsealed, keyFromSecret, sealingKey, sign, unlock, unseal, type KeyHex, type Sealed, type Unsealed } from './identity.js';
import { boxOf, boxSaid, openSealedTo } from './browserBox.js';

/** How long opened keys are kept in the page's memory. */
const KEPT_MS = 5 * 60_000;
/** Where keys this browser could not seal are kept, for this tab (0173: the seat's own tab storage). */
export const TAB_KEYS = 'kuraa:keys';

let opened: { present: KeyHex; until: number } | null = null;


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
  return (await keysFor(tab, false))!;
}

/** As `openKeys`; `quiet`, never asking for the passkey: null where it would be needed. */
async function keysFor(tab: ReturnType<typeof browserStorage>['tab'], quiet: boolean): Promise<Unsealed | null> {
  const res = await fetch('/auth/api/vault', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Your keys could not be fetched: sign in again');
  const { present, sealed } = (await res.json()) as { present: string[]; sealed: Record<string, Sealed> };
  const kept = tabKeys(tab);
  if (kept && present.includes((await keyFromSecret(kept.present)).publicKey)) return kept;
  if (quiet) return null;
  const ids = Object.keys(sealed ?? {});
  if (!ids.length) throw new Error('This browser has no key of yours for changing the workspace. Sign out, and sign in again with “I use the Kuraa app”, or approved from a browser that has one.');
  const got = await unlock(ids);
  if (!got) throw new Error('That passkey cannot open your keys here: use the one you signed in with here, or one you gave your keys to');
  return unseal(await sealingKey(got.prf), sealed[got.credential]!);
}

async function presentKey(quiet = false): Promise<KeyHex | null> {
  if (opened && opened.until > Date.now()) return opened.present;
  opened = null;
  const keys = await keysFor(browserStorage().tab, quiet);
  if (!keys) return null;
  const key = await keyFromSecret(keys.present);
  opened = { present: key, until: Date.now() + KEPT_MS };
  return key;
}

/** Sign, with this browser's present key, what the seat asked that key to sign (`messages`: by key, hex). */
export async function signPresent(messages: Record<string, string>): Promise<{ key: string; signature: string }> {
  const key = (await presentKey())!;
  const message = messages[key.publicKey];
  if (!message) {
    opened = null;
    throw new Error('This browser’s key is not one your place here knows (your identity was recovered since): sign out, and sign in again');
  }
  return { key: key.publicKey, signature: await sign(unhex(message), key) };
}

/**
 * Sign as `signPresent` where no passkey is needed for it (the key opened a few minutes ago, or kept for this tab),
 * so the page need not ask the person to confirm with a passkey that would not be asked for; null where it is.
 */
export async function signPresentQuietly(messages: Record<string, string>): Promise<{ key: string; signature: string } | null> {
  const key = await presentKey(true);
  const message = key && messages[key.publicKey];
  if (!key || !message) return null;
  return { key: key.publicKey, signature: await sign(unhex(message), key) };
}

/**
 * This browser's box key (0583), made from its present key, as your settings are to say it: opened by the passkey;
 * `quiet`, only where no passkey is needed for it (null where it is).
 */
export async function presentBox(quiet = false): Promise<{ key: string; box: string; proof: string } | null> {
  const key = await presentKey(quiet);
  return key && boxSaid(key);
}

/** Your settings key as your computers sealed it to this browser's box (0583), hex; null where none sealed opens here (or, `quiet`, a passkey is needed). */
export async function openSettingsKey(sealedFor: Record<string, string>, quiet = false): Promise<string | null> {
  const key = await presentKey(quiet);
  if (!key) return null;
  const sealed = sealedFor[key.publicKey];
  const opened = sealed ? openSealedTo(boxOf(key), sealed) : null;
  return opened?.length === 32 ? hex(opened) : null;
}
