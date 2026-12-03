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
// Its notes are written before it is released (0261). The first run drafts them from what changed since the
// last release (scripts/release-notes.mjs) into release-notes/v<version>.md in the main checkout, and stops.
// Write them for the people who will install it, delete the draft's first line, and run the same command
// again: the notes go in the tag's message, and the Release workflow publishes them as the release's.
//
//   pnpm release 0.2.0 --notes <file>  the notes written already, in that file: no draft
//
//   pnpm release 0.2.0                the newest commit of origin's main that passed Check, Tauri and Browsers
//   pnpm release 0.2.0 --at <commit>  that commit, of origin's main (which must have passed them too)
//   pnpm release 0.3.0-beta.1         a pre-release: installed apps do not update to it
//   pnpm release 0.2.0 --dry-run      say what would be done, and do nothing
//   pnpm release 0.2.0 --untested     origin's main as it is (or --at's commit), whatever passed on it
//   pnpm release --into-main          the last release merged into main, when it could not be at the time
//
// A candidate that failed CI, fixed without what main has had since (0237):
//
//   pnpm release --fix 0.2.0 --at <commit>   the branch candidate/v0.2.0 at that commit of main, in a worktree
//                                            of its own (.claude/worktrees/candidate-v0.2.0): commit the fix
//                                            there and push it; Check, Tauri and Browsers run on it
//   pnpm release 0.2.0 --at candidate/v0.2.0 once they pass: the release, of that commit and its fix alone
//
// A candidate's release is merged into main as any branch is, by merge-to-main in its worktree (the release
// moves the branch to the release commit, so the version comes with the fix).
//
// Each run deletes the release and candidate branches on origin that its main has already: done with (0228, 0237).
//
// Nothing here is done in a working tree: the release commit is made from the tested commit's tree, so
// it can run in any checkout, with anything uncommitted, while other merges go on. Only the merge into
// main moves a checkout: main's, by a fast-forward, under the lock merge-to-main takes, and not while
// it has uncommitted changes or a merge of its own (then --into-main, later).
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import semver from 'semver';
import { DRAFT_MARK, draftNotes } from './release-notes.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const APP = 'apps/tauri/package.json';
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
const notesIndex = args.indexOf('--notes');
const notesGiven = notesIndex >= 0 ? args[notesIndex + 1] : undefined;
if (notesIndex >= 0 && (!notesGiven || notesGiven.startsWith('--'))) fail('--notes takes a file: pnpm release <version> --notes <file>');
const version = args.find((a, i) => !a.startsWith('--') && (atIndex < 0 || i !== atIndex + 1) && (notesIndex < 0 || i !== notesIndex + 1));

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

/**
 * Moves branch from `from` to `to`, a commit after it: by a fast-forward where it is checked out, else its ref
 * alone. Returns why it could not, or null; 'moved' if the branch was no longer at `from`.
 */
