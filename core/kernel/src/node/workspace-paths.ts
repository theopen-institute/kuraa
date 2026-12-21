// Where a workspace path is on the disk (0037): inside the workspace, never in .git (nor a repository's inside it), and
// never through a symbolic link. The one confinement of a workspace path (1000 R3): the host's (workspace-paths.ts, its
// refusals HTTP errors) and a component's that reads or writes a workspace file itself (run-kit's readWorkspaceFile and
// writeWorkspaceFile). The kernel's Node half: on Node, and in Bare on a phone, whose bundle maps `node:*` (0265).
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readlinkSync, readSync, realpathSync } from 'node:fs';
import { mkdir, open, type FileHandle } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { writeAtomic } from './write-whole.js';

/**
 * Whether a path, or a name, has a character no workspace path has (0966): a backslash, a folder's separator on Windows
 * (so that `a\b` there is another file than the `a\b` a Mac may name), or a control character (a new line, a tab,
 * DEL). Refused in what other devices send (objectCheck.ts, gate.ts) and by the paths here, and left out of the
 * workspace's files where one is made outside the app.
 */
export const unnameable = (path: string): boolean => /[\\\x00-\x1f\x7f]/.test(path);

/** A path refused (`status` as HTTP has it: 400 for one that is no workspace file's, 403 for one through a link). */
export class PathRefused extends Error {
  override name = 'PathRefused';
  constructor(readonly status: 400 | 403, message: string) {
    super(message);
  }
}

/** What a refusal is made as: the host's an HTTP error, else a PathRefused. */
export type Refusal = (status: 400 | 403, message: string) => Error;

/** The host never follows a symbolic link (docs/decisions/0037-host-safety.md). */
const linkRefused = (path: string) => `${path} is a link to somewhere else. Kuraa does not follow links.`;

/** A workspace's paths, confined to it. */
export class ConfinedPaths {
  /** The workspace folder with any links in its own path resolved (/var is /private/var on macOS): set as the host starts. */
  realDir = '';

  /** `dir`: the workspace's folder, absolute. */
  constructor(
    readonly dir: string,
    private readonly refuse: Refusal = (status, message) => new PathRefused(status, message),
  ) {}

  /**
   * Resolve a workspace-relative path, refusing anything outside the workspace,
   * and any path through a symbolic link (`link: 'self'`: but for the last part,
   * to delete or rename the link itself, never what it points to).
   */
  resolve(path: string, o: { link?: 'self' } = {}): string {
    // A backslash refused, not taken for a slash (0966): a path is a workspace path, '/' between its names, as the page,
    // git and the watcher (watch.ts) give them; `a\b`, a name a tree may hold on a Mac, is no other file's path. Nor
    // a control character, which no name the app makes has (unportablePath).
    if (unnameable(path)) throw this.refuse(400, `${JSON.stringify(path.slice(0, 200))} has a backslash or a control character, which no path in a workspace has`);
    const clean = path.replace(/^\/+/, '');
    const abs = resolve(this.dir, clean);
    if (abs !== this.dir && !abs.startsWith(this.dir + sep)) throw this.refuse(400, 'Path outside workspace');
    // On Windows a colon names a file's hidden stream (.git::$INDEX_ALLOCATION is .git).
    if (process.platform === 'win32' && clean.includes(':')) throw this.refuse(400, 'Path outside workspace');
    const rel = relative(this.dir, abs).split(sep).join('/');
    // .git however it is written where names ignore case (macOS, Windows), or end in dots
    // and spaces Windows drops, or by its short name on Windows (GIT~1).
    // Nor the .git of a repository inside the workspace (0136): its settings name programs git runs.
    for (const part of rel.split('/')) {
      const name = part.toLowerCase().replace(/[. ]+$/, '');
      if (name === '.git' || (process.platform === 'win32' && /^git~\d+$/.test(name))) throw this.refuse(400, 'Path inside .git');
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
        throw this.refuse(403, linkRefused(rel));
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
    if (where !== this.realDir && !where.startsWith(this.realDir + sep)) throw this.refuse(403, linkRefused(rel));
  }

  /** A file or folder in the workspace, by its workspace path: never the workspace's folder itself (0136: `.`, `/`, `a/..`). */
  relPath(path: string, o: { link?: 'self' } = {}): string {
    const rel = relative(this.dir, this.resolve(path, o)).split(sep).join('/');
    if (!rel) throw this.refuse(400, 'A path must name a file or folder in the workspace');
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

  /** readBytes, for code that cannot wait: opened and checked as open() opens and checks. */
  readBytesSync(path: string): Buffer {
    const abs = this.resolve(path);
    const fd = openSync(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      this.openedSync(path, abs, fd);
      return readFileSync(fd);
    } finally {
      closeSync(fd);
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
   * A workspace file written whole or not at all (writeAtomic), its folders made where they are not there: each checked
   * as resolve() checks a path, so that none is a link, nor a file. What writes it is the caller's to say: the host
   * writes in its turn and commits; a component that writes one itself asks the host to commit it.
   */
  async write(path: string, data: string | Uint8Array): Promise<void> {
    const rel = this.relPath(path);
    const parts = rel.split('/');
    for (let i = 1; i < parts.length; i++) {
      const folder = parts.slice(0, i).join('/');
      const abs = this.resolve(folder);
      await mkdir(abs).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== 'EEXIST') throw e;
      });
      if (!lstatSync(abs).isDirectory()) throw this.refuse(400, `${folder} is not a folder`);
    }
    await writeAtomic(this.resolve(rel), data);
  }

  /**
   * The file a handle has (`fd`) is the one `path` names now, through no link: the path checked again
   * (resolve), what it names the same file (device and inode); and on Linux the handle's own path (/proc/self/fd) inside
   * the workspace's real folder, which no link swapped in and out again can make it seem. Else 403.
   */
  private openedSync(path: string, abs: string, fd: number): void {
    const refused = () => this.refuse(403, linkRefused(path));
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
 * A workspace's paths for code given only its folder (a component's, the host's own before it starts): its real folder
 * looked up now, so that a link in the workspace leading out of it is refused as the host refuses it.
 */
export function confinedTo(root: string): ConfinedPaths {
  const paths = new ConfinedPaths(resolve(root));
  try {
    paths.realDir = realpathSync(paths.dir);
  } catch {
    // No such folder: nothing in it to read, and nothing written into it (its folders are not made).
  }
  return paths;
}
