// node apps/ios/build.mjs [--device | --check | --archive [--upload]]: Kuraa for iOS (0221's step 8, 0275, 0291), into
// apps/ios/build/:
//
//   1. the host for iOS (packages/host-bare/build.mjs --ios): the phone's hub and libgit2's thread as Bare bundles, and
//      every native addon they load made a framework (bare-link);
//   2. the page (apps/web's build);
//   3. the app's resources gathered: host.bundle, git-worker.bundle, web/, its icon, and render/: pandoc, Typst and
//      its fonts (scripts/fetch-render-tools.mjs, each checked), which the app's render page runs (0300), as an iPhone
//      app may download no code to run;
//   4. the Xcode project written (XcodeGen, a pinned release, its checksum checked), the app's Swift and privacy
//      manifest (App/), BareKit (bare-kit-swift, a Swift package) and the addons' frameworks in it;
//   5. built (xcodebuild), as asked:
//      (nothing)  for the iOS Simulator: build/derived/Build/Products/Debug-iphonesimulator/Kuraa.app
//      --device   for an iPhone, signed with your Apple team, then installed and started on the iPhone paired with
//                 this Mac (KURAA_IOS_DEVICE names one, if several; --no-install only builds it)
//      --check    for an iPhone with signing off: whether it builds, as CI can ask with no Apple team
//      --archive  for the App Store, signed for distribution: build/Kuraa.xcarchive, exported as build/export/Kuraa.ipa;
//                 with --upload, sent to App Store Connect instead, for TestFlight
//
// Signing (--device, --archive) is automatic: Xcode makes the certificates and profiles it needs. Its settings:
//   KURAA_APPLE_TEAM   your Apple team's ID (developer.apple.com › Membership details)
//   APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER  an App Store Connect API key (the .p8's path, its ID, its
//                      issuer), as notarizing the desktop app takes them: how xcodebuild signs in to make profiles and
//                      to upload. Without them, the account signed in to Xcode (not enough to upload).
//   KURAA_IOS_PROFILE  the name of an App Store provisioning profile on this Mac, for --archive: built and exported
//                      with it and the Apple Distribution certificate in the keychain, signed by hand, in place of
//                      Xcode's own (which makes profiles and certificates, and uses Apple's cloud-managed certificate, as
//                      an API key of the Developer role may not; on a runner, a new certificate each time). How the
//                      Release workflow signs it (release.yml's ios job, 0308).
//   KURAA_IOS_BUILD    the build number (CFBundleVersion); else the number of commits to HEAD, which only grows on main
//                      (a shallow clone's is refused: it counts the commits it has)
//   KURAA_IOS_EXPORT_COMPLIANCE_CODE  the code Apple gives for the app's encryption once its documentation is
//                      approved: in the Info.plist, App Store Connect asks no more of each build (0291, 0308)
//   KURAA_IOS_GRANTED  what Apple has granted the app on request, beyond GRANTED below, to try before it is written
//                      there: multicast (0324)
//   KURAA_WAKE_RELAY   the wake relay this build's phones register with (0400): https://… of a server run with the
//                      team's push key (kuraa-host server --push-key …). With it, the app asks for push (the
//                      aps-environment entitlement: Push Notifications on for the app's identifier, and the App Store
//                      profile made again); without it, none, and phones sync at the system's rounds alone
//
// Needs Xcode (with an iOS Simulator runtime) and libgit2 built for iOS (node packages/git-native/build/build-es-git.mjs
// --target aarch64-apple-ios, --target aarch64-apple-ios-sim, then --xcframework).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv, env, execPath, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const OUT = join(HERE, 'build');
const RES = join(OUT, 'Resources');
const PROJECT = join(OUT, 'project');
const DERIVED = join(OUT, 'derived');
const say = (m) => stdout.write(`build (iOS): ${m}\n`);
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...o });

const has = (flag) => argv.includes(flag);
/** What is built: for the Simulator, an iPhone (signed, installed), an iPhone unsigned (a check), or the App Store. */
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

