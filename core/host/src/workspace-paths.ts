// Where a workspace path is on the disk (0037): inside the workspace, never in .git (nor a repository's inside it), and
// never through a symbolic link. The host's paths, and the hidden paths of spaces as they may be written (0066, 0136).
// The confinement itself is the kernel's (ConfinedPaths), the one a component reading or writing a workspace file
// itself goes through too (run-kit's readWorkspaceFile, writeWorkspaceFile: 1000 R3); here its refusals are HTTP's.
import { lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { ConfinedPaths } from '@kuraa-writer/kernel/workspace-paths';
import { HttpError } from './base/errors.js';

/** The workspace's paths, as the host resolves them: refused with a 400 (no workspace file's path) or a 403 (through a link). */
export class WorkspacePaths extends ConfinedPaths {
  constructor(dir: string) {
    super(dir, (status, message) => new HttpError(status, message));
  }
}

/**
 * Whether a workspace path is one of these hidden ones, or under one (0066), however it is
 * written (0136): where names ignore case or the form of an accent (macOS, Windows),
 * `PRIVATE/pay.csv` is `private/pay.csv`, and is hidden as it is. Told by the file itself: the
 * two names are the same file there, and two files where names are told apart.
 */
export function isHiddenPath(dir: string, rel: string, hidden: string[]): boolean {
  const fold = (p: string) => p.normalize('NFC').toLowerCase();
  const sameFile = (a: string, b: string) => {
    try {
      const x = lstatSync(a, { bigint: true });
      const y = lstatSync(b, { bigint: true });
      return x.dev === y.dev && x.ino === y.ino;
      // eslint-disable-next-line kuraa/read-not-absent -- what cannot be looked at cannot be read either
    } catch {
      return false;
    }
  };
  return hidden.some((entry) => {
    const h = entry.replace(/\/+$/, '');
    if (rel === h || rel.startsWith(`${h}/`)) return true;
    if (fold(rel) !== fold(h) && !fold(rel).startsWith(`${fold(h)}/`)) return false;
    return sameFile(resolve(dir, h), resolve(dir, rel.split('/').slice(0, h.split('/').length).join('/')));
  });
}
