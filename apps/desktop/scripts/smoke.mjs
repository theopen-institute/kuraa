// Starts the packaged app once, and waits for its hub to come up and answer
// (0135): a release was published without what was built ever being started, so
// one that could not start (a native part missing for its platform, the archive
// not as the app expects it, its git or its data not found) reached everyone
// who updates. The Release workflow runs this on each platform's build (the one
// for the computer building: Apple silicon, x64 on Windows and Linux), and the
// release is published only if each started.
//
//   node scripts/smoke.mjs                         this platform's app, as electron-builder leaves it in dist/
//   node scripts/smoke.mjs <the app's executable>  another
//
// It runs with data of its own (never the person's), out of sight, and is
// stopped once its hub has answered. On Linux it needs a display (xvfb-run), and
// runs without Chromium's sandbox, which an unpacked app has not been set up for.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { arch, argv, env, exit, platform, stderr, stdout } from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';

const DIST = resolve(import.meta.dirname, '../dist');
const WAIT_MS = 120_000;

/** The app as electron-builder leaves it unpacked, for this computer. */
function built() {
  if (platform === 'darwin') return join(DIST, arch === 'arm64' ? 'mac-arm64' : 'mac', 'Kuraa.app', 'Contents', 'MacOS', 'Kuraa');
  if (platform === 'win32') return join(DIST, arch === 'arm64' ? 'win-arm64-unpacked' : 'win-unpacked', 'Kuraa.exe');
  return join(DIST, arch === 'arm64' ? 'linux-arm64-unpacked' : 'linux-unpacked', 'kuraa');
}

const exe = resolve(argv[2] ?? built());
if (!existsSync(exe)) {
  stderr.write(`smoke: no app at ${exe}\n`);
  exit(1);
}
const base = mkdtempSync(join(tmpdir(), 'kuraa-smoke-'));
const data = join(base, 'data');
// Some terminals set ELECTRON_RUN_AS_NODE, which would start the app as plain Node.
const { ELECTRON_RUN_AS_NODE: _unused, ...clean } = env;
const child = spawn(exe, ['--workspaces', join(base, 'workspaces'), ...(platform === 'linux' ? ['--no-sandbox'] : [])], {
  env: { ...clean, KURAA_USER_DATA: data, KURAA_PERSON: join(base, 'person.json'), KURAA_HIDDEN_WINDOWS: '1' },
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
    // On Windows, with the processes it started.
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

let failed = null;
try {
  stdout.write(`smoke: ${exe} started; its hub at ${await hubAnswers()}\n`);
} catch (e) {
  failed = e;
}
stop();
// Read before its data goes.
const all = failed ? heard() : '';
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
