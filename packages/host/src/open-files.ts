// A workspace file opened in this computer's own app for its kind (0301): what the page offers for a file Kuraa does
// not open. Only where the host opens files (`opensFiles`: a hub listening on this computer alone, not a server's,
// 0047), as the person using it is at this computer; elsewhere the page downloads the file.
//
// A file that would run as a program when opened (an .exe, a .command, a script with its executable bit set) is never
// opened: its folder is shown, with the file chosen, for the person to do with it what they will. Files come into a
// workspace from other people's devices, and a click on Open is not a choice to run what one of them sent.
//
//   GET  /api/open-file?path=   how it would be opened: { how: 'app' | 'folder' }; 404 where the host opens no files.
//                               With `apps=1`, the apps that open it too (0527: Open in…): { how, apps, chooser }
//   POST /api/open-file?path=   opened so; with `app=`, in that one of the apps listed (or `chooser`, the system's
//                               own Open with dialog, where `chooser` was said). A text open here is written first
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
import { lstat, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import { HttpError } from './base/errors.js';
import type { Context, Route } from './http-core.js';
import { given, query } from './input.js';
import { appsFor, openWith } from './open-with.js';
import { runProgram } from './programs.js';
import { workspaceFile } from './writing.js';

const NOT_HERE = 'Files are opened in their own apps only on the computer running this host, while it is not open to the network.';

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
  // Linux, and scripts anywhere
  'desktop', 'sh', 'bash', 'zsh', 'csh', 'ksh', 'fish', 'run', 'bin', 'appimage', 'deb', 'rpm', 'py', 'pyw', 'pl',
  'rb', 'php', 'lua', 'tcl', 'xpi', 'crx', 'apk', 'ipa',
]);

/** Whether opening the file would run it: a kind that runs (RUNS), or a file whose executable bit is set. */
export function runsWhenOpened(name: string, mode: number): boolean {
  const ext = /\.([^./\\]+)$/.exec(name)?.[1]?.toLowerCase();
  return (ext !== undefined && RUNS.has(ext)) || (process.platform !== 'win32' && (mode & 0o111) !== 0);
}

/** How the file at a workspace path would be opened: in its app, or its folder shown. */
async function howToOpen(c: Context): Promise<{ abs: string; rel: string; how: 'app' | 'folder' }> {
  if (!c.host.options.opensFiles) throw new HttpError(404, NOT_HERE);
  const { abs, rel } = workspaceFile(c.host, query(z.object({ path: given('path') }), c.q).path);
  return { abs, rel, how: runsWhenOpened(rel, (await stat(abs)).mode) ? 'folder' : 'app' };
}

/** The system's opener, given the file (or, for its folder, told to show it chosen there): no shell between. */
function opener(abs: string, how: 'app' | 'folder'): [string, string[]] {
  if (process.platform === 'darwin') return ['open', how === 'app' ? [abs] : ['-R', abs]];
  if (process.platform === 'win32') return ['explorer.exe', how === 'app' ? [abs] : [`/select,${abs}`]];
  return ['xdg-open', [how === 'app' ? abs : dirname(abs)]];
}

export const openFileRoutes: Route[] = [
  {
    method: 'GET',
    path: '/api/open-file',
    handle: async (c) => {
      const { abs, how } = await howToOpen(c);
      const listed = how === 'app' && c.q.get('apps') === '1' ? await appsFor(abs) : null;
      c.res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      c.res.end(JSON.stringify(listed ? { how, ...listed } : { how }));
    },
  },
  {
    method: 'POST',
    path: '/api/open-file',
    handle: async (c) => {
      const { abs, rel, how } = await howToOpen(c);
      const app = c.q.get('app');
      // What another app reads is the file: a text open here written to it first.
      if (how === 'app') await c.host.writeOpen(rel);
      if (app && how === 'app') {
        await openWith(abs, app).catch((err: Error) => {
          throw err.message === 'No such app' ? new HttpError(400, 'That app does not open this file.') : new HttpError(500, `The file could not be opened: ${err.message}`);
        });
        c.res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        c.res.end(JSON.stringify({ how }));
        return;
      }
      const [program, args] = opener(abs, how);
      await runProgram(program, args, { timeout: 15_000, windowsHide: true }).catch((err: NodeJS.ErrnoException | (Error & { code?: number })) => {
        // Explorer says 1 when it has done what it was asked; the others 0.
        if (!(process.platform === 'win32' && err.code === 1)) throw new HttpError(500, `The file could not be opened: ${err.message}`);
      });
      c.res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      c.res.end(JSON.stringify({ how }));
    },
  },
  {
    method: 'POST',
    path: '/api/write-open',
    handle: async (c) => {
      const { rel } = workspaceFile(c.host, query(z.object({ path: given('path') }), c.q).path);
      await c.host.writeOpen(rel);
      c.res.writeHead(204, { 'cache-control': 'no-store' });
      c.res.end();
    },
  },
  {
    method: 'POST',
    path: '/api/drag-out',
    handle: async (c) => {
      if (!c.host.options.opensFiles) throw new HttpError(404, NOT_HERE);
      const path = query(z.object({ path: given('path') }), c.q).path.replace(/\/+$/, '');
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
      c.res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      c.res.end(JSON.stringify({ path: abs }));
    },
  },
  {
    method: 'POST',
    path: '/api/reveal',
    handle: async (c) => {
      if (!c.host.options.opensFiles) throw new HttpError(404, NOT_HERE);
      // '' the workspace's folder itself, shown in the folder that holds it.
      const path = query(z.object({ path: z.string({ error: 'Missing path' }) }), c.q).path.replace(/\/+$/, '');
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
    },
  },
];
