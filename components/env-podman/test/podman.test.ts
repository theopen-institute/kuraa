// The Podman environment without Podman: the policy as flags, image tags, what it
// says when Podman is missing or stopped, and the build-then-run sequence against
// a stand-in `podman` that records its arguments. A real run is in host tests,
// skipped where Podman is not installed.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_POLICY, type StartRequest } from '@kuraa-writer/run-kit';
import { imageTag, OWNER, podmanEnvironment, removeOrphans, runArgs, usage } from '../src/index.js';

const base = { name: 'kuraa-r-1', tag: 'localhost/kuraa-env:abc', workspace: '/Users/p/notes', scratch: '/Users/p/notes/.git/kuraa/run/scratch/x', files: '/Users/p/notes/.git/kuraa/run/engines/r', argv: ['Rscript', '/kuraa/driver.R'], cwd: '/work' };

describe('podman run arguments', () => {
  it('lock the container down by default', () => {
    const args = runArgs({ ...base, policy: DEFAULT_POLICY });
    expect(args).toEqual(expect.arrayContaining([
      '--network=none', '--read-only', '--cap-drop=all', '--security-opt=no-new-privileges', '--userns=keep-id',
      '--pids-limit=512', '--memory=4g', '--cpus=2',
      '--volume=/Users/p/notes:/work:ro',
      '--volume=/Users/p/notes/.git/kuraa/run/scratch/x:/scratch:rw',
      '--volume=/Users/p/notes/.git/kuraa/run/engines/r:/kuraa:ro',
      '--mount=type=tmpfs,destination=/work/.git,tmpfs-size=4k,tmpfs-mode=0,notmpcopyup',
      `--tmpfs=/tmp:rw,size=${1024 ** 3},mode=1777`,
      `--label=kuraa.owner=${process.pid}`,
    ]));
    // Nothing else of the host is mounted, and the command comes last, after the
    // image, its program as the entrypoint: the image's own cannot wrap it.
    expect(args.filter((a) => a.startsWith('--volume='))).toHaveLength(3);
    expect(args.slice(-3)).toEqual(['--entrypoint=["Rscript"]', 'localhost/kuraa-env:abc', '/kuraa/driver.R']);
    expect(runArgs({ ...base, policy: { ...DEFAULT_POLICY, disk: '100m' } })).toContain(`--tmpfs=/tmp:rw,size=${100 * 1024 ** 2},mode=1777`);
  });

  it('hide a file by putting an empty one over it, and a folder by an empty, closed one (0066)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-podman-hide-'));
    mkdirSync(join(dir, 'private'));
    writeFileSync(join(dir, 'plan.md'), 'secret');
    const args = runArgs({ ...base, workspace: dir, policy: { ...DEFAULT_POLICY, hide: ['.git', 'plan.md', 'private'] } });
    expect(args).toContain('--mount=type=bind,source=/dev/null,destination=/work/plan.md,readonly');
    expect(args).toContain('--mount=type=tmpfs,destination=/work/private,tmpfs-size=4k,tmpfs-mode=0,notmpcopyup');
    rmSync(dir, { recursive: true, force: true });
  });

  it('refuse to run rather than hide a path whose name would break the mount option', () => {
    // A comma ends Podman's option: `destination=/work/a,source=/` would be read as more options.
    for (const name of ['a,source=/', 'say "hi"', 'line\nbreak']) {
      expect(() => runArgs({ ...base, policy: { ...DEFAULT_POLICY, hide: ['.git', name] } })).toThrow('could not be kept out of the container');
    }
    // Other names, with = and : too, are passed as they are.
    expect(runArgs({ ...base, policy: { ...DEFAULT_POLICY, hide: ['a=b:c d'] } })).toContain('--mount=type=tmpfs,destination=/work/a=b:c d,tmpfs-size=4k,tmpfs-mode=0,notmpcopyup');
  });

  it('open up only what the policy allows', () => {
    const args = runArgs({ ...base, policy: { ...DEFAULT_POLICY, workspace: 'read-write', network: true, memory: '8g' } });
    expect(args).toContain('--volume=/Users/p/notes:/work:rw');
    expect(args).not.toContain('--network=none');
    expect(args).toContain('--memory=8g');
    expect(args).toContain('--mount=type=tmpfs,destination=/work/.git,tmpfs-size=4k,tmpfs-mode=0,notmpcopyup');
  });
});

