// What a release of the Tauri app is signed with, and whether it is all there
// (0135): a build that installed copies update to (KURAA_UPDATES) is signed, or
// not built. Before, a secret not set left the build to go on unsigned, and be
// published, nothing failing.
//
//   every platform   TAURI_SIGNING_PRIVATE_KEY: the updater takes only updates signed with it
//                    (TAURI_UPDATER_PUBKEY, its public half, is asked for by build.mjs)
//   a Mac            KURAA_SIGN_IDENTITY (a Developer ID), and Apple's credentials to notarize
//   Windows          KURAA_WINDOWS_SIGN_COMMAND
//
// KURAA_UNSIGNED says outright which platform's code may go unsigned all the same
// (`mac`, `win`, or both with a comma), as for the Electron app; never the
// update's own signature. Updates tried out from this computer (KURAA_UPDATES an
// http://127.0.0.1 address) need only the updater's key.

/** Apple's credentials to notarize with, as package-mac.mjs takes them. */
const notarizes = (env) => !!(env.APPLE_KEYCHAIN_PROFILE || (env.APPLE_ID && env.APPLE_APP_SPECIFIC_PASSWORD && env.APPLE_TEAM_ID) || (env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER));

/**
 * What a build that updates itself lacks to be released, each as a sentence; none: it may be built.
 * `platform` is Node's (darwin, win32, linux); `tryingOut`: its updates come from this computer.
 */
export function missingForRelease(env, platform, tryingOut = false) {
  const missing = [];
  if (!env.TAURI_SIGNING_PRIVATE_KEY) missing.push('TAURI_SIGNING_PRIVATE_KEY, which signs its updates (installed copies take no update without it)');
  const os = { darwin: 'mac', win32: 'win' }[platform];
  const unsigned = (env.KURAA_UNSIGNED || '').split(/[\s,]+/).filter(Boolean);
  if (tryingOut || !os || unsigned.includes(os)) return missing;
  const code = [];
  if (os === 'mac') {
    if (!env.KURAA_SIGN_IDENTITY) code.push('KURAA_SIGN_IDENTITY, the Developer ID it is signed with');
    if (!notarizes(env)) code.push("Apple's credentials to notarize it (APPLE_API_KEY with APPLE_API_KEY_ID and APPLE_API_ISSUER, or APPLE_KEYCHAIN_PROFILE, or APPLE_ID with APPLE_APP_SPECIFIC_PASSWORD and APPLE_TEAM_ID)");
  }
  if (os === 'win' && !env.KURAA_WINDOWS_SIGN_COMMAND) code.push('KURAA_WINDOWS_SIGN_COMMAND, which signs the program and its installer');
  if (code.length) code[code.length - 1] += ` (KURAA_UNSIGNED=${os} builds it unsigned all the same)`;
  return [...missing, ...code];
}
