// node apps/notes-ios/build.mjs [--device | --check] [--run]: the notes app for iPhone (0601 §5.9), into
// apps/notes-ios/build/:
//
//   1. its host for iOS (packages/host-bare/build.mjs --ios --notes): the notes bundle, every native addon it loads made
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
//
// Needs Xcode with an iOS Simulator runtime, and libgit2 built for iOS (node packages/git-native/build/build-es-git.mjs
// --target aarch64-apple-ios, and --target aarch64-apple-ios-sim; Rust's arm64 toolchain first on PATH on a Mac whose
// rustup is Intel's).
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv, env, execPath, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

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
const mode = has('--check') ? 'check' : has('--device') ? 'device' : 'simulator';
const team = env.KURAA_APPLE_TEAM;
if (mode === 'device' && !team) throw new Error('KURAA_APPLE_TEAM, your Apple team\'s ID, is not set: signing needs it');
const DEPLOYMENT_TARGET = '17.0';
// XcodeGen and BareKit pinned as Kuraa's iOS app pins them (apps/ios/build.mjs), checked so that the two never part.
const XCODEGEN = { version: '2.47.0', sha256: '6ef12a3ef5327c2c713397f46d9160550f8b1cdc5c925cd884d65c77c9f696cd' };
const BAREKIT = '2.5.1';
const kuraas = readFileSync(join(ROOT, 'apps/ios/build.mjs'), 'utf8');
if (!kuraas.includes(`version: '${XCODEGEN.version}', sha256: '${XCODEGEN.sha256}'`) || !kuraas.includes(`version: '${BAREKIT}'`)) {
  throw new Error('apps/ios/build.mjs pins another XcodeGen or BareKit than this build: pin the same here');
}
/** The files of the Mac app's that the phone's shares: the rest (its window, menus, hotkey) are the Mac's. */
const SHARED_FILES = ['Notes.swift', 'NoteCache.swift', 'Conflicts.swift', 'Host.swift', 'Sheets.swift'];

for (const host of ['ios-arm64', 'ios-arm64-simulator']) {
  if (!existsSync(join(ROOT, 'packages/git-native/prebuilds', host, 'kuraa-writer__git-native.bare'))) {
    throw new Error(`libgit2 is not built for ${host}: node packages/git-native/build/build-es-git.mjs --target ${host === 'ios-arm64' ? 'aarch64-apple-ios' : 'aarch64-apple-ios-sim'}`);
  }
}

say('its host for iOS');
run(execPath, [join(ROOT, 'packages/host-bare/build.mjs'), '--ios', '--notes']);
const host = join(ROOT, 'packages/host-bare/dist/ios-notes');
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
  '        MARKETING_VERSION: "0.1"',
  '        CURRENT_PROJECT_VERSION: "1"',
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

const sdk = mode === 'simulator' ? 'iphonesimulator' : 'iphoneos';
say(`building for ${{ simulator: 'the iOS Simulator', device: 'an iPhone', check: 'an iPhone, unsigned' }[mode]}`);
run('xcodebuild', [
  '-project', join(PROJECT, 'KuraaNotes.xcodeproj'),
  '-scheme', 'KuraaNotes',
  '-derivedDataPath', DERIVED,
  '-configuration', 'Debug',
  '-sdk', sdk,
  '-destination', mode === 'simulator' ? 'generic/platform=iOS Simulator' : 'generic/platform=iOS',
  ...(mode === 'check' ? ['CODE_SIGNING_ALLOWED=NO'] : []),
  ...(mode === 'device' ? ['-allowProvisioningUpdates'] : []),
  '-quiet',
  'build',
]);
const app = join(DERIVED, 'Build/Products', `Debug-${sdk}`, `${NAME}.app`);
say(`built: ${app}`);

if (mode === 'simulator' && has('--run')) await runOnSimulator(app);
if (mode === 'device' && has('--run')) runOnIPhone(app);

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
