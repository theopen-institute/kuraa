// What a workspace's file says (src/base/workspaceFile.ts, 1065), for the tests to look at, or to set up: by its folder.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { workspaceFileIn, type WorkspaceFile } from '../src/base/workspaceFile.js';
import { stateDirIn } from '../src/base/stateFolder.js';

const fileOf = (dir: string) => workspaceFileIn(stateDirIn(execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: dir, encoding: 'utf8' }).trim()));

function whole(dir: string): WorkspaceFile {
  try {
    return JSON.parse(readFileSync(fileOf(dir), 'utf8')) as WorkspaceFile;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw e;
  }
}

/** One thing it says; null where it does not. */
export const workspaceSaid = <K extends keyof WorkspaceFile>(dir: string, key: K): NonNullable<WorkspaceFile[K]> | null => (whole(dir)[key] as NonNullable<WorkspaceFile[K]> | undefined) ?? null;

/** Say these there, beside what it says. */
export function sayWorkspace(dir: string, said: WorkspaceFile): void {
  const file = fileOf(dir);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ ...whole(dir), ...said }), { mode: 0o600 });
}
