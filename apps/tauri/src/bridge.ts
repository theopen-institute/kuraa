// The Tauri app's side of the ShellBridge (core/client/src/shell.ts), as
// window.kuraa: what the Electron app's preload offers, run in every page the
// main window shows, before the page's own scripts (the shell's initialization
// script, bundled into build/bridge.js). The launcher page uses home and openFolder
// (joining a shared host is the command line's, --join: 0249, 0311); the client reads config at start-up, uses leave from Settings, picks
// folders with the system's dialog, asks what the app offers of the platform's services (0369: the system's spell
// checker and voices, the menu bar, whose items Kuraa's commands are), and is told when the app's own menus ask for
// Settings or Open Folder, and when an update is ready. Everything else goes through the hub's API, as in a browser
// (decision 0047). The shell (src-tauri/src/bridge.rs) answers each call only from
// the pages it is for.
//
// The connection reaches the page in its address (`#kuraa-config=…`, put there
// by the shell, shell.rs), taken from it at once and kept for this tab, so
// reloading the window keeps it, as the Electron app's synchronous config did.
import { definePlatform, invoke, platformTold } from './platform.js';
import type { FirstWords, HeldUpdate, PlatformBridge, ReleaseNotes, ShellBridge, ShellConfig, UpdateReady, WindowOpens } from '@kuraa-writer/client';
import { forwardConsole } from './page-console.js';
import { forPage } from '@kuraa-writer/platform-kit';

// First, so that what the bridge and the page say from the start reaches the terminal too, where the app asked.
forwardConsole();

const KEY = 'kuraa:shell-config';

/** The notes of the releases since the version running, as the shell says them (updates.rs: [{ version, notes, text }], 0296). */
function earlierOf(earlier: unknown): ReleaseNotes[] {
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  return (Array.isArray(earlier) ? earlier : []).flatMap((e: unknown): ReleaseNotes[] => {
    const r = (e ?? {}) as { version?: unknown; notes?: unknown; text?: unknown };
    return typeof r.version === 'string' && typeof r.text === 'string' && r.text ? [{ version: r.version, url: str(r.notes), text: r.text }] : [];
  });
}

/** An update ready as the shell says it (updates.rs: { version, notes, text, earlier }), or null if it is not one. */
function updateReady(u: unknown): UpdateReady | null {
  const { version, notes, text, earlier } = (u ?? {}) as { version?: unknown; notes?: unknown; text?: unknown; earlier?: unknown };
  if (typeof version !== 'string') return null;
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  return { version, url: str(notes), text: str(text), earlier: earlierOf(earlier) };
}

