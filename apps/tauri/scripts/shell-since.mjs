// Whether a release will be a code-only update, said before it is made (0280): what, since the last release, changed
// what the shell is made from. The fingerprint (shell-fingerprint.mjs) is made from what a build has staged, so only a
// build can say for sure (shell-changes.mjs says it after); this says it from the commits, for `pnpm release` to say
// before the tag is pushed:
//
//   the shell's sources      shell-fingerprint.mjs's SOURCES (but its tests), package-mac.mjs, the app's own pages,
//                            and every file of the repository the pages' bridges are bundled from (build/)
//   what it fetches          fetch-node.mjs (Node's pins), fetch-git.mjs (git's), and stage.mjs (how they are staged)
//   its pins                 apps/tauri/package.json's dependencies (not its version)
//
//   node apps/tauri/scripts/shell-since.mjs <from> [to]      the shell's files changed from one commit to another
import { execFileSync } from 'node:child_process';
import { relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { argv, stdout } from 'node:process';
import { build } from 'esbuild';
import { NOT_THE_SHELL, SOURCES } from './shell-fingerprint.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const APP = 'apps/tauri';

/** The repository's files the pages' bridges are bundled from (stage.mjs builds them), as they are here. */
export async function bridgeSources(root = ROOT) {
  const result = await build({
    entryPoints: [`${root}/${APP}/src/bridge.ts`, `${root}/${APP}/src/updates-bridge.ts`],
    bundle: true,
    write: false,
    metafile: true,
    outdir: 'out',
    platform: 'browser',
    format: 'iife',
    logLevel: 'silent',
  });
  return Object.keys(result.metafile.inputs)
    .map((p) => relative(root, resolve(root, p)).split(sep).join('/'))
    .filter((p) => !p.startsWith('..') && !p.includes('node_modules/'));
}

/** What makes the shell, as git pathspecs (the bridges' sources as this checkout has them). */
export async function shellPaths(root = ROOT) {
  return [
    ...SOURCES,
    `${APP}/scripts/package-mac.mjs`,
    `${APP}/pages`,
    `${APP}/scripts/fetch-node.mjs`,
    `${APP}/scripts/fetch-git.mjs`,
    `${APP}/scripts/stage.mjs`,
    ...(await bridgeSources(root)),
    ...NOT_THE_SHELL.map((p) => `:(exclude)${p}`),
  ];
}

/** The files changed from one commit to another of the repository at `root` that make the shell; and whether apps/tauri's pins changed. */
export async function shellChangedSince(from, to, root = ROOT) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const files = git('diff', '--name-only', from, to, '--', ...(await shellPaths())).split('\n').filter(Boolean);
  // apps/tauri/package.json: its dependencies (markdown-it, the bridges', 0280), not its version, which every release sets.
  const pins = git('diff', '-U0', from, to, '--', `${APP}/package.json`)
    .split('\n')
    .filter((l) => /^[+-]\s/.test(l) && !/"version":|workspace:/.test(l));
  if (pins.length) files.push(`${APP}/package.json (its dependencies)`);
  return files;
}

/** What `pnpm release` says: a code-only update, likely, or a whole-app one and why. */
export async function sayShellSince(last, commit, root = ROOT) {
  if (!last) return 'release: no release before this one: a whole-app update';
  let files;
  try {
    files = await shellChangedSince(last, commit, root);
  } catch (e) {
    // Said, not stopped for: the release does not depend on it.
    return `release: could not tell whether the shell changed since ${last} (${String(e.stderr ?? e.message ?? e).trim().split("\n")[0].slice(0, 120)})`;
  }
  if (!files.length) return `release: nothing the shell is made from changed since ${last}: copies of ${last} will likely take this release's code alone (the build's fingerprint decides)`;
  return [
    `release: likely a whole-app update: what the shell is made from changed since ${last} (${files.length}; the build's fingerprint decides):`,
    ...files.slice(0, 15).map((f) => `  ${f}`),
    ...(files.length > 15 ? [`  … and ${files.length - 15} more`] : []),
  ].join('\n');
}

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  const [from, to = 'HEAD'] = argv.slice(2);
  if (!from) throw new Error('node apps/tauri/scripts/shell-since.mjs <from> [to]');
  stdout.write(`${await sayShellSince(from, to)}\n`);
}
