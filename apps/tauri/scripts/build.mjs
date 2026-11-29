// Builds the Tauri app (decision 0127), once scripts/stage.mjs has gathered what
// it carries: `tauri build` for this platform, then, on a Mac, package-mac.mjs
// (signing, notarizing, the zip and DMG, the update files).
//
//   node scripts/build.mjs           the app, for release (what it updates from: KURAA_UPDATES)
//   node scripts/build.mjs --test    the app the desktop tests drive (src/testing.rs), never released: on a Mac
//                                    its bundle; elsewhere target/release/Kuraa, its resources beside it
//
// Updates: KURAA_UPDATES says where the app looks for newer releases, as for the
// Electron app: `github:<owner>/<repo>` (each release's latest.json, at
// releases/latest/download/latest.json) or an https URL (a folder holding
// latest.json and the updates; or http://127.0.0.1:<port>, to try updating out).
// Tauri's updater takes only updates signed with the
// key whose public half is built in: TAURI_UPDATER_PUBKEY (from `tauri signer
// generate`), with TAURI_SIGNING_PRIVATE_KEY (and its password,
// TAURI_SIGNING_PRIVATE_KEY_PASSWORD) to sign this build's. Without KURAA_UPDATES,
// the app built does not update itself.
//
// Signing on a Mac: KURAA_SIGN_IDENTITY (a "Developer ID Application" certificate in
// the keychain); notarizing with the Electron app's variables (APPLE_KEYCHAIN_PROFILE;
// or APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD and APPLE_TEAM_ID; or APPLE_API_KEY,
// APPLE_API_KEY_ID and APPLE_API_ISSUER). On Windows, Tauri signs with what its
// configuration names (bundle.windows.signCommand), given in KURAA_WINDOWS_SIGN_COMMAND.
//
// With KURAA_UPDATES the build is a release, and stops here if what signs it is
// missing (0136; release-inputs.mjs says what, and KURAA_UNSIGNED). Without, it
// is signed with what there is, or not at all.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { argv, env, execPath, platform, stdout } from 'node:process';
import { missingForRelease } from './release-inputs.mjs';

const APP = resolve(import.meta.dirname, '..');
const test = argv.includes('--test');

/** Where updates are, from KURAA_UPDATES; null: nowhere. */
function endpoint() {
  const where = (env.KURAA_UPDATES || '').trim();
  if (!where) return null;
  const gh = /^github:([\w.-]+)\/([\w.-]+)$/.exec(where);
  if (gh) return `https://github.com/${gh[1]}/${gh[2]}/releases/latest/download/latest.json`;
  if (/^https:\/\//.test(where) || loopback(where)) return `${where.replace(/\/$/, '')}/latest.json`;
  throw new Error(`KURAA_UPDATES should be github:<owner>/<repo> or an https URL, not "${where}"`);
}
/** Plain HTTP only on this computer: for trying updates out (a folder served here). */
const loopback = (url) => /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(url);

const config = {};
const updates = endpoint();
if (updates) {
  if (!env.TAURI_UPDATER_PUBKEY) throw new Error('KURAA_UPDATES names where the app updates from, so TAURI_UPDATER_PUBKEY must name the key its updates are signed with');
  // A release is signed, or not built (0136; release-inputs.mjs).
  const missing = test ? [] : missingForRelease(env, platform, loopback(updates));
  if (missing.length) throw new Error(`KURAA_UPDATES makes this a build installed copies update to, which is signed. Missing:\n  ${missing.join('\n  ')}`);
  config.plugins = { updater: { pubkey: env.TAURI_UPDATER_PUBKEY, endpoints: [updates], windows: { installMode: 'passive' }, ...(loopback(updates) ? { dangerousInsecureTransportProtocol: true } : {}) } };
  // Windows and Linux: Tauri makes the update files itself (signed with TAURI_SIGNING_PRIVATE_KEY). A Mac's are made
  // by package-mac.mjs, after it signs the app.
  if (platform !== 'darwin') config.bundle = { createUpdaterArtifacts: true };
}
if (platform === 'win32' && env.KURAA_WINDOWS_SIGN_COMMAND) config.bundle = { ...config.bundle, windows: { signCommand: env.KURAA_WINDOWS_SIGN_COMMAND } };

const overlay = join(APP, 'build', 'tauri.build.json');
mkdirSync(join(APP, 'build'), { recursive: true });
writeFileSync(overlay, `${JSON.stringify(config, null, 2)}\n`);

// The tests run a Mac's app from its bundle, and elsewhere the program as built, with what it carries beside it.
const bundles = test ? (platform === 'darwin' ? 'app' : null) : { darwin: 'app', win32: 'nsis', linux: 'deb,rpm,appimage' }[platform];
const args = ['exec', 'tauri', 'build', '--config', overlay, ...(bundles ? ['--bundles', bundles] : ['--no-bundle']), ...(test ? ['--features', 'test-control'] : [])];
// A Mac's app is signed by package-mac.mjs, not by Tauri's bundler (whose copy of each file would then be sealed
// before Tauri is done with it).
const buildEnv = { ...env };
if (platform === 'darwin') delete buildEnv.APPLE_SIGNING_IDENTITY;
// The test build is a release build too (as fast, and as the person's), told apart by its feature alone.
execFileSync('pnpm', args, { cwd: APP, stdio: 'inherit', env: buildEnv, shell: platform === 'win32' });
if (platform === 'darwin') execFileSync(execPath, [join(APP, 'scripts/package-mac.mjs'), ...(test ? ['--test'] : [])], { stdio: 'inherit' });
stdout.write(`build: done${updates ? `, updating from ${updates}` : test ? ' (for the tests)' : ', not updating itself (no KURAA_UPDATES)'}\n`);
