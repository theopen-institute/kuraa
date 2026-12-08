// pnpm edge:ios: the iPhone app as local main has it, built on this Mac and installed on the person's own iPhone, in
// place of TestFlight's.
//
// As pnpm edge does for the Mac app: builds local main in a worktree of its own, detached (the checkout it is run
// from, on any branch, is left alone), then apps/ios/build.mjs --device, which signs it for development with the
// person's Apple team, installs it on the iPhone paired with this Mac and starts it. It has TestFlight's bundle id
// (org.kuraa.ios) and team, so it takes the installed app's place, with its data and Keychain items; installing
// stops the app running there, as an update from TestFlight does. It is a development build (Debug, as --device
// builds), with no push wake-ups, as TestFlight's has none either (KURAA_WAKE_RELAY unset). Installing Kuraa from
// TestFlight again goes back to the release, though data written by newer code may not read the same there.
//
//   pnpm edge:ios                build local main's app and install it on the iPhone
//   pnpm edge:ios --no-install   build it only
//
// KURAA_EDGE_IOS_DIR: the worktree (~/Library/Caches/kuraa-edge-ios; its Rust and libgit2 builds are kept there, so
// later builds are quicker). KURAA_APPLE_TEAM: the Apple team to sign with (the team of the keychain's Apple
// Development certificate, if unset). KURAA_IOS_DEVICE: the iPhone, where several are paired. An App Store Connect
// key (APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER) is passed on, for xcodebuild's profiles; without it, the
// account signed in to Xcode. The app is left in <worktree>/apps/ios/build/derived/Build/Products/Debug-iphoneos.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { buildEnv, mainWorktree, run, voice } from './edge-worktree.mjs';

const install = !process.argv.includes('--no-install');
const { say, fail } = voice('edge:ios');

if (process.platform !== 'darwin') fail('builds the iPhone app, which needs Xcode: run it on a Mac.');
try {
  run('xcodebuild', ['-version']);
} catch {
  fail('needs Xcode (xcodebuild), with its iOS platform.');
}

// The Apple team, as the keychain's Apple Development certificate says it (its subject's OU), where it has one team.
function team() {
  if (process.env.KURAA_APPLE_TEAM) return process.env.KURAA_APPLE_TEAM;
  let pem = '';
  try {
    pem = run('security', ['find-certificate', '-a', '-c', 'Apple Development', '-p']);
  } catch {
    // None: said below.
  }
  const teams = new Set();
  for (const cert of pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? []) {
    const subject = execFileSync('openssl', ['x509', '-noout', '-subject'], { input: cert, encoding: 'utf8' });
    const ou = /\bOU\s*=\s*([A-Z0-9]{10})\b/.exec(subject);
    if (ou) teams.add(ou[1]);
  }
  if (teams.size === 1) return [...teams][0];
  fail(teams.size
    ? `Apple Development certificates of several teams in the keychain (${[...teams].join(', ')}): set KURAA_APPLE_TEAM to the one to sign with.`
    : 'no Apple Development certificate in the keychain: sign in to Xcode with your Apple account (Settings › Accounts), or set KURAA_APPLE_TEAM.');
}
const appleTeam = team();

const dir = resolve(process.env.KURAA_EDGE_IOS_DIR || join(homedir(), 'Library/Caches/kuraa-edge-ios'));
const { main } = mainWorktree(dir, { say, fail, variable: 'KURAA_EDGE_IOS_DIR' });

const env = { ...buildEnv({ keepApiKey: true }), KURAA_APPLE_TEAM: appleTeam };
// The App Store's alone: --device builds with automatic signing.
delete env.KURAA_IOS_PROFILE;
const inherit = { cwd: dir, env, stdio: 'inherit' };
execFileSync('pnpm', ['install', '--frozen-lockfile'], inherit);

// libgit2 for iOS (the iPhone's and the Simulator's, which the app's build both asks for), built again where its
// sources, its patch, its build or Xcode changed since, as the iOS workflow's cache is keyed.
const gitBuild = join(dir, 'packages/git-native/build');
const stamp = join(gitBuild, 'work/ios-edge-built-from');
const from = createHash('sha256')
  .update(['sources.json', 'es-git.patch', 'build-es-git.mjs'].map((f) => readFileSync(join(gitBuild, f), 'utf8')).join('\0'))
  .update(run('xcodebuild', ['-version']))
  .digest('hex');
const prebuilt = ['ios-arm64', 'ios-arm64-simulator'].every((host) => existsSync(join(dir, 'packages/git-native/prebuilds', host, 'kuraa-writer__git-native.bare')));
if (!prebuilt || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== from) {
  say('building libgit2 for iOS (a few minutes, the first time)');
  for (const target of ['aarch64-apple-ios', 'aarch64-apple-ios-sim']) {
    execFileSync(process.execPath, [join(gitBuild, 'build-es-git.mjs'), '--target', target], inherit);
  }
  mkdirSync(join(gitBuild, 'work'), { recursive: true });
  writeFileSync(stamp, from);
}

execFileSync(process.execPath, [join(dir, 'apps/ios/build.mjs'), '--device', ...(install ? [] : ['--no-install'])], inherit);
say(install
  ? `installed the edge of main (${main.slice(0, 8)}) on the iPhone, signed for team ${appleTeam}; TestFlight's Kuraa is the release again once installed from there`
  : `built the edge of main (${main.slice(0, 8)}), signed for team ${appleTeam}: ${join(dir, 'apps/ios/build/derived/Build/Products/Debug-iphoneos/Kuraa.app')}`);