/** The connection in the page's address (taken out of it, so it does not linger), else the one kept for this tab. */
function readConfig(): ShellConfig | null {
  const url = new URL(location.href);
  const m = /^#kuraa-config=([\w-]+)$/.exec(url.hash);
  if (m || url.searchParams.has('kuraa-shell')) {
    url.searchParams.delete('kuraa-shell');
    if (m) url.hash = '';
    history.replaceState(history.state, '', url.href.replace(/#$/, ''));
  }
  try {
    if (m) {
      const bytes = Uint8Array.from(atob(m[1]!.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const config = JSON.parse(new TextDecoder().decode(bytes)) as ShellConfig;
      sessionStorage.setItem(KEY, JSON.stringify(config));
      return config;
    }
    const kept = sessionStorage.getItem(KEY);
    return kept ? (JSON.parse(kept) as ShellConfig) : null;
  } catch {
    return null;
  }
}

/** The page a window of its own loads (1016): this hub's, the connection in its address as this one's was. */
function windowPage(config: ShellConfig, opens: WindowOpens): string {
  const url = new URL('/', location.href);
  url.searchParams.set('kuraa-shell', '1');
  const bytes = new TextEncoder().encode(JSON.stringify({ ...config, opens }));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  url.hash = `kuraa-config=${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  return url.href;
}

/** What the shell tells the page, by event: heard by whoever listens, or kept until someone does. */
const handlers = new Map<string, (value: unknown) => void>();
const waiting = new Map<string, unknown[]>();
window.__kuraaShell = {
  emit(event, value) {
    if (event === 'platform') return platformTold(value);
    const h = handlers.get(event);
    if (h) h(value);
    else waiting.set(event, [...(waiting.get(event) ?? []), value]);
  },
};
/** An update held, as the shell says it (0293), or null: not one. */
function heldUpdate(u: unknown): HeldUpdate | null {
  const { version, servers, notes, text, earlier } = (u ?? {}) as Record<string, unknown>;
  if (typeof version !== 'string' || !Array.isArray(servers)) return null;
  const said = (v: unknown) => (typeof v === 'string' ? v : null);
  const list = servers
    .map((s) => (s ?? {}) as Record<string, unknown>)
    .filter((s) => typeof s.server === 'string' && typeof s.workspace === 'string')
    .map((s) => ({ server: s.server as string, workspace: s.workspace as string, release: said(s.release) }));
  return list.length ? { version, servers: list, notes: said(notes), text: said(text), earlier: earlierOf(earlier) } : null;
}

function listen(event: string, fn: (value: unknown) => void): void {
  handlers.set(event, fn);
  for (const v of waiting.get(event) ?? []) fn(v);
  waiting.delete(event);
}

const isAppPage = location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';

/**
 * The window's title bar over the page's top (0514: a Mac's, desktop.rs), its buttons at the upper left. A page that
 * draws its own row there says so (`data-window-row` on its root element: the web client's, while it is drawn). Any
 * other (the app's own pages, a joined host's of an older Kuraa, the client with its page alone) is moved down below
 * a strip the window is dragged by, as its title bar was, and double-clicked to zoom (Tauri's `data-tauri-drag-region`).
 */
const FRAME = window.__kuraaFrame === 'overlay' ? ('overlay' as const) : undefined;
if (FRAME) {
  const strip = () => {
    if (document.getElementById('kuraa-window-strip')) return;
    const style = document.createElement('style');
    style.textContent = [
      'html:not([data-window-row]) { box-sizing: border-box; border-top: 44px solid transparent; }',
      '#kuraa-window-strip { position: fixed; top: 0; left: 0; right: 0; height: 44px; z-index: 2147483647; }',
      'html[data-window-row] #kuraa-window-strip { display: none; }',
    ].join('\n');
    const el = document.createElement('div');
    el.id = 'kuraa-window-strip';
    el.setAttribute('data-tauri-drag-region', '');
    document.head.append(style);
    document.body.append(el);
  };
  if (document.body) strip();
  else document.addEventListener('DOMContentLoaded', strip, { once: true });
}
// The app's own pages have no connection; the client's has one (none in the address: not a page the shell sent here).
const config = isAppPage ? null : readConfig();

if (isAppPage || config) {
  // A joined host's page (managesHost false) is not this app's code: it may only go back to the app and ask the spell checker and the system's voices.
  const own = isAppPage || config?.managesHost === true;
  const bridge: ShellBridge = {
    config: () => config,
    openFolder: () => invoke('open_folder'),
    leave: () => invoke('leave'),
    home: () => invoke('home'),
    ...(own
      ? {
          // An update downloaded: its version, where its release notes are (0143), the notes (0262), or null, and the
          // notes of the releases since the version running (0296).
          onUpdateReady: (show: (update: UpdateReady) => void) => {
            const said = (u: unknown) => {
              const update = updateReady(u);
              if (update) show(update);
            };
            listen('update-ready', said);
            void invoke<unknown>('update_ready').then(said, () => undefined);
          },
          restartToUpdate: () => void invoke('restart_to_update'),
          // Restart Kuraa (0900): a component removed is in use until the app starts again.
          restartApp: () => void invoke('restart_app'),
          // The host alone started again, the window kept (0944 §5): answers once its hub has started again.
          restartHost: () => invoke<void>('restart_host'),
          // An update held for servers it would leave behind (0293): its version, the servers, its notes; and Update Anyway.
          onUpdateHeld: (show: (held: HeldUpdate) => void) => {
            const said = (u: unknown) => {
              const held = heldUpdate(u);
              if (held) show(held);
            };
            listen('update-held', said);
            void invoke<unknown>('update_held').then(said, () => undefined);
          },
          updateAnyway: () => void invoke('update_anyway'),
          // A document in a window of its own (1016): this hub's page again, told what to show with how to connect; the
          // shell opens only this window's own hub's.
          // The shell keeps what each shows, to open it again as the app next starts (1137).
          windowsBefore: async () => (await invoke<unknown[]>('windows_before').catch(() => [])) as WindowOpens[],
          windowShows: (opens: WindowOpens) => void invoke('window_shows', { opens }).catch(() => undefined),
          ...(config ? { openWindow: (opens: WindowOpens) => (invoke('open_window', { page: windowPage(config, opens), opens }).catch((e: unknown) => console.error('[kuraa] the window could not be opened', e)), true) } : {}),
          // The words of the app's own first and closing pages in the language chosen (1155), for the next time they show.
          keepWords: (words: FirstWords | null) => void invoke('keep_words', { words }).catch(() => undefined),
          // The Accounts menu's Sign Out begun for this window's person (true), or failed (false).
          onSigningOut: (show: (on: boolean) => void) => listen('signing-out', (on) => show(on === true)),
        }
      : {}),
    // The app's own menus' Settings (its menu bar icon's, 0244): the page does it. Kuraa's own items in its menu bar
    // (Add a workspace… among them) are the System menu bar component's (0369, step 4).
    onPreferences: (show) => listen('preferences', () => show()),
    ...(FRAME ? { frame: FRAME } : {}),
  };
  Object.defineProperty(window, 'kuraa', { value: Object.freeze(bridge), configurable: false, writable: false });
}

// Your workspaces in a browser of its own, for the page that says the system's engine is too old for Kuraa (0848:
// apps/web/public/unsupported.js, a classic script that cannot import): the hub's page alone, as the shell answers it.
if (!isAppPage && config?.managesHost === true) {
  Object.defineProperty(window, 'kuraaOpenInBrowser', { value: () => invoke('open_in_browser'), configurable: false, writable: false });
}

// What the app offers of the platform's services (0369), as the shell reports them, and how each is asked: the
// device's, in every page the window shows (a joined host's too), but those the catalog gives the app's own pages alone
// (`anyPage`: a folder by its path, which is for the host on this computer, the system's notifications, which speak for
// its workspaces, links, files dragged out, which are this computer's), as the shell's `choose_folder`, `notify_show`
// and `drag_out` answer no other. One rule, the catalog's (1000 K10).
const ownPage = isAppPage || config?.managesHost === true;
const report: PlatformBridge['report'] = forPage(window.__kuraaPlatform, ownPage);
definePlatform(report);

// The closing page's (static/closing.html, 0131): told once everything is saved as the app quits, each workspace's
// step meanwhile (0412), and Quit Now.
if (isAppPage) {
  // And the app's own pages' words, in the language last chosen in Kuraa (1155), or null for their own.
  Object.defineProperty(window, 'kuraaWords', { value: invoke<unknown>('kept_words').catch(() => null) });
  Object.defineProperty(window, 'kuraaClosing', {
    value: Object.freeze({
      onSaved: (show: () => void) => {
        listen('closing-saved', () => show());
        void invoke<boolean>('closing_saved').then((saved) => saved && show(), () => undefined);
      },
      onSteps: (show: (steps: unknown[]) => void) => {
        listen('closing-steps', (steps) => Array.isArray(steps) && show(steps));
        void invoke<unknown[]>('closing_steps').then((steps) => steps.length > 0 && show(steps), () => undefined);
      },
      quitNow: () => void invoke('quit_now').catch(() => undefined),
    }),
  });
}
