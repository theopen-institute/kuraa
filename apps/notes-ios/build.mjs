// node apps/notes-ios/build.mjs [--device | --check | --archive [--upload]] [--run]: the notes app for iPhone (0601 §5.9), into
// apps/notes-ios/build/:
//
//   1. its host for iOS (core/host-bare/build.mjs --ios --notes): the notes bundle, every native addon it loads made
//      a framework (bare-link);
//   2. the Xcode project written (XcodeGen, pinned as apps/ios/build.mjs pins it): its own Swift (App/), the Mac app's
//      that it shares (the notes, their cache, conflicts, the host, sync's dialogs: apps/notes-mac/Sources), the notes
//      bundle, the addons' frameworks, and BareKit as a Swift package (bare-kit-swift, which brings its framework,
//      pinned as both other apps pin it);
//   3. built (xcodebuild), as asked:
//      (nothing)  for the iOS Simulator: build/derived/Build/Products/Debug-iphonesimulator/Kuraa Notes.app; with
//                 --run, installed on a Simulator started without its window (no app comes forward, no keys taken)
//                 and started, its output here (KURAA_* variables given it as SIMCTL_CHILD_KURAA_*)
//      --device   for an iPhone, signed with your Apple team (KURAA_APPLE_TEAM); with --run, installed on the iPhone
//                 paired with this Mac (KURAA_IPHONE, its name, where there are several) and started there, left
//                 running (its output is not brought here: devicectl's console ends the app when it stops)
//      --check    for an iPhone with signing off: whether it builds
//      --archive  for the App Store, signed for distribution: build/KuraaNotes.xcarchive, exported as
//                 build/export/Kuraa Notes.ipa; with --upload, sent to App Store Connect instead, for TestFlight (an
//                 app record for org.kuraa.notes made there first), as Kuraa's iPhone app is (apps/ios/build.mjs)
//
// Signing (--device, --archive) is automatic: Xcode makes the certificates and profiles it needs, as the account
// signed in to Xcode (Settings › Accounts) may. Its settings, as Kuraa's iPhone app takes them:
//   KURAA_APPLE_TEAM   your Apple team's ID
//   APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER  an App Store Connect API key (the .p8's path, its ID, its
//                      issuer), to upload with (--upload): the .ipa Xcode exported, sent by altool, so that a key of
//                      the Developer role, which may make no distribution profiles or certificates, is enough
//   KURAA_NOTES_PROFILE  the name of an App Store provisioning profile for org.kuraa.notes on this Mac, made by hand
//                      (not one Xcode manages), for --archive: signed with it and the Apple Distribution certificate in
//                      the keychain, and sent by xcodebuild as it exports, where no account is signed in to Xcode
//   KURAA_NOTES_BUILD  the build number (CFBundleVersion); else the number of commits to HEAD, which only grows on main
//
// Needs Xcode with an iOS Simulator runtime, and libgit2 built for iOS (node core/git-native/build/build-es-git.mjs
// --target aarch64-apple-ios, and --target aarch64-apple-ios-sim; Rust's arm64 toolchain first on PATH on a Mac whose
// rustup is Intel's).
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv, env, execPath, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { LICENCES_FILE, writeLicences } from '../../dev/scripts/third-party-licences.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const OUT = join(HERE, 'build');
const PROJECT = join(OUT, 'project');
const DERIVED = join(OUT, 'derived');
const SHARED = join(ROOT, 'apps/notes-mac/Sources/KuraaNotes');
const say = (m) => stdout.write(`build (notes, iOS): ${m}\n`);
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...o });
const has = (flag) => argv.includes(flag);

const NAME = 'Kuraa Notes';
const ID = 'org.kuraa.notes';
/** Its version: Kuraa's (0636), released with it, one version for the two. */
const VERSION = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;
const mode = has('--archive') ? 'archive' : has('--check') ? 'check' : has('--device') ? 'device' : 'simulator';
const upload = has('--upload');
if (upload && mode !== 'archive') throw new Error('--upload goes with --archive');
const signed = mode === 'device' || mode === 'archive';
const team = env.KURAA_APPLE_TEAM;
if (signed && !team) throw new Error('KURAA_APPLE_TEAM, your Apple team\'s ID, is not set: signing needs it');
/** An App Store Connect API key, for xcodebuild to make profiles and upload with; else Xcode's own account. */
const apiKey = env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER
  ? ['-authenticationKeyPath', env.APPLE_API_KEY, '-authenticationKeyID', env.APPLE_API_KEY_ID, '-authenticationKeyIssuerID', env.APPLE_API_ISSUER]
  : [];
