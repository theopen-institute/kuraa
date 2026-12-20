// What a provider of running code does on Node (0326, 0427): finding a program, mapping paths between the host and
// inside, the workspace's files read and written without following links (0037), scratch folders. Apart from the contract's main
// entry, which imports no Node module, so that what reads the contract's types need not have Node's.
import { basename, delimiter, isAbsolute, join, posix, win32 } from 'node:path';
import which from 'which';
import type { Mount, PathView } from './code.js';

export { readWorkspaceFile, readWorkspaceFileSync, writeWorkspaceFile } from './workspace-files.js';
export { emptiedDir, emptyDir } from './scratch.js';

/**
 * A program on PATH or in one of `dirs` (apps started from the macOS Dock get a short PATH), found as `which`
 * finds one: a file that may be run (on Windows, with one of PATHEXT's extensions); a path is taken if it is one.
 * Only in the folders listed: on Windows `which` looks in the current folder first, as cmd.exe does, which is
 * not where a program was asked for. Nor in a folder PATH names relatively (`.`, `bin`): that is the current folder
 * too (Kuraa 0968).
 */
export function findExecutable(name: string, dirs: string[] = []): string | null {
  const listed = [...(process.env.PATH ?? '').split(delimiter), ...dirs, '/usr/local/bin', '/opt/homebrew/bin', '/usr/bin'].filter((d) => d && isAbsolute(d));
  const found = which.sync(name, { path: listed.join(delimiter), all: true, nothrow: true }) ?? [];
  return found.find((f) => /[\\/]/.test(name) || listed.some((d) => join(d, basename(f)) === f)) ?? null;
}

/**
 * A PathView over fixed folders inside, mapping host folders (and mounts) onto
 * them. The longest folder that holds a path wins (scratch may lie inside the
 * workspace on the host), and a path that climbs out of every folder with `..`
 * is refused: a process names paths for the host to read. Host paths follow the
 * host's rules (`hostPaths`; on Windows C:\… with backslashes), paths inside
 * are POSIX.
 */
export function mappedView(host: { workspace: string; scratch: string; files: string }, inside: { workspace: string; scratch: string; files: string }, mounts: Mount[] = [], hostPaths: typeof posix = process.platform === 'win32' ? win32 : posix): PathView {
  const rules = [hostPaths, posix] as const;
  const pairs = [
    ...mounts.map((m) => [hostPaths.normalize(m.host), m.inside] as const),
    ...(['workspace', 'scratch', 'files'] as const).map((k) => [hostPaths.normalize(host[k]), inside[k]] as const),
  ];
  const swap = (p: string, from: 0 | 1) => {
    const { sep } = rules[from];
    const clean = rules[from].normalize(p);
    let best: readonly [string, string] | null = null;
    for (const pair of pairs) {
      const a = pair[from];
      const within = clean === a || clean.startsWith(a.endsWith(sep) ? a : `${a}${sep}`);
      if (within && (!best || a.length > best[from].length)) best = pair;
    }
    if (!best) throw new Error(`Not in a shared folder: ${p}`);
    // The rest of the path, with the other side's separators.
    return best[from === 0 ? 1 : 0] + clean.slice(best[from].length).split(sep).join(rules[from === 0 ? 1 : 0].sep);
  };
  return { ...inside, inside: (p) => swap(p, 0), outside: (p) => swap(p, 1) };
}
