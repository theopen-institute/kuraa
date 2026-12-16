// What a release says to installed copies about itself, made from each platform's
// part:
//
//   latest.json      read by the Tauri app's updater: each platform's update, its address
//                    and its signature; and notesUrl, where the release's notes are, which
//                    the app's update notice and updates window open (decision 0143); notes, the
//                    notes themselves (Markdown, from KURAA_RELEASE_NOTES_FILE: the tag's, 0261), which
//                    they show in the app (0262); history, earlier releases' notes, newest first
//                    (from KURAA_RELEASE_HISTORY_DIR: their tags', 0296), so a copy several releases
//                    behind shows what each of them brought; and code,
//                    each platform's code on its own (code-package.mjs's code-<target>.json),
//                    for copies whose shell it runs on (0145); and protocol and minProtocol, how the
//                    release's devices speak to each other and the oldest they still sync in (link.ts), by which
//                    the app warns before an update that leaves a server behind (0293)
//
// Each update's signature is in latest.json, where the updater reads it; the .sig files Tauri writes beside its builds
// stay out of the release (0852).
//
//   node scripts/updater-manifest.mjs part      this computer's part, from what `tauri build` made
//                                               (Windows: the NSIS installer; Linux: the AppImage, the
//                                               .deb and the .rpm, each for copies installed from its
//                                               kind): each copied into <bundle>/downloads under the name
//                                               the release gives it (release-names.mjs), and
//                                               latest-<target>.json beside them in target/release/bundle
//                                               (a Mac's are made by package-mac.mjs)
//   node scripts/updater-manifest.mjs part --bundle <dir> [--os linux|windows] [--cpu aarch64|x86_64]
//                                               the same from another folder, as another system's (the tests)
//   node scripts/updater-manifest.mjs merge <dir>   every part in <dir> (the release's, gathered), as
//                                               <dir>/latest.json
//
// The addresses are where KURAA_UPDATES says (github:<owner>/<repo>: the release's own files).
// The notes are the GitHub release's page, or where KURAA_RELEASE_NOTES says (an https URL);
// updates in a folder of their own have none unless it says.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { argv, arch, env, platform, stdout } from 'node:process';
import { downloadName } from './release-names.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const version = JSON.parse(readFileSync(join(ROOT, 'apps/tauri/package.json'), 'utf8')).version;
const [command, dir] = argv.slice(2);
const option = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const BUNDLE = resolve(option('--bundle') ?? join(import.meta.dirname, '../src-tauri/target/release/bundle'));
const platformGiven = option('--os');