if (upload && !apiKey.length) throw new Error('--upload needs an App Store Connect API key: APPLE_API_KEY (the .p8), APPLE_API_KEY_ID, APPLE_API_ISSUER');
/** For the App Store, signed by hand with this profile and the Apple Distribution certificate (KURAA_NOTES_PROFILE). */
const profile = mode === 'archive' ? env.KURAA_NOTES_PROFILE : undefined;
/** Its build number, one App Store Connect has not had: the commits to HEAD, which grow with main. */
const build = env.KURAA_NOTES_BUILD ?? (() => {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  if (git('rev-parse', '--is-shallow-repository') === 'true') throw new Error('this clone is shallow: its count of commits is no build number. Fetch the whole history, or give KURAA_NOTES_BUILD');
  return git('rev-list', '--count', 'HEAD');
})();
const DEPLOYMENT_TARGET = '17.0';
// XcodeGen and BareKit pinned as Kuraa's iOS app pins them (apps/ios/build.mjs), checked so that the two never part.
const XCODEGEN = { version: '2.47.0', sha256: '6ef12a3ef5327c2c713397f46d9160550f8b1cdc5c925cd884d65c77c9f696cd' };
const BAREKIT = '2.5.1';
const kuraas = readFileSync(join(ROOT, 'apps/ios/build.mjs'), 'utf8');
if (!kuraas.includes(`version: '${XCODEGEN.version}', sha256: '${XCODEGEN.sha256}'`) || !kuraas.includes(`version: '${BAREKIT}'`)) {
  throw new Error('apps/ios/build.mjs pins another XcodeGen or BareKit than this build: pin the same here');
}
/** The files of the Mac app's that the phone's shares: the rest (its window, menus, hotkey) are the Mac's. */
const SHARED_FILES = ['Notes.swift', 'NoteCache.swift', 'Conflicts.swift', 'Host.swift', 'Sheets.swift', 'MarkdownEditor.swift'];

for (const host of ['ios-arm64', 'ios-arm64-simulator']) {
  if (!existsSync(join(ROOT, 'core/git-native/prebuilds', host, 'kuraa-writer__git-native.bare'))) {
    throw new Error(`libgit2 is not built for ${host}: node core/git-native/build/build-es-git.mjs --target ${host === 'ios-arm64' ? 'aarch64-apple-ios' : 'aarch64-apple-ios-sim'}`);
  }
}

say('its host for iOS');
run(execPath, [join(ROOT, 'core/host-bare/build.mjs'), '--ios', '--notes']);
const host = join(ROOT, 'core/host-bare/dist/ios-notes');
const addons = readdirSync(join(host, 'addons')).filter((f) => f.endsWith('.xcframework')).sort();

const CURL_PATIENT = ['-fsSL', '--retry', '5', '--retry-all-errors', '--retry-delay', '5', '--connect-timeout', '30'];
/** XcodeGen, fetched once into build/ and checked. */
function xcodegen() {
  const dir = join(OUT, `xcodegen-${XCODEGEN.version}`);
  const bin = join(dir, 'xcodegen/bin/xcodegen');
  if (existsSync(bin)) return bin;
  say(`fetching XcodeGen ${XCODEGEN.version}`);
  mkdirSync(dir, { recursive: true });
  const zip = join(dir, 'xcodegen.zip');
  run('curl', [...CURL_PATIENT, '-o', zip, `https://github.com/yonaskolb/XcodeGen/releases/download/${XCODEGEN.version}/xcodegen.zip`]);
  const got = createHash('sha256').update(readFileSync(zip)).digest('hex');
  if (got !== XCODEGEN.sha256) throw new Error(`XcodeGen's download is not the one pinned (sha256 ${got})`);
  run('unzip', ['-q', '-o', zip, '-d', dir]);
  return bin;
}

