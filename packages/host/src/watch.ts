// Watching a workspace's folder for changes made outside the app (host.ts's
// startWatcher): every file and folder in it, by its path from the top. Through
// chokidar (0162), which watches as this did by hand before:
//
// On macOS and Windows, the system's own recursive watching (fs.watch with
// `recursive`: FSEvents, ReadDirectoryChangesW), which follows paths. Not on
// Linux: there Node watches each file itself (inotify on the file), and once a
// file is replaced by another under its name (as the host saves: a temporary
// file renamed over it) it goes on watching the old one, so edits made to the
// file afterwards are never seen (Node 24). So on Linux each folder is watched
// instead, which tells of any change to a name in it, whichever file it is now;
// folders made later are watched as they appear, and those removed let go.
// (chokidar's `auto` backend.)
import { realpathSync } from 'node:fs';
import { dirname, relative, sep } from 'node:path';
import { watch } from 'chokidar';

export interface TreeWatcher {
  close(): void;
}

export interface WatchTreeOptions {
  /** Watch each folder (as on Linux), whatever the platform: for tests. */
  folders?: boolean;
  /** Folders not to look into (their own changes are still told, as names in the folder above), by path from the top. */
  skip?: (rel: string) => boolean;
  /** Paths neither told nor looked at, by path from the top. */
  ignore?: (rel: string) => boolean;
  /**
   * Every folder watched (chokidar's first scan done). A change made before then may never be told (on Linux the
   * folder it was made in was not yet watched): what matters of it is to be looked at now.
   */
  ready?: () => void;
}

/** Errors that end watching: out of watches (Linux, a large folder) or of files open. Others are one path's, gone or not readable. */
const ENDS = new Set(['ENOSPC', 'EMFILE', 'ENFILE']);

/**
 * Watch `dir` and everything in it: `changed` hears each path (from the top, with
 * forward slashes) that changed; `failed`, that watching had to stop (watches run
 * out on Linux, in a large folder).
 */
export function watchTree(given: string, changed: (rel: string) => void, failed: (err: Error) => void, o: WatchTreeOptions = {}): TreeWatcher {
  // On Windows, by its full name: a folder named in the old short form (C:\Users\RUNNER~1\…) is watched, but its
  // changes come under the long name, and libuv then stops the whole process (an assertion in fs-event.c).
  const dir = process.platform === 'win32' ? fullName(given) : given;
  const rel = (abs: string) => relative(dir, abs).split(sep).join('/');
  const { skip, ignore } = o;
  let over = false;
  const w = watch(dir, {
    ignoreInitial: true,
    // The host never follows links (0037): one is told as itself, what it points to never watched.
    followSymlinks: false,
    backend: o.folders ? 'native' : 'auto',
    // Each change as it comes, an editor's temporary files too: the host waits a moment for a path to settle itself.
    atomic: false,
    // What is inside a skipped folder; the folder itself is still told.
    // And what `ignore` says, before chokidar looks at it.
    ignored: skip || ignore ? (abs: string) => {
      const r = rel(abs);
      if (ignore?.(r)) return true;
      if (skip) for (let d = dirname(r); d !== '.' && d !== '' && !d.startsWith('..'); d = dirname(d)) if (skip(d)) return true;
      return false;
    } : undefined,
  });
  w.on('all', (_event, path) => {
    const r = rel(path);
    if (!over && r) changed(r);
  });
  if (o.ready) w.once('ready', () => {
    if (!over) o.ready!();
  });
  w.on('error', (e) => {
    if (over || !ENDS.has((e as NodeJS.ErrnoException).code ?? '')) return;
    over = true;
    void w.close();
    failed(e as Error);
  });
  return {
    close: () => {
      over = true;
      void w.close();
    },
  };
}

/** A folder's full name, as the system has it (on Windows, long names for short ones); the name given if it cannot be had. */
function fullName(dir: string): string {
  try {
    return realpathSync.native(dir);
  } catch {
    return dir;
  }
}