describe('images', () => {
  it('are tagged by their recipe', () => {
    const a = imageTag({ containerfile: 'FROM x\n' });
    expect(a).toMatch(/^localhost\/kuraa-env:[0-9a-f]{16}$/);
    expect(imageTag({ containerfile: 'FROM x\n' })).toBe(a);
    expect(imageTag({ containerfile: 'FROM y\n' })).not.toBe(a);
    expect(imageTag({ containerfile: 'FROM x\n', context: { 'renv.lock': '{}' } })).not.toBe(a);
  });
});

/** A build that never ends by itself, and says when it is asked to end. */
const SLOW_BUILD = `trap 'echo "build stopped" >> "$0.calls"; exit 143' TERM; sleep 30 & wait`;

/** A stand-in podman: records each call; `image exists` fails, `info` per `infoOk`, `run` echoes stdin (`kill` ending it, as Podman ends the container and so its run), `build` does as told. */
function fakePodman(infoOk: boolean, build = 'echo "STEP 1/2: FROM x"; exit 0'): { bin: string; dir: string; calls: () => string[] } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-fakepodman-'));
  const bin = join(dir, 'podman');
  const log = `${bin}.calls`;
  writeFileSync(bin, `#!/bin/sh
echo "$*" >> "${log}"
case "$1" in
  ps) cat "${dir}/ps.json" 2>/dev/null || echo '[]' ;;
  rm) exit 0 ;;
  kill) [ -f "${dir}/run.pid" ] && kill -9 "$(cat "${dir}/run.pid")" 2>/dev/null; exit 0 ;;
  info) ${infoOk ? 'echo arm64; exit 0' : 'echo "Cannot connect to Podman: is the machine running?" >&2; exit 125'} ;;
  image) exit 1 ;;
  build) ${build} ;;
  run) echo $$ > "${dir}/run.pid"; exec cat ;;
esac
`);
  chmodSync(bin, 0o755);
  return { bin, dir, calls: () => readFileSync(log, 'utf8').trim().split('\n').filter((c) => !c.startsWith('ps ')) };
}

