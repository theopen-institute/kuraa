// pnpm dev's host and the Mac's Keychain (decision 0575): loaded into the host before it starts (`--import`), it gives
// the host the system's key store as the desktop app does (0391, step 4), so the credentials the app has moved into the
// Keychain (a Zotero key, a reMarkable pairing) are read here too, from the same items: the service `Kuraa`, each by
// its name (`features.references-zotero/key`), through the same Rust library the app uses (keyring, here by its Node
// binding). What is kept here goes into the Keychain too, so the app reads it.
//
// The Keychain lets the app that made an item read it without asking; this is Node, so macOS asks once ("node wants to
// use your confidential information stored in Kuraa"): Always Allow, and it asks again only for another Node.
//
// On a Mac only (the Keychain is what the app uses there, and Windows keeps its items another way, 0454), never where
// KURAA_PERSON names an identity of its own (the tests', whose credentials must not reach the person's Keychain), and
// not with KURAA_KEYCHAIN=off. Keys the app moved into the Keychain (the identity's, 0454; this device's signing key,
// box key and settings keys, 0576) are read from it too; keys made here stay in their files (identityUnderApp: no app).
import { AsyncEntry } from '@napi-rs/keyring';
import { useKeyStore } from '../packages/host/src/credentials.js';

/** The service the desktop app keeps each secret under (apps/tauri/src-tauri/src/keystore.rs). */
const SERVICE = 'Kuraa';

/** Whether pnpm dev's host reads and keeps credentials in the Keychain. */
export const devKeychainOn = (env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): boolean =>
  platform === 'darwin' && !env.KURAA_PERSON && env.KURAA_KEYCHAIN !== 'off' && !env.CI;

if (devKeychainOn()) {
  const entry = (name: string) => new AsyncEntry(SERVICE, name);
  useKeyStore(
    {
      get: (name) => entry(name).getPassword(),
      set: (name, secret) => entry(name).setPassword(secret),
      remove: async (name) => void (await entry(name).deleteCredential()),
    },
    (m) => console.error(`[keychain] ${m}`),
  );
}
