// The network sim (decision 0920): devices on networks of their own (home routers, phone hotspots, a carrier's NAT,
// poor lines) joining a workspace, each scenario against what the design promises. The networks are Linux's, so it
// runs in a container: Podman's machine on a Mac, Docker on a Linux runner (--engine docker).
//
//   node dev/netsim/netsim.mjs [scenario...] [--engine podman|docker] [--keep] [--list]
//
// The checkout as it is (uncommitted changes too) goes into the container each run; its dependencies for Linux are
// kept in a volume (kuraa-netsim-work), so only the first run installs them all. Logs and report.md go to
// test-results/netsim/. A Mac needs a Podman machine running, rootful: podman machine init --rootful; podman machine start.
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
const say = (m) => stderr.write(`netsim: ${m}\n`);

if (args.includes('--list')) {
  // The names, read from scenarios.ts without loading it (no TypeScript here).
  for (const m of readFileSync(join(HERE, 'scenarios.ts'), 'utf8').matchAll(/name: '([^']+)',\n\s+about: '((?:[^'\\]|\\.)*)'/g)) stdout.write(`${m[1].padEnd(22)} ${m[2].replace(/\\'/g, "'")}\n`);
  exit(0);
}

const run = (a, o = {}) => execFileSync(engine, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...o });
try {
  run(['info']);
} catch {
  say(engine === 'podman'
    ? 'Podman is not answering. On a Mac: podman machine start (or, the first time: podman machine init --rootful --cpus 4 --memory 4096).'
    : `${engine} is not answering.`);
  exit(2);
}

// The image, named by its Containerfile, made when that changes.
const containerfile = readFileSync(join(HERE, 'Containerfile'));
const image = `localhost/kuraa-netsim:${createHash('sha256').update(containerfile).digest('hex').slice(0, 12)}`;
try {
  run(['image', 'inspect', image]);
} catch {
  say(`making the image ${image}…`);
  execFileSync(engine, ['build', '-t', image, '-f', join(HERE, 'Containerfile'), HERE], { stdio: 'inherit' });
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
const box = spawn(engine, [
  'run', '--rm', '-i', '--privileged', '--name', 'kuraa-netsim',
  '-v', 'kuraa-netsim-work:/work', '-v', `${out}:/out`,
  image, 'bash', '-c', 'mkdir -p /work/src && tar -xf - -C /work/src --no-same-owner && exec bash /work/src/dev/netsim/inside.sh "$@"', 'netsim', ...args,
], { stdio: ['pipe', 'inherit', 'inherit'] });
tar.stdout.pipe(box.stdin);
// Ctrl+C: the runner inside stops its programs and networks (SIGTERM through the engine).
process.on('SIGINT', () => {
  try {
    run(['kill', '--signal', 'TERM', 'kuraa-netsim']);
  } catch {
    // Gone already.
  }
});
box.on('exit', (code) => {
  say(`report: ${join(out, 'report.md')}`);
  exit(code ?? 1);
});
