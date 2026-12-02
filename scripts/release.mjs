// pnpm release <version>: release the desktop app (decisions 0051, 0228).
//
// Releases a commit of origin's main that GitHub has tested, and nothing merged after it (0228). It
// makes a commit on top of that one that sets the app's version (apps/tauri/package.json) and changes
// nothing else, tags it v<version>, and pushes those two alone: the commit to the branch
// release/v<version>, and the tag. The push runs the Check workflow on the release commit; once it
// passes there, the Release workflow (.github/workflows/release.yml) builds, signs and publishes it,
// and installed apps update to it within hours. Then the release commit is merged into main here, so
// main has the version; main goes to origin when it is next pushed.
//
//   pnpm release 0.2.0                the newest commit of origin's main that passed Check, Tauri and Browsers
//   pnpm release 0.2.0 --at <commit>  that commit, of origin's main (which must have passed them too)
//   pnpm release 0.3.0-beta.1         a pre-release: installed apps do not update to it
//   pnpm release 0.2.0 --dry-run      say what would be done, and do nothing
//   pnpm release 0.2.0 --untested     origin's main as it is (or --at's commit), whatever passed on it
//   pnpm release --into-main          the last release merged into main, when it could not be at the time
//
// Nothing here is done in a working tree: the release commit is made from the tested commit's tree, so
// it can run in any checkout, with anything uncommitted, while other merges go on. Only the merge into
// main moves a checkout: main's, by a fast-forward, under the lock merge-to-main takes, and not while
// it has uncommitted changes or a merge of its own (then --into-main, later).
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { mkdtempSync, readlinkSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import semver from 'semver';

const ROOT = resolve(import.meta.dirname, '..');
const APP = 'apps/tauri/package.json';
const LINK = 'packages/host/src/peers/link.ts';
// What a release waits for on GitHub (release.yml starts once Check passes on the release commit).
const WORKFLOWS = ['Check', 'Tauri', 'Browsers'];

const run = (args, opts = {}) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', ...opts }).trim();
const git = (...args) => run(args);
const ok = (...args) => {
  try {
    execFileSync('git', args, { cwd: ROOT, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
const fail = (m) => {
  console.error(`release: ${m}`);
  process.exit(1);
};
const short = (sha) => sha.slice(0, 8);
const subject = (sha) => git('log', '-1', '--format=%s', sha).slice(0, 100);
const setVersion = (text, v) => text.replace(/("version":\s*")[^"]+(")/, `$1${v}$2`);

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const untested = args.includes('--untested');
const atIndex = args.indexOf('--at');
const at = atIndex >= 0 ? args[atIndex + 1] : undefined;
if (atIndex >= 0 && (!at || at.startsWith('--'))) fail('--at takes a commit: pnpm release <version> --at <commit>');
const version = args.find((a, i) => !a.startsWith('--') && (atIndex < 0 || i !== atIndex + 1));

/** A tree: base's, with the file at path holding text. Made in an index of its own: no working tree is touched. */
function treeWith(base, path, text) {
  const blob = run(['hash-object', '-w', '--stdin'], { input: text });
  const mode = git('ls-tree', base, '--', path).split(/\s/)[0] || '100644';
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-release-'));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index') };
    run(['read-tree', base], { env });
    run(['update-index', '--add', '--cacheinfo', `${mode},${blob},${path}`], { env });
    return run(['write-tree'], { env });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// main moves under merge-to-main's lock (~/.claude/bin/merge-to-main), so a merge made at the same time
// is not lost: a symbolic link to the pid that holds it, taken away when that process is gone.
const LOCK = join(git('rev-parse', '--path-format=absolute', '--git-common-dir'), 'claude-merge.lock');
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
function lock() {
  const until = Date.now() + 120_000;
  for (;;) {
    try {
      symlinkSync(String(process.pid), LOCK);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    let pid;
    try {
      pid = readlinkSync(LOCK);
    } catch {
      continue;
    }
    if (!alive(Number(pid))) {
      try {
        if (readlinkSync(LOCK) === pid) unlinkSync(LOCK);
      } catch { /* taken away already */ }
      continue;
    }
    if (Date.now() > until) throw new Error(`another merge has held main's lock for 2 minutes (pid ${pid})`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
}
function unlock() {
  try {
    if (readlinkSync(LOCK) === String(process.pid)) unlinkSync(LOCK);
  } catch { /* not held */ }
}

/** Merges the release tagged tag into main here; returns why it could not, or null. */
function intoMain(tag) {
  const commit = git('rev-parse', `${tag}^{commit}`);
  const v = tag.slice(1);
  for (let tries = 0; tries < 10; tries++) {
    const main = git('rev-parse', 'refs/heads/main');
    if (ok('merge-base', '--is-ancestor', commit, main)) return null;
    // The release commit changes the version alone: main's tree with that version is the merge, whatever else
    // main has since (and main's own version, if a later release's is in it already).
    const text = git('show', `${main}:${APP}`);
    const tree = semver.gt(v, JSON.parse(text).version) ? treeWith(main, APP, setVersion(text, v)) : git('rev-parse', `${main}^{tree}`);
    const merge = git('commit-tree', tree, '-p', main, '-p', commit, '-m', `Merge release ${tag}: its version into main`);
    try {
      lock();
    } catch (e) {
      return e.message;
    }
    try {
      if (git('rev-parse', 'refs/heads/main') !== main) continue;
      // Where main is checked out (the main checkout), it moves by a fast-forward there; else its ref alone.
      const checkout = git('worktree', 'list', '--porcelain')
        .split('\n\n')
        .map((b) => b.split('\n'))
        .find((b) => b.includes('branch refs/heads/main'))?.[0]
        ?.slice('worktree '.length);
      if (checkout) {
        if (ok('-C', checkout, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')) return `main's checkout (${checkout}) has a merge under way`;
        if (run(['-C', checkout, 'status', '--porcelain', '--untracked-files=no'])) return `main's checkout (${checkout}) has uncommitted changes`;
        try {
          run(['-C', checkout, 'merge', '--ff-only', '-q', merge], { stdio: 'pipe' });
        } catch (e) {
          return `main's checkout (${checkout}) would not fast-forward: ${String(e.stderr ?? e.message).trim()}`;
        }
      } else if (!ok('update-ref', '-m', `release: ${tag} into main`, 'refs/heads/main', merge, main)) {
        continue;
      }
      return null;
    } finally {
      unlock();
    }
  }
  return 'main kept moving while it was being merged into';
}

try {
  git('fetch', '--quiet', '--tags', 'origin', 'main');
} catch {
  fail('could not ask origin for its main and tags (git says why, above): a release is made from them');
}
// The newest version tag: what the next must be above, and what --into-main merges.
const last = git('tag', '--list', 'v*', '--sort=-v:refname').split('\n').filter(Boolean)[0];

if (args.includes('--into-main')) {
  if (!last) fail('there is no release to merge into main');
  const why = intoMain(last);
  if (why) fail(`${last} is not merged into main: ${why}. Put that right, and run pnpm release --into-main again`);
  console.log(`release: main has ${last}'s version (push main when you will)`);
  process.exit(0);
}

// A version exactly as semver writes one (not v1.2.3, nor build metadata), compared as semver does.
if (!version || semver.valid(version) !== version) fail('give the version to release, as 1.2.3 (or 1.2.3-beta.1 for a pre-release)');
const tag = `v${version}`;
if (git('tag', '--list', tag)) fail(`${tag} is a tag already`);
if (git('ls-remote', '--tags', 'origin', `refs/tags/${tag}`)) fail(`${tag} is a tag on origin already`);
if (git('ls-remote', '--heads', 'origin', `refs/heads/release/${tag}`)) fail(`origin has a branch release/${tag} already`);

// The commit to release: of origin's main, so it is main's history, pushed, and tested there.
const tip = git('rev-parse', 'refs/remotes/origin/main');
let commit;
if (at) {
  try {
    commit = git('rev-parse', '--verify', '-q', `${at}^{commit}`);
  } catch {
    fail(`--at ${at}: there is no such commit here`);
  }
  if (!ok('merge-base', '--is-ancestor', commit, tip)) fail(`${short(commit)} is not on origin's main: release a commit of main that is pushed (and tested)`);
}
// A commit the last release has already is no release: nothing in it is new.
const inLast = (sha) => Boolean(last) && ok('merge-base', '--is-ancestor', sha, `${last}^{commit}`);
if (commit && inLast(commit)) fail(`${short(commit)} is in ${last} already: release a commit of main after it`);

// Tested on GitHub: Check, the desktop app's tests and the browser tests passed on it. The release commit changes
// only the version: Check runs on it, and starts the release. Asked of GitHub's API, for a repository there;
// --untested releases all the same (a flaky browser test, say).
const repo = process.env.KURAA_RELEASE_REPO ?? /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git('remote', 'get-url', 'origin'))?.[1];
const API = process.env.GITHUB_API_URL ?? 'https://api.github.com';
/** What stops sha being released, by the runs of WORKFLOWS on pushes. */
function problems(runs, sha) {
  const out = [];
  for (const name of WORKFLOWS) {
    // The latest run of each (a re-run is a later attempt of the same run).
    const r = runs.filter((x) => x.name === name && x.head_sha === sha).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    if (!r) out.push(`${name} has not run on it (push it, and wait for its workflows)`);
    else if (r.status !== 'completed') out.push(`${name} is still running on it (${r.html_url})`);
    else if (r.conclusion !== 'success') out.push(`${name} ${r.conclusion === 'failure' ? 'failed' : `ended ${r.conclusion}`} on it (${r.html_url}): fix it, or re-run it if it was flaky`);
  }
  return out;
}
async function runs(query) {
  try {
    const res = await globalThis.fetch(`${API}/repos/${repo}/actions/runs?${query}&event=push&per_page=100`, { headers: { accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return (await res.json()).workflow_runs;
  } catch (e) {
    return fail(`could not ask GitHub how main was tested (${e.message}): try again, or release with --untested`);
  }
}
if (repo && !untested) {
  if (commit) {
    const p = problems(await runs(`head_sha=${commit}`), commit);
    if (p.length) fail([`${short(commit)}, the commit to release, has not passed every workflow:`, ...p.map((x) => `  - ${x}`), '  (--untested releases all the same)'].join('\n'));
  } else {
    // The newest commit main was pushed at that passed all three: what was pushed after it is still being tested.
    const all = await runs('branch=main');
    // Newer than the last release: older ones are in it already.
    const pushed = git('rev-list', '--first-parent', '-n', '200', tip).split('\n');
    const cut = pushed.findIndex(inLast);
    const fresh = cut < 0 ? pushed : pushed.slice(0, cut);
    commit = fresh.find((sha) => problems(all, sha).length === 0);
    if (!commit) {
      const p = problems(all, tip);
      fail([`no commit of origin's main since ${last ?? 'the start'} has passed every workflow. Its newest, ${short(tip)}:`, ...p.map((x) => `  - ${x}`), '  (--at <commit> for another, --untested for this one all the same)'].join('\n'));
    }
  }
}
commit ??= tip;

const text = git('show', `${commit}:${APP}`);
const current = JSON.parse(text).version;
const floor = last && semver.valid(last.slice(1)) && semver.gt(last.slice(1), current) ? last.slice(1) : current;
if (semver.lte(version, floor)) fail(`${version} is not above the app's version now, ${floor}: installed apps update only to a higher one`);

console.log(`release: releasing ${short(commit)} ${subject(commit)}`);
const after = git('log', '--first-parent', '--format=%h %s', `${commit}..${tip}`).split('\n').filter(Boolean);
if (after.length) {
  console.log(`release: leaving out what origin's main has after it, for the next release (${after.length}):`);
  for (const l of after.slice(0, 10)) console.log(`  ${l.slice(0, 110)}`);
  if (after.length > 10) console.log(`  … and ${after.length - 10} more`);
}

// What devices say to each other changed since the last release: every device must be updated to keep syncing.
const protocol = (src) => /export const PROTOCOL = (\d+);/.exec(src)?.[1] ?? null;
if (last) {
  const of = (ref) => {
    try {
      return protocol(git('show', `${ref}:${LINK}`));
    } catch {
      return null; // not there then
    }
  };
  const [before, now] = [of(last), of(commit)];
  if (before !== now) console.log(`release: the protocol devices speak changed since ${last} (${before ?? 'none'} → ${now}): say in the release notes that every device must be updated to go on syncing.`);
}

const steps = [
  `make a commit on ${short(commit)} that sets apps/tauri/package.json's version ${current} → ${version}, and tag it ${tag}`,
  `push it to origin's release/${tag}, and ${tag}, alone: Check runs on it, then, once it passes, the Release workflow`,
  `merge it into main here, for the version`,
];
if (dry) {
  console.log(['release: would', ...steps.map((s) => `  - ${s}`)].join('\n'));
  process.exit(0);
}

const released = git('commit-tree', treeWith(commit, APP, setVersion(text, version)), '-p', commit, '-m', `Release ${tag}`);
git('tag', '-a', tag, '-m', `Kuraa ${version}`, released);
// Both or neither: a tag without its commit on origin, or the other way round, is no release.
try {
  git('push', '--atomic', 'origin', `${released}:refs/heads/release/${tag}`, `refs/tags/${tag}`);
} catch {
  // Refused (git says why, above): nothing reached origin; the tag is still here, and nothing else was changed.
  fail(
    [
      `the push was refused, so nothing is released: origin has neither the release commit nor ${tag}. The tag is still here (nothing else was changed). To take it back:`,
      `    git tag -d ${tag}`,
      `  then put right what stopped it, and release again. Or, with that put right, push it as it is:`,
      `    git push --atomic origin ${released}:refs/heads/release/${tag} refs/tags/${tag}`,
    ].join('\n'),
  );
}
console.log(`release: pushed ${tag} (${short(released)}: ${short(commit)} with the version). Check tests it, then the Release workflow builds and publishes it (Actions on GitHub shows how it is going).`);
const why = intoMain(tag);
if (why) {
  console.log(`release: ${tag} is out, but main here does not have its version yet: ${why}. Once that is put right: pnpm release --into-main`);
} else {
  console.log(`release: main has ${tag}'s version, merged into it here (push main when you will)`);
}
