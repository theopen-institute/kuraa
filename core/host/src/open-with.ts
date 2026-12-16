// The apps on this computer that open a file, for Open in… (0527): the system's own list, the one it opens the kind
// in first. Only where the host opens files (open-files.ts says where). The person chooses one of them; an app is
// never named by the page, only chosen from this list again, so nothing the page sends is run.
//
// - macOS: Launch Services (NSWorkspace's apps for the file's address, and its default), asked through JavaScript for
//   Automation, which every Mac has; opened by `open -a`.
// - Linux: the desktop's MIME database (`xdg-mime` for the file's type, `gio mime` for its apps, their names from
//   their .desktop files); opened by `gio launch`. Where either is missing, no list: the default app only.
// - Windows: no list here; the system's own Open with dialog is shown instead (`chooser`), which lists the apps and
//   remembers a choice as the system does.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { runProgram } from './programs.js';

/** An app that opens the file: its id (an app's path on macOS, a desktop entry on Linux), its name, and whether it is the default. */
export interface OpenWithApp {
  id: string;
  name: string;
  default: boolean;
}

/** The apps, and whether the system has a chooser of its own to show instead (Windows). */
export interface OpenWith {
  apps: OpenWithApp[];
  chooser: boolean;
}

const MAC_APPS = `
ObjC.import('AppKit');
function run(argv) {
  const ws = $.NSWorkspace.sharedWorkspace;
  const url = $.NSURL.fileURLWithPath(argv[0]);
  const first = ws.URLForApplicationToOpenURL(url);
  const apps = ws.URLsForApplicationsToOpenURL(url);
  const fm = $.NSFileManager.defaultManager;
  const out = [];
  for (let i = 0; i < apps.count; i++) {
    const p = apps.objectAtIndex(i).path.js;
    out.push({ id: p, name: fm.displayNameAtPath(p).js, default: !first.isNil() && first.path.js === p });
  }
  return JSON.stringify(out);
}`;

/** Copies of an app no one chose to install as one (a test browser in a cache, an app inside a hidden folder). */
const tucked = (path: string) => /\/\.|\/Library\/Caches\//.test(path);

/** One of each name, the default first, then by name; an app's own ".app" left off its name. */
export function tidy(apps: OpenWithApp[]): OpenWithApp[] {
  const seen = new Map<string, OpenWithApp>();
  for (const a of apps) {
    const name = a.name.replace(/\.app$/i, '');
    const was = seen.get(name.toLowerCase());
    if (!was || (a.default && !was.default)) seen.set(name.toLowerCase(), { ...a, name });
  }
  return [...seen.values()].sort((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
}

async function macApps(abs: string): Promise<OpenWithApp[]> {
  const { stdout } = await runProgram('osascript', ['-l', 'JavaScript', '-e', MAC_APPS, abs], { timeout: 10_000 });
  return tidy((JSON.parse(stdout) as OpenWithApp[]).filter((a) => a.default || !tucked(a.id)));
}

/** Where a desktop entry's file is: the person's applications, then the system's (XDG Base Directory). */
function desktopFile(id: string): string | null {
  const dirs = [process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), ...(process.env.XDG_DATA_DIRS || '/usr/local/share:/usr/share').split(':')];
  for (const d of dirs.filter(Boolean)) {
    // eslint-disable-next-line kuraa/read-not-absent -- an app looked for: not offered
    for (const f of [join(d, 'applications', id), join(d, 'applications', id.replace('-', '/'))]) if (existsSync(f)) return f;
  }
  return null;
}

/** A desktop entry's name, as its [Desktop Entry] says (unlocalised); its id without .desktop where it says none. */
function desktopName(file: string, id: string): string {
  const text = readFileSync(file, 'utf8');
  const entry = /^\[Desktop Entry\]\s*$([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(text)?.[1] ?? text;
  return /^Name=(.+)$/m.exec(entry)?.[1]?.trim() || id.replace(/\.desktop$/, '');
}

/** `gio mime`'s answer, read: its default, and every app it lists (registered and recommended). */
export function gioApps(out: string): { first: string | null; ids: string[] } {
  const first = /^Default application[^:]*:\s*(\S+\.desktop)\s*$/m.exec(out)?.[1] ?? null;
  const ids = [...new Set([...out.matchAll(/^\s+(\S+\.desktop)\s*$/gm)].map((m) => m[1]!))];
  if (first && !ids.includes(first)) ids.unshift(first);
  return { first, ids };
}

async function linuxApps(abs: string): Promise<OpenWithApp[]> {
  const env = { ...process.env, LC_ALL: 'C' };
  const type = (await runProgram('xdg-mime', ['query', 'filetype', abs], { timeout: 10_000, env })).stdout.trim();
  if (!type) return [];
  const { first, ids } = gioApps((await runProgram('gio', ['mime', type], { timeout: 10_000, env })).stdout);
  const apps: OpenWithApp[] = [];
  for (const id of ids) {
    const file = desktopFile(id);
    if (file) apps.push({ id, name: desktopName(file, id), default: id === first });
  }
  return tidy(apps);
}

/**
 * The apps on this computer that open the file at `abs`. None where the system cannot say (a Linux without gio): the
 * default app is still there, by `/api/open-file`. Never throws: a list that cannot be had is an empty one.
 */
export async function appsFor(abs: string): Promise<OpenWith> {
  if (process.platform === 'win32') return { apps: [], chooser: true };
  try {
    return { apps: process.platform === 'darwin' ? await macApps(abs) : await linuxApps(abs), chooser: false };
  } catch {
    return { apps: [], chooser: false };
  }
}

/** The file opened in the app chosen (one `appsFor` listed), or the system's own chooser (Windows: `chooser`). */
export async function openWith(abs: string, app: string): Promise<void> {
  if (process.platform === 'win32') {
    if (app !== 'chooser') throw new Error('No such app');
    await runProgram('rundll32.exe', ['shell32.dll,OpenAs_RunDLL', abs], { timeout: 15_000, windowsHide: true });
    return;
  }
  if (!(await appsFor(abs)).apps.some((a) => a.id === app)) throw new Error('No such app');
  if (process.platform === 'darwin') await runProgram('open', ['-a', app, abs], { timeout: 15_000 });
  else await runProgram('gio', ['launch', desktopFile(app)!, abs], { timeout: 15_000 });
}
