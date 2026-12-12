// Your passkey used on a server's page, for the app (docs/decisions/0643): the app asks the server (an ask: what for,
// and the hash of a secret it keeps), opens the server's page in the browser, where its person uses their passkey (or
// proves their address and makes one), and the page hands back a code: by a link (`kuraa://account?ask=…&code=…`) that
// brings the app forward, or typed, where links do not reach the app (a browser of its own, the app in a browser). The
// code with the secret is the grant: the code alone, seen by someone else, is no use, nor the secret without the page.
import type { AccountGrant } from './shell.js';

/** The asks waiting for their code, by id: given it by the link from the page (handBack) or as typed. */
const waiting = new Map<string, (code: string) => void>();

/** A code from the server's page (the link back): to the ask waiting for it here; false where none is (closed, or another window's). */
export function handBack(ask: string, code: string): boolean {
  const w = waiting.get(ask);
  if (!w) return false;
  w(code);
  return true;
}

/** Wait for an ask's code to come back by the link; `stop` lets it go (cancelled, or typed instead). */
export function waitForCode(ask: string, then: (code: string) => void): () => void {
  waiting.set(ask, then);
  return () => {
    if (waiting.get(ask) === then) waiting.delete(ask);
  };
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A secret kept by the app for one ask: 32 random bytes; and its SHA-256 (hex), all the server is given of it. */
export async function newSecret(): Promise<{ secret: string; hash: string }> {
  const secret = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
  return { secret, hash: [...digest].map((b) => b.toString(16).padStart(2, '0')).join('') };
}

/** The code as typed: its six digits (0694; eight from a server before), where it has them; else null. */
export function codeOf(typed: string): string | null {
  const digits = typed.replace(/\D/g, '');
  return digits.length === 6 || digits.length === 8 ? digits : null;
}

/** A grant as a header carries it, for an act needing your identity's key (the host's ACCOUNT_GRANT_HEADER). */
export const grantLine = (g: AccountGrant): string => `${g.ask}.${g.code}.${g.secret}`;
