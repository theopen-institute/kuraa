// The workspace's repository over git's smart HTTP protocol (`/git`: a clone, a fetch, a push), through the git program's
// `git http-backend` (1000 S4: out of http.ts, which lets a request in, by the access code, before it comes here): the
// hook a push runs, what is stopped when nobody is there or nothing passes, and the workspace brought up to date
// with what was pushed.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { HostPorts } from './host-ports.js';
import { HttpError } from './base/errors.js';
import { writeAtomic } from './base/files.js';
import { send } from './http-core.js';
import { hasGitProgram } from './repositoryLibgit.js';
import { inState, stateDirIn } from './base/stateFolder.js';

/** What serving git needs of the host: its repository and devices, and its open rooms committed before a push and brought up to date after. */
type GitServed = Pick<HostPorts, 'dir' | 'git' | 'peers' | 'serial' | 'log' | 'commitAll' | 'checkAll' | 'filesChanged' | 'refsChanged'>;

/**
 * Refuses a push whose new commits add a symbolic link anywhere (as a file, or
 * a file made one): the host never follows links (0037), and a pushed one would
 * otherwise be checked out into the working tree. Links already in the history
 * do not stop a push.
 */
const PRE_RECEIVE = `#!/bin/sh
# Written by kuraa, for pushes to its host only (git http-backend, core.hooksPath).
while read old new ref; do
  case "$new" in *[!0]*) ;; *) continue ;; esac
  if git log --raw -m --root --no-renames --format= "$new" --not --all | grep -q '^:[0-7]* 120000 '; then
    echo "kuraa: $ref adds a symbolic link, which this workspace does not take." >&2
    exit 1
  fi
done
exit 0
`;

/**
 * The folder of hooks pushes run (in .git/kuraa, kuraa's own): written each
 * time, so it is always there and this version, and moved into place, so a push
 * at the same moment never runs half of it.
 */
async function pushHooks(host: GitServed): Promise<string> {
  const dir = inState(stateDirIn(await host.git.gitDir()), 'hooks');
  await mkdir(dir, { recursive: true });
  await writeAtomic(join(dir, 'pre-receive'), PRE_RECEIVE, { mode: 0o755 });
  return dir;
}

/** How long a git request may go with nothing passing either way, and how long at all (a first clone of a large workspace over a slow line). */
const GIT_HTTP_QUIET_MS = 5 * 60_000;
const GIT_HTTP_MOST_MS = 2 * 60 * 60_000;