/** The app's version: the desktop app's (apps/tauri/package.json), one Kuraa, one version. */
const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;
/** Its build number, one App Store Connect has not had for this version: the commits to HEAD, which grow with main. */
const build = env.KURAA_IOS_BUILD ?? (() => {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  if (git('rev-parse', '--is-shallow-repository') === 'true') throw new Error('this clone is shallow: its count of commits is no build number. Fetch the whole history (actions/checkout\'s fetch-depth: 0), or give KURAA_IOS_BUILD');
  return git('rev-list', '--count', 'HEAD');
})();
/** For the App Store, signed by hand with this profile and the Apple Distribution certificate (KURAA_IOS_PROFILE). */
const profile = mode === 'archive' ? env.KURAA_IOS_PROFILE : undefined;
const compliance = env.KURAA_IOS_EXPORT_COMPLIANCE_CODE;
/**
 * What Apple grants an app only on request (0324), put in the app once it is granted for org.kuraa.ios: until then a
 * signed build that asks for it fails, as no profile has it. Once granted, set here (and the App Store profile made
 * again, which then has it: the release environment's IOS_APP_STORE_PROFILE).
 *   multicast     finding your devices on the local network (lan.ts), as computers do: com.apple.developer.networking.multicast
 * (Not the device's name, com.apple.developer.device-information.user-assigned-device-name: its person names it in
 * the app as Kuraa first starts, 0332.)
 */
const GRANTED = { multicast: false };
/** The wake relay this build registers with (0400): none, and no push asked for. */
const wakeRelay = (env.KURAA_WAKE_RELAY ?? '').trim();
if (wakeRelay && !/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(wakeRelay)) throw new Error(`KURAA_WAKE_RELAY: ${wakeRelay} is not an https address`);
for (const g of (env.KURAA_IOS_GRANTED ?? '').split(',').filter(Boolean)) {
  if (!(g in GRANTED)) throw new Error(`KURAA_IOS_GRANTED: ${g} is not one of ${Object.keys(GRANTED).join(', ')}`);
  GRANTED[g] = true;
}

// XcodeGen, pinned: its release and the checksum of its download.
const XCODEGEN = { version: '2.47.0', sha256: '6ef12a3ef5327c2c713397f46d9160550f8b1cdc5c925cd884d65c77c9f696cd' };
// BareKit's Swift package (bare-kit-swift), pinned: the version whose Bare the addons are built for (Bare 1.39).
const BAREKIT = '2.5.1';

for (const host of ['ios-arm64', 'ios-arm64-simulator']) {
  if (!existsSync(join(ROOT, 'packages/git-native/prebuilds', host, 'kuraa__git-native.bare'))) {
    throw new Error(`libgit2 is not built for ${host}: node packages/git-native/build/build-es-git.mjs --target ${host === 'ios-arm64' ? 'aarch64-apple-ios' : 'aarch64-apple-ios-sim'}`);
  }
}

say('the host for iOS');
run(execPath, [join(ROOT, 'packages/host-bare/build.mjs'), '--ios']);
say('the page');
run('pnpm', ['--filter', '@kuraa/web', 'build'], { cwd: ROOT });

say('the app’s resources');
rmSync(RES, { recursive: true, force: true });
mkdirSync(RES, { recursive: true });
const ios = join(ROOT, 'packages/host-bare/dist/ios');
cpSync(join(ios, 'phone.bundle'), join(RES, 'host.bundle'));
cpSync(join(ios, 'git-worker.bundle'), join(RES, 'git-worker.bundle'));
cpSync(join(ROOT, 'apps/web/dist'), join(RES, 'web'), { recursive: true });
// pandoc, Typst and its fonts, with their licences: render/pandoc/, render/typst/, render/typst-fonts/.
run(execPath, [join(ROOT, 'scripts/fetch-render-tools.mjs'), '--into', join(RES, 'render')]);
// Its icon (icon/make-ios-icon.py), in an asset catalog of one size, as iOS takes it now.
const catalog = join(RES, 'Assets.xcassets');
const icons = join(catalog, 'AppIcon.appiconset');
mkdirSync(icons, { recursive: true });
cpSync(join(HERE, 'icon/AppIcon-1024.png'), join(icons, 'AppIcon-1024.png'));
writeFileSync(join(icons, 'Contents.json'), JSON.stringify({
  images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
  info: { author: 'xcode', version: 1 },
}, null, 2));
writeFileSync(join(catalog, 'Contents.json'), JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2));
const frameworks = join(OUT, 'Frameworks');
rmSync(frameworks, { recursive: true, force: true });
cpSync(join(ios, 'addons'), frameworks, { recursive: true });

