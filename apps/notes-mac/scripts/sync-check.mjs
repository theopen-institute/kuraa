// node apps/notes-mac/scripts/sync-check.mjs [<folder>] (0601's spike), after `node packages/host-bare/build.mjs`: a Kuraa
// host under Node (folder A, `pnpm host --dir`) and the notes host under Bare (folder B, joined by A's invite link), each
// with keys of its own, on this one computer (the public DHT and the local network; NO_DHT=1: the local network alone,
// the DHT pointed nowhere). Files written straight into each folder, as the Swift app writes them; how long each takes to
// reach the other. Then the same note changed in both at once, and what each ends with. Everything in <folder> (default:
// a new temporary one), its logs too.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';

const worktree = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const scratch = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'notes-sync-'));
const A = join(scratch, 'A');
const B = join(scratch, 'B');
const kuraaData = join(scratch, 'kuraa-data');
const notesData = join(scratch, 'notes-data');
rmSync(scratch, { recursive: true, force: true });
mkdirSync(A, { recursive: true });
mkdirSync(kuraaData, { recursive: true });
const t0 = performance.now();
const at = () => `${((performance.now() - t0) / 1000).toFixed(1)}s`;
const log = (m) => process.stdout.write(`[${at()}] ${m}\n`);
const kuraaEnv = { ...process.env, KURAA_PERSON: join(kuraaData, 'person.json'), KURAA_DHT_NODES: join(kuraaData, 'dht-nodes.json'), KURAA_RELAY_KEY: join(kuraaData, 'relay.json'), KURAA_DEVICE_NAME: 'kuraa' };

execFileSync('git', ['init', '-q', '-b', 'main', A]);
writeFileSync(join(A, 'from kuraa.md'), 'Written in Kuraa before the notes app joined.\n');
// A notes workspace (0601 §2): Markdown alone in Kuraa too, so that both hosts read and merge its notes alike.
mkdirSync(join(A, '.kuraa'), { recursive: true });
writeFileSync(join(A, '.kuraa', 'format.json'), '{\n  "requires": [\n    "kuraa-fields",\n    "kuraa-notes"\n  ]\n}\n');
const link = execFileSync('pnpm', ['-s', 'host', 'invite', '--dir', A, '--hours', '1'], { cwd: worktree, env: kuraaEnv, encoding: 'utf8' }).split('\n').find((l) => l.startsWith('kuraa'));
if (!link) throw new Error('no invite link');
log(`invite link made`);

const kuraa = spawn('pnpm', ['-s', 'host', '--dir', A, '--port', '0', ...(process.env.NO_DHT ? ['--bootstrap', '127.0.0.1:9'] : [])], { cwd: worktree, env: kuraaEnv, stdio: ['ignore', 'pipe', 'pipe'] });
const kuraaLog = [];
kuraa.stdout.on('data', (d) => kuraaLog.push(String(d)));
kuraa.stderr.on('data', (d) => kuraaLog.push(String(d)));
// Started once it has committed what was written into A before it: a copy asked for sooner finds no commit to take.
if (!(await until('Kuraa host started on A, its files committed', () => execFileSync('git', ['-C', A, 'rev-parse', '-q', '--verify', 'HEAD'], { stdio: 'pipe' }).length > 0))) process.exit(1);

const bare = createRequire(join(worktree, 'packages/host-bare/package.json'))('bare-runtime')();
const notes = spawn(bare, [join(worktree, 'packages/host-bare/dist/notes.bundle'), `KURAA_NOTES_DIR=${B}`, `KURAA_NOTES_DATA=${notesData}`, `KURAA_INVITE=${link}`, ...(process.env.NO_DHT ? ['KURAA_BOOTSTRAP=127.0.0.1:9'] : [])], { stdio: ['pipe', 'pipe', 'pipe'] });
const notesLog = [];
notes.stdout.on('data', (d) => {
  for (const line of String(d).split('\n').filter(Boolean)) {
    notesLog.push(line);
    if (/"ready"|"status"|"failed"/.test(line)) log(`notes host: ${line.slice(0, 200)}`);
  }
});
notes.stderr.on('data', (d) => notesLog.push(String(d)));

async function until(what, test, ms = 90_000) {
  const start = performance.now();
  while (performance.now() - start < ms) {
    try {
      if (test()) {
        log(`${what}: after ${((performance.now() - start) / 1000).toFixed(1)}s`);
        return true;
      }
    } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  log(`${what}: NOT within ${ms / 1000}s`);
  return false;
}
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null);

let ok = await until('joined: A’s note in B', () => read(join(B, 'from kuraa.md'))?.startsWith('Written in Kuraa'), 120_000);
if (ok) {
  writeFileSync(join(B, 'from notes.md'), 'Written by the notes app.\n');
  const sent = await until('B → A: a new note', () => read(join(A, 'from notes.md')) === 'Written by the notes app.\n');
  writeFileSync(join(A, 'from kuraa.md'), 'Written in Kuraa before the notes app joined.\nChanged in Kuraa.\n');
  const back = await until('A → B: a change', () => read(join(B, 'from kuraa.md'))?.includes('Changed in Kuraa'));
  // The same note changed in both at once: its first line in one, its last in the other.
  writeFileSync(join(A, 'both.md'), 'one\ntwo\nthree\n');
  const there = await until('both.md in B', () => read(join(B, 'both.md')) === 'one\ntwo\nthree\n');
  writeFileSync(join(A, 'both.md'), 'ONE\ntwo\nthree\n');
  writeFileSync(join(B, 'both.md'), 'one\ntwo\nTHREE\n');
  const merged = await until('both changes in both folders', () => read(join(A, 'both.md')) === 'ONE\ntwo\nTHREE\n' && read(join(B, 'both.md')) === 'ONE\ntwo\nTHREE\n', 60_000);
  ok = sent && back && there && merged;
  log(`both.md in A: ${JSON.stringify(read(join(A, 'both.md')))}; in B: ${JSON.stringify(read(join(B, 'both.md')))}`);
  log(`A's last commits: ${execFileSync('git', ['-C', A, 'log', '--format=%s', '-6'], { encoding: 'utf8' }).trim().split('\n').join(' | ')}`);
}
notes.stdin.write('{"close":true}\n');
await new Promise((r) => setTimeout(r, 3000));
kuraa.kill('SIGTERM');
notes.kill('SIGTERM');
writeFileSync(join(scratch, 'kuraa.log'), kuraaLog.join(''));
writeFileSync(join(scratch, 'notes.log'), notesLog.join('\n'));
log(`logs: ${join(scratch, 'kuraa.log')}, ${join(scratch, 'notes.log')}`);
log(ok ? 'all synced' : 'NOT all synced');
process.exit(ok ? 0 : 1);
