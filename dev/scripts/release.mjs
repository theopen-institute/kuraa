// pnpm release <version>: release the desktop app (decisions 0051, 0228, 0237, 0272).
//
// Releases a commit GitHub has tested, and nothing merged after it (0228), from its candidate branch,
// candidate/v<version> (0272). It makes a commit on top of the commit tested that sets the app's version
// (apps/tauri/package.json) and the kits' (their packages' versions from their tables of points since the last release,
// dev/scripts/kit-versions.mjs, 0403 step 7) and changes nothing else, tags it v<version>, and pushes those two alone: the
// commit to candidate/v<version>, and the tag. The push runs the Check workflow on the release commit (Tauri and
// Browsers skip a commit that changes versions alone: its parent passed them); once Check passes, the Release workflow
// (.github/workflows/release.yml) builds, signs and publishes it, installed apps update to it within hours, and origin's
// main is brought to the release commit (0476: a released commit is on main). Main here gets the version, with any fix
// made on the candidate, by merge-to-main in the candidate's worktree (.claude/worktrees/candidate-v<version>), as any
// branch does.
//
// Its notes are written before it is released (0261). The first run drafts them from what changed since the
// last release (dev/scripts/release-notes.mjs) into release-notes/v<version>.md in the main checkout, and stops.
// Write them for the people who will install it, delete the draft's first line, and run the same command
// again: the notes go in the tag's message, and the Release workflow publishes them as the release's.
//
//   pnpm release --candidate 0.2.0           candidate/v0.2.0 at main's tip here, in a worktree of its own, and
//                                            pushed: Check, Tauri and Browsers run on it, in runs of their own that
//                                            pushes to main do not cancel
//   pnpm release --candidate 0.2.0 --at <c>  at that commit of main (here or origin's). One that failed CI already is
//                                            not pushed: commit the fix there (0237), then push it; one that passed
//                                            them all needs no candidate
//   pnpm release 0.2.0                       the tip of origin's candidate/v0.2.0, released on green (0452, 0470):
//                                            at once where CI has passed on it, refused where it failed; while it runs,
//                                            checked now as far as it can be, the notes left on the candidate
//                                            (refs/notes/release), and GitHub releases it once all three pass, nothing
//                                            here needing to be awake. With no candidate: origin's main's tip, once main
//                                            here is pushed, if it passed Check, Tauri and Browsers (on origin's main, 0470, 0478)
//   pnpm release 0.2.0 --at <commit>         that commit, of origin's main or of a candidate pushed there (which must
//                                            have passed them too), released at once
//   pnpm release 0.2.0 --notes <file>        the notes written already, in that file: no draft
//   pnpm release 0.3.0-beta.1                a pre-release: installed apps do not update to it
//   pnpm release 0.2.0 --dry-run             say what would be done, and do nothing
//   pnpm release 0.2.0 --untested            at once, whatever passed on the commit (a flaky browser test, say)
//   pnpm release 0.2.0 --when-green          as pnpm release 0.2.0, but refused where there is no candidate
//   pnpm release 0.2.0 --on-green            what the release-on-green workflow runs as CI finishes on a candidate:
//                                            released where it was asked (--when-green) and all three have passed;
//                                            nothing, said, otherwise
//   pnpm release 0.2.0                       (here, after a release on green) the candidate here brought to it, for
//                                            merge-to-main
//
// A release starts by pushing main here to origin as it is (--candidate, or the first run with no candidate): GitHub runs
// the Release workflow as origin's main has it. Only forward: where origin's main has commits main here lacks, it stops,
// but for a merge the last release made there (0476) of commits main here has.
//
// Each run deletes the candidate branches on origin that its main has already: done with (0228, 0237, 0272).
//
// The kits are held to the last release's (0434 §7): a change to a point that breaks an old component, without the
// point's major and its translation, stops it (dev/scripts/compat.ts, as the Check workflow runs it on every push).
//
// Nothing is done in a working tree but the candidate's: the release commit is made from the tested commit's tree,
// so it can run in any checkout, with anything uncommitted, while other merges go on.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import semver from 'semver';
import { PIN_HOW, sha256, unpinned } from '../../core/git-native/build/pins.mjs';
import { refusal as libgit2Refusal, said as libgit2Said, standing as libgit2Standing } from '../../core/git-native/build/libgit2-security.mjs';
import { kitVersions, rangesNotTaking, withVersion } from './kit-versions.mjs';
import { sayNotes } from './notes-changed.mjs';
import { DRAFT_MARK, draftNotes } from './release-notes.mjs';
import { dueAt } from './transitions.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const APP = 'apps/tauri/package.json';
// What a release waits for on GitHub (release.yml starts once Check passes on the release commit): CI's workflows, by
// the file each is (a run's path), so that their names on GitHub ("CI: Check") can change; said by their short names.
const CI = { Check: 'check.yml', Tauri: 'tauri.yml', Browsers: 'browsers.yml' };
const WORKFLOWS = Object.keys(CI);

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
const sha = (ref) => (ok('rev-parse', '-q', '--verify', `${ref}^{commit}`) ? git('rev-parse', `${ref}^{commit}`) : null);
/**
 * Why the commit would carry no libgit2 (0408), or null: whether its sources.json pins a published build of its own
 * es-git.patch for every platform, both as the commit has them. The host's only git (0346): the Release workflow's
 * builds refuse to go on without it, half an hour in; said here first.
 */