/** XcodeGen, fetched once into build/ and checked. */
function xcodegen() {
  const dir = join(OUT, `xcodegen-${XCODEGEN.version}`);
  const bin = join(dir, 'xcodegen/bin/xcodegen');
  if (existsSync(bin)) return bin;
  say(`fetching XcodeGen ${XCODEGEN.version}`);
  mkdirSync(dir, { recursive: true });
  const zip = join(dir, 'xcodegen.zip');
  run('curl', ['-fsSL', '-o', zip, `https://github.com/yonaskolb/XcodeGen/releases/download/${XCODEGEN.version}/xcodegen.zip`]);
  const got = createHash('sha256').update(readFileSync(zip)).digest('hex');
  if (got !== XCODEGEN.sha256) throw new Error(`XcodeGen's download is not the one pinned (sha256 ${got})`);
  run('unzip', ['-q', '-o', zip, '-d', dir]);
  return bin;
}

say(`the Xcode project: Kuraa ${version} (${build})`);
const addons = readdirSync(frameworks).filter((f) => f.endsWith('.xcframework')).sort();
const project = [
  'name: Kuraa',
  'options:',
  '  bundleIdPrefix: org.kuraa',
  'packages:',
  '  BareKit:',
  '    url: https://github.com/holepunchto/bare-kit-swift',
  `    exactVersion: ${BAREKIT}`,
  'targets:',
  '  Kuraa:',
  '    type: application',
  '    platform: iOS',
  '    deploymentTarget: "17.0"',
  '    settings:',
  '      base:',
  '        PRODUCT_BUNDLE_IDENTIFIER: org.kuraa.ios',
  '        PRODUCT_NAME: Kuraa',
  '        SWIFT_VERSION: "5.0"',
  `        MARKETING_VERSION: "${version}"`,
  `        CURRENT_PROJECT_VERSION: "${build}"`,
  '        # iPhone and iPad: one page, laid out by the screen.',
  '        TARGETED_DEVICE_FAMILY: "1,2"',
  '        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon',
  ...(profile
    ? ['        CODE_SIGN_STYLE: Manual', '        CODE_SIGN_IDENTITY: Apple Distribution', `        PROVISIONING_PROFILE_SPECIFIER: ${JSON.stringify(profile)}`]
    : ['        CODE_SIGN_STYLE: Automatic']),
  ...(team ? [`        DEVELOPMENT_TEAM: ${team}`] : []),
  '    entitlements:',
  '      path: Kuraa.entitlements',
  '      properties:',
  '        # V8 reserves more virtual memory than iOS allows an app by default: without this, the app ends as the host',
  '        # starts, on an iPhone (not the Simulator). As bare-kit-swift says.',
  '        com.apple.developer.kernel.extended-virtual-addressing: true',
  ...(GRANTED.multicast ? ['        com.apple.developer.networking.multicast: true'] : []),
  // Background pushes from the wake relay (0400): Apple's sandbox for a build from here, its production for the App Store.
  ...(wakeRelay ? [`        aps-environment: ${mode === 'archive' ? 'production' : 'development'}`] : []),
  '    info:',
  '      path: Info.plist',
  '      properties:',
  '        CFBundleDisplayName: Kuraa',
  '        CFBundleShortVersionString: $(MARKETING_VERSION)',
  '        CFBundleVersion: $(CURRENT_PROJECT_VERSION)',
  '        UILaunchScreen: {}',
  '        # Every way round on an iPad, as its multitasking asks.',
  '        UISupportedInterfaceOrientations: [UIInterfaceOrientationPortrait, UIInterfaceOrientationLandscapeLeft, UIInterfaceOrientationLandscapeRight]',
  '        UISupportedInterfaceOrientations~ipad: [UIInterfaceOrientationPortrait, UIInterfaceOrientationPortraitUpsideDown, UIInterfaceOrientationLandscapeLeft, UIInterfaceOrientationLandscapeRight]',
  '        # Its workspaces in the Files app, as folders of its own.',
  '        UIFileSharingEnabled: true',
  '        LSSupportsOpeningDocumentsInPlace: true',
  '        NSLocalNetworkUsageDescription: Kuraa syncs with your other devices nearby.',
  '        # Woken now and then in the background to sync (0327), and for longer while charging (0400): the tasks',
  '        # KuraaApp.swift asks for, by their names.',
  `        UIBackgroundModes: [fetch, processing${wakeRelay ? ', remote-notification' : ''}]`,
  ...(wakeRelay ? [`        KuraaWakeRelay: ${JSON.stringify(wakeRelay)}`, `        KuraaPushSandbox: ${mode !== 'archive'}`] : []),
  '        # Links to Kuraa from other apps (0391, step 2): kuraa://open, new, add, command.',
  '        CFBundleURLTypes: [{ CFBundleURLName: org.kuraa.links, CFBundleURLSchemes: [kuraa] }]',
  '        BGTaskSchedulerPermittedIdentifiers: [org.kuraa.ios.sync, org.kuraa.ios.sync-long]',
  // Its encryption, as declared (0291): with Apple's code, App Store Connect asks of no build; without, of each.
  ...(compliance ? ['        ITSAppUsesNonExemptEncryption: true', `        ITSEncryptionExportComplianceCode: ${JSON.stringify(compliance)}`] : []),
  '        # The page is served on loopback, over plain HTTP.',
  '        NSAppTransportSecurity:',
  '          NSAllowsLocalNetworking: true',
  '    sources:',
  `      - path: ${join(HERE, 'App')}`,
  `      - path: ${join(RES, 'host.bundle')}`,
  '        buildPhase: resources',
  `      - path: ${join(RES, 'git-worker.bundle')}`,
  '        buildPhase: resources',
  `      - path: ${catalog}`,
  `      - path: ${join(RES, 'web')}`,
  '        type: folder',
  '        buildPhase: resources',
  `      - path: ${join(RES, 'render')}`,
  '        type: folder',
  '        buildPhase: resources',
  '    dependencies:',
  '      - package: BareKit',
  ...addons.flatMap((f) => [`      - framework: ${join(frameworks, f)}`, '        embed: true']),
  '',
].join('\n');
// In a folder of its own: xcodebuild writes its own info.plist where its derived data are, the same file as the
// app's Info.plist on a disk that ignores case.
rmSync(PROJECT, { recursive: true, force: true });
mkdirSync(PROJECT, { recursive: true });
writeFileSync(join(PROJECT, 'project.yml'), project);
run(xcodegen(), ['generate', '--quiet', '--spec', join(PROJECT, 'project.yml'), '--project', PROJECT]);

