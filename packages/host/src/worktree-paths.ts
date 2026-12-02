// Paths in a working tree as git takes them, for whichever git the host asks (the program's or libgit2's): read
// from the file system alone.
import { lstatSync, readdirSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';

/**
 * The folders at or under these workspace paths that are repositories of their own (they hold a
 * `.git`), by workspace path. Not followed through links, nor looked into further.
 */
export function nestedRepos(dir: string, paths: string[]): string[] {
  const found: string[] = [];
  const walk = (rel: string): void => {
    const abs = rel ? resolve(dir, rel) : dir;
    let entries;
    try {
      if (!lstatSync(abs).isDirectory()) return;
      entries = readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }
    if (rel && entries.some((e) => e.name.toLowerCase() === '.git')) {
      found.push(rel);
      return;
    }
    for (const e of entries) if (e.isDirectory() && e.name.toLowerCase() !== '.git') walk(rel ? `${rel}/${e.name}` : e.name);
  };
  for (const p of paths) walk(p.replace(/\\/g, '/').replace(/^(\.\/)+|\/+$/g, '').replace(/^\.$/, ''));
  return [...new Set(found)];
}

/**
 * Whether a path is there with its name in exactly this case. On a file system
 * that ignores case (macOS, Windows) `drama` is there when `Drama` is; after a
 * rename in case alone, the old name is gone.
 */
export function existsExactly(abs: string): boolean {
  try {
    lstatSync(abs);
  } catch {
    return false;
  }
  // Gone only if the folder has it in another case and not in this one (names compared as NFC, as
  // macOS may hand back either form of an accented name).
  const name = basename(abs).normalize('NFC');
  try {
    const names = readdirSync(dirname(abs)).map((n) => n.normalize('NFC'));
    return names.includes(name) || !names.some((n) => n.toLowerCase() === name.toLowerCase());
  } catch {
    return true;
  }
}
