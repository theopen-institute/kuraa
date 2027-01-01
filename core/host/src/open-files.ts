// A workspace file opened in this computer's own app for its kind (0301): what the page offers for a file Kuraa does
// not open. Only where the host opens files (`opensFiles`: a hub listening on this computer alone, not a server's,
// 0047), as the person using it is at this computer; elsewhere the page downloads the file.
//
// A file that would run as a program when opened (an .exe, a .command, a script with its executable bit set) is never
// opened: its folder is shown, with the file chosen, for the person to do with it what they will. Files come into a
// workspace from other people's devices, and a click on Open is not a choice to run what one of them sent.
//
//   GET  /api/open-file?path=   how it would be opened: { how: 'app' | 'folder' }; 404 where the host opens no files.
//                               With `apps=1`, the apps that open it too (0527: Open in…): { how, apps, chooser, others };
//                               with `apps=all`, every app installed (1131: Other app…)
//   POST /api/open-file?path=   opened so; with `app=`, in that one of the apps listed (or `chooser`, the system's
//                               own Open with dialog, where `chooser` was said). A text open here is written first,
//                               and a file LibreOffice has open here saved and closed (1152)
//   POST /api/open-copy?name=   a file that is not the workspace's (1152: a PDF of a library) kept as a copy to open:
//                               { copy }, which the two above take in place of `path`. Read only, as what is changed in
//                               it goes nowhere; kept a week
//   POST /api/write-open?path=  a text open here written to its file now (0527): before its file is handed to another
//                               app on a device whose host does not open files (a phone's Open In…)
//   POST /api/drag-out?path=    a file or folder dragged out of the page into another app (0469): where it is on this
//                               computer, { path }, its open texts written first; 404 where the host opens no files
//   POST /api/reveal?path=      a file, a folder or the whole workspace ('') shown in this computer's file manager
//                               (the Finder, File Explorer), chosen there (0768): its open texts written first; 404
//                               where the host opens no files
//
// A file dragged out is copied by the app it is let go in (the system makes it a copy): nothing is run. A file shown in
// its folder is only chosen there: nothing is opened or run either.
import { chmod, lstat, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { z } from 'zod';
import { HttpError } from './base/errors.js';
import { bodyLimit, SENT, servedBy, type Context, type Route } from './http-core.js';
import { randomBytes } from './base/crypto.js';
import { absent, MAX_FILE_BYTES, writeAtomic } from './base/files.js';
import { computerCacheDir } from './computer-cache.js';
import { OPENING, type OpenHow } from '@kuraa-writer/core-routes';
import type { HostPorts } from './host-ports.js';
import { given, query } from './input.js';
import { appsFor, installedApps, openWith } from './open-with.js';
import { runProgram } from './programs.js';
import { readBytes, TOO_LARGE_FILE, workspaceFile } from './writing.js';

const NOT_HERE = 'Files open in their own apps only on the computer running this host.';

/**
 * The kinds a computer runs, installs or follows somewhere else when one is opened, by extension (macOS, Windows,
 * Linux): shown in their folder, never opened.
 */
const RUNS = new Set([
  // macOS
  'app', 'command', 'tool', 'terminal', 'workflow', 'action', 'scpt', 'scptd', 'applescript', 'osax', 'pkg', 'mpkg',
  'dmg', 'prefpane', 'kext', 'plugin', 'service', 'webloc', 'inetloc', 'fileloc', 'afploc', 'mobileconfig', 'jar',
  // Windows
  'exe', 'com', 'bat', 'cmd', 'ps1', 'psm1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'msi', 'msp', 'mst',
  'scr', 'pif', 'reg', 'cpl', 'inf', 'lnk', 'url', 'appref-ms', 'application', 'gadget', 'msc', 'sct', 'ws',
  'library-ms', 'settingcontent-ms', 'diagcab', 'appx', 'appxbundle', 'msix', 'msixbundle', 'chm', 'iqy', 'slk',
  // Run by a handler installed beside (Python's launcher, Java, PowerShell, Excel, the shell): security audit of
  // 2026-12-20, F-5.
  'pyz', 'pyzw', 'pyc', 'jnlp', 'scf', 'wsc', 'xbap', 'ps1xml', 'psc1', 'xll',
  // Linux, and scripts anywhere
  'desktop', 'sh', 'bash', 'zsh', 'csh', 'ksh', 'fish', 'run', 'bin', 'appimage', 'deb', 'rpm', 'py', 'pyw', 'pl',
  'rb', 'php', 'lua', 'tcl', 'xpi', 'crx', 'apk', 'ipa',
]);

/** Whether opening the file would run it: a kind that runs (RUNS), or a file whose executable bit is set. */
export function runsWhenOpened(name: string, mode: number): boolean {
  const ext = /\.([^./\\]+)$/.exec(name)?.[1]?.toLowerCase();
  return (ext !== undefined && RUNS.has(ext)) || (process.platform !== 'win32' && (mode & 0o111) !== 0);
}

/** Where copies to open are kept (1152), each in a folder of its own, by its own name; and for how long. */
const copiesDir = () => join(computerCacheDir(), 'opened');
const COPY_KEPT_MS = 7 * 24 * 60 * 60_000;

/** A file's bytes kept as a copy to open, read only; those kept long enough taken away. What it is then opened by. */
async function keepCopy(name: string, bytes: Uint8Array): Promise<string> {
  const dir = copiesDir();
  for (const old of await readdir(dir).catch((e) => absent(e, [] as string[]))) {
    const st = await stat(join(dir, old)).catch((e) => absent(e, null));
    if (st && Date.now() - st.mtimeMs > COPY_KEPT_MS) await rm(join(dir, old), { recursive: true, force: true }).catch(() => undefined);
  }
  // Its own name, less what no file system takes: what the other app calls it.
  const called = name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120) || 'File';
  const id = randomBytes(8).toString('hex');
  await mkdir(join(dir, id), { recursive: true });
  await writeAtomic(join(dir, id, called), bytes);
  await chmod(join(dir, id, called), 0o444);
  return `${id}/${called}`;
}

