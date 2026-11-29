// The desktop shell. It embeds a hub (loopback, free port, random token): your
// workspaces, added from the app as new folders, folders you open, or joined
// from invitations and links (see @kuraa/host's hub.ts). Or it joins a shared
// host or hub, running none of its own. It loads the web client build, and does
// no file or git work itself: the hub does that, through the helpers @kuraa/host
// exports. The connection reaches the page through the preload bridge
// (kuraa:config), not the URL, so reloading the window keeps it.
//
//   electron .                          your workspaces
//   electron . --open <folder>          your workspaces, with <folder> added and open
//   electron . --join <url> --token <t> join a shared host or hub; none of its own
//   --workspaces <folder>               where new workspaces go (default: Kuraa Workspaces, in the home folder)
//
// For folders it opens itself, the configuration is its Preferences: the hub's
// settings (@kuraa/host's settings.ts, decisions 0046 and 0047), kept in
// preferences.json with the app's data, changed in the client's Preferences
// dialog as in a browser, and applied by the hub in place. These flags win:
//   --engine <id>...     engines to turn on (default: r); --engine none for none
//   --env <id>           where code runs (default: the only environment loaded)
//   --format <id>...     document formats to turn on (default: all)
//   --feature <id>...    features to turn on (default: all; each workspace turns them on too)
//   --component <spec>...   more run components (engines, environments): flag only, see 0047
//   --allow-unsandboxed  allow an environment that is not sandboxed: flag only, see 0047
//   --podman <path>      the Podman program (also KURAA_PODMAN): flag only, see 0047
//   --r-image <image>... base images a workspace may name for R (besides the default)
// The components that ship (@kuraa/run-components: R, Podman containers) are loaded.
//
// It runs the git it ships with (vendor/git, see scripts/fetch-git.mjs), so the
// computer needs none, and every device runs the same one. Run from the repo
// without it fetched, it uses the computer's git.
//
// It updates itself from the releases it was built to look at (updates.ts,
// decision 0051): in the background, put in place when it quits, or at once
// from the page's Restart now.
//
// The window shows only the app's own pages: it does not navigate elsewhere or
// open other windows (web links open in the browser), and the bridge answers
// only the app's own pages.
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell, type ContextMenuParams, type IpcMainEvent, type IpcMainInvokeEvent, type MenuItemConstructorOptions, type WebContents } from 'electron';
import { existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { gitIdentity, inspectFolder, lastResort, onNewerRelease, onNewerVersion, setKuraaVersion, SettingsStore, startHub, defaultWorkspacesFolder, useGitFolder, type CloseOptions, type HostTimings, type RunningHub, type Settings } from '@kuraa/host';
import { standardRunComponents } from '@kuraa/run-components';
import { standardFeatures } from '@kuraa/features';
import type { ShellConfig } from '@kuraa/client';
import { D } from './strings.js';
import { startUpdates, updatable, type Updates } from './updates.js';
import { updateWindow, UPDATES_PAGE } from './update-window.js';
import { keepLog, logFile } from './log.js';

const WEB_INDEX = join(__dirname, 'web', 'index.html');
const LAUNCHER = join(__dirname, 'static', 'launcher.html');
/** Shown at once while the hub starts, so the window is never blank. */
const STARTING = join(__dirname, 'static', 'starting.html');
/** Shown while the app quits and its hub stops: every workspace saved, then what is still to go sent (0131). */
const CLOSING = join(__dirname, 'static', 'closing.html');
/** The only pages the windows may show. */
const OWN_PAGES = [WEB_INDEX, LAUNCHER, STARTING, CLOSING, UPDATES_PAGE].map((p) => pathToFileURL(p).href);
const isOwnPage = (url: string) => OWN_PAGES.includes(url.split(/[?#]/)[0]!);

const { values: flags } = parseArgs({
  args: process.argv.slice(app.isPackaged ? 1 : 2).filter((a) => a !== '.'),
  options: {
    open: { type: 'string' }, join: { type: 'string' }, token: { type: 'string' },
    engine: { type: 'string', multiple: true }, env: { type: 'string' }, format: { type: 'string', multiple: true }, feature: { type: 'string', multiple: true },
    component: { type: 'string', multiple: true }, 'allow-unsandboxed': { type: 'boolean' },
    workspaces: { type: 'string' },
    'r-image': { type: 'string', multiple: true },
    podman: { type: 'string' },
  },
  strict: false,
});
const list = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);

/** The git this app ships, if it has one here; else the computer's. */
function useBundledGit(): void {
  const os = ({ darwin: 'mac', win32: 'win', linux: 'linux' } as Record<string, string>)[process.platform] ?? process.platform;
  const dir = app.isPackaged ? join(process.resourcesPath, 'git') : join(__dirname, '..', 'vendor', 'git', `${os}-${process.arch}`);
  if (!existsSync(dir)) {
    if (app.isPackaged) console.error(`[desktop] no git at ${dir}; using the computer's`);
    return;
  }
  useGitFolder(dir);
}
useBundledGit();

/** The pandoc and Typst this app ships, for rendering Markdown without Podman (0107, 0113); in development, the checkout's (@kuraa/render-pandoc finds them). */
function useBundledRenderTools(): void {
  if (!app.isPackaged) return;
  const render = join(process.resourcesPath, 'render');
  const pandoc = join(render, 'pandoc', 'pandoc.wasm');
  if (existsSync(pandoc)) process.env.KURAA_PANDOC_WASM = pandoc;
  else console.error(`[desktop] no pandoc at ${pandoc}; Markdown renders only where code runs`);
  if (existsSync(join(render, 'typst')) && existsSync(join(render, 'typst-fonts'))) {
    process.env.KURAA_TYPST_WASM = join(render, 'typst');
    process.env.KURAA_TYPST_FONTS = join(render, 'typst-fonts');
  } else console.error(`[desktop] no Typst in ${render}; PDFs only where code runs`);
}
useBundledRenderTools();

// Tests keep the app's own data (preferences, the list of workspaces) apart from the person's. A release keeps
// it in the folder it always had, named in lowercase: the app is called Kuraa now, and on Linux (whose file
// names keep their case) another folder would leave everything there behind.
if (process.env.KURAA_USER_DATA) app.setPath('userData', process.env.KURAA_USER_DATA);
else if (app.isPackaged) app.setPath('userData', join(app.getPath('appData'), 'kuraa'));
// One app on one data folder (0136): started again (on Windows and Linux, any second launch), it ran a second hub
// on the same list of workspaces, the same folders and this device's identity. Electron's lock is kept with the
// data, so it is asked for once the data's folder is set: a test's app, with data of its own, is another app.
// The second gives the first the folder it was to open (--open, from where it was started), and goes.
const FIRST = app.requestSingleInstanceLock({ open: typeof flags.open === 'string' ? resolve(flags.open) : null });
if (!FIRST) app.exit(0);
// The log, in a file: with its data when that is given (tests), else where the system keeps apps' logs.
keepLog(process.env.KURAA_USER_DATA ? join(app.getPath('userData'), 'logs') : undefined);
// Tests run the app out of sight: its windows are never shown, and on a Mac it stays out of the
// Dock and never comes to the front, so it does not take the screen from whoever is working.
const HIDDEN = process.env.KURAA_HIDDEN_WINDOWS === '1';
if (HIDDEN && process.platform === 'darwin') app.setActivationPolicy('accessory');
/** What every window of the app is made with. */
const windowOptions = () => ({
  show: !HIDDEN,
  webPreferences: {
    preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false,
    // A hidden window is otherwise slowed down as if in the background.
    backgroundThrottling: !HIDDEN,
  },
});
// Its preferences: the hub's settings, kept where they always were, with the app's data.
const PREFERENCES_FILE = join(app.getPath('userData'), 'preferences.json');

/** The settings flags set, which win over the preferences, and which the Preferences dialog shows as such. */
function flagSettings(): Partial<Settings> {
  const engines = list(flags.engine);
  return {
    ...(engines ? { runCode: engines.some((e) => e !== 'none') } : {}),
    ...(list(flags['r-image']) ? { rImages: list(flags['r-image']) } : {}),
    ...(list(flags.format) ? { formats: list(flags.format) } : {}),
    ...(list(flags.feature) ? { features: list(flags.feature) } : {}),
    ...(typeof flags.env === 'string' ? { environment: flags.env } : {}),
    ...(typeof flags.workspaces === 'string' ? { workspaces: resolve(flags.workspaces) } : {}),
  };
}
const settings = new SettingsStore(PREFERENCES_FILE, flagSettings());

// In the home folder, never Documents: iCloud keeps Documents on many Macs, and a workspace there is slow and can be damaged (0103).
const defaultWorkspaces = () => defaultWorkspacesFolder();

let window: BrowserWindow | null = null;
let hub: RunningHub | null = null;
/** The hub while it starts: anything asking for it meanwhile waits for this one, never starting another. */
let hubStarting: Promise<RunningHub> | null = null;
let quitting = false;
/** The hub stopped as the app quits (or Quit Now): it may go. */
let closedDown = false;
let updates: Updates | null = null;
/** What the page gets from kuraa:config; null while the launcher shows. */
let config: ShellConfig | null = null;

/** Automated tests may shorten the host's timings (KURAA_TIMINGS): they win over the preferences. */
function testTimings(): Partial<HostTimings> {
  try {
    return JSON.parse(process.env.KURAA_TIMINGS ?? '{}') as Partial<HostTimings>;
  } catch {
    return {};
  }
}

async function stopHub(o?: CloseOptions): Promise<void> {
  // One still starting is stopped once it has.
  const h = hub ?? (await hubStarting?.catch(() => null)) ?? null;
  hub = null;
  if (h) await h.close(o); // flushes and commits open rooms
}

/** Every workspace saved as the app quits: the closing page asks, and offers Quit Now from then on. */
let closingSaved = false;
/** Quit Now on the closing page: the quit stops waiting for the hub. Set once everything is saved. */
let quitNow: (() => void) | null = null;

/**
 * Stop the hub as the app quits (or restarts to update), saying so in the window, never a page that has
 * lost its host (0131): every workspace's edits saved, then what is still to go sent, a while at most.
 * Done once the hub has stopped, or once Quit Now is pressed (only offered when everything is saved).
 */
async function closeDown(restart = false): Promise<void> {
  quitting = true;
  if (window && !window.isDestroyed()) {
    // The page first, while the hub still listens: what the client had still to send goes. Not waited for long.
    await Promise.race([loadPage(CLOSING, restart ? { restart: '1' } : undefined), new Promise((r) => setTimeout(r, 1000))]).catch(() => undefined);
  }
  const cut = new Promise<void>((resolveCut) => {
    void stopHub({
      saved: () => {
        closingSaved = true;
        quitNow = resolveCut;
        if (window && !window.isDestroyed()) window.webContents.send('kuraa:closing-saved');
      },
    }).catch((e: Error) => console.error(`[desktop] stopping the hub: ${e.message}`)).finally(resolveCut);
  });
  await cut;
  closedDown = true;
}

/** The window's page loads, one after another: a load started while another is under way would cut it short. */
let loads: Promise<void> = Promise.resolve();

/**
 * Show one of the app's pages, once any load before it is done. One cut short
 * all the same (a reload while it loaded: ERR_ABORTED) is no error: the other shows.
 */
function loadPage(file: string, query?: Record<string, string>): Promise<void> {
  const next = loads.catch(() => undefined).then(async () => {
    if (!window) return;
    try {
      await window.loadFile(file, query ? { query } : undefined);
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_ABORTED') throw e;
    }
  });
  loads = next;
  return next;
}

/** The client sets the window title itself, from the workspace and open file. */
function loadClient(next: ShellConfig): Promise<void> {
  config = next;
  return loadPage(WEB_INDEX);
}

/** This app's hub, started if it is not running (or the one starting). */
async function ensureHub(): Promise<RunningHub> {
  if (hub) return hub;
  hubStarting ??= startOwnHub().finally(() => (hubStarting = null));
  return hubStarting;
}

async function startOwnHub(): Promise<RunningHub> {
  // --workspaces keeps the list in that folder; otherwise it lives with the app's own data, so it survives choosing another folder.
  const custom = typeof flags.workspaces === 'string';
  const engines = list(flags.engine);
  // Which version this is, said to other devices (0099): one on an older release learns a newer is out.
  await setKuraaVersion(app.isPackaged ? app.getVersion() : null);
  const started = await startHub({
    ...(custom ? { root: flags.workspaces as string } : { registry: join(app.getPath('userData'), 'workspaces.json') }),
    defaultRoot: defaultWorkspaces(),
    // Loopback: the person using the app is its owner (Preferences, Open a folder…, identity, online copy).
    host: '127.0.0.1',
    port: 0,
    settings,
    // What only flags set: more components, the sandbox, the Podman program, engines named; and tests' timings.
    hosts: {
      features: standardFeatures,
      run: {
        ...(engines ? { engines } : {}),
        components: [...standardRunComponents, ...(list(flags.component) ?? [])],
        allowUnsandboxed: flags['allow-unsandboxed'] === true,
        options: { podman: { podman: typeof flags.podman === 'string' ? flags.podman : undefined } },
      },
      timings: testTimings(),
    },
    log: (m) => console.log(`[hub] ${m}`),
  });
  hub = started;
  console.log(`[desktop] hub ${started.url} on ${started.hub.root}`);
  return started;
}

/**
 * Your workspaces: the hub, in the client, with `workspace` open if given. The
 * name and email suggested are git's, for `folder` (a folder just opened) or in general.
 */
async function showWorkspaces(workspace?: string, folder = app.getPath('home')): Promise<void> {
  const h = await ensureHub();
  const who = await gitIdentity(folder);
  await loadClient({ hostUrl: h.url, token: h.token, ...who, managesHost: true, workspace });
}

/** Add a local folder to the workspaces, and open it. Returns false if the user declined. */
async function openFolder(path: string): Promise<boolean> {
  if (!existsSync(path)) throw new Error(D.folder.missing(path));
  const folder = await inspectFolder(path);
  if (!folder.repoRoot) {
    // Not yet a git repository: say what using it means, in plain words (git is named once, in passing).
    const { response } = await dialog.showMessageBox(window!, {
      type: 'question',
      buttons: [D.folder.use, D.folder.cancel],
      defaultId: 0,
      cancelId: 1,
      message: D.folder.useAsk(basename(folder.dir)),
      detail: D.folder.useDetail(folder.entries),
    });
    if (response !== 0) return false;
  }
  const h = await ensureHub();
  const w = await h.hub.addFolder(folder.repoRoot ?? folder.dir, !folder.repoRoot);
  await showWorkspaces(w.id, w.path);
  return true;
}

/** Join a shared host or hub. None of this app's own runs. */
async function joinHost(url: string, token: string): Promise<void> {
  await stopHub();
  const who = await gitIdentity(app.getPath('home'));
  await loadClient({ hostUrl: url.replace(/\/$/, ''), token, ...who, managesHost: false });
}

/** Back to the launcher, stopping this app's hub (which flushes and commits). */
async function leave(): Promise<void> {
  await stopHub();
  await showLauncher();
}

/**
 * Open a folder… from the app's menu: the page does it, through the hub, as in a
 * browser (its own dialogs). From the launcher, or while joined to another
 * server, this app's own workspaces are opened with it.
 */
async function pickFolder(): Promise<void> {
  if (config?.managesHost && window) return void window.webContents.send('kuraa:open-folder');
  const r = await dialog.showOpenDialog(window!, { properties: ['openDirectory', 'createDirectory'], message: D.folder.choose });
  if (r.canceled || !r.filePaths[0]) return;
  try {
    await openFolder(r.filePaths[0]);
  } catch (e) {
    dialog.showErrorBox(D.folder.couldNotOpen, (e as Error).message);
  }
}

function showLauncher(): Promise<void> {
  config = null;
  window!.setTitle('Kuraa');
  return loadPage(LAUNCHER);
}

/** Preferences: the client's dialog, in the page (this app's own workspaces opened first, from the launcher). */
async function showPreferences(): Promise<void> {
  if (!window) return;
  if (!config) {
    await showWorkspaces();
  }
  window.webContents.send('kuraa:preferences');
}

/** Ask the page to show its Markdown and shortcuts sheet (the client, if it is loaded). */
function showHelp(): void {
  if (config && window) window.webContents.send('kuraa:help');
}

/** Check for Updates… in the app's menu: a window that looks now, and shows how it goes (update-window.ts). Made once updates have started. */
let updatesWindow: ReturnType<typeof updateWindow> | null = null;
const checkForUpdates = async (): Promise<void> => updatesWindow?.show();

/** Save every workspace, quit, put the update in place, and start again. */
async function restartToUpdate(): Promise<void> {
  await updates?.restart(() => closeDown(true));
}

function buildMenu(): void {
  const isMac = process.platform === 'darwin';
  const updatesItem = { label: D.menu.checkUpdates, click: () => void checkForUpdates().catch((e: Error) => dialog.showErrorBox(D.updates.title, e.message)) };
  // Settings: the client's one window, with your own settings and this computer's server's
  // (decision 0060). ⌘, is the page's own (its menu), so Settings takes ⌥⌘, (decision 0044);
  // the in-app menu also opens it (Settings…). Both open the client's window.
  const preferencesItem = { label: D.menu.preferences, accelerator: 'CmdOrCtrl+Alt+,', click: () => void showPreferences().catch((e: Error) => dialog.showErrorBox(D.errors.workspaces, e.message)) };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { role: 'about' as const }, updatesItem, { type: 'separator' as const }, preferencesItem, { type: 'separator' as const },
        { role: 'services' as const }, { type: 'separator' as const },
        { role: 'hide' as const }, { role: 'hideOthers' as const }, { role: 'unhide' as const }, { type: 'separator' as const }, { role: 'quit' as const },
      ],
    }] : []),
    {
      label: 'File',
      submenu: [
        { label: D.menu.yourWorkspaces, click: () => void showWorkspaces() },
        { label: D.menu.openFolder, accelerator: 'CmdOrCtrl+O', click: () => void pickFolder() },
        ...(isMac ? [] : [{ type: 'separator' as const }, preferencesItem]),
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    // Edit's standard items (undo, cut, copy, paste, select all…). Find (⌘F) is the page's own, so no item takes its key.
    { role: 'editMenu' },
    // The standard View menu, less Force Reload, whose ⇧⌘R renders the document in the page. Developer Tools takes
    // ⌥⌘J, not its usual ⌥⌘I, which is the page's own (a new R chunk).
    {
      label: 'View',
      submenu: [
        { role: 'reload' as const }, { role: 'toggleDevTools' as const, accelerator: 'Alt+CmdOrCtrl+J' }, { type: 'separator' as const },
        { role: 'resetZoom' as const }, { role: 'zoomIn' as const }, { role: 'zoomOut' as const }, { type: 'separator' as const },
        { role: 'togglefullscreen' as const },
      ],
    },
    { role: 'windowMenu' },
    // ⌘/ is the page's own key for the sheet: shown here, not taken from the page.
    { role: 'help', label: D.menu.help, submenu: [
      { label: D.menu.shortcuts, accelerator: 'CmdOrCtrl+/', registerAccelerator: false, click: () => showHelp() },
      // What the app said, connecting to other devices above all (log.ts).
      { label: D.menu.showLog, click: () => {
        const f = logFile();
        if (f) shell.showItemInFolder(f);
      } },
      ...(isMac ? [] : [{ type: 'separator' as const }, updatesItem]),
    ] },
  ]));
}

