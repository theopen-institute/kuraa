// What the Tauri app offers its pages of the platform's services (0369), as `window.kuraaPlatform`: on a computer
// (bridge.ts) and on an iPhone (phone-bridge.ts, 0399) alike. The app reports what it offers, each service at the
// version its side speaks, in `window.__kuraaPlatform`, put before the bridge (desktop.rs, mobile.rs); each method is
// a command of the app's (bridge.rs on a computer, mobile.rs on an iPhone, by the same names), which the
// capabilities give to the pages they are for; what the app tells the page arrives by `platformTold`.
import { accelerator, popupWithAccelerators } from './accelerator.js';
import type { MenuBarMenu, PlatformBridge } from '@kuraa-writer/client';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
    /** What the app offers of the platform's services, put before the bridge: `{ spelling: "1.0", speech: "1.0" }` on a Mac. */
    __kuraaPlatform?: PlatformBridge['report'];
    /** The window's frame (0514, desktop.rs): 'overlay' on a Mac, its title bar over the page's top. */
    __kuraaFrame?: string | null;
    /** Whether the page's console is sent to the app's stderr too (KURAA_PAGE_CONSOLE, desktop.rs; page-console.ts). */
    __kuraaConsole?: boolean;
    /** Where the app's calls to the page arrive (shell.rs's emit; on an iPhone, KuraaPlugin.swift's `tell`). */
    __kuraaShell?: { emit(event: string, value: unknown): void };
  }
}

export const invoke = <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
  const ipc = window.__TAURI_INTERNALS__;
  return ipc ? (ipc.invoke(cmd, args) as Promise<T>) : Promise.reject(new Error('The app cannot be reached from this page.'));
};

const withAccelerators = (m: MenuBarMenu) => ({
  ...m,
  items: m.items.map((i) => (i ? { id: i.id, label: i.label, ...(accelerator(i.keys) ? { accelerator: accelerator(i.keys) } : {}), ...(i.disabled ? { disabled: true } : {}) } : null)),
});


/** Each service's methods, each a command of the app's. A service the app does not report is never asked. */
const PLATFORM: { [service: string]: { [method: string]: (...args: unknown[]) => Promise<unknown> } } = {
  // The system's spell checker, for the editor's own menus (a table's), which take the place of the webview's.
  spelling: {
    suggest: (word) => invoke<string[] | null>('spelling', { word: String(word) }),
    learn: (word) => invoke('learn_word', { word: String(word) }),
  },
  // The system's voices, for reading aloud (0254): a passage rendered with its marks, which the page plays; or, 1.1,
  // the app's own player, which reads on in the background (0695: player.rs), told the reading and the passages the
  // page renders, its events the app's `speech` `reading`.
  speech: {
    voices: () => invoke('system_voices'),
    speak: (voice, text) => invoke('system_speak', { voice: String(voice), text: String(text) }),
    read: (reading) => invoke('speech_read', { reading }),
    give: (reading, passage, said, failed) => invoke('speech_give', { reading: String(reading), passage: Number(passage), said: said ?? null, failed: failed ?? null }),
    control: (reading, what, value) => invoke('speech_control', { reading: String(reading), what: String(what), value: value ?? null }),
  },
  // A folder of this computer's, for the host on it, with the system's dialog (0369, step 4): only the app's own
  // pages are told the app has it (bridge.ts); the page chooses files with its own picker, the system's here too.
  pick: {
    folder: (purpose) => invoke<string | null>('choose_folder', { purpose: String(purpose) }),
  },
  // The system's own menus for the page's (0369, step 4): shown at the page's point, the id chosen or null.
  popupMenus: {
    show: (menu) => invoke<string | null>('popup_menu', { menu: popupWithAccelerators(menu) }),
  },
  // A tap felt (0369, step 4): an iPhone's Taptic Engine, with its weight or the notice's kind; a Mac's trackpad, which
  // has no feel for them and takes the kind of tap alone.
  haptics: {
    impact: (weight) => invoke('haptic', { kind: 'impact', weight: String(weight ?? '') }),
    selection: () => invoke('haptic', { kind: 'selection' }),
    notice: (kind) => invoke('haptic', { kind: 'notice', notice: String(kind ?? '') }),
  },
  // The device's power and network (0389): asked once, then told of each change (the app's `device` `change`).
  device: {
    facts: () => invoke('device_facts'),
  },
  // The system's notifications (0391), for the app's own pages alone: whether one was shown; a click is told (the
  // app's `notify` `open`), the window shown first.
  notify: {
    show: (notification) => invoke<boolean>('notify_show', { notification }),
    allow: () => invoke<boolean>('notify_allow'),
    openSettings: () => invoke<boolean>('notify_open_settings'),
    // The page's person's alone (0479), as the app has them: who else is signed in here keeps theirs.
    clear: (person) => invoke('notify_clear', { person: person ?? null }),
    withdraw: (tag, person) => invoke('notify_withdraw', { tag: String(tag), person: person ?? null }),
  },
  // Links to Kuraa from other apps (0391, step 2), for the app's own pages alone: taken as the page is told some wait.
  links: {
    take: () => invoke<string[]>('links_take'),
  },
  // The app's menu bar (0369, step 4): Kuraa's items, their keys as the menus write them.
  menuBar: {
    set: (menus) => invoke('menu_bar_set', { menus: (Array.isArray(menus) ? (menus as MenuBarMenu[]) : []).map(withAccelerators) }),
  },
  // Files dragged out of the page into other apps (0469), for the app's own pages alone: the files a drag is of, and
  // its end. Each a command the app runs in turn, so an end never comes before its drag's files.
  dragOut: {
    carry: (paths) => invoke('drag_out', { paths: Array.isArray(paths) ? paths.map(String) : [] }),
    end: () => invoke('drag_out_end'),
  },
  // The system's sharing (0369, step 3): an iPhone's share sheet; shared, or the person closed it.
  share: {
    share: (what) => invoke<boolean>('share', { what }),
  },
  // Opening elsewhere (0369, step 3): an address in its own app, a file in another app (an iPhone's Open In…).
  open: {
    link: (url) => invoke('open_link', { url: String(url) }),
    file: (file) => invoke('open_file', { file }),
  },
};

/** Whoever listens to the services' events (0369, step 4), by `service:event`: told only while they listen. */
const listeners = new Map<string, Set<(value: unknown) => void>>();

/** What the app tells the page (`{ service, event, value }`): to whoever listens. */
export function platformTold(told: unknown): void {
  const { service, event, value } = (told ?? {}) as { service?: unknown; event?: unknown; value?: unknown };
  for (const fn of listeners.get(`${String(service)}:${String(event)}`) ?? []) fn(value);
}

/** `window.kuraaPlatform`, with the services of `report` (what the app offers, or as much of it as this page is given). */
export function definePlatform(report: PlatformBridge['report']): void {
  const call: PlatformBridge['call'] = (service, method, args) => {
    const f = Object.hasOwn(PLATFORM, service) && Object.hasOwn(PLATFORM[service]!, method) ? PLATFORM[service]![method]! : null;
    return f ? f(...args) : Promise.reject(new Error(`The app has no ${service}.${method}.`));
  };
  const on: NonNullable<PlatformBridge['on']> = (service, event, fn) => {
    const key = `${service}:${event}`;
    const set = listeners.get(key) ?? new Set();
    listeners.set(key, set.add(fn));
    return () => void set.delete(fn);
  };
  const platform: PlatformBridge = Object.freeze({ report: Object.freeze({ ...report }), call, on });
  Object.defineProperty(window, 'kuraaPlatform', { value: platform, configurable: false, writable: false });
}
