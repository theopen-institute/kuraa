// Bytes as text, as the host writes them: hex (keys, ids, signatures; @noble/ed25519's, which refuses what is not
// hex), and base64url without padding (as Node's Buffer writes `base64url`). Once, for the shell's identity, recovery
// and present keys.
import { etc } from '@noble/ed25519';

export const hex = (b: Uint8Array): string => etc.bytesToHex(b);
export const unhex = (s: string): Uint8Array => etc.hexToBytes(s);

export function base64url(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const fromBase64url = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
