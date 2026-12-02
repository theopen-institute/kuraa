// Kuraa's merges made again over a repository's history, held against what people committed (0247).
//
//   pnpm merge-history                       every two-parent merge on main, made by this checkout's merging
//   pnpm merge-history --save v9.json        ... and what each made, kept to compare with a later run
//   pnpm merge-history --against v8.json     ... and each file where this run and a saved one differ, side by side
//   options: --repo <dir> (this repository), --ref <rev> (main), --limit <n> (all)
//
// For each merge, the files both parents changed (the ones a merge decides) are merged as Kuraa merges, and each
// is held against the file the merge commit has: kept a conflict, merged as committed, or merged otherwise (often
// right: what was changed by hand after, as a decision renumbered; read those). A change to merging (a new
// MERGE_VERSION, merging.ts) is run against a saved run of the code before it: fewer conflicts and more merged as
// committed is better, whichever merged as before. Nothing is written to the repository: the merges are made in a
// copy of its own, which shares its objects and is taken away after.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { isShownType, matchesBy, TypeRegistry } from '../packages/kernel/src/index.js';
import { standardTypes } from '../packages/formats/src/index.js';
import { MERGE_VERSION, conflictsIn, mergeCommits } from '../packages/host/src/merging.js';
import { ProgramRepository } from '../packages/host/src/repositoryProgram.js';

const { values: o } = parseArgs({ options: { repo: { type: 'string' }, ref: { type: 'string', default: 'main' }, limit: { type: 'string' }, save: { type: 'string' }, against: { type: 'string' } } });

/** One file a merge decided, as this run made it. */
interface FileResult { path: string; blob: string | null; conflicts: number; asCommitted: boolean; linesOff: number }
interface MergeResult { merge: string; ms: number; files: FileResult[] }
interface Run { mergeVersion: number; ref: string; merges: MergeResult[] }

const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const source = o.repo ?? git(process.cwd(), 'rev-parse', '--show-toplevel');
const work = mkdtempSync(join(tmpdir(), 'kuraa-merge-history-'));
const copy = join(work, 'history.git');
const registry = new TypeRegistry();
for (const t of standardTypes) if (!isShownType(t)) registry.register(t);

/** Lines in one text and not the other: how far a merged file is from what was committed. */
function linesOff(x: string, y: string): number {
  const a = x.split('\n');
  const b = y.split('\n');
  const kept = [...matchesBy(a, b)].filter((j) => j >= 0).length;
  return a.length - kept + (b.length - kept);
}

try {
  // A copy that reads the repository's objects (--shared) and writes its own.
  git(work, 'clone', '-q', '--bare', '--shared', source, copy);
  const merges = git(copy, 'rev-list', '--merges', '--parents', o.ref!).split('\n').filter(Boolean).map((l) => l.split(' ')).filter((p) => p.length === 3);
  const todo = o.limit ? merges.slice(0, Number(o.limit)) : merges;
  const repo = ProgramRepository.at(copy);
  const tmpDir = join(work, 'tmp');
  const typeFor = (p: string, h: string) => registry.resolve(p, h);
  const run: Run = { mergeVersion: MERGE_VERSION, ref: o.ref!, merges: [] };
  for (const [merge, p1, p2] of todo as [string, string, string][]) {
    const t0 = performance.now();
    const made = await mergeCommits(repo, p1, p2, { typeFor, tmpDir });
    const ms = performance.now() - t0;
    const base = (await repo.mergeBases(p1, [p2]))[0];
    const files: FileResult[] = [];
    if (base && made.kind === 'merge') {
      const changed = (c: string) => new Set(git(copy, 'diff-tree', '-r', '--name-only', '--no-renames', base, c).split('\n').filter(Boolean));
      const second = changed(p2);
      for (const path of [...changed(p1)].filter((p) => second.has(p)).sort()) {
        const blob = await repo.objectAt(made.commit, path);
        const committed = await repo.objectAt(merge, path);
        const text = blob ? (await repo.read(blob)).toString('utf8') : '';
        const want = committed ? (await repo.read(committed)).toString('utf8') : '';
        files.push({ path, blob, conflicts: blob ? conflictsIn(text, typeFor(path, text)) : 0, asCommitted: blob === committed, linesOff: blob === committed ? 0 : linesOff(text, want) });
      }
    }
    run.merges.push({ merge, ms: Math.round(ms), files });
  }

  const all = run.merges.flatMap((m) => m.files);
  const times = run.merges.map((m) => m.ms).sort((a, b) => a - b);
  const total = times.reduce((s, t) => s + t, 0);
  console.log(`merge version ${MERGE_VERSION}, ${o.ref}: ${todo.length} merges in ${(total / 1000).toFixed(1)} s (median ${times[times.length >> 1] ?? 0} ms)`);
  console.log(`  ${all.length} files both sides changed: ${all.filter((f) => f.conflicts).length} kept conflicts, ${all.filter((f) => !f.conflicts && f.asCommitted).length} merged as committed, ${all.filter((f) => !f.conflicts && !f.asCommitted).length} merged otherwise`);
  if (o.save) {
    writeFileSync(o.save, `${JSON.stringify(run, null, 1)}\n`);
    console.log(`  saved to ${o.save}`);
  }
  if (o.against) {
    const before = JSON.parse(readFileSync(o.against, 'utf8')) as Run;
    const was = new Map(before.merges.flatMap((m) => m.files.map((f) => [`${m.merge} ${f.path}`, f] as const)));
    const say = (f: FileResult) => `${f.conflicts ? `${f.conflicts} conflict${f.conflicts > 1 ? 's' : ''}` : f.asCommitted ? 'as committed' : 'merged otherwise'}${f.asCommitted ? '' : `, ${f.linesOff} lines off`}`;
    const differ = run.merges.flatMap((m) => m.files.filter((f) => was.has(`${m.merge} ${f.path}`) && was.get(`${m.merge} ${f.path}`)!.blob !== f.blob).map((f) => ({ merge: m.merge, now: f, then: was.get(`${m.merge} ${f.path}`)! })));
    const saved = `saved (version ${before.mergeVersion})`;
    const now = `this run (version ${MERGE_VERSION})`;
    console.log(`\n${differ.length} files merged otherwise than in ${o.against}:`);
    for (const d of differ) console.log(`  ${d.merge.slice(0, 8)} ${d.now.path}\n      ${saved}: ${say(d.then)}\n      ${now}: ${say(d.now)}`);
    const nearer = (x: FileResult, y: FileResult) => x.linesOff < y.linesOff;
    console.log(`  nearer what was committed: ${now} in ${differ.filter((d) => nearer(d.now, d.then)).length}, ${saved} in ${differ.filter((d) => nearer(d.then, d.now)).length}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
process.exit(0);
