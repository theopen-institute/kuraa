// After `tauri build --bundles app` on a Mac (scripts/build.mjs): signs the app,
// notarizes it, and makes its downloads.
//
//   Signing, inside out, with the hardened runtime (a Developer ID's): every program and library in
//   its resources (git's, the native addons), then the Node beside the shell (with
//   entitlements.mac.plist: V8 compiles as it runs), then the app. With
//   KURAA_SIGN_IDENTITY (a "Developer ID Application" certificate in the keychain);
//   without it, ad hoc (it runs on this Mac, and nowhere it was downloaded to).
//   Notarized when Apple's credentials are in the environment (build.mjs names them),
//   and the ticket stapled to the app.
//
//   Downloads, in target/release/bundle/downloads, named as release-names.mjs says (0852):
//     Kuraa-mac-<arch>.dmg                      for installing (no version: 0855)
//     update-<version>-mac-<arch>.app.tar.gz    what this app's updater downloads, signed (Tauri's signer,
//                                               TAURI_SIGNING_PRIVATE_KEY: its signature goes into
//                                               latest-darwin-<arch>.json, this platform's part of the release's
//                                               latest.json, updater-manifest.mjs, not into the release)
//
//   node scripts/package-mac.mjs [--test | --app]   (--test: the app the tests drive; --app: the app alone, as
//                                                   pnpm edge wants it: either signed, nothing more)
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { argv, env, exit, stdout } from 'node:process';
import { Buffer } from 'node:buffer';
import { downloadName, updateName } from './release-names.mjs';
import { hereTarget, releaseDir } from './target.mjs';

const APP_DIR = resolve(import.meta.dirname, '..');
const TAURI = join(APP_DIR, 'src-tauri');
const ROOT = resolve(APP_DIR, '../..');
const test = argv.includes('--test');
const appOnly = test || argv.includes('--app');
const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;
const app = join(releaseDir(), 'bundle/macos/Kuraa.app');
if (!existsSync(app)) throw new Error(`No app at ${app}: run tauri build first (scripts/build.mjs)`);
const identity = env.KURAA_SIGN_IDENTITY || '-';
// The processor the app is for: this Mac's, or the other (target.mjs).
const target = hereTarget();

/** Whether a file is a Mach-O program or library (or a universal one). */
function machO(path) {
  const fd = openSync(path, 'r');
  try {
    const b = Buffer.alloc(4);
    if (readSync(fd, b, 0, 4, 0) < 4) return false;
    return ['cffaedfe', 'cefaedfe', 'feedfacf', 'feedface', 'cafebabe', 'bebafeca'].includes(b.toString('hex'));
  } finally {
    closeSync(fd);
  }
}

function filesIn(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isDirectory()) filesIn(p, out);
    else if (st.isFile()) out.push(p);
  }
  return out;
}

// The hardened runtime (which notarizing asks for) only with a Developer ID: it lets a program load only libraries of
// its own team, and signed ad hoc there is none, so Node could not load its native addons.
const signed = identity === '-' ? [] : ['--options', 'runtime', '--timestamp'];
const sign = (path, extra = []) => execFileSync('codesign', ['--force', ...signed, ...extra, '--sign', identity, path], { stdio: ['ignore', 'ignore', 'inherit'] });

// Inside out: what its resources run, then Node, then the app (which seals the rest).
const inside = filesIn(join(app, 'Contents/Resources')).filter(machO);
for (const f of inside) sign(f);
const entitlements = join(TAURI, 'entitlements.mac.plist');
sign(join(app, 'Contents/MacOS/node'), ['--entitlements', entitlements]);
sign(app);
execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
stdout.write(`package: signed ${identity === '-' ? 'ad hoc (no KURAA_SIGN_IDENTITY)' : `as ${identity}`}: ${inside.length} programs and libraries inside, Node, the app\n`);
if (appOnly) exit(0);

/** Notarizing's credentials, as notarytool takes them; null: none. */
function notaryArgs() {
  if (env.APPLE_KEYCHAIN_PROFILE) return ['--keychain-profile', env.APPLE_KEYCHAIN_PROFILE];
  if (env.APPLE_ID && env.APPLE_APP_SPECIFIC_PASSWORD && env.APPLE_TEAM_ID) return ['--apple-id', env.APPLE_ID, '--password', env.APPLE_APP_SPECIFIC_PASSWORD, '--team-id', env.APPLE_TEAM_ID];
  if (env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER) return ['--key', env.APPLE_API_KEY, '--key-id', env.APPLE_API_KEY_ID, '--issuer', env.APPLE_API_ISSUER];
  return null;
}