const xcodebuild = (args) => run('xcodebuild', [
  '-project', join(PROJECT, 'Kuraa.xcodeproj'),
  '-scheme', 'Kuraa',
  '-derivedDataPath', DERIVED,
  // Signed automatically: Xcode makes or fetches the certificates and profiles it needs (with the API key, if given).
  // By hand (a profile named), it asks for none.
  ...(signed && !profile ? ['-allowProvisioningUpdates', ...apiKey] : []),
  '-quiet',
  ...args,
]);

if (mode === 'archive') {
  say(`archiving Kuraa ${version} (${build}) for the App Store`);
  const archive = join(OUT, 'Kuraa.xcarchive');
  rmSync(archive, { recursive: true, force: true });
  xcodebuild(['-configuration', 'Release', '-destination', 'generic/platform=iOS', '-archivePath', archive, 'archive']);
  // Exported for the App Store: an .ipa here, or sent to App Store Connect (--upload), where TestFlight takes it.
  const exportOptions = join(OUT, 'ExportOptions.plist');
  writeFileSync(exportOptions, plist({
    method: 'app-store-connect',
    destination: upload ? 'upload' : 'export',
    teamID: team,
    ...(profile
      ? { signingStyle: 'manual', signingCertificate: 'Apple Distribution', provisioningProfiles: { 'org.kuraa.ios': profile } }
      : { signingStyle: 'automatic' }),
    uploadSymbols: true,
    manageAppVersionAndBuildNumber: false,
  }));
  const exported = join(OUT, 'export');
  rmSync(exported, { recursive: true, force: true });
  run('xcodebuild', ['-exportArchive', '-archivePath', archive, '-exportOptionsPlist', exportOptions, '-exportPath', exported, '-allowProvisioningUpdates', ...apiKey]);
  say(upload ? `sent to App Store Connect: Kuraa ${version} (${build}), in TestFlight once Apple has processed it` : `exported: ${join(exported, 'Kuraa.ipa')}`);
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
  const app = join(DERIVED, 'Build/Products', `Debug-${sdk}`, 'Kuraa.app');
  say(`built: ${app}`);
  if (mode === 'device' && !has('--no-install')) install(app);
}

