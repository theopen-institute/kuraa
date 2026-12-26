// Whether Kuraa Notes goes out with a release of Kuraa (dev/scripts/notes-changed.mjs, 1038), as the Release workflow asks
// it: run in a repository made for the test, with the script in it, its answer read from the step's outputs.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { execPath } from 'node:process';
import { expect, it } from 'vitest';

const SCRIPTS = resolve(import.meta.dirname, '../../../dev/scripts');
const FORMAT = resolve(import.meta.dirname, '../../../core/host/src/workspaceFormat.ts');
const LINK = resolve(import.meta.dirname, '../../../core/host/src/peers/link.ts');

const DAY = 86_400;
/** A repository at Kuraa Notes' last release, with the protocol's and the formats' real files; `then` changes it, days later. */
function repository() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-notes-changed-'));
  const start = 1_760_000_000;
  const env = (day: number): NodeJS.ProcessEnv => {
    const e: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'No', GIT_AUTHOR_EMAIL: 'no@example.org', GIT_COMMITTER_NAME: 'No', GIT_COMMITTER_EMAIL: 'no@example.org', GIT_COMMITTER_DATE: `${start + day * DAY} +0000`, GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '' };
    for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete e[k];
    return e;
  };
  const git = (day: number, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: env(day), stdio: 'pipe' });
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  git(0, 'init', '-q', '-b', 'main');
  for (const f of ['notes-changed.mjs', 'release-notes-part.mjs']) {
    mkdirSync(join(dir, 'dev/scripts'), { recursive: true });
    cpSync(join(SCRIPTS, f), join(dir, 'dev/scripts', f));
  }
  write('core/host/src/peers/link.ts', readFileSync(LINK, 'utf8'));
  write('core/host/src/workspaceFormat.ts', readFileSync(FORMAT, 'utf8'));
  write('core/host/src/host.ts', 'the host\n');
  write('apps/notes-mac/App.swift', 'the app\n');
  git(0, 'add', '-A');
  git(0, 'commit', '-qm', 'first');
  return {
    tag: () => git(0, 'tag', 'notes-v0.1.0'),
    /** A file changed by `edit` and committed `day` days after the last release. */
    change(path: string, edit: (text: string) => string, day = 1) {
      let text = '';
      try {
        text = readFileSync(join(dir, path), 'utf8');
      } catch { /* a new one */ }
      const next = edit(text);
      expect(next).not.toBe(text);
      write(path, next);
      git(day, 'add', '-A');
      git(day, 'commit', '-qm', 'a change');
    },
    /** What the workflow is told, the release's notes being `notes`. */
    asked(notes = '- Something new.\n') {
      const [out, file] = [join(dir, '.git/output'), join(dir, '.git/notes.md')];
      writeFileSync(out, '');
      writeFileSync(file, notes);
      const said = execFileSync(execPath, ['dev/scripts/notes-changed.mjs', '--notes', file], { cwd: dir, encoding: 'utf8', env: { ...env(1), GITHUB_OUTPUT: out } });
      return { ...Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map((l) => l.split('='))) as { release: string; since: string }, said };
    },
  };
}

it('stays where only the host it shares with Kuraa changed; goes out where the release’s notes have a section for it with words in it', () => {
  const r = repository();
  expect(r.asked()).toMatchObject({ release: 'true', since: '' });
  r.tag();
  expect(r.asked()).toMatchObject({ release: 'false', since: 'notes-v0.1.0' });
  r.change('core/host/src/host.ts', (t) => `${t}changed\n`);
  r.change('apps/notes-mac/README.md', () => 'about it\n');
  expect(r.asked()).toMatchObject({ release: 'false', since: 'notes-v0.1.0' });
  expect(r.asked('- New.\n\n## Kuraa Notes\n\n**Full Changelog**: x\n').release).toBe('false');
  expect(r.asked('- New.\n\n## Kuraa Notes\n\n- Changes are no longer lost.\n').release).toBe('true');
});

it('goes out where its own code changed: an app’s, or its host’s own', () => {
  for (const path of ['apps/notes-mac/App.swift', 'apps/notes-ios/App.swift', 'core/host/src/notes-host.ts', 'core/host-bare/src/notes.ts']) {
    const r = repository();
    r.tag();
    r.change(path, (t) => `${t}changed\n`);
    const { release, said } = r.asked();
    expect(release).toBe('true');
    expect(said).toContain(path);
  }
});

it('goes out where the copies out there would be cut off: the protocol raised, or a name needed to save in a workspace', () => {
  for (const [path, edit] of [
    ['core/host/src/peers/link.ts', (t: string) => t.replace(/export const PROTOCOL = (\d+);/, (_, n) => `export const PROTOCOL = ${Number(n) + 1};`)],
    ['core/host/src/peers/link.ts', (t: string) => t.replace(/export const ROOM_PROTOCOL = \d+;/, 'export const ROOM_PROTOCOL = 99;')],
    // The line written another way, no longer read: taken as changed.
    ['core/host/src/peers/link.ts', (t: string) => t.replace(/export const PROTOCOL = /, 'export const PROTOCOL: number = ')],
    ['core/host/src/workspaceFormat.ts', (t: string) => t.replace("  'kuraa-fields': '0207',\n", "  'kuraa-fields': '0207',\n  'kuraa-more': '9999',\n")],
  ] as const) {
    const r = repository();
    r.tag();
    r.change(path, edit);
    expect(r.asked().release).toBe('true');
  }
});

it('goes out before TestFlight’s 90 days are up, whatever changed', () => {
  const r = repository();
  r.tag();
  r.change('core/host/src/host.ts', (t) => `${t}changed\n`, 60);
  expect(r.asked().release).toBe('false');
  r.change('core/host/src/host.ts', (t) => `${t}again\n`, 64);
  expect(r.asked().release).toBe('true');
});