// Its licence and those of everything it is built with (0965, 1154), opened from its menu; libgit2's build's own beside
// it, without which no app for the App Store is made, as Kuraa's is not (apps/ios/build.mjs).
const LISTS = join(OUT, 'licences');
rmSync(LISTS, { recursive: true, force: true });
mkdirSync(LISTS, { recursive: true });
const gitLicences = join(ROOT, 'core/git-native/native', `es-git.${mode === 'simulator' ? 'ios-arm64-simulator' : 'ios-arm64'}.LICENSES.txt`);
if (existsSync(gitLicences)) cpSync(gitLicences, join(LISTS, 'es-git.LICENSES.txt'));
else if (mode === 'archive') throw new Error(`libgit2's build has no licences (${gitLicences}): build it again, node core/git-native/build/build-es-git.mjs --target aarch64-apple-ios`);
else say('libgit2’s build has no licences to carry');
writeLicences(join(LISTS, LICENCES_FILE), {
  for: 'notes-ios',
  platform: mode === 'simulator' ? 'the iOS Simulator' : 'an iPhone',
  carried: [
    { name: 'libgit2, through es-git', licence: 'GPL-2.0 with its linking exception, and others', url: 'https://libgit2.org', about: 'The app’s git: es-git (toss/es-git, MIT) with Kuraa’s additions, with libgit2, OpenSSL, libssh2, zlib and the Rust crates built into it (0281).', where: 'es-git.LICENSES.txt, beside this file' },
    { name: `BareKit ${BAREKIT}`, licence: 'Apache-2.0', url: 'https://github.com/holepunchto/bare-kit', about: 'Runs the app’s host: Bare (https://github.com/holepunchto/bare), Holepunch’s, as its makers built it, with V8 (BSD-3-Clause) and libuv (MIT) in it. Bare’s own licence and notice are bare-runtime’s, among the packages from npm below.' },
  ],
}, say);

say('the Xcode project');
const project = [
  'name: KuraaNotes',
  'options:',
  '  bundleIdPrefix: org.kuraa',
  'packages:',
  '  BareKit:',
  '    url: https://github.com/holepunchto/bare-kit-swift',
  `    exactVersion: ${BAREKIT}`,
  'targets:',
  '  KuraaNotes:',
  '    type: application',
  '    platform: iOS',
  `    deploymentTarget: "${DEPLOYMENT_TARGET}"`,
  '    settings:',
  '      base:',
  '        # Apple silicon alone, as the addons are built (an iPhone, or the Simulator on an Apple silicon Mac).',
  '        ARCHS: arm64',
  `        PRODUCT_BUNDLE_IDENTIFIER: ${ID}`,
  `        PRODUCT_NAME: "${NAME}"`,
  '        SWIFT_VERSION: "5.0"',
  '        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon',
  `        MARKETING_VERSION: "${VERSION}"`,
  `        CURRENT_PROJECT_VERSION: "${build}"`,
  '        TARGETED_DEVICE_FAMILY: "1,2"',
  '        CODE_SIGN_STYLE: Automatic',
  ...(team ? [`        DEVELOPMENT_TEAM: ${team}`] : []),
  '    entitlements:',
  '      path: KuraaNotes.entitlements',
  '      properties:',
  '        # V8 reserves more virtual memory than iOS allows an app by default (as bare-kit-swift says, and Kuraa\'s app has).',
  '        com.apple.developer.kernel.extended-virtual-addressing: true',
  '    info:',
  '      path: Info.plist',
  '      properties:',
  `        CFBundleDisplayName: "${NAME}"`,
  '        CFBundleShortVersionString: $(MARKETING_VERSION)',
  '        CFBundleVersion: $(CURRENT_PROJECT_VERSION)',
  '        UILaunchScreen: {}',
  '        UIApplicationSceneManifest: { UIApplicationSupportsMultipleScenes: false }',
  '        UISupportedInterfaceOrientations: [UIInterfaceOrientationPortrait, UIInterfaceOrientationLandscapeLeft, UIInterfaceOrientationLandscapeRight]',
  '        UISupportedInterfaceOrientations~ipad: [UIInterfaceOrientationPortrait, UIInterfaceOrientationPortraitUpsideDown, UIInterfaceOrientationLandscapeLeft, UIInterfaceOrientationLandscapeRight]',
  '        NSLocalNetworkUsageDescription: Kuraa Notes syncs your notes with your other devices nearby.',
  '        ITSAppUsesNonExemptEncryption: false',
  '        # Rounds of sync while it is away (0601 §5.9): iOS starts it now and then for a few seconds, as it judges.',
  '        UIBackgroundModes: [fetch]',
  '        BGTaskSchedulerPermittedIdentifiers: [org.kuraa.notes.sync]',
  '    sources:',
  `      - path: ${join(HERE, 'App')}`,
  `      - path: ${join(PROJECT, 'Assets.xcassets')}`,
  ...SHARED_FILES.map((f) => `      - path: ${join(SHARED, f)}`),
  `      - path: ${join(host, 'notes.bundle')}`,
  '        buildPhase: resources',
  ...[LICENCES_FILE, ...(existsSync(gitLicences) ? ['es-git.LICENSES.txt'] : [])].flatMap((f) => [`      - path: ${join(LISTS, f)}`, '        buildPhase: resources']),
  '    dependencies:',
  '      - package: BareKit',
  ...addons.flatMap((f) => [`      - framework: ${join(host, 'addons', f)}`, '        embed: true']),
  '',
].join('\n');
// In a folder of its own: xcodebuild writes its own info.plist where its derived data are.
rmSync(PROJECT, { recursive: true, force: true });
mkdirSync(PROJECT, { recursive: true });
writeFileSync(join(PROJECT, 'project.yml'), project);
// Its icon (apps/notes-mac/scripts/icon.swift, drawn whole and opaque), in an asset catalog of one size, as iOS
// takes it now.
const icons = join(PROJECT, 'Assets.xcassets', 'AppIcon.appiconset');
mkdirSync(icons, { recursive: true });
run('swift', [join(ROOT, 'apps/notes-mac/scripts/icon.swift'), '--ios', join(icons, 'AppIcon-1024.png')]);
writeFileSync(join(icons, 'Contents.json'), JSON.stringify({
  images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
  info: { author: 'xcode', version: 1 },
}, null, 2));
writeFileSync(join(PROJECT, 'Assets.xcassets', 'Contents.json'), JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2));
run(xcodegen(), ['generate', '--quiet', '--spec', join(PROJECT, 'project.yml'), '--project', PROJECT]);

