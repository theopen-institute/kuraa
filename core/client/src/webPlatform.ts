// What a page offers of the platform's services by itself (0369, step 3): only what a web standard really does, never
// a stand-in. An app's own (its report, `window.kuraaPlatform`) comes first; this where it gives none.
//
//   save    the page's download (`<a download>`): a browser's downloads; the desktop app asks where with its save
//           dialog, the iOS app offers it in the share sheet (Save to Files…), each catching it
//   share   `navigator.share`, where the browser has it (Safari, Chromium on Windows, ChromeOS and Android); none else
//   open    an address in a window of its own (`window.open`): a browser's tab; the desktop app and the iOS app open
//           it in the system's browser (or its own app). A file in another app: none (saved instead)
//   pick    files by the page's file picker, which each shows as its system's; a folder's files where the browser
//           chooses folders. A folder by its path: the desktop app's dialog only
import { inject, type InjectionKey } from 'vue';
import { bytesOf, NO_PLATFORM, type DeviceFacts, type DeviceService, type FileBytes, type HapticsService, type NotifyService, type OpenService, type PickedFile, type PickService, type Platform, type PlatformFile, type PlatformServices, type PopupMenu, type PopupMenuItem, type SaveService, type Shared, type ShareService } from '@kuraa-writer/platform-kit';

/** A file's bytes as a Blob, of its type. */
async function blobOf(f: PlatformFile): Promise<Blob> {
  if (typeof Blob !== 'undefined' && (f.data as FileBytes) instanceof Blob) return f.type && (f.data as Blob).type !== f.type ? new Blob([f.data as Blob], { type: f.type }) : (f.data as Blob);
  return new Blob([(await bytesOf(f.data)) as Uint8Array<ArrayBuffer>], { type: f.type ?? '' });
}

/** Its own name, never a path. */
const nameOf = (name: string) => name.slice(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1) || 'Download';

export const webSave: SaveService = {
  async save(f) {
    const url = URL.createObjectURL(await blobOf(f));
    const a = document.createElement('a');
    a.href = url;
    a.download = nameOf(f.name);
    document.body.append(a);
    a.click();
    a.remove();
    // Long enough for a save dialog to be answered before the bytes go.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};

/** What the browser's share is given: its own Files, from ours. */
const shareData = async (what: Shared): Promise<ShareData> => ({
  ...(what.title !== undefined ? { title: what.title } : {}),
  ...(what.text !== undefined ? { text: what.text } : {}),
  ...(what.url !== undefined ? { url: what.url } : {}),
  ...(what.files?.length ? { files: await Promise.all(what.files.map(async (f) => new File([await blobOf(f)], nameOf(f.name), { type: f.type ?? '' }))) } : {}),
});

/** The browser's share, where it has one. */
export function webShare(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator): ShareService | null {
  if (!nav || typeof nav.share !== 'function') return null;
  return {
    can(what) {
      if (!what.files?.length) return true;
      // Whether it shares files of these kinds: asked with empty ones of each name and type.
      if (typeof nav.canShare !== 'function') return false;
      try {
        return nav.canShare({ files: what.files.map((f) => new File([], nameOf(f.name), { type: f.type ?? '' })) });
      } catch {
        return false;
      }
    },
    async share(what) {
      try {
        await nav.share(await shareData(what));
        return true;
      } catch (e) {
        // The person closed it without sharing.
        if (e instanceof DOMException && e.name === 'AbortError') return false;
        throw e;
      }
    },
  };
}

export const webOpen: OpenService = {
  link(url) {
    window.open(url, '_blank', 'noopener');
  },
};

/**
 * The page's file picker (`<input type=file>`), which every browser and app shows as its system's (a computer's
 * dialog, an iPhone's Files): made as it is asked, within the click that asks it. Cancelled: none.
 */
/** How long a cancelled picker waits for files chosen after all (Firefox's `cancel` before `change`). */
const CANCEL_SETTLES_MS = 300;

function chooseFiles(set: (input: HTMLInputElement) => void): Promise<PickedFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.hidden = true;
    set(input);
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve([...(input.files ?? [])].map((f) => ({ name: f.name, type: f.type, data: f, ...(f.webkitRelativePath ? { path: f.webkitRelativePath } : {}) })));
    };
    input.addEventListener('change', done);
    // Cancelled: what it holds a moment later, none if nothing was chosen. Firefox may say `cancel` before the `change`
    // of files chosen (as files set by a test are), which would otherwise be lost.
    input.addEventListener('cancel', () => setTimeout(done, CANCEL_SETTLES_MS));
    document.body.append(input);
    input.click();
  });
}

