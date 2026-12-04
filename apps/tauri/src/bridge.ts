// The Tauri app's side of the ShellBridge (packages/client/src/shell.ts), as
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
import { accelerator } from './accelerator.js';
import type { HeldUpdate, MenuBarMenu, PlatformBridge, ReleaseNotes, ShellBridge, ShellConfig, UpdateReady } from '@kuraa/client';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
    /** Where the shell's calls to the page arrive (shell.rs's emit). */
    __kuraaShell?: { emit(event: string, value: unknown): void };
    /** What the app offers of the platform's services (0369), put before this script by the shell (main.rs): `{ spelling: 1, speech: 1 }` on a Mac. */
    __kuraaPlatform?: PlatformBridge['report'];
  }
}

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

const invoke = <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
  const ipc = window.__TAURI_INTERNALS__;
  return ipc ? (ipc.invoke(cmd, args) as Promise<T>) : Promise.reject(new Error('The app cannot be reached from this page.'));
};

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

/** What the shell tells the page, by event: heard by whoever listens, or kept until someone does. */
const handlers = new Map<string, (value: unknown) => void>();
const waiting = new Map<string, unknown[]>();
/** Whoever listens to the platform's services' events (0369, step 4), by `service:event`: told only while they listen. */
const platformListeners = new Map<string, Set<(value: unknown) => void>>();
window.__kuraaShell = {
  emit(event, value) {
    if (event === 'platform') {
      const { service, event: what, value: said } = (value ?? {}) as { service?: unknown; event?: unknown; value?: unknown };
      for (const fn of platformListeners.get(`${String(service)}:${String(what)}`) ?? []) fn(said);
      return;
    }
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

/**
 * The platform's services (0369), each method a command of the shell's (bridge.rs), which answers any page: a joined
 * host's too, as none of them reaches the app's own (each is `anyPage` in the contract).
 */
const PLATFORM: { [service: string]: { [method: string]: (...args: unknown[]) => Promise<unknown> } } = {
  // The system's spell checker, for the editor's own menus (a table's), which take the place of the webview's.
  spelling: {
    suggest: (word) => invoke<string[] | null>('spelling', { word: String(word) }),
    learn: (word) => invoke('learn_word', { word: String(word) }),
  },
  // The system's voices, for reading aloud (0254): a passage rendered with its marks, which the page plays.
  speech: {
    voices: () => invoke('system_voices'),
    speak: (voice, text) => invoke('system_speak', { voice: String(voice), text: String(text) }),
  },
  // A folder of this computer's, for the host on it, with the system's dialog (0369, step 4): only the app's own
  // pages are told the app has it (below); the page chooses files with its own picker, the system's here too.
  pick: {
    folder: (purpose) => invoke<string | null>('choose_folder', { purpose: String(purpose) }),
  },
  // The system's own menus for the page's (0369, step 4): shown at the page's point, the id chosen or null.
  popupMenus: {
    show: (menu) => invoke<string | null>('popup_menu', { menu }),
  },
  // A Mac's trackpad, felt under a finger (0369, step 4): the kind of tap; its weight and the notice's kind are the
  // page's words, which the trackpad has no feel for.
  haptics: {
    impact: () => invoke('haptic', { kind: 'impact' }),
    selection: () => invoke('haptic', { kind: 'selection' }),
    notice: () => invoke('haptic', { kind: 'notice' }),
  },
  // The device's power and network (0389): asked once, then told of each change (the shell's `device` `change`).
  device: {
    facts: () => invoke('device_facts'),
  },
  // The system's notifications (0391), for the app's own pages alone (below): whether one was shown; a click is told
  // (the shell's `notify` `open`), the window shown first.
  notify: {
    show: (notification) => invoke<boolean>('notify_show', { notification }),
    allow: () => invoke<boolean>('notify_allow'),
  },
  // Links to Kuraa from other apps (0391, step 2), for the app's own pages alone: taken as the page is told some wait.
  links: {
    take: () => invoke<string[]>('links_take'),
  },
  // The app's menu bar (0369, step 4): Kuraa's items, their keys as the menus write them.
  menuBar: {
    set: (menus) => invoke('menu_bar_set', { menus: (Array.isArray(menus) ? (menus as MenuBarMenu[]) : []).map(withAccelerators) }),
  },
};

const withAccelerators = (m: MenuBarMenu) => ({
  ...m,
  items: m.items.map((i) => (i ? { id: i.id, label: i.label, ...(accelerator(i.keys) ? { accelerator: accelerator(i.keys) } : {}) } : null)),
});
const platformCall: PlatformBridge['call'] = (service, method, args) => {
  const f = Object.hasOwn(PLATFORM, service) && Object.hasOwn(PLATFORM[service]!, method) ? PLATFORM[service]![method]! : null;
  return f ? f(...args) : Promise.reject(new Error(`The app has no ${service}.${method}.`));
};

const isAppPage = location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';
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
        }
      : {}),
    // The app's own menus' Settings (its menu bar icon's, 0244) and Open Folder (⌘O): the page does them. Kuraa's own
    // items in its menu bar are the System menu bar component's (0369, step 4).
    onPreferences: (show) => listen('preferences', () => show()),
    onOpenFolder: (show) => listen('open-folder', () => show()),
  };
  Object.defineProperty(window, 'kuraa', { value: Object.freeze(bridge), configurable: false, writable: false });
}

// What the app offers of the platform's services (0369), as the shell reports them, and how each is asked: the
// device's, in every page the window shows (a joined host's too), but a folder by its path, which is for the host on
// this computer, and the system's notifications, which speak for its workspaces: only its own pages (the shell's
// `choose_folder` and `notify_show` answer no other).
const ownPage = isAppPage || config?.managesHost === true;
const OWN_ONLY = new Set(['pick', 'notify', 'links']);
const report: PlatformBridge['report'] = Object.fromEntries(Object.entries(window.__kuraaPlatform ?? {}).filter(([service]) => ownPage || !OWN_ONLY.has(service)));
const platformOn: NonNullable<PlatformBridge['on']> = (service, event, fn) => {
  const key = `${service}:${event}`;
  const set = platformListeners.get(key) ?? new Set();
  platformListeners.set(key, set.add(fn));
  return () => void set.delete(fn);
};
const platform: PlatformBridge = Object.freeze({ report: Object.freeze(report), call: platformCall, on: platformOn });
Object.defineProperty(window, 'kuraaPlatform', { value: platform, configurable: false, writable: false });

// The closing page's (static/closing.html, 0131): told once everything is saved as the app quits, and Quit Now.
if (isAppPage) {
  Object.defineProperty(window, 'kuraaClosing', {
    value: Object.freeze({
      onSaved: (show: () => void) => {
        listen('closing-saved', () => show());
        void invoke<boolean>('closing_saved').then((saved) => saved && show(), () => undefined);
      },
      quitNow: () => void invoke('quit_now').catch(() => undefined),
    }),
  });
}
