// node dev/scripts/ci-main.mjs: how CI stands on origin's main (0470, 0478).
//
// Check, Tauri, Browsers and iOS run on each push to origin's main (each run goes on to its end, the newest push
// waiting: the pushes between are skipped). Main is pushed by the owner, when they want it tested, and as a release
// starts (pushMain, below); 0470's push after each merge, to ci/main, is gone (0478). This says each workflow's newest
// finished run there, and for one failing, the merges between the commit it last passed on and the first it failed on:
// where to look. pnpm release --candidate says it too.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '../..');
const BRANCH = 'main';
/** The workflows that run on it, by file (their names on GitHub may change); the first three hold a release (0228). */
export const CI_WORKFLOWS = { Check: 'check.yml', Tauri: 'tauri.yml', Browsers: 'browsers.yml', iOS: 'ios.yml' };

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const ok = (...args) => {
  try {
    git(...args);
    return true;
  } catch {
    return false;
  }
};
const short = (sha) => sha.slice(0, 8);
const sha = (ref) => (ok('rev-parse', '--verify', '--quiet', ref) ? git('rev-parse', ref) : null);

/**
 * Main here pushed to origin's main, only forward (0416, 0478), as a release's start pushes it. A release
 * brings origin's main to its commit once published (0476), by a merge where main had been pushed again since: such a
 * merge, of commits main here has, is pushed over (its parents stay). Where origin's main has a commit main here lacks
 * (a release not yet merged here, by its candidate), nothing is pushed: `behind`, with the release's tags, if any.
 * @returns {{ state: 'even' } | { state: 'behind', commits: string[], released: string[] } | { state: 'would' | 'pushed', n: string, over: number } | { state: 'refused', why: string }}
 */
export function pushMain({ dry = false } = {}) {
  ok('fetch', '--quiet', 'origin', 'main');
  const here = sha('refs/heads/main');
  const there = sha('refs/remotes/origin/main');
  if (!here || here === there) return { state: 'even' };
  const lacking = there && !ok('merge-base', '--is-ancestor', there, here) ? git('rev-list', `${here}..${there}`).split('\n').filter(Boolean) : [];
  const own = lacking.filter((c) => git('rev-list', '--parents', '-n', '1', c).split(' ').length < 3);
  if (own.length) return { state: 'behind', commits: own, released: own.flatMap((c) => git('tag', '--points-at', c, 'v*').split('\n').filter(Boolean)) };
  const n = there ? git('rev-list', '--count', `${there}..${here}`) : 'all its';
  if (dry) return { state: 'would', n, over: lacking.length };
  const lease = lacking.length ? [`--force-with-lease=refs/heads/main:${there}`] : [];
  try {
    git('push', '--quiet', ...lease, 'origin', `${here}:refs/heads/main`);
  } catch (e) {
    return { state: 'refused', why: String(e.stderr ?? e.message).trim().split('\n')[0] };
  }
  ok('fetch', '--quiet', 'origin', 'main');
  return { state: 'pushed', n, over: lacking.length };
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
 * How CI stands on origin's main, as lines to print: each workflow's newest finished run (a cancelled or skipped one passed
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
  if (!runs.length) return [`${BRANCH}: no runs yet (CI runs there once main is pushed)`];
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
      lines.push('  no run of it passed on main in the last 100 runs');
      continue;
    }
    let between = [];
    try {
      between = run('log', '--first-parent', '--format=%h %s', `${lastPass.head_sha}..${first.head_sha}`).split('\n').filter(Boolean);
    } catch {
      // A commit not here (main here behind origin's main, or reset): said without the merges.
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
