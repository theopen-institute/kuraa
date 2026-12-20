// The network sim (decision 0921): devices on networks of their own (home routers, phone hotspots, a carrier's NAT,
// poor lines) joining a workspace, each scenario against what the design promises. The networks are Linux's, so it
// runs in a container: Podman's machine on a Mac, Docker on a Linux runner (--engine docker).
//
//   node dev/netsim/netsim.mjs [scenario...] [--engine podman|docker] [--keep] [--keep-machine] [--list]
//
// The checkout as it is (uncommitted changes too) goes into the container each run; its dependencies for Linux are
// kept in a volume (kuraa-netsim-work). Logs and report.md go to test-results/netsim/.
//
// On a Mac the run has a Podman machine of its own, named netsim: made if there is none, started, and removed when the
// run ends, however it ends, as its disk grows to some 12 GB. The image and the volume are in it, so a run makes them
// afresh (a few minutes more); --keep-machine leaves it, and them, for the next run.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process, { argv, exit, stderr, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const args = argv.slice(2);
const at = args.indexOf('--engine');
const engine = at >= 0 ? args.splice(at, 2)[1] : 'podman';
const keepAt = args.indexOf('--keep-machine');
const keepMachine = keepAt >= 0 && args.splice(keepAt, 1).length > 0;
const say = (m) => stderr.write(`netsim: ${m}\n`);

if (args.includes('--list')) {
  // The names, read from scenarios.ts without loading it (no TypeScript here).
  for (const m of readFileSync(join(HERE, 'scenarios.ts'), 'utf8').matchAll(/name: '([^']+)',\n\s+about: '((?:[^'\\]|\\.)*)'/g)) stdout.write(`${m[1].padEnd(22)} ${m[2].replace(/\\'/g, "'")}\n`);
  exit(0);
}

// On a Mac, the machine of the run's own, and every podman call sent to it, whichever machine is the default.
const MACHINE = 'netsim';
const machined = engine === 'podman' && process.platform === 'darwin';
const via = machined ? ['--connection', `${MACHINE}-root`] : [];
const run = (a, o = {}) => execFileSync(engine, [...via, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...o });
const loud = (a) => execFileSync(engine, a, { stdio: ['ignore', 'inherit', 'inherit'] });
let box;
// Ctrl+C or a TERM (the test gate's): the runner inside stops its programs and networks (SIGTERM through the engine),
// and the run ends when the container does; before there is one, at once.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!box) exit(130);
    try {
      run(['kill', '--signal', 'TERM', 'kuraa-netsim']);
    } catch {
      // Gone already.
    }
  });
}
if (machined) {
  let state;
  try {
    state = JSON.parse(execFileSync(engine, ['machine', 'inspect', MACHINE], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0]?.State;
  } catch {
    say(`making the Podman machine ${MACHINE}…`);
    loud(['machine', 'init', '--rootful', '--cpus', '4', '--memory', '4096', '--disk-size', '30', MACHINE]);
  }
  // From here on, the machine goes when the run does (an error, Ctrl+C, the end), unless it is to be kept.
  process.on('exit', () => {
    if (keepMachine) return say(`the machine ${MACHINE} is left running (podman machine rm -f ${MACHINE} removes it)`);
    say(`removing the machine ${MACHINE}…`);
    try {
      execFileSync(engine, ['machine', 'rm', '-f', MACHINE], { stdio: 'ignore' });
    } catch {
      say(`could not remove it: podman machine rm -f ${MACHINE}`);
    }
  });
  if (state !== 'running') loud(['machine', 'start', '--quiet', MACHINE]);
}
try {
  run(['info']);
} catch {
  say(machined ? `the machine ${MACHINE} is not answering.` : `${engine} is not answering.`);
  exit(2);
}

// The image, named by its Containerfile, made when that changes.
const containerfile = readFileSync(join(HERE, 'Containerfile'));
const image = `localhost/kuraa-netsim:${createHash('sha256').update(containerfile).digest('hex').slice(0, 12)}`;
try {
  run(['image', 'inspect', image]);
} catch {
  say(`making the image ${image}…`);
  execFileSync(engine, [...via, 'build', '-t', image, '-f', join(HERE, 'Containerfile'), HERE], { stdio: 'inherit' });
}

// The checkout as it is: tracked and untracked files git does not ignore, those that exist (a deletion not yet
// committed is still listed).
const files = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 })
  .split('\0').filter((f) => f && existsSync(join(ROOT, f)));
const out = join(ROOT, 'test-results', 'netsim');
mkdirSync(out, { recursive: true });

// The scenarios named: the words that are neither a flag nor a flag's value.
const named = args.filter((a, i) => !a.startsWith('-') && !['--times', '--join-by', '--out'].includes(args[i - 1] ?? ''));
say(`sending the checkout (${files.length} files) and running ${named.join(', ') || 'every scenario'}…`);
const tar = spawn('tar', ['-cf', '-', '--null', '-T', '-'], { cwd: ROOT, stdio: ['pipe', 'pipe', 'inherit'] });
tar.stdin.end(files.join('\0'));
box = spawn(engine, [
  ...via, 'run', '--rm', '-i', '--privileged', '--name', 'kuraa-netsim',
  '-v', 'kuraa-netsim-work:/work', '-v', `${out}:/out`,
  image, 'bash', '-c', 'mkdir -p /work/src && tar -xf - -C /work/src --no-same-owner && exec bash /work/src/dev/netsim/inside.sh "$@"', 'netsim', ...args,
], { stdio: ['pipe', 'inherit', 'inherit'] });
tar.stdout.pipe(box.stdin);
box.on('exit', (code) => {
  say(`report: ${join(out, 'report.md')}`);
  exit(code ?? 1);
});