/**
 * How the libgit2 a commit carries stands against its line's security releases (0825): from its es-git.patch and the
 * es-git commit its sources.json names; `unknown` where the network could not say.
 */
const libgit2Security = (c) => libgit2Standing(git('show', `${c}:core/git-native/build/es-git.patch`), undefined, JSON.parse(git('show', `${c}:core/git-native/build/sources.json`)).esGit.commit);
const libgit2Unpinned = (c) => {
  const at = (file) => execFileSync('git', ['show', `${c}:core/git-native/build/${file}`], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] });
  // libgit2.patch since 0832; a commit before it has none.
  let libgit2Patch = null;
  try {
    libgit2Patch = sha256(at('libgit2.patch'));
  } catch { /* none at that commit */ }
  return unpinned(JSON.parse(git('show', `${c}:core/git-native/build/sources.json`)), { patch: sha256(at('es-git.patch')), libgit2Patch });
};

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const untested = args.includes('--untested');
const candidating = args.includes('--candidate');
const atIndex = args.indexOf('--at');
const at = atIndex >= 0 ? args[atIndex + 1] : undefined;
if (atIndex >= 0 && (!at || at.startsWith('--'))) fail('--at takes a commit: pnpm release <version> --at <commit>');
const notesIndex = args.indexOf('--notes');
let notesGiven = notesIndex >= 0 ? args[notesIndex + 1] : undefined;
if (notesIndex >= 0 && (!notesGiven || notesGiven.startsWith('--'))) fail('--notes takes a file: pnpm release <version> --notes <file>');
const version = args.find((a, i) => !a.startsWith('--') && (atIndex < 0 || i !== atIndex + 1) && (notesIndex < 0 || i !== notesIndex + 1));
// Released by GitHub once CI passes (0452): asked for here (--when-green, and since 0470 a release of a candidate with
// nothing else said), done by the workflow (--on-green). whenGreen is settled once it is known whether origin has a
// candidate (below).
const askedWhenGreen = args.includes('--when-green');
const onGreen = args.includes('--on-green');
if ((askedWhenGreen || onGreen) && (candidating || untested || at)) fail('--when-green and --on-green release a candidate\'s tip, once CI has passed on it: not with --candidate, --at or --untested');
if (onGreen && notesGiven) fail('--on-green takes the notes left with --when-green, not --notes');
/** Where the notes of a release asked for on green are kept: a note on a commit of its candidate (0452). */
const NOTES_REF = 'refs/notes/release';
/** A note's first line, naming the release it asks for; the notes follow, after a blank line. */
const intentHead = (t) => `Kuraa-Release: ${t}`;

/** A tree: base's, with each file at its path holding its text. Made in an index of its own: no working tree is touched. */
function treeWith(base, files) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-release-'));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index') };
    run(['read-tree', base], { env });
    for (const [path, text] of Object.entries(files)) {
      const blob = run(['hash-object', '-w', '--stdin'], { input: text });
      const mode = git('ls-tree', base, '--', path).split(/\s/)[0] || '100644';
      run(['update-index', '--add', '--cacheinfo', `${mode},${blob},${path}`], { env });
    }
    return run(['write-tree'], { env });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Where branch is checked out, if anywhere. */
const checkoutOf = (branch) =>
  git('worktree', 'list', '--porcelain')
    .split('\n\n')
    .map((b) => b.split('\n'))
    .find((b) => b.includes(`branch refs/heads/${branch}`))?.[0]
    ?.slice('worktree '.length);

