// Starts the app as built for release once, and waits for its hub to come up
// and answer (0136): a release was published without what was built ever being
// started, so one that could not start (a native part missing for its platform,
// its Node or git not where it looks, its data not found) reached everyone who
// updates. The Release workflow runs this on each platform's build, and the
// release is published only if each started.
//
//   node scripts/smoke.mjs                         this platform's app, as `tauri build` leaves it
//   node scripts/smoke.mjs <the app's executable>  another
//
// It runs with data of its own (never the person's), out of sight, and is
// stopped once its hub has answered. It must carry libgit2 (0248:
// native/<platform>/es-git.node in its host folder), its only git since it brings
// no git program (0288); it is started asking for it (KURAA_GIT=libgit2) and must
// say it loaded it: on a Mac, the hardened runtime loads only a library signed as the app is. On Linux it needs a display (xvfb-run) and
// a session bus (dbus-run-session).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { argv, env, exit, platform, stderr, stdout } from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';
import { hereTarget, releaseDir } from './target.mjs';

const RELEASE = releaseDir();
const WAIT_MS = 120_000;

/** The app as `tauri build` leaves it: a Mac's bundle; elsewhere the program, with its resources beside it. */
function built() {
  if (platform === 'darwin') return join(RELEASE, 'bundle', 'macos', 'Kuraa.app', 'Contents', 'MacOS', 'Kuraa');
  return join(RELEASE, platform === 'win32' ? 'Kuraa.exe' : 'Kuraa');
}

const exe = resolve(argv[2] ?? built());
if (!existsSync(exe)) {
  stderr.write(`smoke: no app at ${exe}\n`);
  exit(1);
}
// Its host folder (tauri.conf.json's resources): in a Mac's bundle, Resources; elsewhere beside the program.
const hostDir = platform === 'darwin' ? join(dirname(exe), '..', 'Resources', 'host') : join(dirname(exe), 'host');
// libgit2, its only git since it brings no git program (0288): there, or the app is not one to release.
// Of the processor the app is for, which on a Mac may be the other (target.mjs: an Intel app, under Rosetta).
const NATIVE = `${platform}-${hereTarget().split('-')[1]}`;
const libgit2 = existsSync(join(hostDir, 'native', NATIVE, 'es-git.node'));
if (!libgit2) {
  stderr.write(`smoke: the app carries no libgit2 (${hostDir}), and brings no git program: it has no git\n`);
  exit(1);
}
const base = mkdtempSync(join(tmpdir(), 'kuraa-smoke-'));
const data = join(base, 'data');
const child = spawn(exe, ['--workspaces', join(base, 'workspaces')], {
  env: { ...env, KURAA_GIT: 'libgit2', KURAA_USER_DATA: data, KURAA_PERSON: join(base, 'person.json'), KURAA_HIDDEN_WINDOWS: '1', ...(platform === 'linux' ? { WEBKIT_DISABLE_COMPOSITING_MODE: '1', WEBKIT_DISABLE_DMABUF_RENDERER: '1' } : {}) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let said = '';
child.stdout.on('data', (d) => (said += d));
child.stderr.on('data', (d) => (said += d));
let gone = null;
child.once('exit', (code, signal) => (gone = `it stopped (${signal ?? `exit code ${code}`})`));
child.once('error', (e) => (gone = `it could not be started (${e.message})`));

/** What the app has said: what it wrote, and its log (which it keeps with its data here). */
function heard() {
  try {
    return `${said}\n${readFileSync(join(data, 'logs', 'kuraa.log'), 'utf8')}`;
  } catch {
    return said;
  }
}

function stop() {
  if (gone) return;
  try {
    // With the processes it started (its Node, and what that runs).
    if (platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
    else child.kill('SIGKILL');
  } catch {
    // Gone already.
  }
}

async function hubAnswers() {
  const until = Date.now() + WAIT_MS;
  for (;;) {
    const url = /\[desktop\] hub (http:\/\/127\.0\.0\.1:\d+) /.exec(heard())?.[1];
    if (url) {
      // Any answer will do: it listens, and speaks HTTP.
      const res = await globalThis.fetch(url);
      await res.arrayBuffer();
      return `${url} answered (${res.status})`;
    }
    if (gone) throw new Error(`${gone} before its hub came up`);
    if (Date.now() > until) throw new Error(`its hub did not come up in ${WAIT_MS / 1000} seconds`);
    await wait(250);
  }
}

/** That its host loaded libgit2 (host.ts says which git it has, before its hub starts). */
function libgit2Loaded() {
  const git = /\[desktop\] git: (.*)/.exec(heard())?.[1]?.trim();
  if (!git?.startsWith('libgit2,')) throw new Error(`it carries libgit2, but its host says its git is: ${git ?? '(nothing said)'}`);
  return `its git: ${git}`;
}

let failed = null;
try {
  stdout.write(`smoke: ${exe} started; its hub at ${await hubAnswers()}; ${libgit2Loaded()}\n`);
} catch (e) {
  failed = e;
}
stop();
// Its Node, started by the shell, may outlive a killed shell on a Mac or Linux: it stops itself once the shell's
// pipe closes. Read what it said before its data goes.
const all = failed ? heard() : '';
await wait(1000);
try {
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
} catch {
  // Its data may still be held as it goes (Windows): left to the system's clearing of temporary files.
}
if (failed) {
  stderr.write(`smoke: ${exe}: ${failed.message}. What it said:\n${all.slice(-8000)}\n`);
  exit(1);
}
exit(0);