const out = join(releaseDir(), 'bundle/downloads');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// The version in the name: the updater takes a Mac's update only as the version its signed comment's file name holds
// (`tauri signer sign` writes `file:<name>` and no version; 0243, updates.rs signed_as).

const notary = notaryArgs();
if (notary && identity !== '-') {
  // What notarytool takes: the app, zipped (and only for that: 0852).
  const zip = join(out, '..', 'notarize.zip');
  execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, zip]);
  stdout.write('package: notarizing (this takes a few minutes)…\n');
  execFileSync('xcrun', ['notarytool', 'submit', zip, ...notary, '--wait'], { stdio: 'inherit' });
  execFileSync('xcrun', ['stapler', 'staple', app], { stdio: 'inherit' });
  rmSync(zip);
} else stdout.write(`package: not notarized (${identity === '-' ? 'not signed with a Developer ID' : 'no Apple credentials'})\n`);

// The downloads, from the app as signed (and stapled).
const dmg = join(out, downloadName(target, 'dmg'));
// The disk image laid out (1078): Kuraa beside a link to the Applications folder, over a picture that says which way to
// drag (apps/tauri/dmg). dmgbuild makes it, writing the window's layout itself where other tools ask Finder to, which
// CI's Macs do not always answer; it is Python's, so it is put in a folder of its own beside the build, at one version.
const DMGBUILD = '2.0.0';
const venv = join(releaseDir(), 'dmgbuild');
if (!existsSync(join(venv, 'bin/dmgbuild'))) {
  rmSync(venv, { recursive: true, force: true });
  execFileSync('python3', ['-m', 'venv', venv], { stdio: 'inherit' });
  execFileSync(join(venv, 'bin/pip'), ['install', '--quiet', '--disable-pip-version-check', `dmgbuild==${DMGBUILD}`], { stdio: 'inherit' });
}
const layout = join(APP_DIR, 'dmg');
// hdiutil, which dmgbuild runs, fails now and then on CI's Macs ("Resource busy": something still has the volume it
// made), so it is tried again, after a pause; what it said is shown when it fails.
for (let attempt = 1; ; attempt++) {
  try {
    execFileSync(join(venv, 'bin/dmgbuild'), ['-s', join(layout, 'settings.py'), '-D', `app=${app}`, '-D', `background=${join(layout, 'background.tiff')}`, 'Kuraa', dmg], { stdio: 'pipe' });
    break;
  } catch (e) {
    const said = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim() || `exit ${e.status}, nothing said`;
    if (attempt === 4) throw new Error(`dmgbuild could not make ${dmg}: ${said}`, { cause: e });
    stdout.write(`package: dmgbuild failed (${said}); trying again (${attempt + 1} of 4)…\n`);
    rmSync(dmg, { force: true });
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15000 * attempt);
  }
}
if (identity !== '-') sign(dmg);
const tarballName = updateName(version, target, 'app.tar.gz');
const tarball = join(out, tarballName);
execFileSync('tar', ['-czf', tarball, '-C', join(app, '..'), 'Kuraa.app']);

// This app's updater: the tarball's signature, and this platform's part of latest.json (as Tauri's updater names it).
// The signature is in latest.json alone: the .sig beside the tarball stays here, out of the release (0852).
if (env.TAURI_SIGNING_PRIVATE_KEY) {
  execFileSync('pnpm', ['exec', 'tauri', 'signer', 'sign', tarball], { cwd: APP_DIR, stdio: 'inherit' });
  const where = (env.KURAA_UPDATES || '').trim();
  const gh = /^github:([\w.-]+)\/([\w.-]+)$/.exec(where);
  const url = gh ? `https://github.com/${gh[1]}/${gh[2]}/releases/download/v${version}/${tarballName}` : `${where.replace(/\/$/, '')}/${tarballName}`;
  const key = `darwin-${target === 'mac-arm64' ? 'aarch64' : 'x86_64'}`;
  const now = new Date().toISOString();
  writeFileSync(join(out, `latest-${key}.json`), `${JSON.stringify({ version, pub_date: now, platforms: { [key]: { signature: readFileSync(`${tarball}.sig`, 'utf8').trim(), url } } }, null, 2)}\n`);
} else stdout.write('package: the update not signed for the updater (no TAURI_SIGNING_PRIVATE_KEY)\n');

const mb = (p) => `${(statSync(p).size / 1048576).toFixed(1)} MB`;
stdout.write(`package:\n  ${dmg} (${mb(dmg)})\n  ${tarball} (${mb(tarball)})\n`);