/** The app installed on the iPhone connected to this Mac (or KURAA_IOS_DEVICE), and started. */
function install(app) {
  const listed = join(OUT, 'devices.json');
  run('xcrun', ['devicectl', 'list', 'devices', '--quiet', '--json-output', listed]);
  // iPhones paired with this Mac, by cable or over the network (devicectl connects as it installs); not the Simulators
  // it lists beside them.
  const devices = JSON.parse(readFileSync(listed, 'utf8')).result.devices
    .filter((d) => d.hardwareProperties?.platform === 'iOS' && d.hardwareProperties?.reality !== 'simulated' && d.connectionProperties?.pairingState === 'paired');
  const wanted = env.KURAA_IOS_DEVICE;
  const named = (d) => [d.identifier, d.hardwareProperties?.udid, d.deviceProperties?.name].includes(wanted);
  const found = wanted ? devices.filter(named) : devices;
  if (found.length !== 1) {
    const names = devices.map((d) => `${d.deviceProperties?.name} (${d.identifier})`).join('; ') || 'none paired';
    const why = wanted ? `no one iPhone is ${wanted}` : found.length ? 'more than one iPhone is paired: KURAA_IOS_DEVICE names one' : 'no iPhone is paired with this Mac';
    throw new Error(`${why}: ${names}`);
  }
  const id = found[0].identifier;
  say(`installing on ${found[0].deviceProperties?.name}`);
  run('xcrun', ['devicectl', 'device', 'install', 'app', '--device', id, app]);
  run('xcrun', ['devicectl', 'device', 'process', 'launch', '--device', id, '--terminate-existing', 'org.kuraa.ios']);
  say('started: its log in Console.app (subsystem org.kuraa.ios), its page in Safari › Develop');
}

/** A property list of strings, booleans, numbers and dictionaries of them (ExportOptions.plist). */
function plist(o) {
  const escape = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const dict = (d) => `<dict>${Object.entries(d).filter(([, v]) => v !== undefined).map(([k, v]) => `<key>${escape(k)}</key>${value(v)}`).join('')}</dict>`;
  const value = (v) => (typeof v === 'boolean' ? `<${v}/>` : typeof v === 'number' ? `<integer>${v}</integer>` : typeof v === 'object' ? dict(v) : `<string>${escape(v)}</string>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${dict(o)}\n</plist>\n`;
}
