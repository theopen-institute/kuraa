// Whether copies of the last release can take this one's code alone (decisions 0145, 0223), and if
// not, what in the shell changed: so a release that is a whole-app update for everyone is never a
// surprise. It compares this build's shell (shell-fingerprint.mjs) with the one the last release's
// code was made for (its latest.json's `code`), and names the files that differ, from the list each
// release's code manifest carries (its `shellFiles`, code-package.mjs; 0852).
//
//   node scripts/shell-changes.mjs [target]     once staged (pnpm --filter @kuraa-writer/tauri gather)
//
// The last release is where KURAA_UPDATES says (as build.mjs), else this repository's GitHub releases.
// It says so on stdout, and in the run's summary and as a notice on GitHub Actions. It never fails a
// build: a release it cannot reach is said, and that is all.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { argv, env, stdout } from 'node:process';
import { hereTarget, shellFiles, shellFingerprint } from './shell-fingerprint.mjs';
import { UPDATER_KEY } from './code-package.mjs';

/** Where the last release's latest.json is: KURAA_UPDATES, else this repository's GitHub releases. */
export function latestJson(where = (env.KURAA_UPDATES || '').trim()) {
  if (!where) {
    const origin = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
    const m = /github\.com[:/]([\w.-]+)\/([\w.-]+?)(\.git)?$/.exec(origin);
    if (!m) throw new Error(`Say where the releases are (KURAA_UPDATES): ${origin} is not on GitHub`);
    where = `github:${m[1]}/${m[2]}`;
  }
  const gh = /^github:([\w.-]+)\/([\w.-]+)$/.exec(where);
  if (gh) return `https://github.com/${gh[1]}/${gh[2]}/releases/latest/download/latest.json`;
  return `${where.replace(/\/$/, '')}/latest.json`;
}

/** What differs between two shells' files ([path, sha256], as shellFiles gives them). */
export function compareShells(was, now) {
  const before = new Map(was);
  const after = new Map(now);
  return {
    changed: now.filter(([p, h]) => before.has(p) && before.get(p) !== h).map(([p]) => p),
    added: now.filter(([p]) => !before.has(p)).map(([p]) => p),
    removed: was.filter(([p]) => !after.has(p)).map(([p]) => p),
  };
}

/** Paths, each named while there are few; else counted by folder (git alone is hundreds of files). */
export function namePaths(paths, few = 15) {
  if (paths.length <= few) return paths;
  const byFolder = new Map();
  for (const p of paths) {
    const folder = p.split('/').slice(0, 5).join('/');
    byFolder.set(folder, (byFolder.get(folder) ?? 0) + 1);
  }
  return [...byFolder].map(([folder, n]) => (n === 1 ? folder : `${folder}/ (${n} files)`));
}

/**
 * What to say, in Markdown: `last` is the last release's latest.json; `listed`, its shell's files if it
 * published them (else null); `files` and `shell`, this build's.
 */
export function report({ target, version, shell, files, last, listed }) {
  const key = UPDATER_KEY[target];
  const theirs = last?.code?.[key];
  const was = `Copies of Kuraa ${last?.version ?? '(the last release)'} on ${target}`;
  if (!theirs) return { codeOnly: false, text: `${was} take the whole app: that release published no code for this platform.` };
  if (theirs.shell === shell) return { codeOnly: true, text: `${was} can take ${version}'s code alone: its shell is the same (${shell.slice(0, 12)}…).` };
  const head = `${was} take the whole app: the shell changed (${theirs.shell.slice(0, 12)}… → ${shell.slice(0, 12)}…)`;
  if (!listed) return { codeOnly: false, text: `${head}. That release did not publish its shell's files (before 0223), so what changed cannot be said.` };
  const { changed, added, removed } = compareShells(listed, files);
  const lines = [
    ...namePaths(changed).map((p) => `- changed: ${p}`),
    ...namePaths(added).map((p) => `- new: ${p}`),
    ...namePaths(removed).map((p) => `- gone: ${p}`),
  ];
  return { codeOnly: false, text: `${head}, in:\n\n${lines.join('\n') || '- (no file differs: the fingerprint is made another way)'}` };
}

async function getJson(url) {
  const res = await globalThis.fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

// TRANSITION(0852, until 0.34): a release before 0852 listed its shell's files in a file of their own beside its
// code's manifest (Kuraa-<version>-code-<target>.shell.json), not in the manifest.
const shellJsonBeside = (manifest) => getJson(manifest.replace(/\.json$/, '.shell.json')).then((l) => l.files, () => null);

export async function shellChanges(target = hereTarget()) {
  const { version } = JSON.parse(readFileSync(resolve(import.meta.dirname, '../package.json'), 'utf8'));
  const files = shellFiles(target);
  const shell = shellFingerprint(target);
  const last = await getJson(latestJson());
  const manifest = last?.code?.[UPDATER_KEY[target]]?.manifest;
  const listed = manifest ? await getJson(manifest).then((m) => m.shellFiles ?? shellJsonBeside(manifest), () => null) : null;
  return report({ target, version, shell, files, last, listed });
}

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  const target = argv[2] ?? hereTarget();
  try {
    const { codeOnly, text } = await shellChanges(target);
    stdout.write(`${text}\n`);
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `### Updating ${target}\n\n${text}\n`);
    if (env.GITHUB_ACTIONS) stdout.write(`::notice title=${codeOnly ? 'Code-only update' : 'Whole-app update'} (${target})::${text.split('\n')[0]}\n`);
  } catch (e) {
    stdout.write(`shell-changes: the last release could not be compared with: ${e.message}\n`);
  }
}
