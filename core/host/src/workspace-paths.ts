// Where a workspace path is on the disk (0037): inside the workspace, never in .git (nor a repository's inside it), and
// never through a symbolic link. The host's paths, and the hidden paths of spaces as they may be written (0066, 0136).
import { closeSync, constants, fstatSync, lstatSync, openSync, readlinkSync, readSync, realpathSync } from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { HttpError } from './base/errors.js';
import { unnameable } from './base/files.js';

/** The host never follows a symbolic link (docs/decisions/0037-host-safety.md). */
const linkRefused = (path: string) => `${path} is a link to somewhere else. Kuraa does not follow links.`;

/** The workspace's paths, as the host resolves them. */
export class WorkspacePaths {
  /** The workspace folder with any links in its own path resolved (/var is /private/var on macOS): set as the host starts. */
  realDir = '';

  constructor(readonly dir: string) {}

  /**
   * Resolve a workspace-relative path, refusing anything outside the workspace,
   * and any path through a symbolic link (`link: 'self'`: but for the last part,
   * to delete or rename the link itself, never what it points to).
   */
  resolve(path: string, o: { link?: 'self' } = {}): string {
    // A backslash refused, not taken for a slash (0966): a path is a workspace path, '/' between its names, as the page,
    // git and the watcher (watch.ts) give them; `a\b`, a name a tree may hold on a Mac, is no other file's path. Nor
    // a control character, which no name the app makes has (unportablePath).
    if (unnameable(path)) throw new HttpError(400, `${JSON.stringify(path.slice(0, 200))} has a backslash or a control character, which no path in a workspace has`);
    const clean = path.replace(/^\/+/, '');
    const abs = resolve(this.dir, clean);
    if (abs !== this.dir && !abs.startsWith(this.dir + sep)) throw new HttpError(400, 'Path outside workspace');
    // On Windows a colon names a file's hidden stream (.git::$INDEX_ALLOCATION is .git).
    if (process.platform === 'win32' && clean.includes(':')) throw new HttpError(400, 'Path outside workspace');
    const rel = relative(this.dir, abs).split(sep).join('/');
    // .git however it is written where names ignore case (macOS, Windows), or end in dots
    // and spaces Windows drops, or by its short name on Windows (GIT~1).
    // Nor the .git of a repository inside the workspace (0136): its settings name programs git runs.
    for (const part of rel.split('/')) {
      const name = part.toLowerCase().replace(/[. ]+$/, '');
      if (name === '.git' || (process.platform === 'win32' && /^git~\d+$/.test(name))) throw new HttpError(400, 'Path inside .git');
    }
    this.refuseLinks(abs, rel, o.link === 'self');
    return abs;
  }

  /**
   * The host never follows a symbolic link: refuse a path any part of which is
   * one, and check that where it really is stays inside the workspace's real
   * folder. Parts not there yet (a new file) have nothing to follow.
   */
  private refuseLinks(abs: string, rel: string, leafLink: boolean): void {
    const parts = rel.split('/').filter(Boolean);
    let at = this.dir;
    let real = at;
    for (let i = 0; i < parts.length; i++) {
      const next = join(at, parts[i]!);
      let s;
      try {
        s = lstatSync(next);
        // eslint-disable-next-line kuraa/read-not-absent -- what cannot be looked at cannot be opened through either
      } catch {
        break;
      }
      if (s.isSymbolicLink()) {
        if (leafLink && i === parts.length - 1) break;
        throw new HttpError(403, linkRefused(rel));
      }
      at = real = next;
    }
    if (!this.realDir) return;
    let where: string;
    try {
      where = realpathSync(real);
    } catch {
      return;
    }
    if (where !== this.realDir && !where.startsWith(this.realDir + sep)) throw new HttpError(403, linkRefused(rel));
  }

  /** A file or folder in the workspace, by its workspace path: never the workspace's folder itself (0136: `.`, `/`, `a/..`). */
  relPath(path: string, o: { link?: 'self' } = {}): string {
    const rel = relative(this.dir, this.resolve(path, o)).split(sep).join('/');
    if (!rel) throw new HttpError(400, 'A path must name a file or folder in the workspace');
    return rel;
  }

  /** The first bytes of a workspace file, or '' if it cannot be read (or is not the file the path names: openedSync). */
  head(path: string): string {
    let fd: number | undefined;
    try {
      const abs = this.resolve(path);
      fd = openSync(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      this.openedSync(path, abs, fd);
      const buf = Buffer.alloc(256);
      return buf.subarray(0, readSync(fd, buf, 0, 256, 0)).toString('utf8');
    } catch {
      return '';
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }

  /**
   * A workspace file opened (0792 F6), never through a link put in its path between the check and the open: checked as
   * resolve() checks it, opened refusing a link as its last part (O_NOFOLLOW, where the system has it), then the file
   * the handle has checked to be the one the path names, through no link, now that it is open (openedSync). One put
   * there meanwhile (a folder made a link, the file swapped for one, either put back since) is refused (403), its handle
   * closed. On Windows, which has no O_NOFOLLOW, the check of the handle alone, which a junction is caught by too (Node
   * reports one as a link). An error opening it (ENOENT, EISDIR, ELOOP for a link as its last part) is the caller's.
   */
  async open(path: string, flags: number = constants.O_RDONLY): Promise<FileHandle> {
    const abs = this.resolve(path);
    const fh = await open(abs, flags | (constants.O_NOFOLLOW ?? 0));
    try {
      this.openedSync(path, abs, fh.fd);
      return fh;
    } catch (e) {
      await fh.close().catch(() => undefined);
      throw e;
    }
  }

  /** A workspace file's bytes, read from what open() opened: its errors thrown. */
  async readBytes(path: string): Promise<Buffer> {
    const fh = await this.open(path);
    try {
      return await fh.readFile();
    } finally {
      await fh.close();
    }
  }

  /**
   * A workspace file's bytes, if it is a plain file no larger than `maxBytes` that the path names through no link, as it
   * is opened (open); else null.
   */
  async readPlainBytes(path: string, maxBytes = Infinity): Promise<Buffer | null> {
    let fh: FileHandle;
    try {
      fh = await this.open(path);
    } catch {
      return null;
    }
    try {
      const st = await fh.stat();
      if (!st.isFile() || st.size > maxBytes) return null;
      return await fh.readFile();
    } finally {
      await fh.close();
    }
  }

  /**
   * The file a handle has (`fd`) is the one `path` names now, through no link: the path checked again
   * (resolve), what it names the same file (device and inode); and on Linux the handle's own path (/proc/self/fd) inside
   * the workspace's real folder, which no link swapped in and out again can make it seem. Else 403.
   */
  private openedSync(path: string, abs: string, fd: number): void {
    const refused = () => new HttpError(403, linkRefused(path));
    const had = fstatSync(fd, { bigint: true });
    this.resolve(path);
    const now = lstatSync(abs, { bigint: true, throwIfNoEntry: false });
    if (!now || now.isSymbolicLink() || now.dev !== had.dev || now.ino !== had.ino) throw refused();
    if ((process.platform === 'linux' || process.platform === 'android') && this.realDir) {
      let real: string;
      try {
        real = readlinkSync(`/proc/self/fd/${fd}`);
      } catch {
        // No /proc to ask (a sandbox without it): the checks above alone.
        return;
      }
      if (real !== this.realDir && !real.startsWith(this.realDir + sep)) throw refused();
    }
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
