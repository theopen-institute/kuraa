// node scripts/ci-main.mjs [--push]: main as merged here, tested on GitHub between releases (0470).
//
// Chats merge into main here and do not push it (0416): origin's main is only as new as the last release, and before
// 0470 a release's candidate was the first time CI ran over a day of merges together, and nearly always failed, on tests
// one merge had left stale for another, found hours later by the chat making the release. So main is pushed after each
// merge, not to origin's main but to ci/main, a branch that only follows it: Check, Tauri, Browsers and iOS run there
// (each run goes on to its end, the newest push waiting: the pushes between are skipped), and what failed points at the
// few merges since it last passed.
//
//   node scripts/ci-main.mjs --push   main here to origin's ci/main (merge-to-main runs it after each merge, by
//                                     `git config claude.afterMerge`, in the background); quiet, said in
//                                     .git/claude-ci-main.log
//   node scripts/ci-main.mjs          how CI stands on ci/main: each workflow's newest finished run, and for one
//                                     failing, the merges between the commit it last passed on and the first it failed on
//
// Nobody is asked to watch it: a feature's chat goes on while it is red (0238). The chat making a release reads it first
// (pnpm release --candidate says it), and fixes what failed, or knows where to look.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const BRANCH = 'ci/main';
/** The workflows that run on it, by file (their names on GitHub may change); the first three hold a release (0228). */
export const CI_WORKFLOWS = { Check: 'check.yml', Tauri: 'tauri.yml', Browsers: 'browsers.yml', iOS: 'ios.yml' };

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const short = (sha) => sha.slice(0, 8);

if (import.meta.main && process.argv.includes('--push')) {
  // Forced: ci/main follows main here, whatever it was at. A push refused (offline, say) is tried again after the next merge.
  const log = join(git('rev-parse', '--path-format=absolute', '--git-common-dir'), 'claude-ci-main.log');
  const main = git('rev-parse', 'refs/heads/main');
  let said;
  try {
    git('push', '--quiet', '--force', 'origin', `${main}:refs/heads/${BRANCH}`);
    said = `pushed main (${short(main)}) to origin's ${BRANCH}`;
  } catch (e) {
    said = `could not push main (${short(main)}) to origin's ${BRANCH}: ${String(e.stderr ?? e.message).trim().split('\n')[0]}`;
  }
  appendFileSync(log, `${new Date().toISOString()} ${said}\n`);
  process.exit(0);
}

/** A token to ask GitHub with (60 requests an hour without one, for all this computer's chats together). */
function token() {
  if (process.env.GITHUB_TOKEN || process.env.GH_TOKEN) return process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined;
  } catch {
    return undefined;
  }
}

/**
 * How CI stands on ci/main, as lines to print: each workflow's newest finished run (a cancelled or skipped one passed
 * over), and where one fails, since which commit, with main's merges between the last it passed on and that one.
 * Throws where GitHub cannot be asked.
 */
export async function ciMainReport({ repo, api = process.env.GITHUB_API_URL ?? 'https://api.github.com', root = ROOT } = {}) {
  repo ??= /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git('remote', 'get-url', 'origin'))?.[1];
  if (!repo) throw new Error('origin is not a repository on GitHub');
  const t = token();
  const headers = { accept: 'application/vnd.github+json', ...(t ? { authorization: `Bearer ${t}` } : {}) };
  const res = await globalThis.fetch(`${api}/repos/${repo}/actions/runs?branch=${encodeURIComponent(BRANCH)}&event=push&per_page=100`, { headers });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const runs = (await res.json()).workflow_runs;
  if (!runs.length) return [`${BRANCH}: no runs yet (main is pushed there after each merge: node scripts/ci-main.mjs --push)`];
  const run = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const lines = [];
  for (const [name, file] of Object.entries(CI_WORKFLOWS)) {
    const mine = runs.filter((r) => r.path === `.github/workflows/${file}`).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const going = mine.find((r) => r.status !== 'completed');
    const done = mine.filter((r) => r.status === 'completed' && (r.conclusion === 'success' || r.conclusion === 'failure'));
    const newest = done[0];
    const also = going ? `; running on ${short(going.head_sha)}` : '';
    if (!newest) {
      lines.push(`${name}: no finished run on ${BRANCH} yet${also}`);
      continue;
    }
    if (newest.conclusion === 'success') {
      lines.push(`${name}: passed on ${short(newest.head_sha)}${also}`);
      continue;
    }
    // Failing: the first failure after the last pass, and main's merges between them.
    const lastPass = done.find((r) => r.conclusion === 'success');
    const failures = lastPass ? done.slice(0, done.indexOf(lastPass)) : done;
    const first = failures[failures.length - 1];
    lines.push(`${name}: failing since ${short(first.head_sha)} (newest ${newest.html_url})${also}`);
    if (!lastPass) {
      lines.push('  no run of it passed on ci/main in the last 100 runs');
      continue;
    }
    let between = [];
    try {
      between = run('log', '--first-parent', '--format=%h %s', `${lastPass.head_sha}..${first.head_sha}`).split('\n').filter(Boolean);
    } catch {
      // A commit not here (main here behind origin's ci/main, or reset): said without the merges.
    }
    lines.push(`  passed on ${short(lastPass.head_sha)}; ${between.length ? `the merges between (${between.length}):` : 'the merges between are not here'}`);
    for (const l of between.slice(0, 12)) lines.push(`    ${l.slice(0, 110)}`);
    if (between.length > 12) lines.push(`    … and ${between.length - 12} more`);
  }
  return lines;
}

if (import.meta.main) {
  try {
    console.log((await ciMainReport()).join('\n'));
  } catch (e) {
    console.error(`ci-main: could not ask GitHub how ${BRANCH} stands (${e.message})`);
    process.exit(1);
  }
}
