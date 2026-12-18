// What each file of a release is called (decision 0852): one way of naming them, so the release's page reads as
// three groups, what people download, servers' archives, and what installed copies update from:
//
//   Kuraa-<platform>.dmg | -setup.exe | .AppImage | .deb | .rpm              for people to install
//   kuraa-server-<version>-<platform>.tar.gz (and .sig)                       a server (dev/scripts/build-server.mjs)
//   latest.json                                                               what installed copies ask for first
//   update-<version>-<platform>.app.tar.gz                                    a Mac's whole app, for its updater
//   update-<version>-<platform>.code.json | .code.tar.br                      the code alone (0145)
//   notes-appcast.xml                                                         what installed copies of Kuraa Notes
//                                                                             for Mac ask for (0887)
//
// <platform> is mac, windows or linux, then arm64 or x64, the same words for every file (Tauri's bundler names its
// own amd64, x86_64, aarch64; Node's, darwin and win32).
//
// What people download has no version in its name, so that a link to the latest release's file
// (releases/latest/download/Kuraa-mac-arm64.dmg, as the README has) stays good from one release to the next (0855).
// Windows' and Linux's builds are updates too, and are taken as the version their signed comment says (`version:`,
// which Tauri's bundler writes), whatever their name. The rest keep the version between dashes: a Mac's update is
// taken only as the version its signed comment's file name holds (0243, updates.rs signed_as).

/** A build target (mac-arm64, win-x64, linux-x64, …, as shell-fingerprint.mjs's hereTarget) as a release names it. */
export function platformName(target) {
  const [os, cpu] = target.split('-');
  const named = { mac: 'mac', darwin: 'mac', win: 'windows', win32: 'windows', windows: 'windows', linux: 'linux' }[os];
  const arch = { arm64: 'arm64', aarch64: 'arm64', x64: 'x64', x86_64: 'x64', amd64: 'x64' }[cpu];
  if (!named || !arch) throw new Error(`No release name for the platform ${target}`);
  return `${named}-${arch}`;
}

/** What people download to install Kuraa, the same in every release (0855): `kind` is dmg, setup.exe, AppImage, deb or rpm. */
export function downloadName(target, kind) {
  const ext = { dmg: '.dmg', 'setup.exe': '-setup.exe', AppImage: '.AppImage', deb: '.deb', rpm: '.rpm' }[kind];
  if (!ext) throw new Error(`No download of the kind ${kind}`);
  return `Kuraa-${platformName(target)}${ext}`;
}

/** What installed copies update from: `kind` is app.tar.gz (a Mac's whole app), code.json or code.tar.br (0145). */
export function updateName(version, target, kind) {
  if (!['app.tar.gz', 'code.json', 'code.tar.br'].includes(kind)) throw new Error(`No update of the kind ${kind}`);
  return `update-${version}-${platformName(target)}.${kind}`;
}

/**
 * Kuraa Notes for Mac's appcast (0887), in each Kuraa release as latest.json is: installed copies of it look at
 * releases/latest/download/<this>, which follows the latest release, as Kuraa's look for latest.json. No version in
 * its name, so that the address stays good from one release to the next.
 */
export const NOTES_APPCAST = 'notes-appcast.xml';
