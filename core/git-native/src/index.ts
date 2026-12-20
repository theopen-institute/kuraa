// libgit2 in the host's own process (0221, step 3): es-git's Node-API module, with Kuraa's additions
// (build/es-git.patch), built by build/build-es-git.mjs, and for the desktop app and the server by the "Dependency:
// libgit2" workflow (build/release.mjs), whose builds they carry (build/carry.mjs); a checkout has the pinned build
// from pnpm install (build/use-pin.mjs). The host's only git (0346): where it does not load, the host opens no
// workspace (the host's repositoryAt.ts).
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type * as EsGit from './es-git.js';

export type Libgit = typeof EsGit;
export type * from './es-git.js';

const NATIVE = join(import.meta.dirname, '..', 'native');
/**
 * Where a shipped host carries it (the desktop app's and the server's builds, carry.mjs): beside the bundle, in
 * native/<platform>-<arch>/, as its other native addons. In a bundle, import.meta.dirname is the bundle's folder.
 */
const SHIPPED = join(import.meta.dirname, 'native', `${process.platform}-${process.arch}`, 'es-git.node');

/** The module's file for this computer: KURAA_GIT_NATIVE where set, else a shipped host's, else the one built here, else null. */
export function libgitPath(): string | null {
  const given = process.env.KURAA_GIT_NATIVE;
  if (given) return given;
  if (existsSync(SHIPPED)) return SHIPPED;
  if (!existsSync(NATIVE)) return null;
  // This computer's own first; else one for its kind of C library (`-gnu`, `-musl`: Linux), the first of them.
  const mine = `es-git.${process.platform}-${process.arch}`;
  const files = readdirSync(NATIVE);
  const file = files.find((f) => f === `${mine}.node`) ?? files.find((f) => f.startsWith(`${mine}-`) && f.endsWith('.node'));
  return file ? join(NATIVE, file) : null;
}

let loaded: { module: Libgit | null; error: string | null } | undefined;

/** libgit2, loaded once; null where it is not here or does not load (`libgitError` says why). */
export function libgit(): Libgit | null {
  // Under Bare, this package's own addon (prebuilds/<platform>-<arch>/kuraa-writer__git-native: the build puts it there), asked
  // for by name, as Bare's packer finds addons: so a bundle carries it, and a sealed one (a worker's) may load it (0266).
  if (!loaded && isBare() && !process.env.KURAA_GIT_NATIVE) {
    try {
      // Literal, for the packer to see: `require` is the bundle's own (CommonJS) under Bare, never reached under Node.
      loaded = { module: (require as unknown as { addon(s: string): unknown }).addon('@kuraa-writer/git-native') as Libgit, error: null };
    } catch (e) {
      loaded = { module: null, error: `this package's addon did not load: ${(e as Error).message}` };
    }
  }
  if (!loaded) {
    const path = libgitPath();
    if (!path) loaded = { module: null, error: 'not built for this computer (node core/git-native/build/build-es-git.mjs)' };
    else {
      try {
        // Under Bare, always as an addon (require.addon): a framework embedded in an app, named as Bare names linked
        // addons (KURAA_GIT_NATIVE=linked:es-git.framework/es-git: iOS, 0263), or a file, which a worker's require
        // does not find (0266); under Node, a file.
        const r = createRequire(import.meta.url) as NodeJS.Require & { addon?: (s: string) => unknown };
        loaded = { module: (isBare() && r.addon ? r.addon(path) : r(path)) as Libgit, error: null };
      } catch (e) {
        loaded = { module: null, error: `${path} did not load: ${(e as Error).message}` };
      }
    }
  }
  if (loaded.module && !timed) {
    timed = true;
    // A server that takes a connection and then says nothing does not hold a fetch or push for ever (0804): libgit2
    // waits on none by default. Time to connect, and between reads: long enough for a slow link, as git's own is.
    // TRANSITION(0804, until 0.33): a libgit2 pinned before 0804 has no setServerTimeouts.
    // A phone's (0969): an app frozen in the background leaves a fetch or push with a dead connection, found as it comes
    // back, and its repository's other git work waits behind it: half a minute of nothing there, not two.
    const [connectMs, ioMs] = isBare() ? [20_000, 30_000] : [30_000, 120_000];
    (loaded.module as { setServerTimeouts?: (connectMs: number, ioMs: number) => void }).setServerTimeouts?.(connectMs, ioMs);
    // What it writes on the disk itself before a ref names it, as git's own is (core.fsync): a power cut leaves no branch
    // naming an object cut short (0809).
    // TRANSITION(0809, until 0.33): a libgit2 pinned before 0809 has no enableFsync.
    (loaded.module as { enableFsync?: () => void }).enableFsync?.();
  }
  return loaded.module;
}

let timed = false;

/** Why libgit2 is not here, or null where it is. */
export function libgitError(): string | null {
  libgit();
  return loaded!.error;
}

/** Whether this runs under Bare (a phone's host, 0221), not Node. */
function isBare(): boolean {
  return typeof (globalThis as { Bare?: unknown }).Bare !== 'undefined';
}
