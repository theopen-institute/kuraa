// The people sim: a dozen people, a few at a time, using Kuraa through its page, each at a device of their own on networks of their own (the
// network sim's, decision 0921), for hours. It runs by itself; what it finds is in test-results/people/ (report.md,
// findings.jsonl, evidence/, diary.jsonl, logs/).
//
//   node dev/people/people.mjs up [--hours 8] [--day 20] [--seed 1] [--at-once 5] [--meet 3] [--only episodes|comings]   begin a run (the web
//                                                                     client built already): so many devices on together,
//                                                                     everyone called in every so many days
//        [--older v0.39.8]                                          all on this release at first (its server's package,
//                                                                     fetched), each updating on a day of their own
//   node dev/people/people.mjs status                                 how it stands, and what was found
//   node dev/people/people.mjs look <who>                             a picture of their page, and what it shows
//   node dev/people/people.mjs take|give <who>                        play them yourself; give them back to the script
//   node dev/people/people.mjs do <who> <act> [<json args>]           one act now (acts.ts), theirs
//   node dev/people/people.mjs tell <beats.json>                      acts for the script to do next, in their turn
//   node dev/people/people.mjs befall <who> lid|travel|offline|quit|crash [<seconds>]
//   node dev/people/people.mjs plant lose|double|leak                 a fault made on purpose: the watch must find it
//   node dev/people/people.mjs comes <who>                            their turn now: their device on, another's off for it
//   node dev/people/people.mjs rollcall                               everyone called in by turns, and every device compared
//   node dev/people/people.mjs evening                                all quiet now, and reckoned
//   node dev/people/people.mjs episode [<name>]                       the next episode, or one by name (episodes.ts, comings.ts), now
//   node dev/people/people.mjs stop                                   end the run, the machine left for the next
//   node dev/people/people.mjs down [--keep-machine]                  end it, and the machine it ran in
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import process, { argv, exit, stderr, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OUT = join(ROOT, 'test-results', 'people');
const MACHINE = 'people';
const BOX = 'kuraa-people';
const machined = process.platform === 'darwin';
const via = machined ? ['--connection', `${MACHINE}-root`] : [];
const say = (m) => stderr.write(`people: ${m}\n`);
const podman = (a, o = {}) => execFileSync('podman', [...via, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...o });
const has = (a) => spawnSync('podman', [...via, ...a], { stdio: 'ignore' }).status === 0;
const [what, ...rest] = argv.slice(2);
if (rest.includes('--older') && !/^v\d+\.\d+\.\d+$/.test(rest[rest.indexOf('--older') + 1] ?? '')) {
  say('--older takes a release, v0.39.8 say');
  exit(2);
}

function up() {
  if (!existsSync(join(ROOT, 'apps/web/dist/index.html'))) {
    say('the web client is not built: pnpm --filter @kuraa-writer/web build');
    exit(2);
  }
  if (machined) {
    let state;
    try {
      state = JSON.parse(execFileSync('podman', ['machine', 'inspect', MACHINE], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0]?.State;
    } catch {
      say(`making the Podman machine ${MACHINE}…`);
      execFileSync('podman', ['machine', 'init', '--rootful', '--cpus', '4', '--memory', '7168', '--disk-size', '40', MACHINE], { stdio: 'inherit' });
    }
    if (state !== 'running') execFileSync('podman', ['machine', 'start', '--quiet', MACHINE], { stdio: 'inherit' });
    // Swap, which the machine comes without: a short want of memory slows it then; without any, it stood still for good.
    const swap = '/var/people.swap';
    const swapped = spawnSync('podman', ['machine', 'ssh', MACHINE, `swapon --show=NAME --noheadings | grep -q . || { [ -f ${swap} ] || { fallocate -l 4G ${swap} && chmod 600 ${swap} && mkswap -q ${swap}; }; swapon ${swap}; }`], { encoding: 'utf8' });
    if (swapped.status !== 0) say(`no swap in the machine: ${swapped.stderr.trim()}`);
  }
  // The container of a run that has ended, with this image, does for the next.
  const there = has(['container', 'exists', BOX]);
  if (there && has(['exec', BOX, 'pgrep', '-f', 'dev/people/world[.]ts'])) {
    say('a run is going already: people.mjs status, or people.mjs stop to end it.');
    exit(2);
  }
  const containerfile = readFileSync(join(HERE, 'Containerfile'));
  const playwright = createRequire(join(ROOT, 'package.json'))('@playwright/test/package.json').version;
  const image = `localhost/kuraa-people:${createHash('sha256').update(containerfile).update(playwright).digest('hex').slice(0, 12)}`;
  if (!has(['image', 'exists', image])) execFileSync('podman', [...via, 'build', '-t', image, '--build-arg', `PLAYWRIGHT=${playwright}`, '-f', join(HERE, 'Containerfile'), HERE], { stdio: 'inherit' });
  // What an earlier run found is kept beside, by when this one begins.
  if (existsSync(OUT)) renameSync(OUT, `${OUT}-before-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}`);
  mkdirSync(OUT, { recursive: true });
  const files = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter((f) => f && existsSync(join(ROOT, f)));
  if (there) podman(['rm', '-f', '-t', '1', BOX]);
  podman(['run', '-d', '--privileged', '--init', '--name', BOX, '-v', 'kuraa-people-work:/work', '-v', `${OUT}:/out`, image, 'sleep', 'infinity']);
  // A release for them to be on at first: its server's package, a host and a server in one with the page it serves.
  const older = rest.includes('--older') ? rest[rest.indexOf('--older') + 1] : null;
  if (older) {
    const name = `kuraa-server-${older.slice(1)}-linux-${process.arch}.tar.gz`;
    const kept = join(ROOT, 'node_modules/.cache/people');
    mkdirSync(kept, { recursive: true });
    if (!existsSync(join(kept, name))) execFileSync('gh', ['release', 'download', older, '-p', name, '-D', kept], { cwd: ROOT, stdio: 'inherit' });
    podman(['exec', '-i', BOX, 'bash', '-c', 'mkdir -p "/work/older/$0" && tar -xzf - -C "/work/older/$0" --strip-components=1 --no-same-owner', older], { input: readFileSync(join(kept, name)), stdio: ['pipe', 'pipe', 'pipe'] });
    rest[rest.indexOf('--older') + 1] = `/work/older/${older}`;
  }
  say(`sending the checkout (${files.length} files and the web client)…`);
  const tar = spawnSync('bash', ['-c', `tar -cf - --null -T - apps/web/dist | podman ${via.join(' ')} exec -i ${BOX} bash -c 'mkdir -p /work/src && tar -xf - -C /work/src --no-same-owner'`], { cwd: ROOT, input: files.join('\0'), stdio: ['pipe', 'inherit', 'inherit'] });
  if (tar.status !== 0) exit(1);
  podman(['exec', '-d', BOX, 'bash', '-c', 'exec bash /work/src/dev/people/inside.sh "$@" >> /out/world.log 2>&1', 'people', ...rest]);
  // The Mac awake for as long as it lasts, and the setting up.
  const hours = Number(rest[rest.indexOf('--hours') + 1]) || 8;
  if (machined) spawn('caffeinate', ['-i', '-t', String(Math.round(hours * 3600 + 1800))], { detached: true, stdio: 'ignore' }).unref();
  say(`begun: ${join(OUT, 'world.log')}`);
}

function tell(path, body = {}) {
  try {
    const got = podman(['exec', BOX, 'curl', '-sS', '--fail-with-body', '--unix-socket', '/sim/world.sock', '-X', 'POST', '-d', JSON.stringify(body), `http://world/${path}`], { maxBuffer: 16 << 20 });
    stdout.write(`${got.replaceAll('/out/', `${OUT}/`)}\n`);
  } catch (e) {
    say(e.stdout?.trim() || e.stderr?.trim() || e.message);
    exit(1);
  }
}

if (what === 'up') up();
else if (what === 'stop') podman(['exec', BOX, 'bash', '-c', 'pkill -TERM -f "dev/people/world[.]ts"; for i in $(seq 40); do pgrep -f "dev/people/world[.]ts" > /dev/null || exit 0; sleep 0.5; done; pkill -KILL -f "dev/people/world[.]ts"']);
else if (what === 'down') {
  spawnSync('podman', [...via, 'rm', '-f', '-t', '20', BOX], { stdio: 'inherit' });
  if (machined && !rest.includes('--keep-machine')) spawnSync('podman', ['machine', 'rm', '-f', MACHINE], { stdio: 'inherit' });
} else if (['status', 'evening', 'rollcall'].includes(what)) tell(what);
else if (['look', 'take', 'give', 'comes'].includes(what)) tell(what, { who: rest[0] });
else if (what === 'do') tell('do', { who: rest[0], act: rest[1], args: rest[2] ? JSON.parse(rest[2]) : {} });
else if (what === 'tell') tell('tell', { beats: JSON.parse(readFileSync(rest[0], 'utf8')) });
else if (what === 'befall') tell('befall', { who: rest[0], what: rest[1], s: rest[2] });
else if (what === 'plant') tell('plant', { what: rest[0] });
else if (what === 'episode') tell('episode', { name: rest[0] });
else {
  say('up, status, look, take, give, do, tell, befall, episode, comes, rollcall, plant, evening, stop or down: see the top of dev/people/people.mjs');
  exit(2);
}
