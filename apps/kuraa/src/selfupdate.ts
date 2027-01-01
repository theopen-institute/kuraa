// The server as released, updating itself (decision 0052; the server's since 0311: the desktop app has Tauri's
// updater, and phones never run it).
//
// Each release carries kuraa-server-<version>-<platform>-<arch>.tar.gz for each platform (dev/scripts/build-server.mjs,
// 0492): the server and the web client in one folder, needing only Node and git. It is
// signed with the release key (Ed25519; the private key is the release
// workflow's secret, and the public key is built into every server), and a
// server takes an update only if the signature is good.
//
// Installed (`kuraa install`), it lives in a folder of its own:
//
//   <root>/kuraa-host.mjs        starts the version `current` names, or goes back to the last
//                                good one if it fails to start three times (rewritten by a
//                                version that has run well, when it is not the launcher it has)
//   <root>/kuraa, kuraa.cmd      the same, for the shell and for Windows (0762; linked from ~/.local/bin/kuraa)
//   <root>/current               the version to run
//   <root>/good                  the last version that ran well (for two minutes)
//   <root>/tries                 how often `current` has been started since it last ran well
//   <root>/failed                a version that did not start: never taken again
//   <root>/running/<pid>         the version each process started from it runs (markRunning), while it runs
//   <root>/versions/<version>/   each version, as released (this one, and the good one)
//
// `kuraa update` puts the latest release beside the others and names it in
// `current`, which takes effect when the server next starts. With
// `--auto-update`, the server looks every six hours, and once it has put one in
// place, stops at once (saving everything) for its service manager to start it
// again (0477). Every release is taken, whatever protocol it speaks (0284).
// `install --service` writes
// the service (systemd on Linux, launchd on macOS) that does the starting.
import { createHash, createPublicKey, verify as verifySignature, randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { chmodSync, closeSync, cpSync, existsSync, fchmodSync, fsyncSync, lstatSync, openSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, symlinkSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { compareVersions, isVersion, processAlive, PROTOCOL, readIfThereSync, runProgram, syncTree, isThereFollowing } from '@kuraa-writer/host';
import type { ServerReleases } from '@kuraa-writer/server';
import { SERVICE_STOP_SECONDS } from '@kuraa-writer/server/stopping';

/** What a server build knows of itself (dev/scripts/build-server.mjs). */
export interface ServerBuild {
  version: string;
  /** Where its releases are: `owner/repo` on GitHub; null: nowhere. */
  repo: string | null;
  /** The release key's public half (PEM); null: built without one, so updates are checked only by checksum. */
  publicKey: string | null;
}

/** A release, as found: its version and the archive's address and signature's. */
export interface Release {
  version: string;
  archive: string;
  signature: string | null;
  /** The archive's SHA-256 (hex), as GitHub lists it for the asset. */
  checksum: string | null;
}

/** A platform as a release names it (0852): Node's darwin and win32 as mac and windows, as the desktop app's files are. */
export const releasePlatform = (platform: string) => platform.replace(/^darwin-/, 'mac-').replace(/^win32-/, 'windows-');

/** The archive's name in a release: this platform's (0492, 0852). */
export const archiveName = (version: string, platform = `${process.platform}-${process.arch}`) => `kuraa-server-${version}-${releasePlatform(platform)}.tar.gz`;

/**
 * The latest published release on GitHub (pre-releases are never latest), or null if there is none. One with no archive for
 * this platform (a Mac or Windows, since 1108) said so, never taken for there being nothing newer.
 */
export async function latestRelease(repo: string): Promise<Release | null> {
  const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'kuraa-server' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub answered ${r.status} when asked for the latest release`);
  const body = (await r.json()) as { tag_name?: string; assets?: { name: string; browser_download_url: string; digest?: string | null }[] };
  const version = String(body.tag_name ?? '').replace(/^v/, '');
  if (!isVersion(version)) return null;
  const asset = (name: string) => body.assets?.find((a) => a.name === name);
  const name = archiveName(version);
  const archive = asset(name);
  if (!archive) throw new Error(`kuraa ${version} has no server for this computer (${releasePlatform(`${process.platform}-${process.arch}`)}): releases carry Linux’s alone`);
  const digest = /^sha256:([0-9a-f]{64})$/i.exec(archive.digest ?? '');
  return { version, archive: archive.browser_download_url, signature: asset(`${name}.sig`)?.browser_download_url ?? null, checksum: digest ? digest[1]! : null };
}

/** The most an archive, and a signature, may be (0112): checked before the signature is, so read with a limit. */
export const MAX_ARCHIVE_BYTES = 1024 ** 3;
export const MAX_SIGNATURE_BYTES = 4096;

/**
 * Download a release's file, at most `max` bytes (0112: whoever could change
 * what is published could else make every server read without end before the
 * signature is checked), from where it was asked for, or GitHub's own hosts for
 * its downloads, where GitHub sends them.
 */
export async function download(url: string, max: number): Promise<Buffer> {
  const name = basename(new URL(url).pathname);
  const r = await fetch(url, { headers: { 'user-agent': 'kuraa-server' }, redirect: 'follow' });
  if (!r.ok) throw new Error(`Downloading ${name} failed (${r.status})`);
  const to = new URL(r.url || url).hostname;
  if (to !== new URL(url).hostname && to !== 'github.com' && !to.endsWith('.githubusercontent.com')) throw new Error(`Downloading ${name}: sent to ${to}, which is not GitHub`);
  if (Number(r.headers.get('content-length') ?? 0) > max) throw new Error(`Downloading ${name}: larger than ${max} bytes`);
  const parts: Buffer[] = [];
  let size = 0;
  const reader = r.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      throw new Error(`Downloading ${name}: larger than ${max} bytes`);
    }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts);
}

/**
 * Whether an archive is the release's: signed with the release key, if this
 * server was built with one (anyone could make one that passes a checksum from
 * the same place, so a server with a key takes nothing unsigned); else the
 * checksum the release lists.
 */
export function checkArchive(archive: Buffer, o: { publicKey: string | null; signature: Buffer | null; checksum: string | null }): string | null {
  if (o.publicKey) {
    if (!o.signature) return 'the release is not signed';
    const ok = verifySignature(null, archive, createPublicKey(o.publicKey), Buffer.from(o.signature.toString('utf8').trim(), 'base64'));
    return ok ? null : 'its signature is not the release key’s';
  }
  if (!o.checksum) return 'the release lists no checksum';
  return createHash('sha256').update(archive).digest('hex') === o.checksum.trim().toLowerCase() ? null : 'its checksum does not match';
}

/** An installed server's folder, if this build runs from one (versions/<version>/ under it). */
export function installedRoot(here: string): string | null {
  const versions = dirname(here);
  const root = dirname(versions);
  // eslint-disable-next-line kuraa/read-not-absent -- taken for one not installed: not updated in place, nothing changed
  return basename(versions) === 'versions' && existsSync(join(root, 'current')) ? root : null;
}

/** The version `current` names. */
export const currentVersion = (root: string) => readFileSync(join(root, 'current'), 'utf8').trim();

/**
 * A file of the folder's written whole and on the disk before it is put in place: a power cut leaves the one before,
 * never an empty one (which the launcher could not start from).
 */
function writeWhole(file: string, text: string, o: { mode?: number } = {}): void {
  const next = `${file}.next`;
  const fd = openSync(next, 'w', o.mode ?? 0o666);
  try {
    // The mode it is to have before it takes the name: a launcher is never there unable to run (0818).
    if (o.mode !== undefined && process.platform !== 'win32') fchmodSync(fd, o.mode);
    writeSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(next, file);
}

/** Name a version as the one to run: the next start runs it. Written whole, then put in place. */
function setCurrent(root: string, version: string): void {
  writeWhole(join(root, 'current'), `${version}\n`);
}

/**
 * This process runs `version`, installed in `root` (a server or a host started from it): said in `running/<pid>` until
 * it exits, so that an update put in place by another (`kuraa update` by hand, which runs whatever `current` names)
 * keeps it (prune). One stopped hard leaves its mark, which the next prune finds of a process gone and clears. Undone
 * by what it returns.
 */
export function markRunning(root: string, version: string): () => void {
  const dir = join(root, 'running');
  const file = join(dir, String(process.pid));
  mkdirSync(dir, { recursive: true });
  writeWhole(file, `${version}\n`);
  const unmark = () => {
    process.off('exit', unmark);
    rmSync(file, { force: true });
  };
  process.on('exit', unmark);
  return unmark;
}

/** The versions the processes started from `root` run (markRunning), those of processes gone let go of. */
function runningVersions(root: string): string[] {
  const dir = join(root, 'running');
  let pids: string[];
  try {
    pids = readdirSync(dir);
    // eslint-disable-next-line kuraa/read-not-absent -- none marked: none running from it
  } catch {
    return [];
  }
  const versions: string[] = [];
  for (const pid of pids) {
    const n = Number(pid);
    if (!Number.isInteger(n) || n <= 0 || !processAlive(n)) {
      rmSync(join(dir, pid), { force: true });
      continue;
    }
    const v = readMark(dir, pid);
    if (v) versions.push(v);
  }
  return versions;
}

/**
 * Keep the version to run, the one before it, the last good one and those running (`running`: this process's, which
 * may be none of those, an update put in place twice before it restarted; and every process's marked as started from
 * here, as a server is while `kuraa update` is run by hand beside it); remove the rest.
 */
function prune(root: string, keep: string[], running?: string): void {
  // The last good one's mark not to be read now (a disk's error): nothing taken away, never the version the launcher
  // goes back to taken for none (0832). Pruned at the next update.
  let good: string | null;
  try {
    good = readIfThereSync(join(root, 'good'))?.trim() || null;
  } catch {
    return;
  }
  const kept = [...keep, ...(good ? [good] : []), ...(running ? [running] : []), ...runningVersions(root)];
  for (const v of readdirSync(join(root, 'versions'))) if (!kept.includes(v)) rmSync(join(root, 'versions', v), { recursive: true, force: true });
}

/** One of the folder's marks (`good`, `failed`, `tries`), or null. */
function readMark(root: string, name: string): string | null {
  try {
    return readFileSync(join(root, name), 'utf8').trim() || null;
    // eslint-disable-next-line kuraa/read-not-absent -- update checks only
  } catch {
    return null;
  }
}

/** Write a mark whole. */
function writeMark(root: string, name: string, value: string): void {
  writeWhole(join(root, name), `${value}\n`);
}

/**
 * This version has run well (0052, 0099): the one to go back to should a later
 * one fail to start; and the launcher made the one that goes back, if it is an
 * older one that never does (installed before it could). Whether the launcher
 * was rewritten.
 */
export function markGood(root: string, version: string): boolean {
  writeMark(root, 'good', version);
  writeMark(root, 'tries', '0');
  const file = join(root, 'kuraa-host.mjs');
  if (readMark(root, 'kuraa-host.mjs') === LAUNCHER.trim()) return false;
  writeWhole(file, LAUNCHER);
  return true;
}

/** The major version of Node a release says it needs (its package.json's engines.node: `>=24`), or null. */
function nodeNeeded(dir: string): number | null {
  try {
    const wants = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { engines?: { node?: string } }).engines?.node;
    const m = wants ? /^>=\s*(\d+)/.exec(wants) : null;
    return m ? Number(m[1]) : null;
    // eslint-disable-next-line kuraa/read-not-absent -- update checks only
  } catch {
    return null;
  }
}

/**
 * Put a release's archive in place under the server's folder, and name it in
 * `current`. The archive holds one folder, kuraa-server-<version>, with
 * kuraa-host.mjs and VERSION in it.
 */
/** How a release's devices speak to each other (its PROTOCOL file, 0112); null for one from before that says none. */
export function protocolOf(dir: string): number | null {
  return numberIn(dir, 'PROTOCOL');
}

/** The oldest protocol a release's devices still sync with (its MIN_PROTOCOL file, 0264); null for one from before that says none. */
export function minProtocolOf(dir: string): number | null {
  return numberIn(dir, 'MIN_PROTOCOL');
}

function numberIn(dir: string, file: string): number | null {
  try {
    const n = Number(readFileSync(join(dir, file), 'utf8').trim());
    return Number.isInteger(n) && n > 0 ? n : null;
    // eslint-disable-next-line kuraa/read-not-absent -- update checks only
  } catch {
    return null;
  }
}

/**
 * Whether a release leaves behind devices on this one's protocol (0112, 0264): another protocol, unless a newer one
 * that still speaks this one (its MIN_PROTOCOL at or below it), with which they sync as before, in the older (0121).
 * One that does not say its oldest (before 0264): taken to leave them behind.
 */
export function leavesDevicesBehind(dir: string): boolean {
  const protocol = protocolOf(dir);
  if (protocol === PROTOCOL) return false;
  const min = minProtocolOf(dir);
  return !(protocol !== null && protocol > PROTOCOL && min !== null && min <= PROTOCOL);
}

/**
 * This start does not count against the version (0121): it stopped for a
 * reason not its own (another server holds its folder), so the launcher does
 * not go back from it, nor mark it failed, for that. Run from an installed
 * release (`here`), else nothing.
 */
export function uncountStart(here: string): void {
  const root = installedRoot(here);
  if (!root) return;
  const tries = Number(readMark(root, 'tries')) || 0;
  if (tries > 0) writeMark(root, 'tries', String(tries - 1));
}

/**
 * Name an installed version as the one to run from the next start, its tries counted afresh, the old ones let go of
 * (but `running`, the version this process runs, where it knows it).
 */
export function placeVersion(root: string, version: string, running?: string): void {
  // Not one that is not there (0121): named, it would not start, and the launcher would go back from it, marked failed.
  // eslint-disable-next-line kuraa/read-not-absent -- refused: nothing changed
  if (!existsSync(join(root, 'versions', version, 'kuraa-host.mjs'))) throw new Error(`kuraa ${version} is not in place to run`);
  const before = isThereFollowing(join(root, 'current')) ? currentVersion(root) : null;
  setCurrent(root, version);
  writeMark(root, 'tries', '0');
  prune(root, [version, ...(before && before !== version ? [before] : [])], running);
}

/**
 * Unpack a release beside the others and (`place`) name it as the one to run (`running`: the version this process
 * runs, kept). Not placed: held there, to be placed later (placeVersion). Without holding up the process meanwhile:
 * an archive may be large, and a server goes on serving while it updates.
 */
export async function installArchive(root: string, archive: Buffer, version: string, place = true, running?: string): Promise<void> {
  const tmp = await mkdtemp(join(root, 'versions', '.incoming-'));
  try {
    const file = join(tmp, archiveName(version));
    // eslint-disable-next-line kuraa/write-whole -- the archive, made afresh in a folder of its own and unpacked from there
    await writeFile(file, archive);
    // tar by its whole path (0968), never one in the folder the server was started in.
    await runProgram('tar', ['-xzf', file, '-C', tmp]);
    const unpacked = join(tmp, `kuraa-server-${version}`);
    // eslint-disable-next-line kuraa/read-not-absent -- refused
    const said = await readFile(join(unpacked, 'VERSION'), 'utf8').catch(() => null);
    // eslint-disable-next-line kuraa/read-not-absent -- refused: nothing changed
    if (!existsSync(join(unpacked, 'kuraa-host.mjs')) || said?.trim() !== version) throw new Error('The archive is not the server it says it is');
    // Another platform's (0492) would not start here: its native parts are not this one's.
    const native = join(unpacked, 'native');
    if (isThereFollowing(native) && !isThereFollowing(join(native, `${process.platform}-${process.arch}`))) throw new Error(`The archive is not for this platform (${process.platform}-${process.arch})`);
    // One that needs a newer Node than runs it would not start (the service names this Node): not put in place.
    const needs = nodeNeeded(unpacked);
    const have = Number(process.versions.node.split('.')[0]);
    if (needs !== null && have < needs) throw new Error(`kuraa ${version} needs Node ${needs} or later, and this is Node ${process.versions.node}: update Node, then run kuraa install again`);
    const to = join(root, 'versions', version);
    // On the disk itself before it is named the one to run (0818): a stop after would otherwise start one with files
    // a disk wrote late, empty.
    await syncTree(unpacked);
    await rm(to, { recursive: true, force: true });
    await rename(unpacked, to);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  if (place) placeVersion(root, version, running);
}

/**
 * Look for a newer release and put it in place. Returns the version put in
 * place, or null if this one is the latest.
 */
export async function updateFrom(o: {
  root: string;
  build: ServerBuild;
  latest?: () => Promise<Release | null>;
  fetch?: (url: string, max: number) => Promise<Buffer>;
}): Promise<string | null> {
  const get = o.fetch ?? download;
  const r = await (o.latest ?? (() => latestRelease(o.build.repo!)))();
  if (!r) return null;
  const running = currentVersion(o.root);
  if (compareVersions(r.version, running) <= 0) return null;
  // One that did not start here (the launcher went back from it): not again; a later one, yes.
  if (r.version === readMark(o.root, 'failed')) return null;
  const archive = await get(r.archive, MAX_ARCHIVE_BYTES);
  const why = checkArchive(archive, {
    publicKey: o.build.publicKey,
    signature: r.signature ? await get(r.signature, MAX_SIGNATURE_BYTES) : null,
    checksum: r.checksum,
  });
  if (why) throw new Error(`Not updating to ${r.version}: ${why}`);
  await installArchive(o.root, archive, r.version, true, o.build.version);
  return r.version;
}

// Installing -----------------------------------------------------------------

const LAUNCHER = `// Starts the kuraa version named in ./current (kuraa update changes it). If that one has
// been started three times without running well (the version writes ./good once it has, for two
// minutes), goes back to the last good one, and marks the other ./failed, never to be taken again
// (selfupdate.ts, decisions 0052 and 0099). Only a start that updates itself counts (--auto-update, as a
// service runs it): it alone writes ./good, so a command run by hand (--version, update, server status)
// is no start that failed, and a version put in place by hand is not gone back from for never saying so (0136).
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const read = (name) => { try { return readFileSync(join(root, name), 'utf8').trim() || null; } catch { return null; } };
// Written whole and on the disk, then put in place: a power cut leaves the mark before, never an empty one.
const write = (name, value) => {
  const next = join(root, name + '.next');
  const fd = openSync(next, 'w');
  try { writeSync(fd, value + '\\n'); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(next, join(root, name));
};
const there = (v) => !!v && existsSync(join(root, 'versions', v, 'kuraa-host.mjs'));
let version = read('current');
const good = read('good');
// ./current empty, or naming a version not there (cut short as it was written): the last good one, said, not a crash.
if (!there(version)) {
  if (!there(good)) {
    console.error('[kuraa] ./current names no version that is here (' + (version || 'it is empty') + '), and none has run well here: install kuraa again (kuraa install)');
    process.exit(1);
  }
  console.error('[kuraa] ./current names no version that is here (' + (version || 'it is empty') + '): starting ' + good + ', the last that ran well');
  write('current', good);
  write('tries', '0');
  version = good;
}
const counted = process.argv.slice(2).some((a) => a === '--auto-update' || a === '--auto-update-all');
if (counted && version && good && version !== good) {
  const tries = (Number(read('tries')) || 0) + 1;
  if (tries > 3 && existsSync(join(root, 'versions', good, 'kuraa-host.mjs'))) {
    console.error('[kuraa] kuraa ' + version + ' did not start three times: going back to ' + good);
    write('failed', version);
    write('current', good);
    write('tries', '0');
    version = good;
  } else write('tries', String(tries));
}
await import(pathToFileURL(join(root, 'versions', version, 'kuraa-host.mjs')).href);
`;

/** Set in the environment of the service `install --service` writes. */
export const SERVICE_ENV = 'KURAA_SERVICE';

/**
 * Whether this server runs as an installed service, whose output goes to a log
 * (kuraa.log, the journal) rather than to a person: it never prints its access
 * code there. One installed before the service said so is known by launchd's label.
 */
export function runsAsService(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[SERVICE_ENV] === '1' || env.XPC_SERVICE_NAME === 'org.kuraa.server';
}

/** The service `install --service` writes, by system; null where it writes none. */
function serviceFile(platform: NodeJS.Platform, home: string): string | null {
  return platform === 'linux' ? join(home, '.config', 'systemd', 'user', 'kuraa.service')
    : platform === 'darwin' ? join(home, 'Library', 'LaunchAgents', 'org.kuraa.server.plist') : null;
}

/** How long launchd, and systemd, wait before they kill what does not stop, in seconds, where the service does not say. */
const LAUNCHD_STOP_SECONDS = 20;
const SYSTEMD_STOP_SECONDS = 90;

/**
 * What to say where the service that runs this server, written by an older release, gives it less time to stop than it now takes
 * at most (1000 B4), and how to mend it; null where it gives enough, or cannot be told. The file is only read: it is its
 * owner's, and may have been changed by hand (systemd's own additions beside it, `kuraa.service.d/*.conf`, win over it).
 */
export function serviceStopsShort(o: { platform?: NodeJS.Platform; home?: string } = {}): string | null {
  const platform = o.platform ?? process.platform;
  const file = serviceFile(platform, o.home ?? homedir());
  if (!file) return null;
  let given: number | null;
  try {
    const text = readFileSync(file, 'utf8');
    if (platform === 'linux') {
      const beside = `${file}.d`;
      // eslint-disable-next-line kuraa/read-not-absent -- only a warning in the log hangs on it
      const added = existsSync(beside) ? readdirSync(beside).filter((n) => n.endsWith('.conf')).sort().map((n) => readFileSync(join(beside, n), 'utf8')) : [];
      const said = [text, ...added].flatMap((t) => [...t.matchAll(/^\s*Timeout(?:Stop)?Sec\s*=\s*(\S*)\s*$/gm)]).at(-1)?.[1];
      // Plain seconds, as install writes them; anything else (`infinity`, `10min`) is someone's own choice.
      given = said === undefined ? SYSTEMD_STOP_SECONDS : /^[1-9]\d*$/.test(said) ? Number(said) : null;
    } else given = Number(/<key>ExitTimeOut<\/key>\s*<integer>(\d+)<\/integer>/.exec(text)?.[1] ?? LAUNCHD_STOP_SECONDS) || null;
    // eslint-disable-next-line kuraa/read-not-absent -- only a warning in the log hangs on it
  } catch {
    return null;
  }
  if (given === null || given >= SERVICE_STOP_SECONDS) return null;
  return `its service file (${file}) has an older limit: it is given ${given} seconds to stop, and may need ${SERVICE_STOP_SECONDS} to seal everyone's copies. To mend it, run kuraa install --service again with the flags the file has now (kuraa install --service -- server …), then load it as that says; it gets a new access code`;
}

/** Where `install` puts the server unless told. */
export const defaultServerRoot = (home = homedir()) => join(home, '.kuraa', 'server');

/**
 * The commands an installed server is run by, each starting its launcher with `node`: `kuraa` (0762), for the shell and
 * for Windows.
 */
function writeCommands(root: string, node: string): void {
  const names = ['kuraa'];
  // The launcher by its whole path, not beside $0: run through the link, $0 is the link (0762).
  const sh = (a: string) => `'${a.replace(/'/g, `'\\''`)}'`;
  for (const name of names) {
    writeWhole(join(root, name), `#!/bin/sh\nexec ${sh(node)} ${sh(join(root, 'kuraa-host.mjs'))} "$@"\n`, { mode: 0o755 });
    writeWhole(join(root, `${name}.cmd`), `@"${node}" "%~dp0kuraa-host.mjs" %*\r\n`);
  }
}

/**
 * `kuraa` where the shell finds it (0762): for the server installed in ~/.kuraa/server, a link to its command in
 * ~/.local/bin, where Linux's shells look by default (and macOS's, once that folder is on the PATH), made only where
 * nothing of that name is (a link already there, to whatever, is left: it is someone's choice). Elsewhere (installed
 * --to another folder, or on Windows) nothing is linked, and it says how. `run`: what to type, said in what follows;
 * `said`: what to tell the person; `linked`: the link, where there is one to it.
 */
export function linkCommand(root: string, home: string, o: { platform?: NodeJS.Platform; path?: string } = {}): { run: string; said: string[]; linked: string | null } {
  const own = join(root, 'kuraa');
  const platform = o.platform ?? process.platform;
  if (platform === 'win32') return { run: own, linked: null, said: [`To run it as kuraa from anywhere, add ${root} to your PATH.`] };
  if (resolve(root) !== defaultServerRoot(home)) return { run: own, linked: null, said: [`To run it as kuraa from anywhere, add ${root} to your PATH, or link ${own} into a folder on it.`] };
  const bin = join(home, '.local', 'bin');
  const link = join(bin, 'kuraa');
  let there: string | null = null;
  try {
    const st = lstatSync(link);
    there = st.isSymbolicLink() ? readlinkSync(link) : link;
    // eslint-disable-next-line kuraa/read-not-absent -- symlink refuses where something is
  } catch { /* nothing there */ }
  if (there !== null && there !== own) return { run: own, linked: null, said: [`Left ${link} as it is (it is not this one’s): run it as ${own}.`] };
  if (there === null) {
    mkdirSync(bin, { recursive: true });
    symlinkSync(own, link);
  }
  const onPath = (o.path ?? process.env.PATH ?? '').split(delimiter).some((d) => d && resolve(d.replace(/^~(?=$|\/)/, home)) === bin);
  if (onPath) return { run: 'kuraa', linked: link, said: [`Run it as kuraa (${link} links to it).`] };
  const profile = platform === 'darwin' ? '~/.zprofile' : '~/.profile';
  return { run: own, linked: link, said: [`${link} links to it, but that folder is not on your PATH yet: to run it as kuraa, add it (in ${profile}: export PATH="$HOME/.local/bin:$PATH") and open a new shell${platform === 'darwin' ? '' : ', or log in again'}.`] };
}

/**
 * Install this server (an unpacked release, at `here`) in a folder of its own,
 * as the version to run, with its launchers. With `service`, write a service
 * that runs it with `--auto-update` and `args`, with an access code of its own
 * (kept in the service, so it stays the same across restarts). `updates`
 * (0112): `off`, not updating itself (--no-auto-update: whoever runs it updates
 * it, with kuraa update); `on` (default), taking each release (0284).
 * Returns what to tell the person.
 */
export function installServer(o: { here: string; version: string; root: string; service: boolean; args: string[]; updates?: 'on' | 'off'; platform?: NodeJS.Platform; home?: string; node?: string; path?: string }): string[] {
  const root = resolve(o.root);
  const to = join(root, 'versions', o.version);
  mkdirSync(join(root, 'versions'), { recursive: true });
  if (resolve(o.here) !== to) {
    rmSync(to, { recursive: true, force: true });
    cpSync(o.here, to, { recursive: true });
  }
  setCurrent(root, o.version);
  writeWhole(join(root, 'kuraa-host.mjs'), LAUNCHER);
  const node = o.node ?? process.execPath;
  writeCommands(root, node);
  const platform = o.platform ?? process.platform;
  const home = o.home ?? homedir();
  const { run, said: linked } = linkCommand(root, home, { platform, path: o.path });
  const said = [`Installed kuraa ${o.version} in ${root}.`, ...linked];
  if (!o.service) return said;
  const token = randomBytes(18).toString('base64url');
  const updating = o.updates === 'off' ? [] : ['--auto-update'];
  const argv = [node, join(root, 'kuraa-host.mjs'), ...updating, ...o.args];
  if (platform === 'linux') {
    const file = serviceFile(platform, home)!;
    mkdirSync(dirname(file), { recursive: true });
    // systemd's own: `%` begins a specifier there and `$` a variable, so each doubled (0121); quotes and backslashes
    // escaped within quotes.
    const quote = (a: string) => {
      const p = a.replace(/%/g, '%%').replace(/\$/g, '$$$$');
      return /^[\w@+=:,./-]+$/.test(p) ? p : `"${p.replace(/(["\\`])/g, '\\$1')}"`;
    };
    writeWhole(file, [
      '[Unit]',
      'Description=kuraa server',
      'After=network-online.target',
      '',
      '[Service]',
      `ExecStart=${argv.map(quote).join(' ')}`,
      `Environment=KURAA_TOKEN=${token}`,
      // So it does not print its access code into the journal (cli.ts).
      `Environment=${SERVICE_ENV}=1`,
      // Stopped to update (or by mistake): started again.
      'Restart=always',
      'RestartSec=10',
      // Stopping: the server is told (it saves everything, then exits), not its git processes, which a stop would
      // otherwise cut off mid-write, leaving locks behind (0099).
      'KillMode=mixed',
      // Longer than the server gives itself to stop (its server devices' copies sealed first: stopping.ts), so a seal
      // under way is not cut off, leaving a person's copy plain.
      `TimeoutStopSec=${SERVICE_STOP_SECONDS}`,
      // A connection and git processes for each member of each workspace (0112): more than a user session's defaults.
      'LimitNOFILE=65536',
      'TasksMax=4096',
      '',
      '[Install]',
      'WantedBy=default.target',
      '',
    ].join('\n'), { mode: 0o600 });
    // Its access code is in it: for this user alone, even where it was there before (mode applies only to a new file).
    chmodSync(file, 0o600);
    said.push(
      `Wrote ${file} (its access code: ${token}). Start it, now and at every boot:`,
      '  systemctl --user daemon-reload && systemctl --user enable --now kuraa',
      '  loginctl enable-linger "$USER"     # to run when you are not logged in',
      'Its log: journalctl --user -u kuraa -f',
    );
  } else if (platform === 'darwin') {
    const file = serviceFile(platform, home)!;
    mkdirSync(dirname(file), { recursive: true });
    const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const log = join(root, 'kuraa.log');
    writeWhole(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>org.kuraa.server</string>
  <key>ProgramArguments</key><array>${argv.map((a) => `<string>${xml(a)}</string>`).join('')}</array>
  <key>EnvironmentVariables</key><dict><key>KURAA_TOKEN</key><string>${token}</string><key>${SERVICE_ENV}</key><string>1</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ExitTimeOut</key><integer>${SERVICE_STOP_SECONDS}</integer>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict>
</plist>
`, { mode: 0o600 });
    // Its access code is in it, and the log is the server's own: both for this user alone.
    chmodSync(file, 0o600);
    closeSync(openSync(log, 'a', 0o600));
    chmodSync(log, 0o600);
    said.push(`Wrote ${file} (its access code: ${token}). Start it, now and at every login:`, `  launchctl load -w ${file}`, `Its log: ${log}`);
  } else {
    said.push('No service for this system: run it with --auto-update under whatever starts it again when it stops.');
  }
  // As a server (0099): headless, so workspaces come to it from the shell.
  if (o.args[0] === 'server') said.push(`Then bring a workspace onto it: ${run} server join <invite link for a server>; ${run} server list says what it holds.`);
  return said;
}

// Updating while it runs ---------------------------------------------------------

/** How often a server with --auto-update looks. */
const EVERY_MS = 6 * 3600_000;

/**
 * Keep a running server up to date (--auto-update): look a few minutes after
 * starting and every six hours, and put each newer release in place as it is
 * found, whatever protocol it speaks (0284): devices still on an older one
 * update themselves, and a server meant to stay on one version is not run with
 * --auto-update. Once one is in place, `restart` at once (the server stops,
 * saving everything, for its service manager to start it again; 0477).
 */
export function autoUpdate(o: {
  here: string;
  build: ServerBuild;
  log(m: string): void;
  restart(): void;
  /** A device speaks a newer protocol it does not sync in: looked for now. */
  newer(fn: () => void): void;
  /** A device runs a newer release (0099): looked for now, at most once an hour. */
  newerRelease?(fn: (version: string) => void): void;
  /** Where the latest release is found (tests); default: the build's repository. */
  latest?: () => Promise<Release | null>;
  /** How its files are fetched (tests); default: downloaded. */
  fetch?: (url: string, max: number) => Promise<Buffer>;
  /** How long it must run before it is the one to go back to (tests); default two minutes. */
  goodAfterMs?: number;
}): void {
  const root = installedRoot(o.here);
  if (!root) return o.log('not updating itself: not run from an installed release (kuraa install)');
  // Run well for two minutes: the one to go back to, should a later one not start (and the launcher that would).
  setTimeout(() => {
    try {
      if (markGood(root, o.build.version)) o.log('the launcher now goes back to this version should a later one not start');
    } catch (e) {
      o.log(`could not mark this version as good: ${(e as Error).message}`);
    }
  }, o.goodAfterMs ?? 2 * 60_000).unref();
  if (!o.build.repo) return o.log('not updating itself: built without a place to look for releases');
  // Built without the release key (0052): any archive matching GitHub's checksum would be taken. Not unattended.
  if (!o.build.publicKey) return o.log('not updating itself: built without the release key, so an update could not be checked as the release’s');
  let ready: string | null = null;
  o.newer(() => void look());
  let looking = false;
  let lookedAt = 0;
  o.newerRelease?.((version) => {
    if (!isVersion(version) || compareVersions(version, o.build.version) <= 0 || Date.now() - lookedAt < 3600_000) return;
    o.log(`a device runs kuraa ${version}: looking for it now`);
    void look();
  });
  const look = async () => {
    if (looking || ready) return;
    looking = true;
    lookedAt = Date.now();
    try {
      const v = await updateFrom({ root, build: o.build, ...(o.latest ? { latest: o.latest } : {}), ...(o.fetch ? { fetch: o.fetch } : {}) });
      if (v) {
        // In place: restarted to at once, not kept for a quiet hour (0477). The restart saves everything first.
        ready = v;
        o.log(`kuraa ${v} is in place: restarting to use it`);
        o.restart();
      }
    } catch (e) {
      o.log(`looking for updates: ${(e as Error).message}`);
    } finally {
      looking = false;
    }
  };
  setTimeout(() => void look(), 3 * 60_000).unref();
  setInterval(() => void look(), EVERY_MS).unref();
}

// Said in the app, and taken from it -------------------------------------------------

/**
 * A server's releases as its owner and admins see them in the app (0951), whether or not it updates itself: the latest
 * looked for a minute after starting and every six hours, said where it is newer than the one it runs and one it would
 * take (not one that did not start here, nor one already put in place); and the latest put in place when its owner asks,
 * for the app to restart it to. Where it is not to look on its own (1147), it looks only as its owner asks. Null where it is not installed, or built without a place to look.
 */
export function watchReleases(o: {
  here: string;
  build: ServerBuild;
  log(m: string): void;
  /** Where the latest release is found (tests); default: the build's repository. */
  latest?: () => Promise<Release | null>;
  /** How its files are fetched (tests); default: downloaded. */
  fetch?: (url: string, max: number) => Promise<Buffer>;
  /** When it first looks (tests); default a minute after starting. */
  firstMs?: number;
  /** Whether it looks on its own; default it does. */
  looks?: boolean;
}): ServerReleases | null {
  const root = installedRoot(o.here);
  const repo = o.build.repo;
  if (!root || !repo) return null;
  const find = o.latest ?? (() => latestRelease(repo));
  let latest: string | null = null;
  const look = async () => {
    try {
      latest = (await find())?.version ?? null;
    } catch (e) {
      o.log(`looking for a newer release: ${(e as Error).message}`);
    }
  };
  if (o.looks !== false) {
    setTimeout(() => void look(), o.firstMs ?? 60_000).unref();
    setInterval(() => void look(), EVERY_MS).unref();
  }
  const placed = (): string | null => {
    const v = readMark(root, 'current');
    return v && isVersion(v) && compareVersions(v, o.build.version) > 0 ? v : null;
  };
  return {
    notes: (version) => `https://github.com/${repo}/releases/tag/v${version}`,
    newer: () => (latest && compareVersions(latest, o.build.version) > 0 && latest !== readMark(root, 'failed') && latest !== placed() ? latest : null),
    placed,
    // Built without the release key (0052): any archive matching GitHub's checksum would be taken, as autoUpdate refuses.
    cannot: () => (o.build.publicKey ? null : 'this server was built without the release key, so an update could not be checked as the release’s: update it where it runs (kuraa update)'),
    update: async () => {
      const v = await updateFrom({ root, build: o.build, ...(o.latest ? { latest: o.latest } : {}), ...(o.fetch ? { fetch: o.fetch } : {}) });
      if (v) latest = v;
      // Nothing newer, but one put in place before and not yet run (kuraa update by hand): that one, to restart to.
      return v ?? placed();
    },
  };
}