function fastForward(branch, to, from) {
  const checkout = git('worktree', 'list', '--porcelain')
    .split('\n\n')
    .map((b) => b.split('\n'))
    .find((b) => b.includes(`branch refs/heads/${branch}`))?.[0]
    ?.slice('worktree '.length);
  if (git('rev-parse', `refs/heads/${branch}`) !== from) return 'moved';
  if (!checkout) return ok('update-ref', '-m', `release: ${branch}`, `refs/heads/${branch}`, to, from) ? null : 'moved';
  if (ok('-C', checkout, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')) return `${branch}'s checkout (${checkout}) has a merge under way`;
  if (run(['-C', checkout, 'status', '--porcelain', '--untracked-files=no'])) return `${branch}'s checkout (${checkout}) has uncommitted changes`;
  try {
    run(['-C', checkout, 'merge', '--ff-only', '-q', to], { stdio: 'pipe' });
  } catch (e) {
    return `${branch}'s checkout (${checkout}) would not fast-forward: ${String(e.stderr ?? e.message).trim()}`;
  }
  return null;
}

/** Merges the release tagged tag into main here; returns why it could not, or null. */
function intoMain(tag) {
  const commit = git('rev-parse', `${tag}^{commit}`);
  const v = tag.slice(1);
  for (let tries = 0; tries < 10; tries++) {
    const main = git('rev-parse', 'refs/heads/main');
    if (ok('merge-base', '--is-ancestor', commit, main)) return null;
    // Main's tree with the version is the merge only if main has everything the release has but the version.
    if (!ok('merge-base', '--is-ancestor', `${commit}^`, main)) {
      // A candidate's release carries its fix: merged as any branch is, tested as any branch is (merge-to-main).
      if (!ok('merge-base', '--is-ancestor', `${commit}^`, 'refs/remotes/origin/main')) {
        return `it carries a fix main does not have: merge its candidate branch (candidate/${tag}) with merge-to-main in its worktree, and the version comes with it`;
      }
      return `main here lacks commits of origin's main that the release has (pushed from elsewhere): bring them into main first, then pnpm release --into-main`;
    }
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
      // Where main is checked out (the main checkout), it moves by a fast-forward there; else its ref alone.
      const why = fastForward('main', merge, main);
      if (why === 'moved') continue;
      return why;
    } finally {
      unlock();
    }
  }
  return 'main kept moving while it was being merged into';
}

try {
  git('fetch', '--quiet', '--prune', '--tags', 'origin', 'main', '+refs/heads/candidate/*:refs/remotes/origin/candidate/*');
} catch {
  fail('could not ask origin for its main, candidates and tags (git says why, above): a release is made from them');
}
// Release and candidate branches on origin already in its main: their work is done, so they go. A release branch is
// only what started the release's workflows (0228), and the Release workflow deletes it once it has published; a
// candidate's fix is in main once merge-to-main has brought it and main is pushed (0237). The tags keep the commits.
// Not the newest release's branch: merged into main at once, it may still be under way (its Check, then the Release
// workflow, which deletes it once published).
function prune() {
  const main = git('rev-parse', 'refs/remotes/origin/main');
  const done = git('ls-remote', '--heads', 'origin', 'refs/heads/release/*', 'refs/heads/candidate/*')
    .split('\n').filter(Boolean).map((l) => l.split('\t'))
    .filter(([sha, ref]) => ref !== `refs/heads/release/${last}` && ok('merge-base', '--is-ancestor', sha, main))
    .map(([, ref]) => ref.slice('refs/heads/'.length));
  if (!done.length) return;
  if (dry) return console.log(`release: would delete ${done.join(', ')} on origin (in its main already)`);
  if (ok('push', '--quiet', 'origin', ...done.map((b) => `:refs/heads/${b}`))) console.log(`release: deleted ${done.join(', ')} on origin (in its main already)`);
  else console.log(`release: could not delete ${done.join(', ')} on origin (in its main already); nothing else depends on it`);
}

// The newest version tag: what the next must be above, and what --into-main merges.
const last = git('tag', '--list', 'v*', '--sort=-v:refname').split('\n').filter(Boolean)[0];
prune();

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

// The commit to release: of origin's main, so it is main's history, pushed, and tested there; or of a candidate
// branch pushed to origin (candidate/v<version>, 0237): a commit of main with a fix on top, tested as it is.
const tip = git('rev-parse', 'refs/remotes/origin/main');
const fixing = args.includes('--fix');
const onMain = (sha) => ok('merge-base', '--is-ancestor', sha, tip);
const candidates = git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin/candidate/').split('\n').filter(Boolean);
const candidateOf = (sha) => candidates.find((ref) => ok('merge-base', '--is-ancestor', sha, ref))?.slice('refs/remotes/origin/'.length);
let commit;
if (at) {
  try {
    commit = git('rev-parse', '--verify', '-q', `${at}^{commit}`);
  } catch {
    fail(`--at ${at}: there is no such commit here`);
  }
  if (fixing && !onMain(commit)) fail(`${short(commit)} is not on origin's main: a candidate is fixed from the commit of main that was pushed (and failed)`);
  if (!onMain(commit) && !candidateOf(commit)) {
    fail(`${short(commit)} is not on origin's main, nor on a candidate branch pushed to origin: release a commit that is pushed (and tested)`);
  }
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
// The candidate branch for a fix (0237): at the commit of main that failed, in a worktree of its own.
if (fixing) {
  const stateOf = async (sha) => (repo ? problems(await runs(`head_sha=${sha}`), sha) : []);
  if (!commit) {
    const pushed = git('rev-list', '--first-parent', '-n', '10', tip).split('\n').filter((sha) => !inLast(sha));
    const lines = [];
    for (const sha of pushed) {
      const p = await stateOf(sha);
      // A commit pushed with later ones is never tested itself: CI tests the commit a push ends on.
      const said = p.every((x) => x.includes('has not run')) && p.length === WORKFLOWS.length ? 'not tested (pushed with a later commit)' : p.map((x) => x.split(' (')[0]).join('; ') || 'passed';
      lines.push(`  ${short(sha)} ${subject(sha).slice(0, 70)}${repo ? `: ${said}` : ''}`);
    }
    fail([`name the commit of main to fix: pnpm release --fix ${version} --at <commit>. Pushed since ${last ?? 'the start'}:`, ...lines].join('\n'));
  }
  const branch = `candidate/${tag}`;
  if (ok('rev-parse', '-q', '--verify', `refs/heads/${branch}`)) fail(`there is a branch ${branch} here already`);
  if (git('ls-remote', '--heads', 'origin', `refs/heads/${branch}`)) fail(`origin has a branch ${branch} already`);
  const p = await stateOf(commit);
  const where = join(resolve(git('rev-parse', '--path-format=absolute', '--git-common-dir'), '..'), '.claude/worktrees', `candidate-${tag}`);
  if (dry) {
    console.log(`release: would make the branch ${branch} at ${short(commit)} ${subject(commit)}, in a worktree at ${where}`);
    process.exit(0);
  }
  git('worktree', 'add', '-q', '-b', branch, where, commit);
  console.log(
    [
      `release: ${branch} is at ${short(commit)} ${subject(commit)}, in ${where}.`,
      ...(p.length ? ['  What failed on it:', ...p.map((x) => `    - ${x}`)] : []),
      '  Then:',
      `    1. there: pnpm install, the fix, committed (the tests it reaches, as for any change)`,
      `    2. git push -u origin ${branch}: Check, Tauri and Browsers run on it`,
      `    3. once they pass: pnpm release ${version} --at ${branch}`,
      `    4. merge-to-main in that worktree: main gets the fix and the version`,
    ].join('\n'),
  );
  process.exit(0);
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
// A candidate: the commit of main it was made from, and its fixes on top.
const candidate = onMain(commit) ? null : candidateOf(commit);
if (candidate) {
  const base = git('merge-base', commit, tip);
  const fixes = git('log', '--format=%h %s', `${base}..${commit}`).split('\n').filter(Boolean);
  console.log(`release: of ${candidate}: main at ${short(base)} ${subject(base)}, with (${fixes.length}):`);
  for (const l of fixes) console.log(`  ${l.slice(0, 110)}`);
}
const after = git('log', '--first-parent', '--format=%h %s', `${commit}..${tip}`).split('\n').filter(Boolean);
if (after.length) {
  console.log(`release: leaving out what origin's main has after it, for the next release (${after.length}):`);
  for (const l of after.slice(0, 10)) console.log(`  ${l.slice(0, 110)}`);
  if (after.length > 10) console.log(`  … and ${after.length - 10} more`);
}

// The notes (0261): drafted on the first run, for you to write; released with on the next, once the draft's first
// line is gone. In the main checkout, whichever checkout this runs in, and not in git (.gitignore).
// --notes: a file of notes written already, released with as it is; nothing drafted, and the file left where it is.
const notesFile = notesGiven ? resolve(notesGiven) : join(resolve(git('rev-parse', '--path-format=absolute', '--git-common-dir'), '..'), 'release-notes', `${tag}.md`);
const again = `pnpm release ${args.join(' ')}`;
// The commit they were drafted for, beside them: a later run may release a newer one, that more passed CI on.
const draftedFor = notesFile.replace(/\.md$/, '.commit');
if (notesGiven && !existsSync(notesFile)) fail(`--notes ${notesGiven}: there is no such file`);
if (!existsSync(notesFile)) {
  const draft = draftNotes({ git, last, commit, tag, repo });
  if (dry) {
    console.log(`release: would draft the notes in ${notesFile}, to be written before releasing:\n`);
    console.log(draft);
    process.exit(0);
  }
  mkdirSync(join(notesFile, '..'), { recursive: true });
  writeFileSync(notesFile, draft);
  writeFileSync(draftedFor, `${commit}\n`);
  console.log(
    [
      `release: nothing released yet. The notes are drafted in ${notesFile}, from what changed since ${last ?? 'the start'}:`,
      '  write them for the people who will install it (what is new, what to do: the draft lists every merge), delete',
      `  the draft's first line, and run ${again} again.`,
    ].join('\n'),
  );
  process.exit(0);
}
const notes = readFileSync(notesFile, 'utf8').trim();
if (notes.includes(DRAFT_MARK)) fail(`the notes in ${notesFile} are still the draft: write them, delete its first line, and run ${again} again`);
if (!notes) fail(`the notes in ${notesFile} are empty: write them (or delete the file for a new draft), and run ${again} again`);
const drafted = !notesGiven && existsSync(draftedFor) ? readFileSync(draftedFor, 'utf8').trim() : commit;
if (drafted !== commit) {
  // Said once: the next run releases with the notes as they are then.
  if (!dry) writeFileSync(draftedFor, `${commit}\n`);
  const more = ok('merge-base', '--is-ancestor', drafted, commit) ? git('log', '--first-parent', '--format=%h %s', `${drafted}..${commit}`).split('\n').filter(Boolean) : [];
  fail(
    [
      `the notes were drafted for ${short(drafted)}, and this releases ${short(commit)} ${subject(commit)}.`,
      ...(more.length ? [`  What it has besides (${more.length}):`, ...more.map((l) => `    ${l.slice(0, 110)}`)] : ['  It is not a commit after that one: read the notes against what it has.']),
      `  Put what matters of it in ${notesFile}, and run ${again} again.`,
    ].join('\n'),
  );
}

const steps = [
  `release it with the notes in ${notesFile} (${notes.split('\n').length} lines)`,
  `make a commit on ${short(commit)} that sets apps/tauri/package.json's version ${current} → ${version}, and tag it ${tag}`,
  `push it to origin's release/${tag}, and ${tag}, alone: Check runs on it, then, once it passes, the Release workflow`,
  candidate ? `move ${candidate} here to it, for merge-to-main to bring the fix and the version into main` : `merge it into main here, for the version`,
];
if (dry) {
  console.log(['release: would', ...steps.map((s) => `  - ${s}`)].join('\n'));
  process.exit(0);
}

const released = git('commit-tree', treeWith(commit, APP, setVersion(text, version)), '-p', commit, '-m', `Release ${tag}`);
// The notes in the tag's message, below its first line: where the Release workflow takes them from. Verbatim, so a
// Markdown heading (a line that starts with #) is not taken for a comment and dropped.
run(['tag', '-a', tag, '--cleanup=verbatim', '-F', '-', released], { input: `Kuraa ${version}\n\n${notes}\n` });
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
// The notes are in the tag now, and will be on the release's page: the file is done with.
if (!notesGiven) {
  rmSync(notesFile, { force: true });
  rmSync(draftedFor, { force: true });
}
if (candidate) {
  // The branch here moves to the release commit (where it is the commit released), so merging it brings both.
  const here = ok('rev-parse', '-q', '--verify', `refs/heads/${candidate}`) ? git('rev-parse', `refs/heads/${candidate}`) : null;
  const why = here === commit ? fastForward(candidate, released, commit) : `it is not at ${short(commit)} here`;
  console.log(
    why
      ? `release: ${tag} is out. ${candidate} was not moved to it (${why}): merge ${short(released)} into main with the fix (git merge --ff-only ${short(released)} on ${candidate}, then merge-to-main)`
      : `release: ${tag} is out, and ${candidate} is at it here. Its fix is not in main yet: merge it with merge-to-main in its worktree, and the version comes with it`,
  );
  process.exit(0);
}
const why = intoMain(tag);
if (why) {
  console.log(`release: ${tag} is out, but main here does not have its version yet: ${why}. Once that is put right: pnpm release --into-main`);
} else {
  console.log(`release: main has ${tag}'s version, merged into it here (push main when you will)`);
}