describe('podman environment', () => {
  it('says how to install Podman when it is missing', async () => {
    expect(await podmanEnvironment.check({ podman: '/nonexistent/podman' })).toEqual({
      available: false,
      message: 'Podman is not installed. Install it (on a Mac: brew install podman), then run podman machine init and podman machine start.',
    });
  });

  it('says it is not working when podman info fails', async () => {
    const { bin } = fakePodman(false);
    const status = await podmanEnvironment.check({ podman: bin });
    expect(status.available).toBe(false);
    expect(status.message).toContain('Podman is installed but not working: Cannot connect to Podman: is the machine running?');
  });

  it('builds the image once from the recipe, then runs the command in it', async () => {
    const { bin, calls } = fakePodman(true);
    expect((await podmanEnvironment.check({ podman: bin })).available).toBe(true);
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-ws-'));
    const statuses: string[] = [];
    const req: StartRequest = {
      name: 'r', workspace: ws, scratch: join(ws, 'scratch'), files: join(ws, 'files'), policy: DEFAULT_POLICY,
      image: { containerfile: 'FROM docker.io/rocker/r-ver:4.5\n' },
      command: (view) => ({ argv: ['Rscript', `${view.files}/driver.R`], cwd: view.inside(join(ws, 'reports')) }),
      log: () => undefined,
      status: (m) => statuses.push(m),
    };
    const proc = await podmanEnvironment.start(req, { podman: bin });
    // The process is `podman run`, here a stand-in that echoes: the pipes work.
    proc.stdin.write('ping\n');
    const echoed = await new Promise<string>((resolve) => proc.stdout.once('data', (d: Buffer) => resolve(d.toString())));
    expect(echoed).toBe('ping\n');
    proc.stdin.end();
    await proc.exited;

    const [info, exists, build, run] = calls();
    expect(info).toBe('info --format {{.Host.Arch}}');
    expect(exists).toMatch(/^image exists localhost\/kuraa-env:[0-9a-f]{16}$/);
    expect(build).toMatch(/^build --tag localhost\/kuraa-env:[0-9a-f]{16} --file .*Containerfile /);
    // With no more memory or CPU than the process it is for (0136).
    expect(build).toContain(' --memory=4g --cpu-period=100000 --cpu-quota=200000 ');
    expect(run).toContain('--workdir=/work/reports');
    expect(run).toMatch(/--entrypoint=\["Rscript"\] localhost\/kuraa-env:[0-9a-f]{16} \/kuraa\/driver\.R$/);
    expect(statuses).toEqual(['Building the environment. The first time takes a few minutes.']);
    expect(proc.view.outside('/scratch/plots/a.png')).toBe(join(ws, 'scratch/plots/a.png'));
  });

  it('is not asked whether it works while a container of this process runs, and is once none does', async () => {
    const { bin } = fakePodman(true);
    // `podman info` that fails, as one waiting on a lock a build holds past its limit did (0.28.1's candidate).
    const { bin: stuck } = fakePodman(false);
    expect((await podmanEnvironment.check({ podman: bin })).available).toBe(true);
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-ws-'));
    const proc = await podmanEnvironment.start({
      name: 'r', workspace: ws, scratch: join(ws, 'scratch'), files: join(ws, 'files'), policy: DEFAULT_POLICY,
      image: { containerfile: 'FROM docker.io/rocker/r-ver:4.5\n' },
      command: () => ({ argv: ['Rscript', '/kuraa/driver.R'], cwd: '/work' }), log: () => undefined, status: () => undefined,
    }, { podman: bin });
    expect(await podmanEnvironment.check({ podman: stuck })).toEqual(expect.objectContaining({ available: true, arch: 'aarch64' }));
    expect(existsSync(`${stuck}.calls`)).toBe(false);
    proc.stdin.end();
    await proc.exited;
    expect((await podmanEnvironment.check({ podman: stuck })).available).toBe(false);
  });
});

describe('building an image (0136)', () => {
  const request = (containerfile: string, signal?: AbortSignal): StartRequest => {
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-ws-'));
    return {
      name: 'r', workspace: ws, scratch: join(ws, 'scratch'), files: join(ws, 'files'), policy: { ...DEFAULT_POLICY, memory: '1g', cpus: 0.5 },
      image: { containerfile },
      command: () => ({ argv: ['Rscript', '/kuraa/driver.R'], cwd: '/work' }),
      log: () => undefined, status: () => undefined, ...(signal ? { signal } : {}),
    };
  };
  const outcome = (p: Promise<unknown>) => p.then(() => 'started', (e: Error) => e.message);

  it('has a time limit, and the build is ended at it', async () => {
    const { bin, calls } = fakePodman(true, SLOW_BUILD);
    const started = Date.now();
    await expect(podmanEnvironment.start(request('FROM slow-one\n'), { podman: bin, buildTimeoutMs: 300 }))
      .rejects.toThrow('Building the environment took longer than 1 minute, the most this host allows, and was stopped.');
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(calls().find((c) => c.startsWith('build '))).toContain(' --memory=1g --cpu-period=100000 --cpu-quota=50000 ');
    expect(calls()).toContain('build stopped');
    expect(calls().some((c) => c.startsWith('run '))).toBe(false);
  });

  it('is ended once nobody who waited for it wants it, and not before', async () => {
    const { bin, calls } = fakePodman(true, SLOW_BUILD);
    const one = new AbortController();
    const two = new AbortController();
    const first = outcome(podmanEnvironment.start(request('FROM slow-two\n', one.signal), { podman: bin }));
    const second = outcome(podmanEnvironment.start(request('FROM slow-two\n', two.signal), { podman: bin }));
    await new Promise((r) => setTimeout(r, 500));
    expect(calls().filter((c) => c.startsWith('build '))).toHaveLength(1);
    // One session stopped: the other still waits for the image.
    one.abort();
    await new Promise((r) => setTimeout(r, 300));
    expect(calls()).not.toContain('build stopped');
    // The host closing: nobody does.
    two.abort();
    const stopped = 'Building the environment was stopped: what it was for is no longer wanted.';
    expect(await Promise.all([first, second])).toEqual([stopped, stopped]);
    expect(calls()).toContain('build stopped');
    expect(calls().some((c) => c.startsWith('run '))).toBe(false);
  });

  it('starts nothing for one who stopped wanting it while others waited the build out', async () => {
    const { bin, calls } = fakePodman(true, 'sleep 1; exit 0');
    const gone = new AbortController();
    const first = outcome(podmanEnvironment.start(request('FROM slow-three\n', gone.signal), { podman: bin }));
    const second = podmanEnvironment.start(request('FROM slow-three\n'), { podman: bin });
    await new Promise((r) => setTimeout(r, 300));
    gone.abort();
    expect(await first).toBe('Stopped before it started.');
    const proc = await second;
    proc.stdin.end();
    await proc.exited;
    expect(calls().filter((c) => c.startsWith('run '))).toHaveLength(1);
  });
});

