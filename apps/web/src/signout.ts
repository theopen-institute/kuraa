// Signing out of a server from a browser (0170), and forgetting what was kept here for the person (0173).
//
// The app's page cannot forget its own rooms' cache while its rooms hold it open, so signing out
// notes whose storage to forget, for this tab, and the sign-in page it goes to forgets it there,
// with nothing open.
import { forgetBrowserStorage } from '@kuraa-writer/feature-kit/storage';
import { keyFromSecret, revokeKeyText, sign } from './identity.js';
import { tabKeys } from './present.js';

const FORGET_KEY = 'kuraa:forget';

/** How long a shared computer's page waits with no typing, clicking or scrolling before it signs out. */
export const SHARED_IDLE_MS = 30 * 60_000;

/**
 * Sign out: the session ended on the server, then to the sign-in page, which forgets what was kept for `scope`. A
 * present key kept in this tab alone (a shared computer, a passkey that cannot seal) is revoked by its own word as it
 * goes (0454): the copy forgotten here could not be unsent. One sealed by a passkey stays, for the next sign-in with it.
 */
export function signOut(scope: string): void {
  try {
    if (scope) sessionStorage.setItem(FORGET_KEY, scope);
  } catch { /* unavailable: nothing was kept for this tab either */ }
  void retired()
    .then((present) => fetch('/auth/api/signout', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(present ? { present } : {}) }))
    .finally(() => location.replace('/auth/'));
}

/**
 * This tab's present key's revocation, by the key (records.ts, revokeKeyMessage); null where none is kept for the tab.
 * `tab`: the seat's tab storage, where the page is not the app's (the account page, 0473 L8).
 */
export async function retired(tab?: Parameters<typeof tabKeys>[0]): Promise<{ key: string; proof: string } | null> {
  try {
    const kept = tabKeys(tab);
    if (!kept) return null;
    const key = await keyFromSecret(kept.present);
    return { key: key.publicKey, proof: await sign(revokeKeyText(key.publicKey), key) };
  } catch {
    return null;
  }
}

/** On the sign-in page: forget what signing out asked to (or `scope`, signing out from there). */
export async function forgetSignedOut(scope?: string): Promise<void> {
  let asked: string | null = null;
  try {
    asked = sessionStorage.getItem(FORGET_KEY);
    sessionStorage.removeItem(FORGET_KEY);
  } catch { /* unavailable */ }
  for (const s of new Set([asked, scope])) if (s) await forgetBrowserStorage(s);
}

/**
 * On a server's sign-in page: what 0.15.0 kept on a server's page before storage was each seat's (0173),
 * deleted. It cannot be told whose it was, and is never read again (a seat's keys and databases now begin
 * `kuraa@`), so deleting it loses nothing the app could reach, and leaves nothing for the next person.
 * Only a server serves this page, and its origin is its seats' alone.
 */
export async function forgetUnscoped(): Promise<void> {
  const old = (k: string | null | undefined): k is string => !!k && k.startsWith('kuraa') && !k.startsWith('kuraa@') && k !== FORGET_KEY;
  for (const which of [() => localStorage, () => sessionStorage]) {
    try {
      const s = which();
      const keys: string[] = [];
      for (let i = 0; i < s.length; i++) if (old(s.key(i))) keys.push(s.key(i)!);
      for (const k of keys) s.removeItem(k);
    } catch { /* unavailable: nothing was kept */ }
  }
  try {
    // The rooms' cache, by each room's name (no `kuraa@`): only where the browser lists its databases.
    const listed = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    await Promise.all(listed.map((d) => d.name).filter((n): n is string => !!n && !n.startsWith('kuraa@')).map((n) => new Promise<void>((done) => {
      const r = indexedDB.deleteDatabase(n);
      r.onsuccess = r.onerror = r.onblocked = () => done();
    })));
  } catch { /* unavailable: nothing was kept */ }
}

/** On a shared computer: sign out after `ms` with no one using the page. Returns how to stop. */
export function signOutWhenIdle(out: () => void, ms = SHARED_IDLE_MS, target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
  let timer = setTimeout(out, ms);
  const used = () => {
    clearTimeout(timer);
    timer = setTimeout(out, ms);
  };
  const events = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const;
  for (const e of events) target.addEventListener(e, used, { passive: true, capture: true });
  return () => {
    clearTimeout(timer);
    for (const e of events) target.removeEventListener(e, used, { capture: true });
  };
}