/** The repository over git's smart HTTP protocol, through `git http-backend`. */
export async function gitBackend(host: GitServed, req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  // Served by the git program alone (0248, 0285): a host with libgit2 alone (a phone, a computer with no git program, or
  // its owner's setting) serves no git to git, and says so (git shows the status: 501).
  if (!hasGitProgram(host.git)) throw new HttpError(501, 'This host serves no git to git: it has no git program (Kuraa 0285). Clone the workspace from a computer that has one.');
  // A server of a sealed workspace holds none of its history in the clear (0757): nothing of it to serve.
  const node = host.peers?.node;
  if (node?.withholdsBranches(node.myKey)) throw new HttpError(403, 'This server carries the workspace sealed, and holds none of its history in the clear (Kuraa 0757). Clone it from a member’s computer.');
  const pathInfo = '/.git' + url.pathname.replace(/^\/git/, '');
  if (url.pathname.endsWith('/git-receive-pack') || url.searchParams.get('service') === 'git-receive-pack') {
    // A push updates the working tree, which must be clean: commit open rooms first.
    await host.serial((turn) => host.commitAll(turn));
  }
  // Pushes run kuraa's hooks, not the repository's: a push may not add a link (0037).
  const child = await host.git.serveHttp({
    GIT_PROJECT_ROOT: host.dir,
    GIT_HTTP_EXPORT_ALL: '1',
    PATH_INFO: pathInfo,
    QUERY_STRING: url.search.slice(1),
    REQUEST_METHOD: req.method ?? 'GET',
    CONTENT_TYPE: req.headers['content-type'] ?? '',
    CONTENT_LENGTH: req.headers['content-length'] ?? '',
    HTTP_CONTENT_ENCODING: String(req.headers['content-encoding'] ?? ''),
    REMOTE_USER: 'kuraa',
    REMOTE_ADDR: req.socket.remoteAddress ?? '',
    GIT_HTTP_MAX_REQUEST_BUFFER: '100M',
  }, { hooks: await pushHooks(host) });
  // Stopped (git, and what it started) when whoever asked has gone, when nothing has passed either way
  // for a while, or after a long time whatever it is doing (0136): a clone left in the middle had its
  // backend waiting for good to write to nobody, and this request never done.
  let over = false;
  const stop = () => {
    if (!over) child.stop();
  };
  const limit = setTimeout(stop, GIT_HTTP_MOST_MS);
  let quiet: NodeJS.Timeout | undefined;
  const stillGoing = () => {
    clearTimeout(quiet);
    quiet = setTimeout(stop, GIT_HTTP_QUIET_MS);
  };
  stillGoing();
  res.on('close', stop);
  req.on('aborted', stop);
  req.on('error', stop);
  req.on('data', stillGoing);
  res.on('drain', stillGoing);
  // A backend that answers and leaves before it has read all it was sent (a path it does not serve) closes
  // its input under what is still being written to it: its answer is the answer, not an error nobody catches.
  child.stdin.on('error', () => req.unpipe(child.stdin));
  req.pipe(child.stdin);
  let headerDone = false;
  let buf = Buffer.alloc(0);
  child.stdout.on('data', (chunk: Buffer) => {
    stillGoing();
    if (headerDone) {
      // Wait for the client when it reads slower than git writes (a large clone).
      if (!res.write(chunk)) {
        child.stdout.pause();
        res.once('drain', () => child.stdout.resume());
      }
      return;
    }
    buf = Buffer.concat([buf, chunk]);
    const idx = buf.indexOf('\r\n\r\n');
    const idx2 = buf.indexOf('\n\n');
    const end = idx >= 0 ? idx : idx2;
    if (end < 0) return;
    const sepLen = idx >= 0 ? 4 : 2;
    const headers = buf.subarray(0, end).toString('utf8').split(/\r?\n/);
    let status = 200;
    for (const line of headers) {
      const c = line.indexOf(':');
      if (c < 0) continue;
      const name = line.slice(0, c).trim();
      const value = line.slice(c + 1).trim();
      if (name.toLowerCase() === 'status') status = Number.parseInt(value, 10) || 200;
      else res.setHeader(name, value);
    }
    res.writeHead(status);
    headerDone = true;
    res.write(buf.subarray(end + sepLen));
  });
  let stderr = '';
  child.stderr.on('data', (c: Buffer) => (stderr += c.toString()));
  await new Promise<void>((resolveDone) => {
    const done = (why: string) => {
      if (over) return;
      over = true;
      clearTimeout(limit);
      clearTimeout(quiet);
      if (res.destroyed) return resolveDone();
      // What git said logged, not sent (1000 K7): it names the host's paths.
      if (!headerDone) {
        host.log(`git http-backend failed (${why}): ${stderr}`);
        send(res, 500, { error: 'git http-backend failed: the host’s log says what.' });
      }
      else res.end();
      resolveDone();
    };
    // Not started at all (no git to run): said, as any failure of it.
    child.on('error', (e) => done(e.message));
    child.on('close', (code, signal) => done(String(signal ?? code)));
  });
  if (url.pathname.endsWith('/git-receive-pack')) {
    // The working tree moved: bring open rooms up to date.
    await host.serial((turn) => host.checkAll(turn));
    // Every page reads the list again (0204): a host that does not watch its files heard of it nowhere else.
    host.filesChanged(null);
    // And the branch: the other devices and the online copies hear of what was pushed now, not at the next save (0136).
    host.refsChanged();
  }
}