/** Where a copy is, by what it is opened by. */
async function copyAt(copy: string): Promise<string> {
  const id = /^([0-9a-f]{16})\/[^/\\]+$/.exec(copy)?.[1];
  const abs = id && join(copiesDir(), id, basename(copy));
  if (!abs || !(await lstat(abs).catch((e) => absent(e, null)))?.isFile()) throw new HttpError(404, 'No such file');
  return abs;
}

/** How a file would be opened, in its app or its folder shown: the workspace's at a path (`rel`), or a copy kept to open. */
async function howToOpen(c: Pick<Context, 'host' | 'q'>): Promise<{ abs: string; rel: string | null; how: OpenHow }> {
  if (!c.host.options.opensFiles) throw new HttpError(404, NOT_HERE);
  const copy = c.q.get('copy');
  const { abs, rel } = copy ? { abs: await copyAt(copy), rel: null } : workspaceFile(c.host, query(z.object({ path: given('path') }), c.q).path);
  return { abs, rel, how: runsWhenOpened(abs, (await stat(abs)).mode) ? 'folder' : 'app' };
}

/** The system's opener, given the file (or, for its folder, told to show it chosen there): no shell between. */
function opener(abs: string, how: OpenHow): [string, string[]] {
  if (process.platform === 'darwin') return ['open', how === 'app' ? [abs] : ['-R', abs]];
  if (process.platform === 'win32') return ['explorer.exe', how === 'app' ? [abs] : [`/select,${abs}`]];
  return ['xdg-open', [how === 'app' ? abs : dirname(abs)]];
}

/** A core route served from its definition (0831 R10e), answering through the host's ports. */
const served = servedBy<HostPorts>();

