// The fonts a person's own themes bring (0212, step 3b): kept in this browser for them alone, beside their themes,
// in IndexedDB (too large for localStorage), under the name the browser's storage gives this person (0173). On a
// shared computer nothing is kept: a theme of one's own that brings fonts is shown in its fonts' fallbacks there.
import { browserStorage } from '@kuraa-writer/feature-kit/storage';

const STORE = 'fonts';

function openFonts(): Promise<IDBDatabase | null> {
  const name = browserStorage().database('theme-fonts');
  const idb = globalThis.indexedDB;
  if (!name || !idb) return Promise.resolve(null);
  return new Promise((done) => {
    const r = idb.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => done(r.result);
    r.onerror = r.onblocked = () => done(null);
  });
}

/** One transaction on the fonts; `{ kept: false }` where nothing may be kept in this browser. */
async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<{ kept: boolean; result?: T }> {
  const db = await openFonts();
  if (!db) return { kept: false };
  try {
    return await new Promise((done, fail) => {
      const tx = db.transaction(STORE, mode);
      const r = fn(tx.objectStore(STORE));
      tx.oncomplete = () => done({ kept: true, result: r ? r.result : undefined });
      tx.onerror = tx.onabort = () => fail(tx.error ?? new Error('the theme’s fonts could not be kept'));
    });
  } finally {
    db.close();
  }
}

const key = (id: string, n: number) => `${id}/${n}`;
const ofTheme = (id: string) => IDBKeyRange.bound(`${id}/`, `${id}/￿`);

/** Keep the fonts of one of this person's themes, in its `fontFiles`' order, in place of those it had. False: not kept here. */
export async function keepOwnFonts(id: string, fonts: ArrayBuffer[]): Promise<boolean> {
  const { kept } = await withStore('readwrite', (s) => {
    s.delete(ofTheme(id));
    fonts.forEach((bytes, n) => s.put(bytes, key(id, n)));
  });
  return kept || !fonts.length;
}

/** A font of one of this person's themes, by its place in its `fontFiles`. */
export async function ownFont(id: string, n: number): Promise<ArrayBuffer> {
  const { result } = await withStore<ArrayBuffer>('readonly', (s) => s.get(key(id, n)));
  if (!(result instanceof ArrayBuffer)) throw new Error('not kept in this browser');
  return result;
}

/** The fonts of one of this person's themes forgotten, with it. */
export async function forgetOwnFonts(id: string): Promise<void> {
  await withStore('readwrite', (s) => void s.delete(ofTheme(id)));
}