/** Whether a bridge call comes from one of the app's own pages (not a page that got into the window somehow). */
const fromOwnPage = (e: IpcMainEvent | IpcMainInvokeEvent) => !!e.senderFrame && isOwnPage(e.senderFrame.url);

// An update downloaded: the page asks when it starts (a reload, another workspace), and is told when it is.
ipcMain.on('kuraa:update-ready?', (e) => {
  if (fromOwnPage(e) && updates?.ready) e.sender.send('kuraa:update-ready', updates.ready);
});
ipcMain.on('kuraa:restart-to-update', (e) => {
  if (fromOwnPage(e)) void restartToUpdate().catch((err: Error) => dialog.showErrorBox(D.updates.title, err.message));
});

// The closing page (closeDown): whether everything is saved yet, and Quit Now.
ipcMain.on('kuraa:closing-saved?', (e) => {
  if (fromOwnPage(e) && closingSaved) e.sender.send('kuraa:closing-saved');
});
ipcMain.on('kuraa:quit-now', (e) => {
  if (fromOwnPage(e)) quitNow?.();
});

ipcMain.on('kuraa:config', (e) => {
  e.returnValue = fromOwnPage(e) ? config : null;
});
ipcMain.handle('kuraa:open-folder', (e) => (fromOwnPage(e) ? pickFolder() : undefined));
ipcMain.handle('kuraa:leave', (e) => (fromOwnPage(e) ? leave() : undefined));
ipcMain.handle('kuraa:home', (e) => (fromOwnPage(e) ? showWorkspaces() : undefined));
// A folder the person picks (to open as a workspace, for new workspaces, or for packages and tools), or null.
ipcMain.handle('kuraa:choose-folder', async (e, purpose: unknown) => {
  if (!fromOwnPage(e) || !window) return null;
  const message = purpose === 'data' ? D.folder.whereData : purpose === 'workspaces' ? D.folder.whereNew : D.folder.choose;
  const r = await dialog.showOpenDialog(window, { properties: ['openDirectory', 'createDirectory'], message });
  return r.canceled ? null : (r.filePaths[0] ?? null);
});
ipcMain.handle('kuraa:join', async (e, url: string, token: string) => {
  if (!fromOwnPage(e)) return D.errors.notAllowed;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/api/workspace`, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) return res.status === 401 ? D.join.rejected : D.join.answered(res.status);
  } catch (e) {
    return D.join.unreachable(url, (e as Error).message);
  }
  await joinHost(url, token);
  return null;
});

// No page in this app opens windows, navigates away, or embeds web views. A
// link to the web opens in the browser; anything else goes nowhere.
app.on('web-contents-created', (_e, contents) => {
  const openOutside = (url: string) => {
    if (/^(https?|mailto):/i.test(url)) void shell.openExternal(url);
  };
  contents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (isOwnPage(url)) return;
    event.preventDefault();
    openOutside(url);
  });
  contents.on('will-redirect', (event, url) => {
    if (!isOwnPage(url)) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
  // A link followed inside a frame (the Preview panel's rendered document) does not load
  // another site in the window: a web link opens in the browser instead.
  contents.on('will-frame-navigate', (event) => {
    const { url, isMainFrame } = event;
    if (isMainFrame || isOwnPage(url) || /^about:(srcdoc|blank)/.test(url)) return;
    event.preventDefault();
    openOutside(url);
  });
  contents.on('context-menu', (_event, params) => {
    // Only if the page did not show a menu of its own: the preload says, usually first; wait briefly for it.
    const decide = (tries: number) => {
      if (Date.now() - pageMenu.at < 500) {
        const { prevented } = pageMenu;
        pageMenu = { prevented: false, at: 0 };
        if (!prevented) showContextMenu(contents, params);
      } else if (tries > 0) setTimeout(() => decide(tries - 1), 20);
      else showContextMenu(contents, params);
    };
    decide(5);
  });
});

/** A word the page's own menu (a table's) adds to the dictionary, as the native menu's Add to Dictionary does. */
ipcMain.on('kuraa:add-to-dictionary', (e, word: unknown) => {
  if (fromOwnPage(e) && typeof word === 'string' && word && word.length < 100) e.sender.session.addWordToSpellCheckerDictionary(word);
});

/** The page's word on its latest right-click: whether it answered it itself (preload.ts). */
let pageMenu = { prevented: false, at: 0 };
ipcMain.on('kuraa:context-menu', (e, prevented: unknown) => {
  if (fromOwnPage(e)) pageMenu = { prevented: prevented === true, at: Date.now() };
});

/**
 * The right-click menu: spelling suggestions and Add to Dictionary for a
 * misspelled word, Look Up on a Mac, then Cut, Copy, Paste and Select All, as
 * the place allows.
 */
function showContextMenu(contents: WebContents, params: ContextMenuParams): void {
  const items: MenuItemConstructorOptions[] = [];
  const word = params.misspelledWord;
  if (word) {
    for (const suggestion of params.dictionarySuggestions.slice(0, 6)) {
      items.push({ label: suggestion, click: () => contents.replaceMisspelling(suggestion) });
    }
    if (!params.dictionarySuggestions.length) items.push({ label: D.noSuggestions, enabled: false });
    items.push({ label: D.addToDictionary, click: () => contents.session.addWordToSpellCheckerDictionary(word) });
    items.push({ type: 'separator' });
  }
  const selected = params.selectionText.trim();
  if (process.platform === 'darwin' && selected) {
    items.push({ label: D.lookUp(selected.length > 24 ? `${selected.slice(0, 24)}…` : selected), click: () => contents.showDefinitionForSelection() });
    items.push({ type: 'separator' });
  }
  const { editFlags } = params;
  if (params.isEditable) items.push({ role: 'cut', enabled: editFlags.canCut });
  if (params.isEditable || selected) items.push({ role: 'copy', enabled: editFlags.canCopy });
  if (params.isEditable) items.push({ role: 'paste', enabled: editFlags.canPaste });
  if (items.length && items[items.length - 1]!.type !== 'separator') items.push({ type: 'separator' });
  items.push({ role: 'selectAll', enabled: editFlags.canSelectAll });
  Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(contents) ?? undefined });
}

// The app started again on the same data: this one's window comes forward, and the folder the other was to open
// opens here. Its other flags are not taken: they are for an app as it starts.
app.on('second-instance', (_event, _argv, _cwd, data) => {
  if (quitting || !window || window.isDestroyed()) return;
  console.log('[desktop] started again: this one comes forward');
  if (!HIDDEN) {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }
  const open = (data as { open?: unknown } | null)?.open;
  if (typeof open === 'string') void openFolder(open).catch((e: Error) => dialog.showErrorBox(D.folder.couldNotOpen, e.message));
});

/** What a page may ask Chromium for: copying to the clipboard (links, invitations, keys) and the page's full screen. */
const PERMITTED = new Set(['clipboard-sanitized-write', 'fullscreen']);

/**
 * The app's own pages get what the app uses, and nothing else gets anything (0136): with no handler Electron
 * grants whatever a page asks (the camera, the microphone, where the computer is, notifications, reading the
 * clipboard, USB and serial devices), and a rendered document in the Preview is a page. Cut, copy and paste from
 * the keyboard and the menus ask nothing; spell checking is the platform's.
 */
function permitOnlyWhatIsUsed(): void {
  const { session } = window!.webContents;
  session.setPermissionRequestHandler((_contents, permission, answer, details) => answer(PERMITTED.has(permission) && isOwnPage(details.requestingUrl)));
  session.setPermissionCheckHandler((contents, permission, _origin, details) => PERMITTED.has(permission) && isOwnPage(details.requestingUrl ?? contents?.getURL() ?? ''));
  session.setDevicePermissionHandler(() => false);
}

app.whenReady().then(async () => {
  // A second launch has given what it had to the first, and is going.
  if (!FIRST) return;
  buildMenu();
  updates = startUpdates({ log: (m) => console.log(m), ready: (version) => window?.webContents.send('kuraa:update-ready', version) });
  updatesWindow = updateWindow({
    parent: () => window,
    updates,
    why: () => updatable() ?? '',
    current: app.getVersion(),
    restart: restartToUpdate,
    webPreferences: windowOptions().webPreferences,
  });
  // A device of a workspace runs a newer kuraa: this one does not sync with it until updated, so look now.
  void onNewerVersion(() => void updates?.check());
  // One runs a newer release, speaking the same protocol (0099): looked for now too, as installed apps would later.
  void onNewerRelease(() => void updates?.check());
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    title: 'Kuraa',
    // The pages' own background, so nothing flashes white before the first one shows.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#171716' : '#fbfaf8',
    ...windowOptions(),
  });
  // Closing the window quits the app: the window stays, saying so, while the hub stops (0131).
  window.on('close', (event) => {
    if (closedDown || (!quitting && !hub && !hubStarting)) return;
    event.preventDefault();
    app.quit();
  });
  window.on('closed', () => (window = null));
  permitOnlyWhatIsUsed();
  // At once, while this app's hub starts: never a blank window, however slow the network makes starting.
  void loadPage(STARTING).catch(() => undefined);

  const values = flags;
  try {
    if (typeof values.open === 'string') {
      if (!(await openFolder(values.open))) await showLauncher();
    } else if (typeof values.join === 'string') {
      await joinHost(values.join, typeof values.token === 'string' ? values.token : '');
    } else {
      await showWorkspaces();
    }
  } catch (e) {
    dialog.showErrorBox('Kuraa', (e as Error).message);
    await showLauncher();
  }
});

// An error nothing caught: said, every workspace's edits saved that can be, and the app goes on (no
// dialog, no quitting over one workspace's error); errors coming too fast quit, saving first.
lastResort({ log: (m) => console.error(`[kuraa] ${m}`), save: async () => hub?.hub.saveAll(), stop: () => app.quit() });

// Flush and commit before quitting, the window saying so (closeDown).
// Asked again meanwhile (⌘Q, the window closed): as Quit Now, once everything is saved; never sooner.
app.on('before-quit', (event) => {
  if (closedDown || (!quitting && !hub && !hubStarting)) return;
  event.preventDefault();
  if (quitting) return void quitNow?.();
  void closeDown().finally(() => app.quit());
});

app.on('window-all-closed', () => app.quit());
