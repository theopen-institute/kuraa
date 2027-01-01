// The server as released updating itself (selfupdate.ts, decision 0052): it
// takes a newer release only if signed with the release key, puts it beside the
// one running, names it as the one to run, keeps the one before, and installs
// with a service that starts it again when it stops to update.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { MAX_SIGNATURE_BYTES, archiveName, releasePlatform, autoUpdate, checkArchive, currentVersion, download, installServer, installedRoot, latestRelease, leavesDevicesBehind, markGood, markRunning, runsAsService, serviceStopsShort, updateFrom, watchReleases, type Release, type ServerBuild } from '../src/selfupdate.js';
import { compareVersions, isVersion, PROTOCOL } from '@kuraa-writer/host';
import { SERVICE_STOP_SECONDS } from '@kuraa-writer/server/stopping';

const temps: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-selfupdate-'));
  temps.push(d);
  return d;
};
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const PUBLIC = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const other = generateKeyPairSync('ed25519').privateKey;

/** A release's folder, as build-server.mjs makes it (the little of it that matters here). */
function releaseDir(version: string, protocol?: number, min?: number): string {
  const dir = join(temp(), `kuraa-server-${version}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'kuraa-host.mjs'), `console.log(${JSON.stringify(version)});\n`);
  writeFileSync(join(dir, 'VERSION'), `${version}\n`);
  if (protocol !== undefined) writeFileSync(join(dir, 'PROTOCOL'), `${protocol}\n`);
  if (min !== undefined) writeFileSync(join(dir, 'MIN_PROTOCOL'), `${min}\n`);
  return dir;
}

/** A release as published: its archive, signed (with the release key unless said), and the checksum GitHub lists. */
function published(version: string, key = privateKey, protocol?: number, min?: number): { release: Release; files: Map<string, Buffer> } {
  const dir = releaseDir(version, protocol, min);
  const archive = join(dir, '..', `kuraa-server-${version}.tar.gz`);
  execFileSync('tar', ['-czf', archive, '-C', join(dir, '..'), `kuraa-server-${version}`]);
  const bytes = readFileSync(archive);
  const files = new Map<string, Buffer>([
    ['archive', bytes],
    ['sig', Buffer.from(sign(null, bytes, key).toString('base64'))],
  ]);
  return { release: { version, archive: 'archive', signature: 'sig', checksum: createHash('sha256').update(bytes).digest('hex') }, files };
}

const build = (o: Partial<ServerBuild> = {}): ServerBuild => ({ version: '0.1.0', repo: 'someone/kuraa', publicKey: PUBLIC, ...o });

/** A server installed at 0.1.0, as `kuraa install` leaves it. */
function installed(): string {
  const root = join(temp(), 'server');
  installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: false, args: [] });
  return root;
}

const update = (root: string, p: ReturnType<typeof published>, b = build()) =>
  updateFrom({ root, build: b, latest: async () => p.release, fetch: async (url) => p.files.get(url)! });

describe('a released server', () => {
  it('installs in a folder of its own, from which it runs the version named', () => {
    const root = installed();
    expect(currentVersion(root)).toBe('0.1.0');
    expect(readdirSync(join(root, 'versions'))).toEqual(['0.1.0']);
    expect(installedRoot(join(root, 'versions', '0.1.0'))).toBe(root);
    expect(installedRoot(temp())).toBeNull();
    // Its launcher runs whatever `current` names.
    expect(execFileSync(process.execPath, [join(root, 'kuraa-host.mjs')], { encoding: 'utf8' }).trim()).toBe('0.1.0');
  });

  it('takes a newer release signed with the release key, keeping the one before', async () => {
    const root = installed();
    expect(await update(root, published('0.2.0'))).toBe('0.2.0');
    expect(currentVersion(root)).toBe('0.2.0');
    expect(execFileSync(process.execPath, [join(root, 'kuraa-host.mjs')], { encoding: 'utf8' }).trim()).toBe('0.2.0');
    expect(readdirSync(join(root, 'versions')).sort()).toEqual(['0.1.0', '0.2.0']);
    // The next, once 0.2.0 runs: the one before it is kept, the one before that goes.
    expect(await update(root, published('0.3.0'), build({ version: '0.2.0' }))).toBe('0.3.0');
    expect(readdirSync(join(root, 'versions')).sort()).toEqual(['0.2.0', '0.3.0']);
    // The same, or older: nothing.
    expect(await update(root, published('0.3.0'))).toBeNull();
    expect(await update(root, published('0.2.5'))).toBeNull();
  });

  it('never takes away the version running, though two updates are put in place before it restarts', async () => {
    const root = installed();
    // 0.1.0 runs, and is not yet the good one; it puts 0.2.0 in place, then 0.3.0, without starting again between.
    expect(await update(root, published('0.2.0'))).toBe('0.2.0');
    expect(await update(root, published('0.3.0'))).toBe('0.3.0');
    expect(readdirSync(join(root, 'versions')).sort()).toEqual(['0.1.0', '0.2.0', '0.3.0']);
    // Once 0.3.0 runs and updates, 0.1.0 goes.
    expect(await update(root, published('0.4.0'), build({ version: '0.3.0' }))).toBe('0.4.0');
    expect(readdirSync(join(root, 'versions')).sort()).toEqual(['0.3.0', '0.4.0']);
  });

  it('never takes away the version a server runs, though kuraa update is run by hand twice beside it, as the next version each time', async () => {
    const root = installed();
    // A server runs 0.1.0, not updating itself (so never marked good); kuraa update, by hand, runs whatever current names.
    const unmark = markRunning(root, '0.1.0');
    try {
      expect(await update(root, published('0.2.0'))).toBe('0.2.0');
      expect(await update(root, published('0.3.0'), build({ version: '0.2.0' }))).toBe('0.3.0');
      expect(readdirSync(join(root, 'versions')).sort()).toEqual(['0.1.0', '0.2.0', '0.3.0']);
    } finally {
      unmark();
    }
    // Once it has stopped, the next update lets it go.
    expect(await update(root, published('0.4.0'), build({ version: '0.3.0' }))).toBe('0.4.0');
    expect(readdirSync(join(root, 'versions')).sort()).toEqual(['0.3.0', '0.4.0']);
    // A process stopped hard leaves its mark: one of a process gone keeps nothing, and is cleared.
    const gone = Number(execFileSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).trim());
    writeFileSync(join(root, 'running', String(gone)), '0.3.0\n');
    expect(await update(root, published('0.5.0'), build({ version: '0.4.0' }))).toBe('0.5.0');
    expect(readdirSync(join(root, 'versions')).sort()).toEqual(['0.4.0', '0.5.0']);
    expect(readdirSync(join(root, 'running'))).toEqual([]);
  });

  it('starts the last good version where current is empty or names one not there, and says why where there is none', () => {
    const root = installed();
    const start = () => {
      try {
        return { ok: true, out: execFileSync(process.execPath, [join(root, 'kuraa-host.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), err: '' };
      } catch (e) {
        return { ok: false, out: '', err: String((e as { stderr?: unknown }).stderr ?? '') };
      }
    };
    // None ran well yet: said, not a crash on a path made of nothing.
    writeFileSync(join(root, 'current'), '');
    const none = start();
    expect(none.ok).toBe(false);
    expect(none.err).toContain('names no version that is here');
    expect(none.err).not.toContain('TypeError');
    // The launcher that knows this is the one a version that ran well writes; then the good one starts, named again.
    markGood(root, '0.1.0');
    expect(start()).toMatchObject({ ok: true, out: '0.1.0' });
    expect(currentVersion(root)).toBe('0.1.0');
    writeFileSync(join(root, 'current'), '0.9.9\n');
    expect(start()).toMatchObject({ ok: true, out: '0.1.0' });
    expect(currentVersion(root)).toBe('0.1.0');
  });

  it('refuses a release not signed with the release key, and one not signed at all', async () => {
    const root = installed();
    await expect(update(root, published('0.2.0', other))).rejects.toThrow('its signature is not the release key’s');
    const unsigned = published('0.2.0');
    await expect(update(root, { ...unsigned, release: { ...unsigned.release, signature: null } })).rejects.toThrow('the release is not signed');
    expect(currentVersion(root)).toBe('0.1.0');
    expect(existsSync(join(root, 'versions', '0.2.0'))).toBe(false);
    // Built without a key: the checksum the release lists, at least.
    expect(await update(root, published('0.2.0', other), build({ publicKey: null }))).toBe('0.2.0');
    expect(checkArchive(Buffer.from('x'), { publicKey: null, signature: null, checksum: '00' })).toBe('its checksum does not match');
  });

  it('refuses an archive that is not the version it says', async () => {
    const root = installed();
    const p = published('0.2.0');
    await expect(update(root, { ...p, release: { ...p.release, version: '0.4.0' } })).rejects.toThrow();
    expect(currentVersion(root)).toBe('0.1.0');
  });

  it('installs with a service that runs it updating itself, with an access code that stays', () => {
    const home = temp();
    const root = join(home, 'server');
    const said = installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: true, args: ['--workspaces', '/srv/notes', '--host', '0.0.0.0'], platform: 'linux', home, node: '/usr/bin/node' });
    const unit = join(home, '.config', 'systemd', 'user', 'kuraa.service');
    const text = readFileSync(unit, 'utf8');
    expect(text).toContain(`ExecStart=/usr/bin/node ${join(root, 'kuraa-host.mjs')} --auto-update --workspaces /srv/notes --host 0.0.0.0`);
    expect(text).toContain('Restart=always');
    // Waiting for it to stop longer than it gives itself: its server devices' seals never cut off (1000 B4).
    expect(text).toContain(`TimeoutStopSec=${SERVICE_STOP_SECONDS}`);
    expect(text).toMatch(/Environment=KURAA_TOKEN=[\w-]{20,}/);
    if (process.platform !== 'win32') expect(statSync(unit).mode & 0o077).toBe(0);
    expect(said.join('\n')).toContain('systemctl --user enable --now kuraa');
    // On macOS, launchd.
    installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: true, args: [], platform: 'darwin', home, node: '/usr/bin/node' });
    const plist = readFileSync(join(home, 'Library', 'LaunchAgents', 'org.kuraa.server.plist'), 'utf8');
    expect(plist).toContain('<string>--auto-update</string>');
    expect(plist).toContain('<key>KeepAlive</key><true/>');
    expect(plist).toContain(`<key>ExitTimeOut</key><integer>${SERVICE_STOP_SECONDS}</integer>`);
  });

  it('says where its service, written by an older release, gives it too little time to stop, and how to mend it, never rewriting it (1000 B4)', () => {
    const home = temp();
    const root = join(home, 'server');
    for (const [platform, file, now, older] of [
      ['linux', join(home, '.config', 'systemd', 'user', 'kuraa.service'), `TimeoutStopSec=${SERVICE_STOP_SECONDS}`, 'TimeoutStopSec=90'],
      ['darwin', join(home, 'Library', 'LaunchAgents', 'org.kuraa.server.plist'), `  <key>ExitTimeOut</key><integer>${SERVICE_STOP_SECONDS}</integer>\n`, ''],
    ] as const) {
      // No service of its own: nothing to say.
      expect(serviceStopsShort({ platform, home })).toBeNull();
      installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: true, args: ['server'], platform, home, node: '/usr/bin/node' });
      expect(serviceStopsShort({ platform, home })).toBeNull();
      const before = readFileSync(file, 'utf8').replace(now, older);
      writeFileSync(file, before);
      const said = serviceStopsShort({ platform, home })!;
      expect(said).toContain(file);
      expect(said).toContain(`given ${platform === 'linux' ? 90 : 20} seconds`);
      expect(said).toContain('kuraa install --service');
      expect(readFileSync(file, 'utf8')).toBe(before);
    }
    // Lengthened by hand beside the file, as systemctl edit does: nothing to say.
    const beside = join(home, '.config', 'systemd', 'user', 'kuraa.service.d');
    mkdirSync(beside);
    writeFileSync(join(beside, 'override.conf'), '[Service]\nTimeoutStopSec=infinity\n');
    expect(serviceStopsShort({ platform: 'linux', home })).toBeNull();
  });

  it('keeps the service and its log, which hold its access code, for this user alone, even written over ones there before', () => {
    if (process.platform === 'win32') return;
    const home = temp();
    const root = join(home, 'server');
    const plist = join(home, 'Library', 'LaunchAgents', 'org.kuraa.server.plist');
    const unit = join(home, '.config', 'systemd', 'user', 'kuraa.service');
    for (const file of [plist, unit, join(root, 'kuraa.log')]) {
      mkdirSync(join(file, '..'), { recursive: true });
      writeFileSync(file, 'before', { mode: 0o644 });
    }
    installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: true, args: [], platform: 'darwin', home, node: '/usr/bin/node' });
    installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: true, args: [], platform: 'linux', home, node: '/usr/bin/node' });
    for (const file of [plist, unit, join(root, 'kuraa.log')]) expect(statSync(file).mode & 0o077).toBe(0);
    // The log is kept, not emptied; and the service says it is one, so the server does not print its code there.
    expect(readFileSync(join(root, 'kuraa.log'), 'utf8')).toBe('before');
    expect(readFileSync(plist, 'utf8')).toContain('<key>KURAA_SERVICE</key><string>1</string>');
    expect(readFileSync(unit, 'utf8')).toContain('Environment=KURAA_SERVICE=1');
    expect(runsAsService({ KURAA_SERVICE: '1' })).toBe(true);
    expect(runsAsService({ XPC_SERVICE_NAME: 'org.kuraa.server' })).toBe(true);
    expect(runsAsService({ XPC_SERVICE_NAME: '0' })).toBe(false);
  });

  it('looks for an update at once when a device runs a newer release, at most once an hour; not for one older or the same (0099)', async () => {
    const root = installed();
    let looked = 0;
    let told: ((version: string) => void) | null = null;
    autoUpdate({
      here: join(root, 'versions', '0.1.0'), build: build(), log: () => undefined, restart: () => undefined, newer: () => undefined,
      newerRelease: (fn) => void (told = fn),
      latest: async () => {
        looked++;
        return null;
      },
    });
    expect(told).not.toBeNull();
    told!('0.1.0');
    told!('0.0.9');
    told!('not a version');
    await new Promise((r) => setTimeout(r, 10));
    expect(looked).toBe(0);
    told!('0.2.0');
    await new Promise((r) => setTimeout(r, 10));
    expect(looked).toBe(1);
    // Within the hour, not again, whatever a device says.
    told!('0.3.0');
    await new Promise((r) => setTimeout(r, 10));
    expect(looked).toBe(1);
  });

  it('takes a release that changes how devices sync at once, as any other, and restarts to it at once (0284, 0477)', async () => {
    const root = installed();
    // Its oldest above this one's: devices on this one will not sync with it, and it is taken all the same.
    const next = published('0.2.0', privateKey, PROTOCOL + 2, PROTOCOL + 1);
    let newer: (() => void) | null = null;
    let release: ((v: string) => void) | null = null;
    let restarted = 0;
    const said: string[] = [];
    autoUpdate({
      here: join(root, 'versions', '0.1.0'), build: build(), log: (m) => void said.push(m), restart: () => void restarted++,
      newer: (fn) => void (newer = fn), newerRelease: (fn) => void (release = fn),
      latest: async () => next.release, fetch: async (url) => next.files.get(url)!,
    });
    release!('0.2.0');
    for (let i = 0; i < 50 && currentVersion(root) !== '0.2.0'; i++) await new Promise((r) => setTimeout(r, 20));
    expect(currentVersion(root)).toBe('0.2.0');
    // In place, and restarted to at once, as any update: not kept for the night (0477).
    for (let i = 0; i < 50 && !restarted; i++) await new Promise((r) => setTimeout(r, 20));
    expect(restarted).toBe(1);
    expect(said).toContain('kuraa 0.2.0 is in place: restarting to use it');
    // Once in place, it looks no more, whatever a device says: the restart is under way.
    newer!();
    release!('0.3.0');
    await new Promise((r) => setTimeout(r, 30));
    expect(restarted).toBe(1);
  });

  it('says a newer release to the app, whether or not it updates itself, and puts it in place when its owner asks (0951)', async () => {
    const root = installed();
    const next = published('0.2.0');
    const here = join(root, 'versions', '0.1.0');
    const said: string[] = [];
    const w = watchReleases({ here, build: build(), log: (m) => void said.push(m), latest: async () => next.release, fetch: async (url) => next.files.get(url)!, firstMs: 0 })!;
    expect(w.cannot()).toBeNull();
    // Looked for a moment after starting: newer than the one it runs.
    await expect.poll(() => w.newer()).toBe('0.2.0');
    expect(w.placed()).toBeNull();
    // Its owner's update: in place, for its next start; said as ready, not as newer.
    expect(await w.update()).toBe('0.2.0');
    expect(currentVersion(root)).toBe('0.2.0');
    expect(w.placed()).toBe('0.2.0');
    expect(w.newer()).toBeNull();
    // One that does not look on its own (1147) has nothing to say until its owner asks.
    let asked = 0;
    const quiet = watchReleases({ here, build: build(), log: () => undefined, latest: async () => (asked++, next.release), firstMs: 0, looks: false })!;
    await new Promise((r) => setTimeout(r, 20));
    expect(asked).toBe(0);
    expect(quiet.newer()).toBeNull();
    // Asked again before it restarts: the one in place, to restart to.
    expect(await w.update()).toBe('0.2.0');
    // Not installed, or nowhere to look: nothing said. Built without the release key: said, and not taken from the app.
    expect(watchReleases({ here: temp(), build: build(), log: () => undefined })).toBeNull();
    expect(watchReleases({ here, build: build({ repo: null }), log: () => undefined })).toBeNull();
    expect(watchReleases({ here, build: build({ publicKey: null }), log: () => undefined, latest: async () => null })!.cannot()).toMatch(/without the release key/);
    expect(said).toEqual([]);
  });

  it('says no newer release where the latest is the one it runs, or one that did not start here (0951)', async () => {
    const root = installed();
    const here = join(root, 'versions', '0.1.0');
    let latest: Release | null = published('0.1.0').release;
    const w = watchReleases({ here, build: build(), log: () => undefined, latest: async () => latest, firstMs: 0 })!;
    await new Promise((r) => setTimeout(r, 20));
    expect(w.newer()).toBeNull();
    writeFileSync(join(root, 'failed'), '0.2.0\n');
    latest = published('0.2.0').release;
    const again = watchReleases({ here, build: build(), log: () => undefined, latest: async () => latest, firstMs: 0 })!;
    await new Promise((r) => setTimeout(r, 20));
    expect(again.newer()).toBeNull();
  });

  it('says whether a release leaves devices on this one behind, for kuraa update to say so (0264)', () => {
    // Newer, its oldest at or below this one's: devices on this one sync with it.
    expect(leavesDevicesBehind(releaseDir('0.4.2', PROTOCOL, PROTOCOL))).toBe(false);
    expect(leavesDevicesBehind(releaseDir('0.4.3', PROTOCOL + 1, PROTOCOL))).toBe(false);
    // Its oldest above this one's, older than this one, or not saying its oldest (before 0264): they may not.
    expect(leavesDevicesBehind(releaseDir('0.4.4', PROTOCOL + 2, PROTOCOL + 1))).toBe(true);
    expect(leavesDevicesBehind(releaseDir('0.4.0', PROTOCOL - 1, 1))).toBe(true);
    expect(leavesDevicesBehind(releaseDir('0.4.1', PROTOCOL + 1))).toBe(true);
  });

  it('downloads no more than it may, and from GitHub or where it was asked (0112)', async () => {
    const body = Buffer.alloc(MAX_SIGNATURE_BYTES + 1, 'x');
    const server = createServer((req, res) => {
      if (req.url === '/away') return void res.writeHead(302, { location: 'http://example.invalid/x' }).end();
      // No length said: read with a limit all the same.
      res.writeHead(200);
      res.end(body);
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const at = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    try {
      await expect(download(`${at}/sig`, MAX_SIGNATURE_BYTES)).rejects.toThrow('larger than');
      expect((await download(`${at}/sig`, body.length)).length).toBe(body.length);
      await expect(download(`${at}/away`, 100)).rejects.toThrow();
    } finally {
      server.close();
    }
  });

  it('goes back to the last good version when a new one does not start three times, and never takes that one again (0099)', async () => {
    const root = installed();
    // 0.1.0 ran well; 0.2.0, put in place by an update, throws as it starts.
    markGood(root, '0.1.0');
    const bad = releaseDir('0.2.0');
    writeFileSync(join(bad, 'kuraa-host.mjs'), "throw new Error('broken');\n");
    execFileSync('cp', ['-R', bad, join(root, 'versions', '0.2.0')]);
    writeFileSync(join(root, 'current'), '0.2.0\n');
    const start = (...args: string[]) => {
      try {
        return { ok: true, out: execFileSync(process.execPath, [join(root, 'kuraa-host.mjs'), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() };
      } catch {
        return { ok: false, out: '' };
      }
    };
    // A command run by hand is no start that failed (0136): however many, the version is not gone back from for them.
    for (let i = 0; i < 6; i++) expect(start(i % 2 ? '--version' : 'server', 'status').ok).toBe(false);
    expect(currentVersion(root)).toBe('0.2.0');
    expect(existsSync(join(root, 'failed'))).toBe(false);
    // As its service starts it, updating itself: counted.
    const serve = () => start('--auto-update', 'server');
    for (let i = 0; i < 3; i++) expect(serve().ok).toBe(false);
    expect(currentVersion(root)).toBe('0.2.0');
    // The fourth start: back to 0.1.0, which runs; 0.2.0 marked failed.
    expect(serve()).toEqual({ ok: true, out: '0.1.0' });
    expect(currentVersion(root)).toBe('0.1.0');
    expect(readFileSync(join(root, 'failed'), 'utf8').trim()).toBe('0.2.0');
    // An update offering 0.2.0 again is passed over; a later one is taken.
    expect(await update(root, published('0.2.0'))).toBeNull();
    expect(await update(root, published('0.3.0'))).toBe('0.3.0');
  });

  it('rewrites a launcher from before (one that never goes back) once a version has run well', () => {
    const root = installed();
    writeFileSync(join(root, 'kuraa-host.mjs'), '// an older launcher\n');
    expect(markGood(root, '0.1.0')).toBe(true);
    expect(readFileSync(join(root, 'kuraa-host.mjs'), 'utf8')).toContain('going back to');
    expect(markGood(root, '0.1.0')).toBe(false);
    expect(readFileSync(join(root, 'good'), 'utf8').trim()).toBe('0.1.0');
  });

  it('is run as kuraa, linked from ~/.local/bin where installed in ~/.kuraa/server; a link there of someone else’s left (0762)', () => {
    if (process.platform === 'win32') return;
    const home = temp();
    const root = join(home, '.kuraa', 'server');
    const link = join(home, '.local', 'bin', 'kuraa');
    const install = (path: string) => installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: false, args: [], platform: 'linux', home, node: process.execPath, path });
    expect(install('/usr/bin').join('\n')).toContain('not on your PATH yet');
    for (const name of ['kuraa', 'kuraa.cmd']) expect(existsSync(join(root, name))).toBe(true);
    expect(readlinkSync(link)).toBe(join(root, 'kuraa'));
    // Run by the link, as the shell would: the version installed.
    expect(execFileSync(link, { encoding: 'utf8' }).trim()).toBe('0.1.0');
    // Installed again, with that folder on the PATH: the link kept, and kuraa is what to type.
    const said = installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root, service: true, args: ['server'], platform: 'linux', home, node: process.execPath, path: `/usr/bin:${join(home, '.local', 'bin')}` }).join('\n');
    expect(said).toContain('Run it as kuraa');
    expect(said).toContain('Then bring a workspace onto it: kuraa server join');
    // A kuraa there that is not this one's is left as it is.
    rmSync(link);
    symlinkSync('/somewhere/else/kuraa', link);
    expect(install('/usr/bin').join('\n')).toContain(`Left ${link} as it is`);
    expect(readlinkSync(link)).toBe('/somewhere/else/kuraa');
    // Installed in a folder of its own choosing: nothing linked, and it says how.
    const other = temp();
    expect(installServer({ here: releaseDir('0.1.0'), version: '0.1.0', root: join(other, 'server'), service: false, args: [], platform: 'linux', home: other, node: process.execPath }).join('\n')).toContain(`add ${join(other, 'server')} to your PATH`);
    expect(existsSync(join(other, '.local'))).toBe(false);
  });

  it('does not put in place a release that needs a newer Node than runs it', async () => {
    const root = installed();
    const p = published('0.2.0');
    // The same release, saying it needs Node 999.
    const dir = releaseDir('0.2.0');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ engines: { node: '>=999' } }));
    const archive = join(dir, '..', 'kuraa-server-0.2.0.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', join(dir, '..'), 'kuraa-server-0.2.0']);
    const bytes = readFileSync(archive);
    p.files.set('archive', bytes);
    p.files.set('sig', Buffer.from(sign(null, bytes, privateKey).toString('base64')));
    await expect(update(root, p)).rejects.toThrow('needs Node 999');
    expect(currentVersion(root)).toBe('0.1.0');
  });

  it('does not put in place an archive for another platform (0492)', async () => {
    const root = installed();
    const p = published('0.2.0');
    // The same release, with only another platform's native parts.
    const dir = releaseDir('0.2.0');
    mkdirSync(join(dir, 'native', 'plan9-mips'), { recursive: true });
    const archive = join(dir, '..', 'kuraa-server-0.2.0.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', join(dir, '..'), 'kuraa-server-0.2.0']);
    const bytes = readFileSync(archive);
    p.files.set('archive', bytes);
    p.files.set('sig', Buffer.from(sign(null, bytes, privateKey).toString('base64')));
    await expect(update(root, p)).rejects.toThrow('not for this platform');
    expect(currentVersion(root)).toBe('0.1.0');
  });

  it('takes its own platform’s archive from a release, and no other (0492)', async () => {
    const asset = (name: string) => ({ name, browser_download_url: `https://github.com/o/r/releases/download/v0.2.0/${name}`, digest: null });
    const answer = (names: string[]) => vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ tag_name: 'v0.2.0', assets: names.map(asset) })));
    const mine = archiveName('0.2.0');
    const every = 'kuraa-server-0.2.0.tar.gz';
    expect(mine).toBe(`kuraa-server-0.2.0-${releasePlatform(`${process.platform}-${process.arch}`)}.tar.gz`);
    // Named as the desktop app's files are (0852).
    expect(archiveName('0.2.0', 'darwin-arm64')).toBe('kuraa-server-0.2.0-mac-arm64.tar.gz');
    expect(archiveName('0.2.0', 'win32-x64')).toBe('kuraa-server-0.2.0-windows-x64.tar.gz');
    expect(archiveName('0.2.0', 'linux-arm64')).toBe('kuraa-server-0.2.0-linux-arm64.tar.gz');
    try {
      answer([every, `${every}.sig`, mine, `${mine}.sig`, 'kuraa-server-0.2.0-plan9-mips.tar.gz']);
      expect(await latestRelease('o/r')).toMatchObject({ version: '0.2.0', archive: asset(mine).browser_download_url, signature: asset(`${mine}.sig`).browser_download_url });
      // Only one with every platform's (as releases before 0.31 carried too), or another platform's: said, not taken for there being nothing newer (1108).
      answer([every, `${every}.sig`, 'kuraa-server-0.2.0-plan9-mips.tar.gz']);
      await expect(latestRelease('o/r')).rejects.toThrow('no server for this computer');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('compares versions as semver does', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0-beta.2', '1.0.0')).toBeLessThan(0);
    expect(compareVersions('1.0.0-beta.10', '1.0.0-beta.9')).toBeGreaterThan(0);
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0);
    expect(compareVersions('1.0.0-alpha', '1.0.0-alpha.1')).toBeLessThan(0);
    expect(compareVersions('1.0.0-alpha.beta', '1.0.0-beta')).toBeLessThan(0);
    expect(() => compareVersions('1.2', '1.2.3')).toThrow('Not a version: 1.2');
  });

  it('takes a version only as semver writes one (semver)', () => {
    for (const v of ['0.14.0', '1.0.0-beta.1', '10.20.30', '1.0.0-rc.1.2']) expect([v, isVersion(v)]).toEqual([v, true]);
    for (const v of ['v1.2.3', '1.2', '1.2.3+build', '01.2.3', '1.2.3-', ' 1.2.3', '1.2.3-a..b', `1.2.3-${'a'.repeat(60)}`]) expect([v, isVersion(v)]).toEqual([v, false]);
  });
});
