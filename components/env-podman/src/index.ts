// The Podman environment component: each process runs in a locked-down container.
//
//   - the workspace is mounted read-only at /work (read-write only if the policy
//     allows), with .git hidden, and each folder holding a file hidden from the
//     document's readers shown as a read-only folder of its own, without it
//     (standins.ts, 0137); a scratch folder read-write at /scratch; the
//     engine's files read-only at /kuraa; nothing else of the host is visible
//   - no network unless the policy allows it
//   - read-only root file system, a private /tmp, all capabilities dropped,
//     no privilege escalation, limits on memory, CPUs and processes
//   - the host user's id inside (keep-id), not root, so it can write scratch
//
// Images come from the engine's recipe (a Containerfile), built once and
// reused; the tag is a hash of the recipe. On macOS and Windows, Podman runs
// containers in its own Linux virtual machine, so there is that boundary too.
// On Windows, folders are passed to it as they are (C:\Users\…): Podman (4.1 and
// later) turns them into the machine's paths for them (/mnt/c/Users/…).
//
// Limits on writing (the policy's `disk`): the root file system is read-only;
// /tmp is a tmpfs, so memory, of at most 1g (and no more than `disk`); scratch
// is a folder of this computer's, shared in, which Podman cannot limit the same
// way on a Mac and on Linux. So it is measured, every second, from this side,
// and a process that has written more than `disk` there (or made more than
// 100,000 files) is ended, saying why. It can overshoot by what it writes in a
// second, never by more.
//
// Containers are labelled with the process that started them (its id, and this
// computer's name). A host that crashed leaves its containers running; the
// first time this environment is used in a process, it removes those whose
// process is gone, on this computer, never another live host's.
//
// A build has the network (it installs what its recipe says), so it is held
// to the memory and CPUs of the process it is for, has a time limit, and is
// ended when nobody waits for it any more, or with the host's process (0136).
//
// Operator options: { "podman": "/path/to/podman", "buildTimeoutMs": 3600000 }.
//
// A device's feature (0427 §6): its host half contributes the environment to the core's `kuraa.run.environments`, and
// the core, their broker, calls it with the contexts it makes.
//
// Sealed (0426): its host half imports only run-kit (and run-kit/node) and feature-kit's /host, which the host shares,
// and Node's own modules;
// dev/tools/component-test/test/sealed.test.ts builds it as a component from elsewhere is built, and checks it so.
import { spawn, execFile, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { statSync, type Dirent } from 'node:fs';
import { lstat, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { ENVIRONMENTS, parseSize, type Environment, type ImageRecipe, type Mount, type Policy, type SandboxProcess, type StartRequest } from '@kuraa-writer/run-kit';
import { findExecutable, mappedView } from '@kuraa-writer/run-kit/node';
import { showHidden, type Shown, type ShownMounts } from './standins.js';

const run = promisify(execFile);
const OWN_GROUP = process.platform !== 'win32';
export const INSIDE = { workspace: '/work', scratch: '/scratch', files: '/kuraa' };
/**
 * Who started a container: this process (its id, and when it started, in
 * seconds, as ids are reused), on this computer. The same for every host in
 * the process (a hub runs many), and for its worker threads.
 */
export const OWNER = { pid: String(process.pid), started: String(Math.round(Date.now() / 1000 - process.uptime())), machine: hostname() };
/** The most files a process may make in scratch. */
const MAX_FILES = 100_000;
/** How often scratch is measured. */
const MEASURE_MS = 1000;
const GiB = 1024 ** 3;

/**
 * `podman build`s and `podman run`s of this process going on now. While any is, Podman is evidently there, and `podman
 * info` is not asked: it can wait for a lock the build holds (committing a layer of a large image) past its limit, and a
 * check failing so said Podman was not working right after it rendered (0.28.1's candidate: the next render refused).
 */
let using = 0;
/** What the last check that found Podman working said. */
let working: { available: true; message: string; arch?: string } | null = null;

interface Options {
  podman?: string;
  /** The longest building an image may take, in ms (default: an hour). */
  buildTimeoutMs?: number;
}

/** Whether Podman is installed and answering (for tests and tools that must skip without it). Blocks up to 15 s. */
export function podmanWorks(options?: unknown): boolean {
  const podman = findPodman(options);
  if (!podman) return false;
  try {
    execFileSync(podman, ['info'], { stdio: 'ignore', timeout: 15_000 });
    return true;
  } catch {
    return false;
  }
}

export function findPodman(options?: unknown): string | null {
  const explicit = (options as Options | undefined)?.podman ?? process.env.KURAA_PODMAN;
  // Where the installers put it, for an app whose PATH is from before Podman was installed.
  const installed = process.platform === 'win32' ? [join(process.env.ProgramFiles ?? 'C:\\Program Files', 'RedHat', 'Podman')] : ['/opt/podman/bin', '/opt/homebrew/bin', '/usr/local/bin'];
  return findExecutable(explicit ?? 'podman', installed);
}

/** Podman's name for the machine's architecture (Go's: amd64, arm64) as `uname -m` gives it, which tools use. */
export function archOf(podmanArch: string): { arch?: string } {
  const a = podmanArch.trim();
  const arch = ({ amd64: 'x86_64', arm64: 'aarch64', '386': 'i686', arm: 'armv7l' } as Record<string, string>)[a] ?? a;
  return /^[a-z0-9_]+$/.test(arch) ? { arch } : {};
}

/** The image tag for a recipe: the same recipe always gives the same tag. */
export function imageTag(recipe: ImageRecipe): string {
  const hash = createHash('sha256').update(recipe.containerfile).update(JSON.stringify(recipe.context ?? {})).digest('hex');
  return `localhost/kuraa-env:${hash.slice(0, 16)}`;
}

/**
 * A path to hide, as it can go in a --mount option: Podman splits those at
 * commas and reads quotes, so a path with either (or a control character) could
 * end the option early and mount something else, or nothing. Such a path is
 * refused, and the run with it: what it would hide is never shown instead.
 */
function mountablePath(rel: string): string {
  if (/[,"\x00-\x1f\x7f]/.test(rel)) {
    throw new Error(`Code cannot run here while "${rel}" is in the workspace: its name has a comma, a quote or a control character, so it could not be kept out of the container. Rename it to run code.`);
  }
  return rel;
}

/** A folder of this computer's, as it can go in a --mount option (see mountablePath), or the run is refused. */
function mountableSource(path: string): string {
  if (/[,"\x00-\x1f\x7f]/.test(path)) {
    throw new Error(`Code cannot run here while the workspace is in "${path}": a comma, a quote or a control character in that name keeps a folder holding a hidden file from being shown apart. Move or rename it to run code.`);
  }
  return path;
}

/**
 * The workspace's mounts: the workspace (or, where its top holds a hidden file, its stand-in), the stand-ins of folders
 * holding hidden files and the folders in them (standins.ts), and an empty file or folder over each other hidden path.
 * Deepest last, so each goes over what holds it.
 */
function workspaceMounts(workspace: string, policy: Policy, shown?: ShownMounts): string[] {
  const access = policy.workspace === 'read-write' ? 'rw' : 'ro';
  const at = (rel: string) => (rel ? `${INSIDE.workspace}/${mountablePath(rel)}` : INSIDE.workspace);
  const bind = (source: string, rel: string, readonly: boolean) => `--mount=type=bind,source=${mountableSource(source)},destination=${at(rel)}${readonly ? ',readonly' : ''}`;
  const top = shown?.standIns.find((s) => s.rel === '');
  const mounts: { rel: string; arg: string }[] = [];
  for (const s of shown?.standIns ?? []) if (s.rel) mounts.push({ rel: s.rel, arg: bind(s.host, s.rel, true) });
  for (const rel of shown?.folders ?? []) mounts.push({ rel, arg: bind(join(workspace, rel), rel, access === 'ro') });
  // Hidden paths: an empty, inaccessible tmpfs over each. notmpcopyup matters:
  // by default Podman copies what is already at the path into the tmpfs, which
  // would put a copy of .git inside instead of hiding it.
  // A file: an empty one in its place, as /dev/null is (the `.git` pointer; any file where no stand-in is made).
  for (const p of shown ? shown.covered : policy.hide) {
    const rel = mountablePath(p.replace(/^\/+|\/+$/g, ''));
    mounts.push({
      rel,
      arg: isFile(join(workspace, rel))
        ? `--mount=type=bind,source=/dev/null,destination=${INSIDE.workspace}/${rel},readonly`
        : `--mount=type=tmpfs,destination=${INSIDE.workspace}/${rel},tmpfs-size=4k,tmpfs-mode=0,notmpcopyup`,
    });
  }
  const depth = (rel: string) => rel.split('/').length;
  return [
    top ? bind(top.host, '', true) : `--volume=${workspace}:${INSIDE.workspace}:${access}`,
    ...mounts.sort((a, b) => depth(a.rel) - depth(b.rel)).map((m) => m.arg),
  ];
}

/** `podman run` arguments for a session, from the policy. */
export function runArgs(opts: {
  name: string; tag: string; policy: Policy;
  workspace: string; scratch: string; files: string; mounts?: Mount[];
  argv: string[]; cwd: string; env?: Record<string, string>;
  /** Folders holding hidden files, shown apart (standins.ts); without it, each hidden path is covered by its name. */
  shown?: ShownMounts;
}): string[] {
  const { policy } = opts;
  return [
    // --sig-proxy=false: signals to the podman process stay there. Passed on, one
    // SIGINT reached the container twice; interrupts go through podman kill instead.
    'run', '--rm', '--interactive', '--sig-proxy=false', '--name', opts.name, '--label', 'kuraa=session',
    `--label=kuraa.owner=${OWNER.pid}`, `--label=kuraa.started=${OWNER.started}`, `--label=kuraa.machine=${OWNER.machine}`,
    ...(policy.network ? [] : ['--network=none']),
    '--read-only', `--tmpfs=/tmp:rw,size=${Math.min(parseSize(policy.disk) ?? GiB, GiB)},mode=1777`,
    '--cap-drop=all', '--security-opt=no-new-privileges',
    `--pids-limit=${policy.pids}`, `--memory=${policy.memory}`, `--cpus=${policy.cpus}`,
    '--userns=keep-id',
    '--env=HOME=/tmp',
    ...Object.entries(opts.env ?? {}).map(([k, v]) => `--env=${k}=${v}`),
    ...(policy.workspace === 'none' ? [] : workspaceMounts(opts.workspace, policy, opts.shown)),
    `--volume=${opts.scratch}:${INSIDE.scratch}:rw`,
    `--volume=${opts.files}:${INSIDE.files}:ro`,
    ...(opts.mounts ?? []).map((m) => `--volume=${m.host}:${m.inside}:${m.access === 'read-write' ? 'rw' : 'ro'}`),
    `--workdir=${opts.cwd}`,
    // Our program, not the image's ENTRYPOINT with our command as its arguments:
    // an image a workspace names must not decide what runs.
    `--entrypoint=${JSON.stringify(opts.argv.slice(0, 1))}`,
    opts.tag,
    ...opts.argv.slice(1),
  ];
}

/** Bytes and entries under `dir`, not following links, stopping once either passes its limit. */
export async function usage(dir: string, maxBytes: number, maxEntries = MAX_FILES): Promise<{ bytes: number; entries: number }> {
  let bytes = 0;
  let entries = 0;
  const stack = [dir];
  while (stack.length && bytes <= maxBytes && entries <= maxEntries) {
    const d = stack.pop()!;
    let found: Dirent[];
    try {
      found = await readdir(d, { withFileTypes: true });
    } catch {
      continue; // removed meanwhile
    }
    for (const e of found) {
      entries++;
      const path = join(d, e.name);
      if (e.isDirectory()) stack.push(path);
      else bytes += await lstat(path).then((st) => st.size, () => 0);
    }
  }
  return { bytes, entries };
}

/**
 * Remove kuraa containers that a process on this computer started and that
 * process is gone (a host that crashed). Those of live processes, of other
 * computers sharing this Podman, and without an owner (older hosts) are left.
 */
export async function removeOrphans(podman: string, log: (m: string) => void = () => undefined): Promise<string[]> {
  const { stdout } = await run(podman, ['ps', '--all', '--filter', 'label=kuraa=session', '--format', 'json'], { timeout: 30_000 });
  const listed = (JSON.parse(stdout || '[]') ?? []) as { Id?: string; Labels?: Record<string, string> | null }[];
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (e) {
      return (e as NodeJS.ErrnoException).code === 'EPERM'; // someone else's: alive
    }
  };
  const orphans = listed.filter((c) => {
    const labels = c.Labels ?? {};
    const pid = Number(labels['kuraa.owner']);
    if (!c.Id || labels['kuraa.machine'] !== OWNER.machine || !Number.isInteger(pid) || pid <= 0) return false;
    // This process's id, from another process that had it before (a second or two of leeway: clocks).
    if (String(pid) === OWNER.pid) return Math.abs(Number(labels['kuraa.started']) - Number(OWNER.started)) > 2;
    return !alive(pid);
  }).map((c) => c.Id!);
  if (orphans.length) {
    log(`removing ${orphans.length} container(s) left by hosts that are gone`);
    await run(podman, ['rm', '--force', ...orphans], { timeout: 60_000 });
  }
  return orphans;
}

/** Orphans are looked for once per process, the first time a process starts. */
let cleaned: Promise<unknown> | null = null;

/** A build under way: who waits for it, and how to end it. */
interface Build {
  done: Promise<string>;
  waiting: StartRequest[];
  building: boolean;
  /** End the build, if it has begun, saying why. */
  stop: ((why: string) => void) | null;
}

/** Builds under way, by tag: sessions that start together wait for one build, not one each. */
const builds = new Map<string, Build>();
const BUILDING = 'Building the environment. The first time takes a few minutes.';
/**
 * The longest a build may take, unless the operator's options say (`buildTimeoutMs`).
 * A first build pulls the base image and installs packages, minutes on a good
 * connection; one that restores a large renv.lock from source can take much longer.
 */
const BUILD_MS = 60 * 60_000;
/** How long a build has to end once asked to, before it is killed. */
const BUILD_STOP_MS = 5000;
/** A container asked to end is asked again after this, and its `podman run` SIGKILLed after this if still there. */
const KILL_AGAIN_MS = 2000;
const KILL_GRACE_MS = 10_000;

/** `podman build` processes running now: ended with the host's process, if it ends before they do. */
const building = new Set<() => void>();
let endsWithProcess = false;

/**
 * Limits for a build, from the policy of the process it is for: a build runs
 * what its recipe says (installing packages, which compiles them) with the
 * network, so it gets no more memory or CPU than the process itself will (0136).
 * `podman build` has no --cpus: the same as a quota of a period.
 */
export function buildLimits(policy: Policy): string[] {
  return [`--memory=${policy.memory}`, '--cpu-period=100000', `--cpu-quota=${Math.max(1000, Math.round(policy.cpus * 100_000))}`];
}

function ensureImage(podman: string, recipe: ImageRecipe, req: StartRequest, timeoutMs: number): Promise<string> {
  const tag = imageTag(recipe);
  let entry = builds.get(tag);
  if (entry) {
    entry.waiting.push(req);
    if (entry.building) req.status(BUILDING);
  } else {
    const made: Build = { waiting: [req], building: false, done: Promise.resolve(tag), stop: null };
    made.done = ensureImageNow(podman, tag, recipe, made, timeoutMs).finally(() => builds.delete(tag));
    builds.set(tag, made);
    entry = made;
  }
  // No longer wanted by anyone who waits for it (their sessions stopped, their hosts closing): the build is ended.
  const waited = entry;
  const unwanted = () => {
    if (waited.waiting.every((r) => r.signal?.aborted)) waited.stop?.('Building the environment was stopped: what it was for is no longer wanted.');
  };
  req.signal?.addEventListener('abort', unwanted, { once: true });
  void waited.done.catch(() => undefined).then(() => req.signal?.removeEventListener('abort', unwanted));
  return waited.done;
}

async function ensureImageNow(podman: string, tag: string, recipe: ImageRecipe, entry: Build, timeoutMs: number): Promise<string> {
  const exists = await run(podman, ['image', 'exists', tag]).then(() => true, () => false);
  if (exists) return tag;
  entry.building = true;
  for (const r of entry.waiting) r.status(BUILDING);
  const req = entry.waiting[0]!;
  req.log(`building ${tag}`);
  const dir = await mkdtemp(join(tmpdir(), 'kuraa-build-'));
  try {
    await writeFile(join(dir, 'Containerfile'), recipe.containerfile);
    for (const [name, content] of Object.entries(recipe.context ?? {})) await writeFile(join(dir, name), content);
    let tail = '';
    await new Promise<void>((resolve, reject) => {
      // In a group of its own (as a session's process is), so that ending it ends what it started.
      const build = spawn(podman, ['build', '--tag', tag, '--file', join(dir, 'Containerfile'), ...buildLimits(req.policy), dir], { detached: OWN_GROUP, stdio: ['ignore', 'pipe', 'pipe'] });
      using++;
      const signal = (s: NodeJS.Signals) => {
        try {
          if (OWN_GROUP && build.pid) process.kill(-build.pid, s);
          else build.kill(s);
        } catch { /* gone already */ }
      };
      let stopped: string | null = null;
      let killing: ReturnType<typeof setTimeout> | undefined;
      const stop = (why: string) => {
        if (stopped !== null) return;
        stopped = why;
        req.log(`build: ${why}`);
        signal('SIGTERM');
        killing = setTimeout(() => signal('SIGKILL'), BUILD_STOP_MS);
      };
      const atExit = () => signal('SIGKILL');
      building.add(atExit);
      if (!endsWithProcess) {
        endsWithProcess = true;
        process.once('exit', () => {
          for (const end of building) end();
        });
      }
      const minutes = Math.max(1, Math.round(timeoutMs / 60_000));
      const timer = setTimeout(() => stop(`Building the environment took longer than ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, the most this host allows, and was stopped.`), timeoutMs);
      entry.stop = stop;
      // Wanted by nobody already (stopped while the image was looked for).
      if (entry.waiting.every((r) => r.signal?.aborted)) stop('Building the environment was stopped: what it was for is no longer wanted.');
      const keep = (d: Buffer) => {
        const text = d.toString();
        tail = (tail + text).slice(-4000);
        for (const line of text.split('\n')) if (line.trim()) req.log(`build: ${line.trim()}`);
      };
      let over = false;
      const ended = (settle: () => void) => {
        if (!over) using--;
        over = true;
        clearTimeout(timer);
        clearTimeout(killing);
        building.delete(atExit);
        entry.stop = null;
        settle();
      };
      build.stdout.on('data', keep);
      build.stderr.on('data', keep);
      build.once('error', (e) => ended(() => reject(e)));
      build.once('exit', (code) => ended(() => {
        if (stopped !== null) reject(new Error(stopped));
        else if (code === 0) resolve();
        else reject(new Error(`Building the environment failed:\n${tail.trim().split('\n').slice(-12).join('\n')}`));
      }));
    });
    return tag;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const podmanEnvironment: Environment = {
  id: 'podman',
  label: 'in a Podman container',
  description: 'No network, the workspace read-only, and nothing else of this computer visible.',
  sandboxed: true,
  // Its machine on a Mac (libkrun's virtiofs) keeps a name it looked up 5 s, with a little for the clocks between;
  // on Windows (WSL) taken to be alike, not measured. On Linux containers see the disk itself.
  namesKeptMs: process.platform === 'darwin' || process.platform === 'win32' ? 5_500 : 0,

  async check(options) {
    const podman = findPodman(options);
    if (!podman) {
      const how = process.platform === 'win32' ? 'Install it from podman.io (it uses WSL)' : 'Install it (on a Mac: brew install podman)';
      return { available: false, message: `Podman is not installed. ${how}, then run podman machine init and podman machine start.` };
    }
    if (using > 0 && working) return working;
    try {
      const { stdout } = await run(podman, ['info', '--format', '{{.Host.Arch}}'], { timeout: 15_000 });
      working = { available: true, message: 'Code runs in a container with no network and only this workspace visible, read-only.', ...archOf(stdout) };
      return working;
    } catch (e) {
      const why = String((e as { stderr?: string }).stderr || (e as Error).message).trim().split('\n')[0];
      const hint = process.platform === 'darwin' || process.platform === 'win32' ? ' Start it with: podman machine start' : '';
      return { available: false, message: `Podman is installed but not working: ${why}.${hint}` };
    }
  },

  async start(req, options) {
    const podman = findPodman(options);
    if (!podman) throw new Error('Podman is not installed.');
    if (!req.image) throw new Error('This engine has no container recipe, so it cannot run in Podman.');
    const limitMs = (options as Options | undefined)?.buildTimeoutMs;
    const tag = await ensureImage(podman, req.image, req, typeof limitMs === 'number' && limitMs > 0 ? limitMs : BUILD_MS);
    // No longer wanted, though the image is there (others waited for it too): nothing is started.
    if (req.signal?.aborted) throw new Error('Stopped before it started.');
    const view = mappedView(req, INSIDE, req.mounts);
    const { argv, cwd, env } = req.command(view);
    // Container names allow letters, digits and _.- only; the engine's name is not checked elsewhere.
    const name = `kuraa-${req.name.replace(/[^A-Za-z0-9_.-]/g, '-')}-${randomBytes(4).toString('hex')}`;
    cleaned ??= removeOrphans(podman, req.log).catch((e: Error) => req.log(`podman: could not look for containers left behind: ${e.message}`));
    const limit = parseSize(req.policy.disk);
    if (limit === null) throw new Error(`Not a size: "${req.policy.disk}".`);
    // Folders holding hidden files, shown apart (0137): beside scratch, which Podman's machine is given too.
    const shown: Shown | null = req.policy.workspace === 'none' || !req.policy.hide.length
      ? null
      : await showHidden(req.workspace, req.policy.hide, join(dirname(req.scratch), 'shown'));
    let args: string[];
    try {
      args = runArgs({ name, tag, policy: req.policy, workspace: req.workspace, scratch: req.scratch, files: req.files, mounts: req.mounts, argv, cwd, env, ...(shown ? { shown } : {}) });
    } catch (e) {
      await shown?.remove();
      throw e;
    }
    const child = spawn(podman, args, {
      detached: OWN_GROUP, stdio: ['pipe', 'pipe', 'pipe'],
    });
    // Writing to a process that has gone fails; the engine finds out from `exited`, and the host must not crash.
    child.stdin!.on('error', (e) => req.log(`podman: input: ${e.message}`));
    using++;
    const ended = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
      // 'close' comes once stdout and stderr have been read to the end, so the
      // engine has the process's last words (an installer's result, say). If
      // something else holds the pipes open, 'exit' plus a moment will do.
      let late: ReturnType<typeof setTimeout> | undefined;
      child.once('exit', (code, signal) => (late = setTimeout(() => resolve({ code, signal }), 2000)));
      child.once('close', (code, signal) => {
        clearTimeout(late);
        resolve({ code, signal });
      });
      child.once('error', (e) => {
        req.log(`podman: ${e.message}`);
        resolve({ code: null, signal: null });
      });
    });
    // Ended by Podman, which ends the container and so its `podman run`; that process SIGKILLed only if it lingers. Podman
    // keeps its locks in shared memory, not given back when a process dies: a `podman run` killed while it held one
    // (making or removing its container, slow on a fresh image) left every later podman command waiting (0.28.1's
    // candidate: a render stopped for the next, right after the image was built, and Podman stuck from then on).
    let killing = false;
    const kill = () => {
      if (killing || child.exitCode !== null || child.signalCode !== null) return;
      killing = true;
      const ask = () => void run(podman, ['kill', name], { timeout: 30_000 }).catch(() => undefined);
      ask();
      // Asked again: a container not made yet when first asked is not ended by it.
      const again = setTimeout(ask, KILL_AGAIN_MS);
      const last = setTimeout(() => child.kill('SIGKILL'), KILL_GRACE_MS);
      again.unref();
      last.unref();
      child.once('exit', () => {
        clearTimeout(again);
        clearTimeout(last);
      });
    };
    // What it writes to scratch, measured from here (see the top of this file).
    let reason: string | undefined;
    let measuring = false;
    const watch = setInterval(() => {
      if (measuring) return;
      measuring = true;
      void usage(req.scratch, limit).then(({ bytes, entries }) => {
        measuring = false;
        if (reason || (bytes <= limit && entries <= MAX_FILES)) return;
        reason = bytes > limit
          ? `It wrote more than ${req.policy.disk} of files, the most this host allows.`
          : `It made more than ${MAX_FILES} files, the most this host allows.`;
        req.log(`podman: ${name}: ${reason}`);
        kill();
      });
    }, MEASURE_MS);
    watch.unref();
    const exited = ended.then(async (r) => {
      using--;
      clearInterval(watch);
      await shown?.remove();
      return reason ? { ...r, reason } : r;
    });
    const proc: SandboxProcess = {
      stdin: child.stdin!, stdout: child.stdout!, stderr: child.stderr!, view, exited,
      // Exactly one SIGINT, to the process in the container.
      interrupt: () => void run(podman, ['kill', '--signal=SIGINT', name]).catch((e: Error) => req.log(`podman kill: ${e.message}`)),
      kill,
      ...(shown?.standIns.length ? { refresh: () => shown.refresh() } : {}),
    };
    return proc;
  },
};

export default defineHost({
  id: 'env-podman',
  contributes: [contribute(ENVIRONMENTS, podmanEnvironment)],
  acknowledges: [{ name: 'Podman', licence: 'Apache-2.0', url: 'https://podman.io', about: 'Running code in a container, apart from the rest of the computer.', group: 'programs' }],
});

/** Whether a path is a file (not a folder, and there): hidden by a file put over it, not a folder. */
function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}
