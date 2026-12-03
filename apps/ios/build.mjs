// node apps/ios/build.mjs [--device]: Kuraa for iOS (0221's step 8, 0275), built for the iOS Simulator (or, with
// --device, for an iPhone: signing needs your Apple team, chosen in Xcode). Into apps/ios/build/:
//
//   1. the host for iOS (packages/host-bare/build.mjs --ios): the phone's hub and libgit2's thread as Bare bundles, and
//      every native addon they load made a framework (bare-link);
//   2. the page (apps/web's build);
//   3. the app's resources gathered: host.bundle, git-worker.bundle, web/;
//   4. the Xcode project written (XcodeGen, a pinned release, its checksum checked), the app's Swift (App/), BareKit
//      (bare-kit-swift, a Swift package) and the addons' frameworks in it;
//   5. built (xcodebuild): build/derived/Build/Products/Debug-iphonesimulator/Kuraa.app.
//
// Needs Xcode (with an iOS Simulator runtime) and libgit2 built for iOS (node packages/git-native/build/build-es-git.mjs
// --target aarch64-apple-ios, --target aarch64-apple-ios-sim).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv, execPath, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const OUT = join(HERE, 'build');
const RES = join(OUT, 'Resources');
const PROJECT = join(OUT, 'project');
const DERIVED = join(OUT, 'derived');
const say = (m) => stdout.write(`build (iOS): ${m}\n`);
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...o });
const device = argv.includes('--device');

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

say('the Xcode project');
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
  '        MARKETING_VERSION: "0.1.0"',
  '        CURRENT_PROJECT_VERSION: "1"',
  '    info:',
  '      path: Info.plist',
  '      properties:',
  '        CFBundleDisplayName: Kuraa',
  '        UILaunchScreen: {}',
  '        # Its workspaces in the Files app, as folders of its own.',
  '        UIFileSharingEnabled: true',
  '        LSSupportsOpeningDocumentsInPlace: true',
  '        NSLocalNetworkUsageDescription: Kuraa syncs with your other devices nearby.',
  '        # The page is served on loopback, over plain HTTP.',
  '        NSAppTransportSecurity:',
  '          NSAllowsLocalNetworking: true',
  '    sources:',
  `      - path: ${join(HERE, 'App')}`,
  `      - path: ${join(RES, 'host.bundle')}`,
  '        buildPhase: resources',
  `      - path: ${join(RES, 'git-worker.bundle')}`,
  '        buildPhase: resources',
  `      - path: ${join(RES, 'web')}`,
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

say(`building for ${device ? 'an iPhone' : 'the iOS Simulator'}`);
run('xcodebuild', [
  '-project', join(PROJECT, 'Kuraa.xcodeproj'),
  '-scheme', 'Kuraa',
  '-configuration', 'Debug',
  '-sdk', device ? 'iphoneos' : 'iphonesimulator',
  ...(device ? [] : ['-destination', 'generic/platform=iOS Simulator']),
  '-derivedDataPath', DERIVED,
  '-quiet',
  'build',
]);
say(`built: ${join(DERIVED, 'Build/Products', device ? 'Debug-iphoneos' : 'Debug-iphonesimulator', 'Kuraa.app')}`);