export const webPick: PickService = {
  files: (o = {}) =>
    chooseFiles((input) => {
      if (o.accept?.length) input.accept = o.accept.join(',');
      input.multiple = !!o.multiple;
    }),
  // A folder's files, where the browser chooses folders (`webkitdirectory`).
  ...(typeof HTMLInputElement !== 'undefined' && 'webkitdirectory' in HTMLInputElement.prototype ? { folderFiles: () => chooseFiles((input) => (input.webkitdirectory = true)) } : {}),
};

/** What the page offers by itself. */
/** How long each feel vibrates, in milliseconds (a list: on, off, on…), short as a phone's own taps are. */
const VIBRATIONS = {
  impact: { light: 8, medium: 15, heavy: 25 },
  selection: 5,
  notice: { success: [10, 60, 10], warning: [20, 80, 20], error: [30, 60, 30, 60, 30] },
} as const;

/**
 * The browser's vibration, as touch feedback (0369, step 4), where it has one on a device held in the hand: a touch
 * screen its pointer (a computer's browser has `vibrate` with nothing to vibrate, and would pretend). Chromium on
 * Android; not Safari, which has none.
 */
export function webHaptics(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator, touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches): HapticsService | null {
  if (!nav || typeof nav.vibrate !== 'function' || !touch) return null;
  const vibrate = (pattern: number | readonly number[]) => {
    try {
      nav.vibrate(pattern as number | number[]);
    } catch {
      // Not now (no activation yet): none.
    }
  };
  return {
    impact: (weight) => vibrate(VIBRATIONS.impact[weight] ?? VIBRATIONS.impact.medium),
    selection: () => vibrate(VIBRATIONS.selection),
    notice: (kind) => vibrate(VIBRATIONS.notice[kind] ?? VIBRATIONS.notice.success),
  };
}

/** What a browser tells of its connection, where it does (Chromium's Network Information). */
type Connection = EventTarget & { saveData?: boolean };
/** What a browser tells of its battery, where it does (Chromium's Battery Status). */
type Battery = EventTarget & { charging: boolean };

/**
 * What the browser tells of the device's power and network (0389): whether it is online, in every browser; Data
 * Saver and the battery, where it has them (Chromium). Low Power Mode and a costly network it never tells: not said,
 * rather than guessed.
 */
export function webDevice(win: Window | undefined = typeof window === 'undefined' ? undefined : window): DeviceService | null {
  const nav = win?.navigator;
  if (!win || !nav || typeof nav.onLine !== 'boolean') return null;
  const connection = (nav as Navigator & { connection?: Connection }).connection;
  let battery: Battery | null = null;
  const read = (): DeviceFacts => ({
    online: nav.onLine,
    ...(typeof connection?.saveData === 'boolean' ? { constrained: connection.saveData } : {}),
    ...(battery ? { onBattery: !battery.charging } : {}),
  });
  let facts = read();
  const told = new Set<(facts: DeviceFacts) => void>();
  const changed = () => {
    facts = read();
    for (const fn of told) fn(facts);
  };
  win.addEventListener('online', changed);
  win.addEventListener('offline', changed);
  connection?.addEventListener?.('change', changed);
  const getBattery = (nav as Navigator & { getBattery?: () => Promise<Battery> }).getBattery;
  if (typeof getBattery === 'function') {
    getBattery.call(nav).then(
      (b) => {
        battery = b;
        b.addEventListener('chargingchange', changed);
        changed();
      },
      () => undefined,
    );
  }
  return {
    facts: () => facts,
    onChange: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
  };
}

/** The browser's notifications, as the web gives them (`Notification`). */
interface WebNotifications {
  new (title: string, options?: { body?: string; tag?: string }): { onclick: (() => void) | null; close(): void };
  permission: 'default' | 'granted' | 'denied';
  requestPermission(): Promise<'default' | 'granted' | 'denied'>;
}

/**
 * The browser's own notifications (0391): only while this page is open and not in front (it has no focus), asked of
 * the person the first time; a click brings the page forward and tells whoever listens what it opens. None where the
 * browser has none. In an app, the app's take their place.
 */