/** Moves branch from `from` to `to`, a commit after it: by a fast-forward where it is checked out, else its ref alone. Returns why it could not, or null. */
function fastForward(branch, to, from) {
  const checkout = checkoutOf(branch);
  if (git('rev-parse', `refs/heads/${branch}`) !== from) return `it is not at ${short(from)} here`;
  if (!checkout) return ok('update-ref', '-m', `release: ${branch}`, `refs/heads/${branch}`, to, from) ? null : 'it moved meanwhile';
  if (ok('-C', checkout, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')) return `its checkout (${checkout}) has a merge under way`;
  if (run(['-C', checkout, 'status', '--porcelain', '--untracked-files=no'])) return `its checkout (${checkout}) has uncommitted changes`;
  try {
    run(['-C', checkout, 'merge', '--ff-only', '-q', to], { stdio: 'pipe' });
  } catch (e) {
    return `its checkout (${checkout}) would not fast-forward: ${String(e.stderr ?? e.message).trim()}`;
  }
  return null;
}

try {
  git('fetch', '--quiet', '--prune', '--tags', 'origin', 'main', '+refs/heads/candidate/*:refs/remotes/origin/candidate/*');
} catch {
  fail('could not ask origin for its main, candidates and tags (git says why, above): a release is made from them');
}
// The newest version tag: what the next must be above.
const last = git('tag', '--list', 'v*', '--sort=-v:refname').split('\n').filter(Boolean)[0];

// Candidate branches on origin already in its main: their fix and version are in main, so they go (the Release
// workflow deletes a candidate's once it has published, too). release/* are what releases were pushed to before 0272.
// The tags keep the commits. Not the newest release's: its Release workflow may still be under way. Nor a candidate
// not yet released: since main is pushed as a release starts (0416), one with no fix yet is in origin's main at once.
(function prune() {
  const main = git('rev-parse', 'refs/remotes/origin/main');
  const released = (ref) => !ref.startsWith('refs/heads/candidate/') || Boolean(git('tag', '--list', ref.slice('refs/heads/candidate/'.length)));
  const done = git('ls-remote', '--heads', 'origin', 'refs/heads/release/*', 'refs/heads/candidate/*')
    .split('\n').filter(Boolean).map((l) => l.split('\t'))
    .filter(([s, ref]) => !ref.endsWith(`/${last}`) && released(ref) && ok('merge-base', '--is-ancestor', s, main))
    .map(([, ref]) => ref.slice('refs/heads/'.length));
  if (!done.length) return;
  if (dry) return console.log(`release: would delete ${done.join(', ')} on origin (in its main already)`);
  if (ok('push', '--quiet', 'origin', ...done.map((b) => `:refs/heads/${b}`))) console.log(`release: deleted ${done.join(', ')} on origin (in its main already)`);
  else console.log(`release: could not delete ${done.join(', ')} on origin (in its main already); nothing else depends on it`);
})();

// A version exactly as semver writes one (not v1.2.3, nor build metadata), compared as semver does.
if (!version || semver.valid(version) !== version) fail('give the version to release, as 1.2.3 (or 1.2.3-beta.1 for a pre-release)');
const tag = `v${version}`;

// The candidate branch (0272): here, in a worktree of its own; and on origin, where CI runs on it.
const branch = `candidate/${tag}`;
const mainCheckout = resolve(git('rev-parse', '--path-format=absolute', '--git-common-dir'), '..');
const where = join(mainCheckout, '.claude/worktrees', `candidate-${tag}`);
const pushedCandidate = sha(`refs/remotes/origin/${branch}`);
// On green (0470): a candidate's release, with no commit, --untested or --candidate said, as the workflow's is not.
const whenGreen = askedWhenGreen || (Boolean(pushedCandidate) && !onGreen && !candidating && !untested && !at);
// The notes (0261), as written for the release: in the main checkout, whichever checkout this runs in, and not in git.
const draftNotesFile = join(mainCheckout, 'release-notes', `${tag}.md`);

const tagOnOrigin = Boolean(git('ls-remote', '--tags', 'origin', `refs/tags/${tag}`));
if (tagOnOrigin && onGreen) {
  console.log(`release: ${tag} is released already: nothing to do`);
  process.exit(0);
}
// Released on green (0452): its release commit tagged on origin, on the candidate there, or after the candidate here
// (origin's goes once the release is published); brought here, for merge-to-main to bring the version (and any fix) into
// main, as after a release made here.
const releasedAt = tagOnOrigin ? sha(`refs/tags/${tag}`) : null;
const candidateHere = sha(`refs/heads/${branch}`);
// Or one main here lacks with no candidate here nor on origin (published, its branch gone there, and released elsewhere).
const lackedHere = (c) => !ok('merge-base', '--is-ancestor', c, 'refs/heads/main');
if (releasedAt && !candidating && !at && !askedWhenGreen && (releasedAt === pushedCandidate || (candidateHere && ok('merge-base', '--is-ancestor', candidateHere, releasedAt)) || (!candidateHere && !pushedCandidate && lackedHere(releasedAt)))) {
  if (dry) {
    console.log(`release: ${tag} is out (released on green, or from another checkout); would bring ${branch} here to it (${short(releasedAt)}), for merge-to-main`);
    process.exit(0);
  }
  const why = bringHere(releasedAt, candidateHere ?? git('rev-parse', `${releasedAt}^`));
  // The notes are in the tag, and on the release's page: the file is done with.
  rmSync(draftNotesFile, { force: true });
  rmSync(draftNotesFile.replace(/\.md$/, '.commit'), { force: true });
  console.log(
    why
      ? `release: ${tag} is out (released on green, or from another checkout). ${branch} here was not moved to it (${why}): bring ${short(releasedAt)} onto it (git merge --ff-only ${short(releasedAt)}), then merge-to-main there`
      : `release: ${tag} is out (released on green, or from another checkout), and ${branch} is at it here, in ${checkoutOf(branch) ?? where}. Main gets the version (and any fix) by merge-to-main there (pnpm install first)`,
  );
  process.exit(0);
}
if (git('tag', '--list', tag)) fail(`${tag} is a tag already`);
if (tagOnOrigin) fail(`${tag} is a tag on origin already`);

/** The candidate here at the release commit, made after `tested`, for merge-to-main to bring it into main. Why it could not be, or null. */
function bringHere(released, tested) {
  if (!sha(`refs/heads/${branch}`)) {
    try {
      run(['worktree', 'add', '-q', '-b', branch, where, released], { stdio: 'pipe' });
      return null;
    } catch (e) {
      return `the worktree could not be made: ${String(e.stderr ?? e.message).trim()}`;
    }
  }
  if (sha(`refs/heads/${branch}`) === released) return null;
  return fastForward(branch, released, tested);
}

/**
 * The notes a release on green was asked with (0452), and the commit they were left on: on the candidate's tip or a
 * commit before it on the candidate (a fix pushed after the asking is released with them), back to where it left main.
 * Null where it was not asked.
 */
function intentFor(tip) {
  ok('fetch', '--quiet', 'origin', `+${NOTES_REF}:${NOTES_REF}`);
  const base = ok('merge-base', tip, 'refs/remotes/origin/main') ? git('merge-base', tip, 'refs/remotes/origin/main') : null;
  const head = `${intentHead(tag)}\n`;
  for (const c of git('rev-list', '--first-parent', '-n', '100', tip).split('\n').filter(Boolean)) {
    const text = ok('notes', `--ref=${NOTES_REF}`, 'show', c) ? run(['notes', `--ref=${NOTES_REF}`, 'show', c], { stdio: 'pipe' }) : '';
    if (text.startsWith(head) || text === head.trim()) return { at: c, notes: text.slice(head.length).trim() };
    if (c === base) break;
  }
  return null;
}

/** The notes left on commit c and pushed (0452), over any left there before; true once origin has them. */
function leaveIntent(c, text) {
  // Notes of other releases may be on origin's ref: taken first, so the push only adds (tried again if it moved).
  for (let i = 0; i < 3; i++) {
    ok('fetch', '--quiet', 'origin', `+${NOTES_REF}:${NOTES_REF}`);
    run(['notes', `--ref=${NOTES_REF}`, 'add', '-f', '-F', '-', c], { input: text });
    if (ok('push', '--quiet', 'origin', `${NOTES_REF}:${NOTES_REF}`)) return true;
  }
  return false;
}

// The workflow's run (0452): nothing where none was asked for, or there is no candidate; the notes asked with, taken.
let intent = null;
if (onGreen) {
  if (!pushedCandidate) {
    console.log(`release: origin has no ${branch}: nothing to release on green`);
    process.exit(0);
  }
  // A candidate starts at a commit of main (0272), fixes on it after (0237): one that starts elsewhere (a branch of
  // its own history, or of a branch main never took) is not released by GitHub with the owner's token. Its first
  // parents followed back to a commit origin's main has, within as many as a candidate's notes are looked for in.
  const base = git('rev-list', '--first-parent', '-n', '100', pushedCandidate).split('\n').filter(Boolean).find((c) => ok('merge-base', '--is-ancestor', c, 'refs/remotes/origin/main'));
  if (!base) fail(`origin's ${branch} (${short(pushedCandidate)}) does not start from a commit of origin's main: not released on green. Release it from the main checkout (pnpm release ${version}), or make the candidate again from main (pnpm release --candidate ${version})`);
  intent = intentFor(pushedCandidate);
  if (!intent) {
    console.log(`release: ${tag} was not asked to be released on green (pnpm release ${version} --when-green): nothing to do`);
    process.exit(0);
  }
  if (!intent.notes) fail(`the notes left for ${tag} on ${short(intent.at)} are empty: ask again (pnpm release ${version} --when-green) with notes written`);
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-release-notes-'));
  notesGiven = join(dir, `${tag}.md`);
  writeFileSync(notesGiven, `${intent.notes}\n`);
}
if (whenGreen && !pushedCandidate) fail(`origin has no ${branch} to release on green: make it first (pnpm release --candidate ${version}), with any fix pushed there`);

// A release starts by pushing main here to origin, as it is (the owner, 2026-12-05, and 0478: then the candidate is made
// from that commit). Between releases main is pushed when the owner wants it tested. The Release workflow is started by
// Check's run on a candidate (workflow_run), and GitHub runs it as origin's main has it (0.23.2's iOS job lacked a step
// main had added). The candidate is where the release is tested and fixed. Started with --candidate, or with no candidate
// made yet; only forward (ci-main.mjs's pushMain: over the merge a published release made there, 0476, never past a
// commit main here lacks).
// A candidate is pushed before main, so that main's runs of CI, at the same commit, find it there and leave the testing to
// its own (1031): here main is only looked at, and pushed once the candidate is.
/** Main here pushed to origin, or (`look`) only what stands in its way. */
async function mainToOrigin(look) {
  const { pushMain } = await import('./ci-main.mjs');
  const r = pushMain({ dry: dry || look });
  if (r.state === 'behind') {
    fail(
      r.released.length
        ? `origin's main has ${r.released.join(', ')}, which main here lacks: pnpm release ${r.released[0].slice(1)} brings it here, for merge-to-main there; then run this again`
        : `origin's main has commits main here lacks (${r.commits.slice(0, 3).map(short).join(', ')}${r.commits.length > 3 ? ', …' : ''}): bring them into main first (a branch at them, merged by merge-to-main), then run this again`,
    );
  }
  const over = r.over ? `, over the merge${r.over > 1 ? 's' : ''} a release made there (of commits main here has)` : '';
  if (look && !dry) return;
  if (r.state === 'would') console.log(`release: would push main (${r.n} commits) to origin, as a release starts${over}`);
  else if (r.state === 'pushed') console.log(`release: pushed main (${r.n} commits) to origin, as a release starts${over}`);
  else if (r.state === 'refused') fail(`could not push main to origin (${r.why}): push it, then run this again`);
}
if (candidating || !pushedCandidate) await mainToOrigin(candidating);

// The commit to release: of origin's main, so it is main's history, pushed, and tested there; or of a candidate
// branch pushed to origin: a commit of main, perhaps with a fix on top, tested as it is.
const tip = git('rev-parse', 'refs/remotes/origin/main');
const mainHere = sha('refs/heads/main');
const onMain = (s) => ok('merge-base', '--is-ancestor', s, tip);
const onMainHere = (s) => Boolean(mainHere) && ok('merge-base', '--is-ancestor', s, mainHere);
const candidates = git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin/candidate/').split('\n').filter(Boolean);
const candidateOf = (s) => candidates.find((ref) => ok('merge-base', '--is-ancestor', s, ref))?.slice('refs/remotes/origin/'.length);
let commit;
if (at) {
  commit = sha(at) ?? fail(`--at ${at}: there is no such commit here`);
  if (candidating && !onMain(commit) && !onMainHere(commit)) fail(`${short(commit)} is not on main, here or origin's: a candidate starts at a commit of main`);
  if (!candidating && !onMain(commit) && !candidateOf(commit)) {
    fail(`${short(commit)} is not on origin's main, nor on a candidate branch pushed to origin: release a commit that is pushed (and tested)`);
  }
} else if (candidating) {
  commit = mainHere ?? fail('there is no main here to make a candidate from: --at <commit>');
} else if (pushedCandidate) {
  commit = pushedCandidate;
} else {
  // No candidate (0470): main's tip, pushed above, as CI tested it after the last merge (the search back through
  // main's runs for the newest that passed, 0228, went: CI runs on main's newest push alone, and a commit of main is
  // released only as main here has it last).
  commit = tip;
}
// A commit the last release has already is no release: nothing in it is new.
const inLast = (s) => Boolean(last) && ok('merge-base', '--is-ancestor', s, `${last}^{commit}`);
if (commit && inLast(commit)) fail(`${short(commit)} is in ${last} already: release a commit of main after it`);

// Tested on GitHub: Check, the desktop app's tests and the browser tests passed on it. The release commit changes
// only the version: Check runs on it, and starts the release. Asked of GitHub's API, for a repository there;
// --untested releases all the same (a flaky browser test, say).
const repo = process.env.KURAA_RELEASE_REPO ?? /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git('remote', 'get-url', 'origin'))?.[1];
const API = process.env.GITHUB_API_URL ?? 'https://api.github.com';
/** What stops sha being released, by the runs of WORKFLOWS on pushes (to main or to a candidate: the same commit). */
function problems(runs, s) {
  const out = [];
  for (const name of WORKFLOWS) {
    // The latest run of each (a re-run is a later attempt of the same run). Where a candidate had runs of its own, those
    // alone: main's, at the same commit, left the testing to them (1031).
    const all = runs.filter((x) => x.path === `.github/workflows/${CI[name]}` && x.head_sha === s);
    const own = all.filter((x) => x.head_branch?.startsWith('candidate/'));
    const r = (own.length ? own : all).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    if (!r) out.push(`${name} has not run on it (push it, and wait for its workflows)`);
    else if (r.status !== 'completed') out.push(`${name} is still running on it (${r.html_url})`);
    else if (r.conclusion !== 'success') out.push(`${name} ${r.conclusion === 'failure' ? 'failed' : `ended ${r.conclusion}`} on it (${r.html_url}): fix it, or re-run it if it was flaky`);
  }
  return out;
}
// Asked with a token where there is one (GITHUB_TOKEN, GH_TOKEN, or gh's own): unauthenticated, GitHub allows 60
// requests an hour to this computer's address, all its chats' together, and answers 403 once they are spent.
const token = (() => {
  if (process.env.GITHUB_TOKEN || process.env.GH_TOKEN) return process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined;
  } catch {
    return undefined;
  }
})();
async function runs(query) {
  try {
    const headers = { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
    const res = await globalThis.fetch(`${API}/repos/${repo}/actions/runs?${query}&event=push&per_page=100`, { headers });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return (await res.json()).workflow_runs;
  } catch (e) {
    return fail(`could not ask GitHub how it was tested (${e.message}): try again, or release with --untested`);
  }
}

/**
 * What GitHub says of RELEASE_PUSH_TOKEN, the secret release-on-green pushes with (0452): { missing } where the repository
 * has none, { old } where it was set over 11 months ago, {} where it is there; null where it cannot be asked (no
 * repository, or a token that may not read the repository's secrets' names).
 */
async function pushTokenSaid() {
  if (!repo || !token) return null;
  try {
    // The list, not the secret by name: that answers 404 both where it is missing and where it may not be read.
    const res = await globalThis.fetch(`${API}/repos/${repo}/actions/secrets?per_page=100`, { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const list = (await res.json()).secrets;
    if (!Array.isArray(list)) return null;
    const secret = list.find((s) => s.name === 'RELEASE_PUSH_TOKEN');
    if (!secret) return { missing: `${repo} has no RELEASE_PUSH_TOKEN secret, which GitHub releases on green with` };
    const set = Date.parse(secret.updated_at);
    const days = Math.floor((Date.now() - set) / 86_400_000);
    return days > 335 ? { old: `RELEASE_PUSH_TOKEN was set ${days} days ago, and a fine-grained token lasts a year at most: make a new one and set it (docs/wiki/Releasing.md) before it runs out, or this release waits for nothing` } : {};
  } catch {
    return null;
  }
}

// A candidate (0272): the branch at a commit of main, in a worktree of its own, pushed for CI to test in runs that
// pushes to main do not cancel. Not pushed if CI failed on the commit already: the fix is committed first (0237).
if (candidating) {
  if (sha(`refs/heads/${branch}`)) fail(`there is a branch ${branch} here already`);
  if (pushedCandidate) fail(`origin has a branch ${branch} already`);
  // Not pinned: the candidate is made all the same, the pin to be committed on it (as a fix is, 0237).
  const pin = libgit2Unpinned(commit);
  const pinSaid = pin ? [`  libgit2 is not pinned for it (${pin}): ${PIN_HOW}, and commit the pin on ${branch} before releasing (0408).`] : [];
  // Behind a security release a libgit2-sys carries (0825): said here, refused at the release.
  const behind = libgit2Refusal(await libgit2Security(commit));
  if (behind) pinSaid.push(`  ${behind}; then commit the pin on ${branch} before releasing.`);
  const p = repo ? problems(await runs(`head_sha=${commit}`), commit) : null;
  if (p && !p.length && !pin) {
    console.log(`release: ${short(commit)} ${subject(commit)} has passed ${WORKFLOWS.join(', ')} already: no candidate needed. pnpm release ${version} --at ${short(commit)}`);
    process.exit(0);
  }
  const failed = p?.filter((x) => / failed on it/.test(x)) ?? [];
  // How CI stands on origin's main (0470, 0478): what fails there is what will fail on the candidate, and it says since which merges.
  if (repo) {
    const said = await import('./ci-main.mjs').then(
      ({ ciMainReport }) => ciMainReport({ repo, api: API, root: ROOT }),
      () => null,
    ).catch((e) => [`could not ask GitHub (${e.message})`]);
    if (said) console.log([`release: CI on main, as merged here (0470):`, ...said.map((l) => `  ${l}`)].join('\n'));
  }
  if (dry) {
    console.log([`release: would make ${branch} at ${short(commit)} ${subject(commit)}, in a worktree at ${where}${failed.length ? '' : ', and push it'}`, ...pinSaid].join('\n'));
    process.exit(0);
  }
  git('worktree', 'add', '-q', '-b', branch, where, commit);
  if (!failed.length && !ok('push', '--quiet', '-u', 'origin', branch)) fail(`${branch} is made, in ${where}, but the push was refused (git says why, above): push it from there, then main`);
  await mainToOrigin(false);
  console.log(
    [
      `release: ${branch} is at ${short(commit)} ${subject(commit)}, in ${where}${failed.length ? '' : `, and pushed: ${WORKFLOWS.join(', ')} run on it`}.`,
      ...(failed.length
        ? ['  What failed on it:', ...failed.map((x) => `    - ${x}`), `  Commit the fix there (pnpm install first; the tests it reaches, as for any change), then: git push -u origin ${branch}`]
        : [`  Something fails? Commit the fix there (pnpm install first), and push it.`]),
      ...pinSaid,
      `  Once they pass: pnpm release ${version}. Then merge-to-main in that worktree brings the version (and any fix) into main.`,
    ].join('\n'),
  );
  process.exit(0);
}

// On green (0452): what is still to pass, where nothing has failed: waited for, not refused.
let waiting = [];
if (repo && !untested) {
  const p = problems(await runs(`head_sha=${commit}`), commit);
  const pending = p.filter((x) => / is still running on it| has not run on it/.test(x));
  if ((whenGreen || onGreen) && p.length && pending.length === p.length) waiting = pending;
  else if (onGreen && p.length) {
    console.log([`release: ${tag} not released on green: ${short(commit)} has not passed every workflow:`, ...p.map((x) => `  - ${x}`), '  Fix it on the candidate and push, or re-run what was flaky: it is released once all three pass.'].join('\n'));
    process.exit(0);
  } else if (p.length) {
    // Main's tip, with no candidate (0470): where it failed on main, or is still being tested there.
    const instead = !pushedCandidate && !at
      ? [`  (pnpm release --candidate ${version} makes a candidate of it, to fix and test in runs of its own: node dev/scripts/ci-main.mjs says what failed on main, and since which merges; --untested releases it all the same)`]
      : ['  (--untested releases all the same)'];
    fail([`${short(commit)}, the commit to release, has not passed every workflow:`, ...p.map((x) => `  - ${x}`), ...instead].join('\n'));
  }
  if (onGreen && waiting.length) {
    console.log([`release: ${tag} waits for CI on ${short(commit)}:`, ...waiting.map((x) => `  - ${x}`)].join('\n'));
    process.exit(0);
  }
}
// The release commit goes on the candidate, after what was tested there: never beside it.
if (pushedCandidate && commit !== pushedCandidate) fail(`origin's ${branch} is at ${short(pushedCandidate)}, not ${short(commit)}: release its tip (pnpm release ${version}), or delete it first`);
// Never without libgit2, tested or not (--untested passes over CI, not this).
const pin = libgit2Unpinned(commit);
if (pin) fail(`${short(commit)} would carry no libgit2: ${pin}. It is the host's only git (0346), so it is not released without it: ${PIN_HOW}, commit the pin (on the candidate, or merged into main), and release that (0408)`);
// Nor one behind a security release of its line that a libgit2-sys carries (0825); where none carries it yet, or the
// network cannot say, said and gone on.
const libgit2Now = await libgit2Security(commit);
const libgit2Behind = libgit2Refusal(libgit2Now);
if (libgit2Behind) fail(`${short(commit)}: ${libgit2Behind}, commit it, and release that`);
if (libgit2Now?.unknown || libgit2Now?.security?.length) console.log(`release: ${libgit2Said(libgit2Now)}`);

const text = git('show', `${commit}:${APP}`);
const current = JSON.parse(text).version;
const floor = last && semver.valid(last.slice(1)) && semver.gt(last.slice(1), current) ? last.slice(1) : current;
if (semver.lte(version, floor)) fail(`${version} is not above the app's version now, ${floor}: installed apps update only to a higher one`);

console.log(`release: releasing ${short(commit)} ${subject(commit)}`);
// Whether copies of the last release will take this one's code alone, or the whole app, and why (0280).
console.log(
  await import('../../apps/tauri/scripts/shell-since.mjs').then(
    ({ sayShellSince }) => sayShellSince(last, commit, ROOT),
    (e) => `release: could not tell whether the shell changed since ${last} (${String(e.message ?? e).split('\n')[0]})`,
  ),
);
// Fixes made on a candidate: what main, here or origin's, does not have.
const fixes = git('log', '--format=%h %s', commit, '--not', tip, ...(mainHere ? [mainHere] : [])).split('\n').filter(Boolean);
if (fixes.length) {
  console.log(`release: with fixes main does not have (${fixes.length}):`);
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
const notesFile = notesGiven ? resolve(notesGiven) : draftNotesFile;
const again = `pnpm release ${args.join(' ')}`;
/** Whether Kuraa Notes goes out too (1038), or what it shares with Kuraa changed without it; said, never in the way. */
const sayNotesApp = (notes) => {
  try {
    for (const l of sayNotes({ git, commit, notes })) console.log(l);
  } catch (e) {
    console.log(`release: could not tell what changed for Kuraa Notes (${String(e.message ?? e).split('\n')[0]})`);
  }
};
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
  sayNotesApp(draft);
  // Code kept for a transition that may go once this is out (0754): said, for a branch of its own after the release.
  const goes = dueAt(version);
  console.log(
    [
      `release: nothing released yet. The notes are drafted in ${notesFile}, from what changed since ${last ?? 'the start'}:`,
      '  write them for the people who will install it (what is new, what to do: the draft lists every merge), delete',
      `  the draft's first line, and run ${again} again.`,
      ...(goes.length ? [`Transitions that may go once ${tag} is out (0754; node dev/scripts/transitions.mjs --due):`, ...goes.map((t) => `  ${t.record}  ${t.at}  ${t.said}`)] : []),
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

sayNotesApp(notes);

// The kits' versions (0403, step 7): from their tables of points, since the last release. A major waits for the
// repository's peer ranges of the kit to take it (set on the candidate, with the kit's version, by hand).
const readAt = (rev, path) => (ok('cat-file', '-e', `${rev}:${path}`) ? git('show', `${rev}:${path}`) : null);
const kits = kitVersions(readAt, last ?? null, commit);
const untaken = kits.flatMap((k) => rangesNotTaking(readAt, commit, k.name, k.to).map((r) => `${k.name} ${k.to}: ${r}`));
if (untaken.length) fail([`the kits' versions go to a new major, which these peer ranges do not take: set them (and the kit's version) on the candidate, and release that:`, ...untaken.map((u) => `  ${u}`)].join('\n'));
// The kits' declarations and points against the last release's (0434 §7, dev/scripts/compat.ts): what breaks an old
// component without a major and its translation stops the release. Both as git has them (contracts/compat/declarations/), nothing
// built: the Check workflow, which passed on the commit, holds them to be its kits' own.
if (last) {
  try {
    execFileSync('pnpm', ['exec', 'tsx', 'dev/scripts/compat.ts', '--release', last, commit], { cwd: ROOT, stdio: 'inherit' });
  } catch {
    fail(`the kits at ${short(commit)} break an old component against ${last}'s (above, 0434 §7): make the change a point's major, its old declarations kept beside the new and served through a translation (0434 §2, §4), on the candidate, and release that`);
  }
}
const kitsMoved = kits.filter((k) => k.from !== k.to);
const kitFiles = Object.fromEntries(kitsMoved.map((k) => [k.pkg, withVersion(git('show', `${commit}:${k.pkg}`), k.to)]));
for (const k of kitsMoved) console.log(`release: ${k.name}'s ${k.from} → ${k.to} (${k.why.join(', ')})`);

// Asked for on green (0452), CI still running: everything that can be checked is, above; the notes are left on the
// candidate, for the release-on-green workflow to release it with them once all three pass. Nothing else is made.
if (whenGreen && waiting.length) {
  const said = [`release: ${tag} will be released by GitHub once CI passes on ${branch} (now ${short(commit)}), with these notes. Still to pass:`, ...waiting.map((x) => `  - ${x}`)];
  if (dry) {
    console.log([...said, `release: would leave the notes on ${short(commit)} (${NOTES_REF}) and push them`].join('\n'));
    process.exit(0);
  }
  // The token the workflow pushes the release with (0452): one GitHub has not got, or a year old (a fine-grained token
  // lasts a year at most), would hold the release with nothing here awake to see it. Asked where this may (an admin's).
  const tokenSaid = await pushTokenSaid();
  if (tokenSaid?.missing) fail(`${tokenSaid.missing}: nothing was asked. Add it (docs/wiki/Releasing.md), or run pnpm release ${version} here again once CI has passed`);
  if (!leaveIntent(commit, `${intentHead(tag)}\n\n${notes}\n`)) fail(`could not push the notes to origin's ${NOTES_REF} (git says why, above): nothing was asked; try again`);
  console.log(
    [
      ...said,
      ...(tokenSaid?.old ? [`  ${tokenSaid.old}`] : []),
      '  Nothing needs this computer meanwhile. A fix pushed to the candidate is released with them too; something that fails',
      `  holds it until it passes. Then, here: pnpm release ${version} brings ${branch} to the release, for merge-to-main.`,
    ].join('\n'),
  );
  process.exit(0);
}
if (onGreen && intent.at !== commit) {
  const since = git('log', '--first-parent', '--format=%h %s', `${intent.at}..${commit}`).split('\n').filter(Boolean);
  console.log(`release: the notes were left on ${short(intent.at)}; pushed to the candidate since (${since.length}):`);
  for (const l of since) console.log(`  ${l.slice(0, 110)}`);
}

const here = sha(`refs/heads/${branch}`);
const steps = [
  `release it with the notes in ${notesFile} (${notes.split('\n').length} lines)`,
  `make a commit on ${short(commit)} that sets apps/tauri/package.json's version ${current} → ${version}${kitsMoved.map((k) => `, ${k.name}'s ${k.from} → ${k.to}`).join('')}, and tag it ${tag}`,
  `push it to origin's ${branch}, and ${tag}, alone: Check runs on it, then, once it passes, the Release workflow`,
  onGreen
    ? `leave ${branch} in the main checkout to its pnpm release ${version}, for merge-to-main to bring it into main`
    : here ? `move ${branch} here to it, for merge-to-main to bring it into main` : `make ${branch} here at it, in ${where}, for merge-to-main to bring it into main`,
];
if (dry) {
  console.log(['release: would', ...steps.map((s) => `  - ${s}`)].join('\n'));
  process.exit(0);
}

const released = git('commit-tree', treeWith(commit, { [APP]: setVersion(text, version), ...kitFiles }), '-p', commit, '-m', `Release ${tag}`);
// The notes in the tag's message, below its first line: where the Release workflow takes them from. Verbatim, so a
// Markdown heading (a line that starts with #) is not taken for a comment and dropped.
run(['tag', '-a', tag, '--cleanup=verbatim', '-F', '-', released], { input: `Kuraa ${version}\n\n${notes}\n` });
// Both or neither: a tag without its commit on origin, or the other way round, is no release.
try {
  git('push', '--atomic', 'origin', `${released}:refs/heads/${branch}`, `refs/tags/${tag}`);
} catch {
  // Refused (git says why, above): nothing reached origin; the tag is still here, and nothing else was changed.
  fail(
    [
      `the push was refused, so nothing is released: origin has neither the release commit nor ${tag}. The tag is still here (nothing else was changed). To take it back:`,
      `    git tag -d ${tag}`,
      `  then put right what stopped it, and release again. Or, with that put right, push it as it is:`,
      `    git push --atomic origin ${released}:refs/heads/${branch} refs/tags/${tag}`,
    ].join('\n'),
  );
}
console.log(`release: pushed ${tag} (${short(released)}: ${short(commit)} with the version). Check tests it, then the Release workflow builds and publishes it (Actions on GitHub shows how it is going).`);
// The notes are in the tag now, and will be on the release's page: the file is done with.
if (!notesGiven) {
  rmSync(notesFile, { force: true });
  rmSync(draftedFor, { force: true });
}
// On GitHub (0452): no checkout of the person's to bring it to; their pnpm release, once it is out, does (above).
if (onGreen) {
  console.log(`release: released on green. In the main checkout, pnpm release ${version} brings ${branch} to it, and merge-to-main there brings it into main.`);
  process.exit(0);
}
// The branch here at the release commit, so merging it brings the version (and any fix) into main.
const why = bringHere(released, commit);
const checkout = checkoutOf(branch) ?? where;
console.log(
  why
    ? `release: ${tag} is out. ${branch} here was not moved to it (${why}): bring ${short(released)} onto it (git merge --ff-only ${short(released)}), then merge-to-main there`
    : `release: ${tag} is out, and ${branch} is at it here, in ${checkout}. Main gets the version${fixes.length ? ' and the fixes' : ''} by merge-to-main there (pnpm install first)`,
);
