// What is sealed for your own computers alone (decision 0206: credentials, choice B; 0454: the settings key). A key of
// 32 random bytes, the **settings key**, made with your settings' store (0205) the first time anything is sealed, and
// kept on each computer of yours with the keys it replaced (settingsRing.ts), so that what was sealed before still
// opens until it is sealed again. It reaches another computer of yours sealed to that computer's own box key (X25519,
// boxKey.ts; settingsKeys.ts), or in the `kuraa-id:` line while computers take your identity whole. Never given to a
// server device or a server: a copy of your store anywhere else holds what is sealed and cannot read it. Made anew when a device
// of yours is removed as lost or stolen, and in a recovery (0454; 0453, M2). Which key is sealed with now is
// SettingsKeys' to say (0660: sealKeyNow).
//
// Sealed with AES-256-GCM: what it seals cannot be read, nor changed unnoticed, without the key. This file keeps that
// form; the ring and the box key are each in a file of their own (0660), and named here too, as before.
import { openWith, randomBytes, sealWith } from './crypto.js';

export { anewFile, ensureSealKey, keepSealKey, keyId, newSealKey, readSealKey, RingDamaged, sealKeyFile, sealKeys } from './settingsRing.js';
export { boxFile, boxKeys, openSealedTo, sealTo, type BoxKeys } from './boxKey.js';

// What is sealed with it ----------------------------------------------------------------------------------------------

/**
 * What is sealed, as text: `v2.<iv>.<tag>.<sealed>`, each base64url, bound to its `name` (AES-GCM's associated data,
 * 0298): opened only as what it was sealed as, so that what is sealed for one thing (a Zotero key) cannot be put in
 * another's place (a site's token) by whoever holds the store.
 */
export function seal(key: Buffer, value: unknown, name: string): string {
  const iv = randomBytes(12);
  const sealed = sealWith('aes-256-gcm', key, iv, JSON.stringify(value), Buffer.from(name, 'utf8'));
  const tag = sealed.subarray(sealed.length - 16);
  return ['v2', iv.toString('base64url'), tag.toString('base64url'), sealed.subarray(0, sealed.length - 16).toString('base64url')].join('.');
}

/**
 * What was sealed as `name`, or null where it cannot be opened with this key (another's, changed, sealed as something
 * else, or sealed before 0298 bound it to its name: `v1`, sealed again by the computer it was given to).
 */
export function unseal(key: Buffer, text: string, name: string): unknown {
  const [v, iv, tag, sealed] = text.split('.');
  if (v !== 'v2' || !iv || !tag || sealed === undefined) return null;
  const opened = openWith('aes-256-gcm', key, Buffer.from(iv, 'base64url'), Buffer.concat([Buffer.from(sealed, 'base64url'), Buffer.from(tag, 'base64url')]), Buffer.from(name, 'utf8'));
  if (!opened) return null;
  try {
    return JSON.parse(opened.toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

/**
 * What was sealed as `name`, opened by the first of `keys` that opens it, and which (0: the first, the one sealed with
 * now): one opened by another is to be sealed again with the first.
 */
export function unsealAny(keys: readonly Buffer[], text: string, name: string): { value: unknown; by: number } | null {
  for (let i = 0; i < keys.length; i++) {
    const value = unseal(keys[i]!, text, name);
    if (value !== null) return { value, by: i };
  }
  return null;
}

/** Whether what is sealed was sealed before 0298, unbound to its name: to be sealed again. */
export const sealedBefore = (text: string): boolean => text.startsWith('v1.');