function addressOf(file) {
  const where = (env.KURAA_UPDATES || '').trim();
  const gh = /^github:([\w.-]+)\/([\w.-]+)$/.exec(where);
  if (gh) return `https://github.com/${gh[1]}/${gh[2]}/releases/download/v${version}/${file}`;
  if (/^https:\/\//.test(where)) return `${where.replace(/\/$/, '')}/${file}`;
  throw new Error('KURAA_UPDATES should name where the updates are');
}

/** Where the release's notes are: KURAA_RELEASE_NOTES, else the GitHub release's page; undefined: nowhere. */
function notesUrl() {
  const given = (env.KURAA_RELEASE_NOTES || '').trim();
  if (given) {
    if (!/^https:\/\//.test(given)) throw new Error(`KURAA_RELEASE_NOTES should be an https URL, not "${given}"`);
    return given;
  }
  return pageOf(version);
}

/** The GitHub release's page of a version, if the updates are a GitHub repository's releases. */
function pageOf(v) {
  const gh = /^github:([\w.-]+)\/([\w.-]+)$/.exec((env.KURAA_UPDATES || '').trim());
  return gh ? `https://github.com/${gh[1]}/${gh[2]}/releases/tag/v${v}` : undefined;
}

/** The most earlier releases whose notes latest.json carries (0296): a copy further behind shows the newest of them. */
export const HISTORY_MOST = 20;

/** x.y.z as numbers, to sort by; null for anything else (a pre-release, whose notes a release does not repeat). */
const plain = (v) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null);
const older = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/**
 * Earlier releases' notes (0296), from a folder of v<version>.md (the release workflow writes each earlier tag's notes
 * there): those older than this release, not pre-releases, with notes, newest first, HISTORY_MOST at most.
 */
function history(folder) {
  if (!folder || !existsSync(folder)) return [];
  const self = plain(version);
  return readdirSync(folder)
    .map((f) => /^v(.+)\.md$/.exec(f))
    .filter((m) => m && plain(m[1]) && (!self || older(plain(m[1]), self) < 0))
    .map((m) => ({ version: m[1], notes: readFileSync(join(folder, m[0]), 'utf8').trim() }))
    .filter((h) => h.notes)
    .sort((a, b) => older(plain(b.version), plain(a.version)))
    .slice(0, HISTORY_MOST)
    .map((h) => ({ ...h, ...(pageOf(h.version) ? { notesUrl: pageOf(h.version) } : {}) }));
}

/** How the release's devices speak to each other (link.ts's PROTOCOL), and the oldest they still sync in (MIN_PROTOCOL): 0293. */
export function protocols() {
  const link = readFileSync(join(ROOT, 'core/host/src/peers/link.ts'), 'utf8');
  const read = (name) => {
    const n = new RegExp(`export const ${name} = (\\d+);`).exec(link)?.[1];
    if (!n) throw new Error(`No ${name} in core/host/src/peers/link.ts`);
    return Number(n);
  };
  return { protocol: read('PROTOCOL'), minProtocol: read('MIN_PROTOCOL') };
}

if (command === 'part') {
  const cpu = option('--cpu') ?? (arch === 'arm64' ? 'aarch64' : 'x86_64');
  const os = platformGiven ?? (platform === 'win32' ? 'windows' : 'linux');
  /** The one update of a kind, its path; signed: its signature (Tauri's, beside it as <file>.sig) is there. */
  const one = (folder, pattern) => {
    const files = existsSync(join(BUNDLE, folder)) ? readdirSync(join(BUNDLE, folder)).filter((f) => pattern.test(f) && existsSync(join(BUNDLE, folder, `${f}.sig`))) : [];
    if (files.length !== 1) throw new Error(`Expected one signed update in ${join(BUNDLE, folder)}, found ${files.length}`);
    return join(BUNDLE, folder, files[0]);
  };
  const target = `${os}-${cpu}`;
  // Each build, copied to downloads/ under the name the release gives it (0852): Tauri's own names say amd64, x86_64
  // and aarch64 for the same two processors, with _ or - between their parts.
  const downloads = join(BUNDLE, 'downloads');
  mkdirSync(downloads, { recursive: true });
  const signed = (path, kind) => {
    const name = downloadName(version, target, kind);
    copyFileSync(path, join(downloads, name));
    return { signature: readFileSync(`${path}.sig`, 'utf8').trim(), url: addressOf(name) };
  };
  // Linux: a copy installed from a package asks for its own kind first (the updater's <os>-<arch>-deb, -rpm), then
  // <os>-<arch>, and installs only a package of its kind: with the AppImage alone listed, it downloaded that,
  // refused it, and started again on the old version every time (0136). Each package is listed under its kind;
  // the AppImage stays under the plain name, which an AppImage falls back to.
  const files = os === 'windows' ? { nsis: one('nsis', /-setup\.exe$/) } : { appimage: one('appimage', /\.AppImage$/), deb: one('deb', /\.deb$/), rpm: one('rpm', /\.rpm$/) };
  const platforms = os === 'windows' ? { [target]: signed(files.nsis, 'setup.exe') } : { [target]: signed(files.appimage, 'AppImage'), [`${target}-deb`]: signed(files.deb, 'deb'), [`${target}-rpm`]: signed(files.rpm, 'rpm') };
  const now = new Date().toISOString();
  writeFileSync(join(BUNDLE, `latest-${target}.json`), `${JSON.stringify({ version, pub_date: now, platforms }, null, 2)}\n`);
  stdout.write(`updater: ${join(BUNDLE, `latest-${target}.json`)} (${Object.keys(platforms).join(', ')}), and the downloads in ${downloads}\n`);
} else if (command === 'merge' && dir) {
  const read = (pattern) => readdirSync(dir).filter((f) => pattern.test(f)).sort().map((f) => ({ name: f, ...JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
  const parts = read(/^latest-.+\.json$/);
  if (!parts.length) throw new Error(`No latest-*.json in ${dir}`);
  // Each platform's code on its own (code-package.mjs, 0145), for copies whose shell it runs on.
  const code = read(/^code-.+\.json$/);
  const versions = new Set([...parts, ...code].map((p) => p.version));
  if (versions.size !== 1 || !versions.has(version)) throw new Error(`The parts are of versions ${[...versions].join(', ')}, not ${version} alone`);
  const notes = notesUrl();
  // The notes themselves (0262), as Tauri's updater names the field: a file of them, if given and not empty.
  const file = (env.KURAA_RELEASE_NOTES_FILE || '').trim();
  const text = file && existsSync(file) ? readFileSync(file, 'utf8').trim() : '';
  const earlier = history((env.KURAA_RELEASE_HISTORY_DIR || '').trim());
  const merged = {
    version,
    ...(notes ? { notesUrl: notes } : {}),
    ...(text ? { notes: text } : {}),
    ...protocols(),
    ...(earlier.length ? { history: earlier } : {}),
    pub_date: parts.map((p) => p.pub_date).sort().at(-1),
    platforms: Object.assign({}, ...parts.map((p) => p.platforms)),
    ...(code.length ? { code: Object.assign({}, ...code.map((p) => p.code)) } : {}),
  };
  writeFileSync(join(dir, 'latest.json'), `${JSON.stringify(merged, null, 2)}\n`);
  stdout.write(`updater: ${join(dir, 'latest.json')} (${Object.keys(merged.platforms).join(', ')})\n`);
} else if (command) {
  throw new Error('Usage: updater-manifest.mjs part | merge <dir>');
}
