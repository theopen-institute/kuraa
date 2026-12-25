// The workspace the browser tests' host serves, made anew: two documents, one version.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E, NOTES } from './env.js';

export function freshWorkspace(): void {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: E2E.dir, encoding: 'utf8' });
  rmSync(E2E.dir, { recursive: true, force: true });
  // Package installs start from nothing too.
  rmSync(join(E2E.dir, '..', 'kuraa-e2e-rdata'), { recursive: true, force: true });
  mkdirSync(E2E.dir, { recursive: true });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shared Host');
  git('config', 'user.email', 'host@example.org');
  writeFileSync(join(E2E.dir, 'notes.md'), NOTES);
  writeFileSync(join(E2E.dir, 'other.md'), '# Other\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
}