describe('limits and leftovers', () => {
  const request = (ws: string, disk: string): StartRequest => ({
    name: 'r', workspace: ws, scratch: join(ws, 'scratch'), files: join(ws, 'files'), policy: { ...DEFAULT_POLICY, disk },
    image: { containerfile: 'FROM x\n' },
    command: () => ({ argv: ['Rscript', '/kuraa/driver.R'], cwd: '/work' }),
    log: () => undefined, status: () => undefined,
  });

  it('measures what is written, not following links, and stops counting past the limit', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-usage-'));
    mkdirSync(join(dir, 'a/b'), { recursive: true });
    writeFileSync(join(dir, 'a/b/x'), Buffer.alloc(3000));
    writeFileSync(join(dir, 'y'), Buffer.alloc(2000));
    expect(await usage(dir, 1e9)).toEqual({ bytes: 5000, entries: 4 });
    expect((await usage(dir, 1e9, 2)).entries).toBeLessThan(4);
  });

  it('ends a process that writes more than the policy allows, saying why', async () => {
    const { bin } = fakePodman(true);
    const ws = mkdtempSync(join(tmpdir(), 'kuraa-ws-'));
    mkdirSync(join(ws, 'scratch'));
    const proc = await podmanEnvironment.start(request(ws, '1m'), { podman: bin });
    writeFileSync(join(ws, 'scratch', 'big'), Buffer.alloc(2 * 1024 * 1024));
    const exit = await proc.exited;
    expect(exit.reason).toBe('It wrote more than 1m of files, the most this host allows.');
  });

  it('removes containers whose host process is gone, on this computer only', async () => {
    const { bin, dir, calls } = fakePodman(true);
    const gone = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))']).stdout.toString();
    const c = (id: string, labels: Record<string, string>) => ({ Id: id, Labels: { 'kuraa': 'session', ...labels } });
    writeFileSync(join(dir, 'ps.json'), JSON.stringify([
      c('mine', { 'kuraa.owner': OWNER.pid, 'kuraa.started': OWNER.started, 'kuraa.machine': OWNER.machine }),
      c('crashed', { 'kuraa.owner': gone, 'kuraa.machine': OWNER.machine }),
      c('earlier-me', { 'kuraa.owner': OWNER.pid, 'kuraa.started': String(Number(OWNER.started) - 3600), 'kuraa.machine': OWNER.machine }),
      c('live-other-host', { 'kuraa.owner': String(process.ppid), 'kuraa.machine': OWNER.machine }),
      c('other-computer', { 'kuraa.owner': gone, 'kuraa.machine': `${OWNER.machine}-elsewhere` }),
      c('older-host', {}),
    ]));
    expect(await removeOrphans(bin)).toEqual(['crashed', 'earlier-me']);
    expect(calls()).toContain('rm --force crashed earlier-me');
  });
});
