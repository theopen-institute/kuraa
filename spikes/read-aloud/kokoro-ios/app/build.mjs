// The Kokoro spike's iPhone app (0812, step 1), built and signed here: node build.mjs, with
//   KURAA_APPLE_TEAM       the Apple team that signs it
//   SPIKE_FIXTURE          the folder make-fixture.ts wrote (fixture.json, reference.json, <voice>.bin), with the
//                          model beside them (model_fp16.onnx, and model.onnx to bench fp32)
//   ORT_IOS_XCFWK_PATH     ONNX Runtime's onnxruntime.xcframework (from its NuGet package, Microsoft.ML.OnnxRuntime)
// after the crate is built for the phone: cargo build --release --lib --target aarch64-apple-ios in ../rust, with
// ORT_IOS_XCFWK_PATH and IPHONEOS_DEPLOYMENT_TARGET=17.0 set. XcodeGen 2.47.0 is taken from XCODEGEN.
// Then: xcrun devicectl device install app --device <iPhone> build/Derived/Build/Products/Release-iphoneos/KokoroSpike.app
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { env } from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'build');
const need = (name) => env[name] || (() => { throw new Error(`${name} is not set`); })();
const team = need('KURAA_APPLE_TEAM');
const fixture = need('SPIKE_FIXTURE');
const xcframework = need('ORT_IOS_XCFWK_PATH');
const xcodegen = need('XCODEGEN');
const rustOut = join(HERE, '../rust/target/aarch64-apple-ios/release');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });

mkdirSync(OUT, { recursive: true });
// The bench's files, copied (not linked: Xcode would copy a link as one).
const bench = join(OUT, 'bench');
rmSync(bench, { recursive: true, force: true });
mkdirSync(bench);
for (const f of readdirSync(fixture)) copyFileSync(realpathSync(join(fixture, f)), join(bench, f));

const project = [
  'name: KokoroSpike',
  'options:',
  '  bundleIdPrefix: org.kuraa.spike',
  'targets:',
  '  KokoroSpike:',
  '    type: application',
  '    platform: iOS',
  '    deploymentTarget: "17.0"',
  '    settings:',
  '      base:',
  '        ARCHS: arm64',
  '        PRODUCT_BUNDLE_IDENTIFIER: org.kuraa.spike.kokoro',
  '        PRODUCT_NAME: KokoroSpike',
  '        SWIFT_VERSION: "5.0"',
  '        MARKETING_VERSION: "0.1"',
  '        CURRENT_PROJECT_VERSION: "1"',
  '        TARGETED_DEVICE_FAMILY: "1"',
  '        CODE_SIGN_STYLE: Automatic',
  `        DEVELOPMENT_TEAM: ${team}`,
  `        SWIFT_OBJC_BRIDGING_HEADER: ${join(HERE, 'App/Bridging.h')}`,
  `        LIBRARY_SEARCH_PATHS: "$(inherited) ${rustOut}"`,
  `        FRAMEWORK_SEARCH_PATHS: "$(inherited) ${join(xcframework, 'ios-arm64')}"`,
  '        OTHER_LDFLAGS: "$(inherited) -lkokoro_spike -framework onnxruntime -framework CoreML -framework Foundation -lc++ -lz -lsqlite3"',
  '        DEAD_CODE_STRIPPING: YES',
  '    info:',
  '      path: Info.plist',
  '      properties:',
  '        CFBundleDisplayName: Kokoro spike',
  '        CFBundleShortVersionString: $(MARKETING_VERSION)',
  '        CFBundleVersion: $(CURRENT_PROJECT_VERSION)',
  '        UILaunchScreen: {}',
  '        UISupportedInterfaceOrientations: [UIInterfaceOrientationPortrait]',
  '        UIBackgroundModes: [audio]',
  '        UIFileSharingEnabled: true',
  '        LSSupportsOpeningDocumentsInPlace: true',
  '    sources:',
  `      - path: ${join(HERE, 'App')}`,
  `      - path: ${bench}`,
  '        type: folder',
  '        buildPhase: resources',
  '',
].join('\n');
writeFileSync(join(OUT, 'project.yml'), project);
run(xcodegen, ['generate', '--spec', join(OUT, 'project.yml'), '--project', OUT]);
run('xcodebuild', [
  '-project', join(OUT, 'KokoroSpike.xcodeproj'), '-scheme', 'KokoroSpike', '-configuration', 'Release',
  '-sdk', 'iphoneos', '-destination', 'generic/platform=iOS', '-derivedDataPath', join(OUT, 'Derived'),
  '-allowProvisioningUpdates', 'build',
]);
const app = join(OUT, 'Derived/Build/Products/Release-iphoneos/KokoroSpike.app');
const size = (p) => statSync(p).size / 1048576;
console.log(`built: ${app}\nexecutable: ${size(join(app, 'KokoroSpike')).toFixed(1)} MB`);
