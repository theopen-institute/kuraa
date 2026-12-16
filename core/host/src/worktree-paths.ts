// Paths in a working tree as git takes them, for whichever git the host asks (the program's or libgit2's): read
// from the file system alone.
import { lstatSync, readdirSync } from 'node:fs';
import { absent, isThere } from './base/files.js';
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
    } catch (e) {
      // Not there only where there is no such file (0832): a folder that could not be looked into is thrown, never its
      // repository taken for none and its files committed for everyone.
      return absent(e, undefined);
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
 * rename in case alone, the old name is gone. Given `listed`, each folder is read once for all the
 * paths asked of it (a commit of 5,000 new files read its folders 5,000 times: 0370).
 */
export function existsExactly(abs: string, listed?: Map<string, Folder | null>): boolean {
  // Not there only where there is no such file: any other failure to look (a disk's error, a permission) is thrown, never
  // taken for a file gone, which a commit took out and every other device deleted (0832).
  if (!isThere(abs)) return false;
  // Gone only if the folder has it in another case and not in this one (names compared as NFC, as
  // macOS may hand back either form of an accented name).
  const name = basename(abs).normalize('NFC');
  const at = dirname(abs);
  let folder = listed?.get(at);
  if (folder === undefined) {
    folder = read(at);
    listed?.set(at, folder);
  }
  return !folder || folder.names.has(name) || !folder.lower.has(name.toLowerCase());
}

/** A folder's names, as NFC, and in lower case. */
export type Folder = { names: Set<string>; lower: Set<string> };

function read(dir: string): Folder | null {
  try {
    const names = readdirSync(dir).map((n) => n.normalize('NFC'));
    return { names: new Set(names), lower: new Set(names.map((n) => n.toLowerCase())) };
    // eslint-disable-next-line kuraa/read-not-absent -- taken as there: never a deletion
  } catch {
    return null;
  }
}
