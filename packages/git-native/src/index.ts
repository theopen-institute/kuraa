// libgit2 in the host's own process (0221, step 3): es-git's Node-API module, with Kuraa's additions
// (build/es-git.patch), built by build/build-es-git.mjs. Not every computer has it: the host asks the git
// program unless asked for this one (KURAA_GIT=libgit2) and it loads.
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type * as EsGit from './es-git.js';

export type Libgit = typeof EsGit;
export type * from './es-git.js';

const NATIVE = join(import.meta.dirname, '..', 'native');

/** The module's file for this computer: KURAA_GIT_NATIVE where set, else the one built here, else null. */
export function libgitPath(): string | null {
  const given = process.env.KURAA_GIT_NATIVE;
  if (given) return given;
  if (!existsSync(NATIVE)) return null;
  const mine = `es-git.${process.platform}-${process.arch}`;
  const file = readdirSync(NATIVE).find((f) => (f === `${mine}.node` || f.startsWith(`${mine}-`)) && f.endsWith('.node'));
  return file ? join(NATIVE, file) : null;
}

let loaded: { module: Libgit | null; error: string | null } | undefined;

/** libgit2, loaded once; null where it is not here or does not load (`libgitError` says why). */
export function libgit(): Libgit | null {
  if (!loaded) {
    const path = libgitPath();
    if (!path) loaded = { module: null, error: 'not built for this computer (node packages/git-native/build/build-es-git.mjs)' };
    else {
      try {
        // Under Bare in an app (iOS: 0263), a framework embedded in it, named as Bare names linked addons
        // (KURAA_GIT_NATIVE=linked:es-git.framework/es-git), loaded as an addon; elsewhere, a file.
        const r = createRequire(import.meta.url) as NodeJS.Require & { addon?: (s: string) => unknown };
        loaded = { module: (path.startsWith('linked:') && r.addon ? r.addon(path) : r(path)) as Libgit, error: null };
      } catch (e) {
        loaded = { module: null, error: `${path} did not load: ${(e as Error).message}` };
      }
    }
  }
  return loaded.module;
}

/** Why libgit2 is not here, or null where it is. */
export function libgitError(): string | null {
  libgit();
  return loaded!.error;
}
