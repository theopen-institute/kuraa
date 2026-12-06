// Whose this page's storage in the browser is (0173), set before anything else of the app loads, so
// that what a module reads as it loads (a component's settings) is already the person's. Imported
// first by main.ts.
//
// Signed in to a server (0170), the server says in the page which seat this is, and whether it was
// signed in to as a shared computer; anywhere else the storage is this computer's own person's, by
// their folder where the device keeps several people (0402).
import { useBrowserStorage } from '@kuraa-writer/feature-kit/storage';

/** What the server says in the page of who is signed in (a tag it adds: no script of its own). */
export interface SignedIn {
  name?: string;
  server?: string;
  /** The seat's id: whose storage this is. */
  seat?: string;
  /** Signed in as a shared or public computer: nothing kept past the page. */
  shared?: boolean;
  /** Their identity and present key are in their browser (0174, step 2): changes to the workspace signed here. */
  keys?: boolean;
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
const seat = typeof who?.seat === 'string' && /^[0-9a-f]{16}$/.test(who.seat) ? who.seat : '';
// Signed in but with no seat said (a server from before): nothing kept, as no one's storage can be told apart.
useBrowserStorage(who ? { scope: seat || 'unknown', shared: who.shared === true || !seat } : { scope: personHere(), shared: false });
