// Where a workspace path is on the disk (0037): inside the workspace, never in .git (nor a repository's inside it), and
// never through a symbolic link. The host's paths, and the hidden paths of spaces as they may be written (0066, 0136).
import { closeSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { HttpError } from './errors.js';

/** The host never follows a symbolic link (docs/decisions/0037-host-safety.md). */
const linkRefused = (path: string) => `${path} is a link to somewhere else: the app does not open or follow links`;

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
    const clean = path.replace(/\\/g, '/').replace(/^\/+/, '');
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

  /** The first bytes of a workspace file, or '' if it cannot be read. */
  head(path: string): string {
    let fd: number | undefined;
    try {
      fd = openSync(this.resolve(path), 'r');
      const buf = Buffer.alloc(256);
      return buf.subarray(0, readSync(fd, buf, 0, 256, 0)).toString('utf8');
    } catch {
      return '';
    } finally {
      if (fd !== undefined) closeSync(fd);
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
