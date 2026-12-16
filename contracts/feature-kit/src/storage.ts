// What a page keeps in the browser, for the person using it (0173).
//
// One browser may be used by several people signed in to one server, one after
// another (0170: each a server device there). What the app and its components keep in the
// browser (settings, choices, the rooms' cache) is kept apart for each, by the
// server device's id (its scope), and forgotten as they sign out. On a shared or public
// computer nothing is kept past the page: choices in memory, no rooms' cache.
//
// The core and every component keep things through this, never through
// localStorage, sessionStorage or IndexedDB directly. On this computer's own host
// (the desktop app, a host of one's own) the scope is '', and the keys are as
// they always were.
//
// No dependencies, no framework: the sign-in page uses it too.

/** A place to keep strings by key. Never throws: storage unavailable, nothing is kept. */
export interface BrowserStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** Whose this page's storage is. */
export interface StorageScope {
  /** A server device's id on the server this page is from (0170); '' for this computer's own person. */
  scope: string;
  /** A shared or public computer: nothing kept past the page. */
  shared: boolean;
}

/** What is kept for the person using this page. */
export interface BrowserStorage extends StorageScope {
  /** Kept across visits, in this browser (localStorage; in memory on a shared computer). */
  local: BrowserStore;
  /** Kept for this tab (sessionStorage), until it is closed or they sign out. */
  tab: BrowserStore;
  /** The name to give an IndexedDB database, or null where nothing may be kept (a shared computer). */
  database(name: string): string | null;
}

/** The databases made for a scope, so they can be forgotten where the browser cannot list them. */
const DATABASES = 'kuraa:databases';

const memory = (): BrowserStore => {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
};

function webStore(which: () => Storage | undefined, prefix: string): BrowserStore {
  const s = () => {
    try {
      return which() ?? null;
    } catch {
      // Unavailable (a private window, storage blocked): nothing is kept.
      return null;
    }
  };
  return {
    get: (k) => {
      try {
        return s()?.getItem(prefix + k) ?? null;
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        s()?.setItem(prefix + k, v);
      } catch { /* full or unavailable: kept for this page only, as nothing is */ }
    },
    remove: (k) => {
      try {
        s()?.removeItem(prefix + k);
      } catch { /* as above */ }
    },
  };
}

/** How a scope's keys begin: '' for this computer's own person, so their keys are as before. */
export const prefixOf = (scope: string): string => (scope ? `kuraa@${scope}/` : '');

/** The storage for a scope (as `useBrowserStorage` sets it up; tests make their own). */
export function makeBrowserStorage(o: StorageScope): BrowserStorage {
  const prefix = prefixOf(o.scope);
  const local = o.shared ? memory() : webStore(() => globalThis.localStorage, prefix);
  const tab = webStore(() => globalThis.sessionStorage, prefix);
  return {
    ...o,
    local,
    tab,
    database(name) {
      if (o.shared) return null;
      const full = prefix + name;
      if (prefix) {
        const known = parseList(local.get(DATABASES));
        if (!known.includes(full)) local.set(DATABASES, JSON.stringify([...known, full]));
      }
      return full;
    },
  };
}

let current: BrowserStorage = makeBrowserStorage({ scope: '', shared: false });

/** Whose storage this page uses: set by the shell once, before the app starts. */
export function useBrowserStorage(o: StorageScope): void {
  current = makeBrowserStorage(o);
}

/** The storage of the person using this page. */
export function browserStorage(): BrowserStorage {
  return current;
}

/**
 * Forget everything kept in this browser for a scope: its keys in local and tab
 * storage, and its databases. For signing out; this computer's own person ('') is
 * never forgotten so, as their keys are not set apart from others'.
 */
export async function forgetBrowserStorage(scope: string): Promise<void> {
  if (!scope) return;
  const prefix = prefixOf(scope);
  const databases = new Set(parseList(webStore(() => globalThis.localStorage, prefix).get(DATABASES)));
  for (const which of [() => globalThis.localStorage, () => globalThis.sessionStorage]) {
    try {
      const s = which();
      if (!s) continue;
      const keys: string[] = [];
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k?.startsWith(prefix)) keys.push(k);
      }
      for (const k of keys) s.removeItem(k);
    } catch { /* unavailable: nothing was kept there */ }
  }
  try {
    const idb = globalThis.indexedDB;
    if (!idb) return;
    // Where the browser lists its databases, every one of the scope's, even one not noted.
    const listed = typeof idb.databases === 'function' ? await idb.databases().catch(() => []) : [];
    for (const d of listed) if (d.name?.startsWith(prefix)) databases.add(d.name);
    await Promise.all([...databases].filter((n) => n.startsWith(prefix)).map((n) => new Promise<void>((done) => {
      const r = idb.deleteDatabase(n);
      r.onsuccess = r.onerror = r.onblocked = () => done();
    })));
  } catch { /* unavailable: nothing was kept there */ }
}

function parseList(v: string | null): string[] {
  try {
    const a = JSON.parse(v ?? '[]') as unknown;
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
