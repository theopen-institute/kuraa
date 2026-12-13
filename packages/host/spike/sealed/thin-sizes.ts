// 0073's spike, again with thin packs: the size of Kuraa's packs (writePack) and git's thin ones for the same commits,
// this repository's prose alone. Run with tsx from packages/host.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { LibgitRepository } from '../../src/repositoryLibgit.js';

const REPO = resolve(join(import.meta.dirname, '../../../..'));
const COMMITS = Number(process.env.KURAA_SPIKE_COMMITS ?? 150);
const git = (args: string[], input?: string) => execFileSync('git', args, { cwd: REPO, input, maxBuffer: 1 << 30 });

async function main(): Promise<void> {
  const repo = new LibgitRepository(libgit()!, REPO);
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-thin-'));
  const kuraa: number[] = [];
  const thin: number[] = [];
  for (const c of git(['rev-list', '--no-merges', '-n', '3000', 'HEAD']).toString().trim().split('\n')) {
    if (kuraa.length >= COMMITS) break;
    const files = git(['diff-tree', '--no-commit-id', '--name-only', '-r', c]).toString().trim().split('\n').filter(Boolean);
    if (!files.length || !files.every((f) => f.startsWith('docs/'))) continue;
    const parent = git(['rev-parse', `${c}^`]).toString().trim();
    const file = join(dir, c);
    await repo.writePack([c], [parent], file);
    kuraa.push(statSync(file).size);
    rmSync(file);
    thin.push(git(['pack-objects', '--revs', '--thin', '--stdout', '-q'], `${c}\n^${parent}\n`).length);
  }
  rmSync(dir, { recursive: true, force: true });
  repo.close();
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ commits: kuraa.length, kuraa: { median: median(kuraa), total: sum(kuraa) }, git: { median: median(thin), total: sum(thin) }, kuraaOverGit: Math.round((sum(kuraa) / sum(thin)) * 100) / 100 }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