export const openFileRoutes: Route[] = [
  served(OPENING.copy, { body: { max: MAX_FILE_BYTES } }, async (c) => {
    if (!c.host.options.opensFiles) throw new HttpError(404, NOT_HERE);
    const { name } = c.query(z.object({ name: given('name') }));
    return { copy: await keepCopy(name, await readBytes(c.req, bodyLimit(c.req), TOO_LARGE_FILE)) };
  }),
  served(OPENING.how, async (c) => {
    const { abs, how } = await howToOpen(c);
    const asked = how === 'app' ? c.q.get('apps') : null;
    if (asked === 'all') return { how, apps: await installedApps() };
    return asked === '1' ? { how, ...(await appsFor(abs)) } : { how };
  }),
  served(OPENING.open, async (c) => {
    const { abs, rel, how } = await howToOpen(c);
    const app = c.q.get('app');
    // What another app reads is the file: a text open here written to it first; one LibreOffice has open here closed, as
    // both would save it (1152).
    if (how === 'app' && rel !== null) await c.host.writeOpen(rel, { close: true });
    if (app && how === 'app') {
      await openWith(abs, app).catch((err: Error) => {
        throw err.message === 'No such app' ? new HttpError(400, 'That app is not on this computer.') : new HttpError(500, `The file could not be opened: ${err.message}`);
      });
      return { how };
    }
    const [program, args] = opener(abs, how);
    await runProgram(program, args, { timeout: 15_000, windowsHide: true }).catch((err: NodeJS.ErrnoException | (Error & { code?: number })) => {
      // Explorer says 1 when it has done what it was asked; the others 0.
      if (!(process.platform === 'win32' && err.code === 1)) throw new HttpError(500, `The file could not be opened: ${err.message}`);
    });
    return { how };
  }),
  served(OPENING.writeOpen, async (c) => {
    const { rel } = workspaceFile(c.host, c.query(z.object({ path: given('path') })).path);
    await c.host.writeOpen(rel);
    c.res.writeHead(204, { 'cache-control': 'no-store' });
    c.res.end();
    return SENT;
  }),
  served(OPENING.dragOut, async (c) => {
    if (!c.host.options.opensFiles) throw new HttpError(404, NOT_HERE);
    const path = c.query(z.object({ path: given('path') })).path.replace(/\/+$/, '');
    if (!path) throw new HttpError(400, 'The whole workspace is not dragged out.');
    const abs = c.host.resolvePath(path);
    let st;
    try {
      st = await lstat(abs);
      // eslint-disable-next-line kuraa/read-not-absent -- 404
    } catch {
      throw new HttpError(404, 'No such file');
    }
    if (!st.isFile() && !st.isDirectory()) throw new HttpError(st.isSymbolicLink() ? 403 : 404, 'No such file');
    await c.host.writeOpen(path);
    return { path: abs };
  }),
  served(OPENING.reveal, async (c) => {
    if (!c.host.options.opensFiles) throw new HttpError(404, NOT_HERE);
    // '' the workspace's folder itself, shown in the folder that holds it.
    const path = c.query(z.object({ path: z.string({ error: 'Missing path' }) })).path.replace(/\/+$/, '');
    const abs = c.host.resolvePath(path);
    let st;
    try {
      st = await lstat(abs);
      // eslint-disable-next-line kuraa/read-not-absent -- 404
    } catch {
      throw new HttpError(404, 'No such file');
    }
    if (!st.isFile() && !st.isDirectory()) throw new HttpError(st.isSymbolicLink() ? 403 : 404, 'No such file');
    // What another app finds there is the file: a text open here written to it first.
    await c.host.writeOpen(path);
    const [program, args] = opener(abs, 'folder');
    await runProgram(program, args, { timeout: 15_000, windowsHide: true }).catch((err: NodeJS.ErrnoException | (Error & { code?: number })) => {
      // Explorer says 1 when it has done what it was asked; the others 0.
      if (!(process.platform === 'win32' && err.code === 1)) throw new HttpError(500, `It could not be shown: ${err.message}`);
    });
    c.res.writeHead(204, { 'cache-control': 'no-store' });
    c.res.end();
    return SENT;
  }),
];
