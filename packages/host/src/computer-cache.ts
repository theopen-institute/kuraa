// This computer's cache, for what can be made or fetched again (0298): a feature's own folder in it
// (`ctx.cacheDir()`: read aloud's passages), never in a workspace, never synced.
//
//   KURAA_CACHE   the folder used instead of the computer's cache (tests)
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** Kuraa's folder in this computer's cache. */
export function computerCacheDir(): string {
  if (process.env.KURAA_CACHE) return resolve(process.env.KURAA_CACHE);
  // An Apple device's caches; on an iPhone the app's, as its container's top is not to be written to (0812).
  const base = process.platform === 'darwin' || (process.platform as string) === 'ios' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa');
}

/** A feature's own folder in it, by its id (made by the feature as it first keeps something). */
export const featureCacheDir = (id: string): string => join(computerCacheDir(), 'features', id);
