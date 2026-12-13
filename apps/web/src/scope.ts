// Whose this page's storage in the browser is (0173), set before anything else of the app loads, so
// that what a module reads as it loads (a component's settings) is already the person's. Imported
// first by main.ts.
//
// Signed in to a server (0170), the server says in the page which server device this is, and whether it was
// signed in to as a shared computer; anywhere else the storage is this computer's own person's, by
// their folder where the device keeps several people (0402).
import { useBrowserStorage } from '@kuraa-writer/feature-kit/storage';

/** What the server says in the page of who is signed in (a tag it adds: no script of its own). */
export interface SignedIn {
  name?: string;
  server?: string;
  /**
   * The server device's id: whose storage this is, its keys named by the id alone (`kuraa@<id>/…`), so what a browser
   * kept while the field was `seat` (before 0713) is still its person's.
   */
  serverDevice?: string;
  /** Signed in as a shared or public computer: nothing kept past the page. */
  shared?: boolean;
}

export function signedInHere(): SignedIn | null {
  const tag = document.querySelector<HTMLMetaElement>('meta[name="kuraa-signed-in"]');
  if (!tag) return null;
  try {
    const who = JSON.parse(tag.content) as unknown;
    return who && typeof who === 'object' ? (who as SignedIn) : {};
  } catch {
    // Said nothing readable: signed in, but no name.
    return {};
  }
}

/**
 * On a device several people use (0402), whose page this is: the folder of the person signed in, which its hub says in
 * the page; '' for the device's first person, whose page says nothing and keeps its storage as before.
 */
export function personHere(): string {
  const folder = document.querySelector<HTMLMetaElement>('meta[name="kuraa-person"]')?.content ?? '';
  return /^[0-9a-f]{16}$/.test(folder) ? folder : '';
}

const who = signedInHere();
const serverDevice = typeof who?.serverDevice === 'string' && /^[0-9a-f]{16}$/.test(who.serverDevice) ? who.serverDevice : '';
// Signed in but with no server device said (a server from before): nothing kept, as no one's storage can be told apart.
useBrowserStorage(who ? { scope: serverDevice || 'unknown', shared: who.shared === true || !serverDevice } : { scope: personHere(), shared: false });