export function webNotify(win: { Notification?: unknown; focus?(): void; document?: { hasFocus(): boolean } } = globalThis as never): NotifyService | null {
  const N = win.Notification as WebNotifications | undefined;
  if (typeof N !== 'function') return null;
  const opened = new Set<(open: { workspace: string; path?: string }) => void>();
  /** Those shown with a tag, by it, until closed: taken away by `withdraw` (0651). */
  const tagged = new Map<string, { close(): void }>();
  /** Every one shown and not clicked: taken away by `clear` (0402). One closed by the person is closed again for nothing. */
  const all = new Set<{ close(): void }>();
  return {
    show: async (n) => {
      if (win.document?.hasFocus()) return false;
      if (N.permission === 'default') await N.requestPermission().catch(() => 'denied');
      if (N.permission !== 'granted') return false;
      const shown = new N(String(n.title), { ...(n.body ? { body: n.body } : {}), ...(n.tag ? { tag: n.tag } : {}) });
      if (n.tag) {
        // Another of the same tag has its place.
        const last = tagged.get(n.tag);
        if (last) all.delete(last);
        tagged.set(n.tag, shown);
      }
      all.add(shown);
      shown.onclick = () => {
        win.focus?.();
        if (n.open) for (const fn of opened) fn(n.open);
        shown.close();
        all.delete(shown);
        if (n.tag && tagged.get(n.tag) === shown) tagged.delete(n.tag);
      };
      return true;
    },
    withdraw: async (tag) => {
      const shown = tagged.get(tag);
      if (!shown) return;
      shown.close();
      all.delete(shown);
      tagged.delete(tag);
    },
    // Those this page showed: its person's.
    clear: async () => {
      for (const shown of all) shown.close();
      all.clear();
      tagged.clear();
    },
    allow: async () => {
      if (N.permission === 'default') await N.requestPermission().catch(() => 'denied');
      return N.permission === 'granted';
    },
    onOpen: (fn) => {
      opened.add(fn);
      return () => void opened.delete(fn);
    },
  };
}

export function webPlatform(): Partial<PlatformServices> {
  const share = webShare();
  const haptics = webHaptics();
  const device = webDevice();
  const notify = webNotify();
  return { save: webSave, open: webOpen, pick: webPick, ...(share ? { share } : {}), ...(haptics ? { haptics } : {}), ...(device ? { device } : {}), ...(notify ? { notify } : {}) };
}

/**
 * A menu of the page's drawn another way (0369, step 4), as App.vue provides it: the id chosen, or null (not drawn: the
 * page's). `settled` (1017): drawn once it says so, and not at all (closed, nothing chosen) where it says no.
 */
export const MENU_DRAWER: InjectionKey<(menu: PopupMenu, settled?: Promise<boolean> | null) => Promise<string | null> | null> = Symbol('menu drawer');

/** An item of a menu of the page's as the system is given it (`popupMenus`): what the contract names of it, where it says so. */
export function systemItem(id: string, i: Omit<PopupMenuItem, 'id'>): PopupMenuItem {
  return {
    id,
    label: i.label,
    ...(i.checked !== undefined ? { checked: i.checked } : {}),
    ...(i.keys ? { keys: i.keys } : {}),
    ...(i.disabled ? { disabled: true } : {}),
    ...(i.muted ? { muted: true } : {}),
    ...(i.edit ? { edit: i.edit } : {}),
    ...(i.line ? { line: i.line } : {}),
    ...(i.danger ? { danger: true } : {}),
    ...(i.detail ? { detail: i.detail } : {}),
  };
}

/** The device's catalog, as the app gives it to what it draws (App.vue provides it): `usePlatform()`. */
export const PLATFORM_KEY: InjectionKey<() => Platform> = Symbol('platform');

/** What the device offers, in a component the app draws; nothing where none was provided (a test's). */
export function usePlatform(): () => Platform {
  return inject(PLATFORM_KEY, () => NO_PLATFORM);
}

/** A file chosen as the page's own `File`, for code that reads one (the page's picker gives one already). */
export async function fileOf(p: PickedFile): Promise<File> {
  return typeof File !== 'undefined' && p.data instanceof File ? p.data : new File([await p.data.arrayBuffer()], p.name, { type: p.type });
}
