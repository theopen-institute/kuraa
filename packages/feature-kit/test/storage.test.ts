// What a page keeps in the browser, for the person using it (0173): each server device's apart, nothing past the page on a
// shared computer, and everything of a server device's forgotten as they sign out, others' kept.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { browserStorage, forgetBrowserStorage, makeBrowserStorage, useBrowserStorage } from '../src/storage.js';

/** A Storage, as a browser's. */
class MemoryStorage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  keys() {
    return [...this.m.keys()];
  }
}

/** IndexedDB, as far as forgetting goes: its databases by name, listed (or not, as in older browsers), and deleted. */
function fakeIndexedDb(names: string[], lists = true) {
  const dbs = new Set(names);
  const idb = {
    dbs,
    deleteDatabase(name: string) {
      const r: { onsuccess?: () => void; onerror?: () => void; onblocked?: () => void } = {};
      setTimeout(() => {
        dbs.delete(name);
        r.onsuccess?.();
      });
      return r;
    },
    ...(lists ? { databases: async () => [...dbs].map((name) => ({ name, version: 1 })) } : {}),
  };
  return idb;
}

const g = globalThis as Record<string, unknown>;
let local: MemoryStorage;
let tab: MemoryStorage;

beforeEach(() => {
  local = new MemoryStorage();
  tab = new MemoryStorage();
  g.localStorage = local;
  g.sessionStorage = tab;
});
afterEach(() => {
  delete g.localStorage;
  delete g.sessionStorage;
  delete g.indexedDB;
  useBrowserStorage({ scope: '', shared: false });
});

describe('browser storage (0173)', () => {
  it('keeps this computer’s own person’s keys as they always were', () => {
    const s = makeBrowserStorage({ scope: '', shared: false });
    s.local.set('kuraa:settings', '{}');
    s.tab.set('kuraa:open', 'a.md');
    expect(local.getItem('kuraa:settings')).toBe('{}');
    expect(tab.getItem('kuraa:open')).toBe('a.md');
    expect(s.database('room-1')).toBe('room-1');
  });

  it('keeps each server device’s apart, in local and tab storage and its databases', () => {
    const a = makeBrowserStorage({ scope: 'aaaaaaaaaaaaaaaa', shared: false });
    const b = makeBrowserStorage({ scope: 'bbbbbbbbbbbbbbbb', shared: false });
    a.local.set('kuraa:settings', 'Ada');
    b.local.set('kuraa:settings', 'Bo');
    a.tab.set('kuraa:open', 'a.md');
    expect(a.local.get('kuraa:settings')).toBe('Ada');
    expect(b.local.get('kuraa:settings')).toBe('Bo');
    expect(b.tab.get('kuraa:open')).toBeNull();
    expect(a.database('room-1')).toBe('kuraa@aaaaaaaaaaaaaaaa/room-1');
    expect(b.database('room-1')).toBe('kuraa@bbbbbbbbbbbbbbbb/room-1');
  });

  it('keeps nothing past the page on a shared computer: choices in memory, no databases', () => {
    const s = makeBrowserStorage({ scope: 'aaaaaaaaaaaaaaaa', shared: true });
    s.local.set('kuraa:settings', 'Ada');
    expect(s.local.get('kuraa:settings')).toBe('Ada');
    expect(local.keys()).toEqual([]);
    expect(s.database('room-1')).toBeNull();
  });

  it('is the shell’s choice for the whole page', () => {
    useBrowserStorage({ scope: 'aaaaaaaaaaaaaaaa', shared: false });
    browserStorage().local.set('k', 'v');
    expect(local.getItem('kuraa@aaaaaaaaaaaaaaaa/k')).toBe('v');
    expect(browserStorage()).toMatchObject({ scope: 'aaaaaaaaaaaaaaaa', shared: false });
  });

  it('forgets everything of a server device’s as they sign out, and only theirs', async () => {
    const a = makeBrowserStorage({ scope: 'aaaaaaaaaaaaaaaa', shared: false });
    const b = makeBrowserStorage({ scope: 'bbbbbbbbbbbbbbbb', shared: false });
    a.local.set('kuraa:settings', 'Ada');
    a.tab.set('kuraa:open', 'a.md');
    b.local.set('kuraa:settings', 'Bo');
    local.setItem('kuraa:settings', 'own');
    const idb = fakeIndexedDb([a.database('room-1')!, a.database('room-2')!, b.database('room-1')!, 'room-1']);
    g.indexedDB = idb;
    await forgetBrowserStorage('aaaaaaaaaaaaaaaa');
    expect(a.local.get('kuraa:settings')).toBeNull();
    expect(a.tab.get('kuraa:open')).toBeNull();
    expect(b.local.get('kuraa:settings')).toBe('Bo');
    expect(local.getItem('kuraa:settings')).toBe('own');
    expect([...idb.dbs].sort()).toEqual(['kuraa@bbbbbbbbbbbbbbbb/room-1', 'room-1']);
  });

  it('forgets the databases it noted where the browser cannot list them', async () => {
    const a = makeBrowserStorage({ scope: 'aaaaaaaaaaaaaaaa', shared: false });
    const idb = fakeIndexedDb([a.database('room-1')!, 'room-1'], false);
    g.indexedDB = idb;
    await forgetBrowserStorage('aaaaaaaaaaaaaaaa');
    expect([...idb.dbs]).toEqual(['room-1']);
  });

  it('never forgets this computer’s own person’s', async () => {
    local.setItem('kuraa:settings', 'own');
    await forgetBrowserStorage('');
    expect(local.getItem('kuraa:settings')).toBe('own');
  });

  it('keeps nothing, and never throws, where storage is unavailable', () => {
    Object.defineProperty(g, 'localStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
    const s = makeBrowserStorage({ scope: 'aaaaaaaaaaaaaaaa', shared: false });
    expect(() => s.local.set('k', 'v')).not.toThrow();
    expect(s.local.get('k')).toBeNull();
    Object.defineProperty(g, 'localStorage', { configurable: true, writable: true, value: undefined });
  });
});
