// node apps/notes-mac/scripts/make-app.mjs [--no-build] [--adhoc | --sign <identity>] [--notarize] [--install]
//
// The notes app (0601) as a Mac app: apps/notes-mac/dist/Kuraa Notes.app, opened like any other. It carries its host
// (core/host-bare's notes.bundle, in Contents/Resources/host, with the 40-odd native addons the bundle loads from
// beside it, as its header names them) and BareKit (Contents/Frameworks), so that it needs nothing of this repository
// to run.
//
//   --no-build   the bundles and the Swift build as they are (else: node core/host-bare/build.mjs, swift build -c release)
//   --sign <id>  signed by that identity; by default this Mac's first "Developer ID Application" one, with the hardened
//                runtime (V8 needs its JIT: entitlements.plist), each addon and the framework signed first
//   --adhoc      signed by no one (`codesign -s -`): runs on this Mac, not elsewhere; no hardened runtime, which would
//                refuse the addons (library validation needs a team)
//   --notarize   sent to Apple's notary and stapled, for other Macs to open it: an App Store Connect key in
//                APPLE_API_KEY (its .p8), APPLE_API_KEY_ID and APPLE_API_ISSUER, or a notarytool profile in
//                APPLE_KEYCHAIN_PROFILE
//   --install    copied to /Applications
//
// Updates (0872, 0887): KURAA_NOTES_UPDATES says where the app looks for newer releases, as KURAA_UPDATES does for
// Kuraa's desktop app: github:<owner>/<repo> (the appcast in that repository's latest release, notes-appcast.xml, which
// the Release workflow puts in each Kuraa release, as latest.json) or an https URL of a folder holding appcast.xml. With it, KURAA_NOTES_UPDATER_PUBKEY must hold the
// public half of the key the appcast is signed with (Sparkle's generate_keys): the app takes only updates signed with
// it, and with the same Developer ID as itself. Without KURAA_NOTES_UPDATES, the app has no updater.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import console from 'node:console';
import { argv, env, execPath, exit } from 'node:process';
import { fileURLToPath } from 'node:url';
import { LICENCES_FILE, writeLicences } from '../../../dev/scripts/third-party-licences.mjs';
import { NOTES_APPCAST } from '../../tauri/scripts/release-names.mjs';

const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(APP_DIR, '../..');
const DIST = join(ROOT, 'core/host-bare/dist');
const NAME = 'Kuraa Notes';
const ID = 'org.kuraa.notes';
const OUT = join(APP_DIR, 'dist', `${NAME}.app`);
const has = (flag) => argv.includes(flag);
const after = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
const say = (m) => console.log(`make-app: ${m}`);
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...o });
const read = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' });