const xcodebuild = (args) => run('xcodebuild', [
  '-project', join(PROJECT, 'KuraaNotes.xcodeproj'),
  '-scheme', 'KuraaNotes',
  '-derivedDataPath', DERIVED,
  // Signed by hand (a profile named): with it and the distribution certificate; else Xcode makes what it needs.
  ...(profile ? ['CODE_SIGN_STYLE=Manual', 'CODE_SIGN_IDENTITY=Apple Distribution', `PROVISIONING_PROFILE_SPECIFIER=${profile}`] : []),
  ...(signed && !profile ? ['-allowProvisioningUpdates'] : []),
  '-quiet',
  ...args,
]);

if (mode === 'archive') {
  const version = VERSION;
  say(`archiving ${NAME} ${version} (${build}) for the App Store`);
  const archive = join(OUT, 'KuraaNotes.xcarchive');
  rmSync(archive, { recursive: true, force: true });
  xcodebuild(['-configuration', 'Release', '-destination', 'generic/platform=iOS', '-archivePath', archive, 'archive']);
  // Exported for the App Store: an .ipa here, then sent to App Store Connect (--upload), where TestFlight takes it;
  // signed by hand, sent by xcodebuild as it exports.
  const sendsItself = upload && !!profile;
  const exportOptions = join(OUT, 'ExportOptions.plist');
  writeFileSync(exportOptions, plist({
    method: 'app-store-connect',
    destination: sendsItself ? 'upload' : 'export',
    teamID: team,
    ...(profile
      ? { signingStyle: 'manual', signingCertificate: 'Apple Distribution', provisioningProfiles: { [ID]: profile } }
      : { signingStyle: 'automatic' }),
    uploadSymbols: true,
    manageAppVersionAndBuildNumber: false,
  }));
  const exported = join(OUT, 'export');
  rmSync(exported, { recursive: true, force: true });
  run('xcodebuild', ['-exportArchive', '-archivePath', archive, '-exportOptionsPlist', exportOptions, '-exportPath', exported, ...(profile ? [] : ['-allowProvisioningUpdates']), ...(sendsItself ? apiKey : [])]);
  const ipa = join(exported, `${NAME}.ipa`);
  if (upload && !sendsItself) {
    say('sending it to App Store Connect');
    run('xcrun', ['altool', '--upload-app', '-f', ipa, '-t', 'ios', '--apiKey', env.APPLE_API_KEY_ID, '--apiIssuer', env.APPLE_API_ISSUER, '--p8-file-path', env.APPLE_API_KEY]);
  }
  say(upload ? `sent to App Store Connect: ${NAME} ${version} (${build}), in TestFlight once Apple has processed it` : `exported: ${ipa}`);
} else {
  const sdk = mode === 'simulator' ? 'iphonesimulator' : 'iphoneos';
  say(`building for ${{ simulator: 'the iOS Simulator', device: 'an iPhone', check: 'an iPhone, unsigned' }[mode]}`);
  xcodebuild([
    '-configuration', 'Debug',
    '-sdk', sdk,
    '-destination', mode === 'simulator' ? 'generic/platform=iOS Simulator' : 'generic/platform=iOS',
    ...(mode === 'check' ? ['CODE_SIGNING_ALLOWED=NO'] : []),
    'build',
  ]);
  const app = join(DERIVED, 'Build/Products', `Debug-${sdk}`, `${NAME}.app`);
  say(`built: ${app}`);
  if (mode === 'simulator' && has('--run')) await runOnSimulator(app);
  if (mode === 'device' && has('--run')) runOnIPhone(app);
}