/** Where updates are, from KURAA_NOTES_UPDATES; null: nowhere. */
function feed() {
  const where = (env.KURAA_NOTES_UPDATES || '').trim();
  if (!where) return null;
  const gh = /^github:([\w.-]+)\/([\w.-]+)$/.exec(where);
  if (gh) return `https://github.com/${gh[1]}/${gh[2]}/releases/latest/download/${NOTES_APPCAST}`;
  if (/^https:\/\//.test(where)) return `${where.replace(/\/$/, '')}/appcast.xml`;
  throw new Error(`KURAA_NOTES_UPDATES should be github:<owner>/<repo> or an https URL, not "${where}"`);
}
/** Sparkle's licence, in its package as the Swift build fetched it. */
function sparkleLicence() {
  const files = [join(APP_DIR, '.build/artifacts/sparkle/Sparkle/LICENSE'), join(APP_DIR, '.build/checkouts/Sparkle/LICENSE')].filter((f) => existsSync(f));
  if (!files.length) throw new Error('Sparkle’s licence is not where the Swift build fetched it: build without --no-build');
  return files.slice(0, 1);
}
const updates = feed();
const pubkey = (env.KURAA_NOTES_UPDATER_PUBKEY || '').trim();
if (updates && !pubkey) throw new Error('KURAA_NOTES_UPDATES names where the app updates from, so KURAA_NOTES_UPDATER_PUBKEY must hold the key its updates are signed with');

// —— Built ——
if (!has('--no-build')) {
  say('building the host for Bare');
  run(execPath, [join(ROOT, 'core/host-bare/build.mjs')]);
  say('building the app');
  run('swift', ['build', '-c', 'release'], { cwd: APP_DIR });
}
const binary = join(APP_DIR, '.build/release/KuraaNotes');
const framework = join(APP_DIR, '.build/release/BareKit.framework');
const sparkle = join(APP_DIR, '.build/release/Sparkle.framework');
for (const f of [binary, framework, sparkle, join(DIST, 'notes.bundle')]) if (!existsSync(f)) throw new Error(`${f} is not there: build without --no-build`);

// —— Put together ——
say(`putting ${NAME}.app together`);
rmSync(OUT, { recursive: true, force: true });
const contents = join(OUT, 'Contents');
for (const d of ['MacOS', 'Resources/host', 'Frameworks']) mkdirSync(join(contents, d), { recursive: true });
cpSync(binary, join(contents, 'MacOS/KuraaNotes'));
// The framework as it is, its links kept (ditto keeps them; a signature needs them).
const fw = join(contents, 'Frameworks/BareKit.framework');
run('ditto', [framework, fw]);
// What linking needed, not running: its header and its stub (a signature refuses them at the framework's root).
for (const p of ['Headers', 'BareKit.tbd', 'Versions/A/BareKit.tbd']) rmSync(join(fw, p), { recursive: true, force: true });
// Apple silicon alone, as the addons are (prebuilds/darwin-arm64): BareKit's Intel half left out (93 → about 47 MB).
const lib = join(fw, 'Versions/A/BareKit');
if (read('lipo', ['-archs', lib]).trim().split(/\s+/).length > 1) run('lipo', [lib, '-thin', 'arm64', '-output', lib]);
// Sparkle (0872), the same way: its headers out, Apple silicon alone (1.5 MB). Its XPC services are for a sandboxed
// app, which this is not: left out, so nothing of theirs is signed or entitled.
const sp = join(contents, 'Frameworks/Sparkle.framework');
run('ditto', [sparkle, sp]);
for (const p of ['Headers', 'PrivateHeaders', 'Modules', 'XPCServices', 'Versions/B/Headers', 'Versions/B/PrivateHeaders', 'Versions/B/Modules', 'Versions/B/XPCServices']) rmSync(join(sp, p), { recursive: true, force: true });
const sparkleBinaries = ['Versions/B/Sparkle', 'Versions/B/Autoupdate', 'Versions/B/Updater.app/Contents/MacOS/Updater'].map((p) => join(sp, p));
for (const b of sparkleBinaries) if (read('lipo', ['-archs', b]).trim().split(/\s+/).length > 1) run('lipo', [b, '-thin', 'arm64', '-output', b]);
// Found from the app's Frameworks, not from beside the binary, where the Swift build put it.
const rpaths = read('otool', ['-l', join(contents, 'MacOS/KuraaNotes')]);
if (!rpaths.includes('@executable_path/../Frameworks')) run('install_name_tool', ['-add_rpath', '@executable_path/../Frameworks', join(contents, 'MacOS/KuraaNotes')]);

// The host: its bundle, and each addon its header names, where it looks for them (beside it, "/../<path>").
const host = join(contents, 'Resources/host');
cpSync(join(DIST, 'notes.bundle'), join(host, 'notes.bundle'));
const bundle = readFileSync(join(DIST, 'notes.bundle'));
const nl = bundle.indexOf(10);
const header = JSON.parse(bundle.subarray(nl + 1, bundle.indexOf(10, nl + 1)).toString());
const addons = new Set();
for (const resolved of Object.values(header.resolutions)) {
  for (const to of Object.values(resolved)) if (to && typeof to === 'object' && typeof to.addon === 'string') addons.add(to.addon);
}
for (const a of addons) {
  if (!a.startsWith('/../')) throw new Error(`an addon the bundle carries inside, not beside it: ${a}`);
  const rel = a.slice('/../'.length);
  if (!existsSync(join(DIST, rel))) throw new Error(`${rel} is not beside the bundle in ${DIST}: build again`);
  mkdirSync(dirname(join(host, rel)), { recursive: true });
  cpSync(join(DIST, rel), join(host, rel));
}
say(`${addons.size} addons carried`);

// Its licence and those of everything it is built with (0965, 1154), opened from the app's menu; libgit2's build's own
// beside it, as build-es-git.mjs wrote them.
const gitLicences = join(ROOT, 'core/git-native/native/es-git.darwin-arm64.LICENSES.txt');
if (existsSync(gitLicences)) cpSync(gitLicences, join(contents, 'Resources/es-git.LICENSES.txt'));
else say('libgit2’s build has no licences to carry: build it again (node core/git-native/build/build-es-git.mjs) before the app is given out');
writeLicences(join(contents, 'Resources', LICENCES_FILE), {
  for: 'notes-mac',
  platform: 'an Apple silicon Mac',
  carried: [
    { name: 'libgit2, through es-git', licence: 'GPL-2.0 with its linking exception, and others', url: 'https://libgit2.org', about: 'The app’s git: es-git (toss/es-git, MIT) with Kuraa’s additions, with libgit2, OpenSSL, libssh2, zlib and the Rust crates built into it (0281).', where: 'es-git.LICENSES.txt, beside this file' },
    { name: 'BareKit', licence: 'Apache-2.0', url: 'https://github.com/holepunchto/bare-kit', about: 'Runs the app’s host: Bare (https://github.com/holepunchto/bare), Holepunch’s, as its makers built it, with V8 (BSD-3-Clause) and libuv (MIT) in it. Bare’s own licence and notice are bare-runtime’s, among the packages from npm below.' },
    { name: 'Sparkle', licence: 'MIT', url: 'https://sparkle-project.org', about: 'Updates the app.', files: sparkleLicence() },
  ],
}, say);

// Its icon, drawn (icon.swift: Kuraa's tile and pen, as lines of writing).
run('swift', [join(APP_DIR, 'scripts/icon.swift'), join(contents, 'Resources/AppIcon.icns')]);

// Kuraa's version (0636): released with it, one version for the two.
const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;
writeFileSync(join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${NAME}</string>
  <key>CFBundleDisplayName</key><string>${NAME}</string>
  <key>CFBundleIdentifier</key><string>${ID}</string>
  <key>CFBundleExecutable</key><string>KuraaNotes</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <key>CFBundleVersion</key><string>${version}</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>NSLocalNetworkUsageDescription</key><string>Your notes sync with your other devices on this network.</string>${updates ? `
  <key>SUFeedURL</key><string>${updates}</string>
  <key>SUPublicEDKey</key><string>${pubkey}</string>
  <key>SUEnableAutomaticChecks</key><true/>
  <key>SUAutomaticallyUpdate</key><true/>` : ''}
</dict>
</plist>
`);
say(updates ? `updates from ${updates}` : 'no updates: KURAA_NOTES_UPDATES unset');

// —— Signed ——
const identities = read('security', ['find-identity', '-v', '-p', 'codesigning']);
const identity = has('--adhoc') ? '-' : after('--sign') ?? /"(Developer ID Application: [^"]+)"/.exec(identities)?.[1] ?? '-';
const hardened = identity !== '-';
say(hardened ? `signing as ${identity}` : 'signing ad hoc (this Mac only)');
// Tried again where Apple's timestamp server does not answer ("A timestamp was expected but was not found"), as it now
// and then does not, for a minute or more at times: six tries, about 75 s in all.
const sign = (path, more = []) => {
  for (let tries = 1; ; tries++) {
    try {
      execFileSync('codesign', ['--force', '--sign', identity, ...(hardened ? ['--options', 'runtime', '--timestamp'] : []), ...more, path], { stdio: ['ignore', 'ignore', 'pipe'] });
      return;
    } catch (e) {
      if (tries >= 6 || !/timestamp/i.test(String(e.stderr ?? ''))) throw new Error(`codesign failed for ${path}: ${String(e.stderr ?? e.message).trim()}`, { cause: e });
      say(`no timestamp for ${path.split('/').pop()}: trying again`);
      execFileSync('sleep', [String(tries * 5)]);
    }
  }
};
for (const a of addons) sign(join(host, a.slice('/../'.length)));
sign(join(contents, 'Frameworks/BareKit.framework'));
// Sparkle's helpers first, each with the hardened runtime, then the framework (as its documentation signs them).
for (const p of ['Versions/B/Autoupdate', 'Versions/B/Updater.app']) sign(join(sp, p));
sign(sp);
const entitlements = join(APP_DIR, 'entitlements.plist');
sign(join(contents, 'MacOS/KuraaNotes'), hardened ? ['--entitlements', entitlements] : []);
sign(OUT, hardened ? ['--entitlements', entitlements] : []);
run('codesign', ['--verify', '--deep', '--strict', OUT]);
say('signature verified');

// —— Notarized ——
if (has('--notarize')) {
  if (!hardened) throw new Error('--notarize needs a Developer ID signature, not --adhoc');
  const auth = env.APPLE_KEYCHAIN_PROFILE
    ? ['--keychain-profile', env.APPLE_KEYCHAIN_PROFILE]
    : env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER
      ? ['--key', env.APPLE_API_KEY, '--key-id', env.APPLE_API_KEY_ID, '--issuer', env.APPLE_API_ISSUER]
      : null;
  if (!auth) throw new Error('--notarize needs APPLE_API_KEY, APPLE_API_KEY_ID and APPLE_API_ISSUER, or APPLE_KEYCHAIN_PROFILE');
  const zip = join(APP_DIR, 'dist', `${NAME}.zip`);
  rmSync(zip, { force: true });
  run('ditto', ['-c', '-k', '--keepParent', OUT, zip]);
  say('sent to Apple\'s notary (a few minutes)');
  run('xcrun', ['notarytool', 'submit', zip, ...auth, '--wait']);
  run('xcrun', ['stapler', 'staple', OUT]);
  rmSync(zip, { force: true });
  say('notarized and stapled');
}

if (has('--install')) {
  const to = `/Applications/${NAME}.app`;
  rmSync(to, { recursive: true, force: true });
  run('ditto', [OUT, to]);
  say(`installed: ${to}`);
}
say(`made: ${OUT}`);
exit(0);