/** A property list of strings, booleans, numbers and dictionaries of them (ExportOptions.plist), as apps/ios writes one. */
function plist(o) {
  const escape = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const dict = (d) => `<dict>${Object.entries(d).filter(([, v]) => v !== undefined).map(([k, v]) => `<key>${escape(k)}</key>${value(v)}`).join('')}</dict>`;
  const value = (v) => (typeof v === 'boolean' ? `<${v}/>` : typeof v === 'number' ? `<integer>${v}</integer>` : typeof v === 'object' ? dict(v) : `<string>${escape(v)}</string>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${dict(o)}\n</plist>\n`;
}

/** The app installed on the iPhone paired with this Mac (by KURAA_IPHONE's name where there are several), and started. */
function runOnIPhone(built) {
  const out = join(OUT, 'devices.json');
  execFileSync('xcrun', ['devicectl', 'list', 'devices', '--json-output', out], { stdio: 'ignore' });
  const phones = JSON.parse(readFileSync(out, 'utf8')).result.devices.filter((d) =>
    d.hardwareProperties?.reality === 'physical' && d.hardwareProperties?.platform === 'iOS' && d.connectionProperties?.pairingState === 'paired');
  const named = env.KURAA_IPHONE ? phones.filter((d) => d.deviceProperties?.name === env.KURAA_IPHONE) : phones;
  if (named.length !== 1) {
    const names = phones.map((d) => d.deviceProperties?.name).join(', ') || 'none';
    throw new Error(`${named.length ? 'several iPhones paired' : 'no such iPhone paired'} (${names}): name one by KURAA_IPHONE`);
  }
  const [phone] = named;
  say(`installing on ${phone.deviceProperties.name}`);
  run('xcrun', ['devicectl', 'device', 'install', 'app', '--quiet', '--device', phone.identifier, built]);
  run('xcrun', ['devicectl', 'device', 'process', 'launch', '--quiet', '--terminate-existing', '--device', phone.identifier, ID]);
  say(`started on ${phone.deviceProperties.name}`);
}

/**
 * The app on a Simulator, started without Simulator.app (whose window would come forward): booted where it is not, the
 * app installed and started with its output here, until this process is stopped.
 */
async function runOnSimulator(built) {
  const list = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '--json'], { encoding: 'utf8' })).devices;
  const iphones = Object.entries(list).filter(([runtime]) => runtime.includes('iOS')).flatMap(([, ds]) => ds).filter((d) => d.name.startsWith('iPhone'));
  const device = iphones.find((d) => d.state === 'Booted') ?? iphones.at(-1);
  if (!device) throw new Error('no iPhone Simulator: add one in Xcode › Settings › Components');
  if (device.state !== 'Booted') {
    say(`starting the Simulator ${device.name}, without its window`);
    run('xcrun', ['simctl', 'boot', device.udid]);
  }
  run('xcrun', ['simctl', 'install', device.udid, built]);
  say(`running on ${device.name}`);
  const childEnv = Object.fromEntries(Object.entries(env).filter(([k]) => k.startsWith('KURAA_')).map(([k, v]) => [`SIMCTL_CHILD_${k}`, v]));
  const p = spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', device.udid, ID], { stdio: 'inherit', env: { ...env, ...childEnv } });
  await new Promise((resolve) => p.on('exit', resolve));
}
