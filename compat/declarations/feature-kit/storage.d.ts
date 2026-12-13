/** A place to keep strings by key. Never throws: storage unavailable, nothing is kept. */
interface BrowserStore {
    get(key: string): string | null;
    set(key: string, value: string): void;
    remove(key: string): void;
}
/** Whose this page's storage is. */
interface StorageScope {
    /** A server device's id on the server this page is from (0170); '' for this computer's own person. */
    scope: string;
    /** A shared or public computer: nothing kept past the page. */
    shared: boolean;
}
/** What is kept for the person using this page. */
interface BrowserStorage extends StorageScope {
    /** Kept across visits, in this browser (localStorage; in memory on a shared computer). */
    local: BrowserStore;
    /** Kept for this tab (sessionStorage), until it is closed or they sign out. */
    tab: BrowserStore;
    /** The name to give an IndexedDB database, or null where nothing may be kept (a shared computer). */
    database(name: string): string | null;
}
/** How a scope's keys begin: '' for this computer's own person, so their keys are as before. */
declare const prefixOf: (scope: string) => string;
/** The storage for a scope (as `useBrowserStorage` sets it up; tests make their own). */
declare function makeBrowserStorage(o: StorageScope): BrowserStorage;
/** Whose storage this page uses: set by the shell once, before the app starts. */
declare function useBrowserStorage(o: StorageScope): void;
/** The storage of the person using this page. */
declare function browserStorage(): BrowserStorage;
/**
 * Forget everything kept in this browser for a scope: its keys in local and tab
 * storage, and its databases. For signing out; this computer's own person ('') is
 * never forgotten so, as their keys are not set apart from others'.
 */
declare function forgetBrowserStorage(scope: string): Promise<void>;

export { browserStorage, forgetBrowserStorage, makeBrowserStorage, prefixOf, useBrowserStorage };
export type { BrowserStorage, BrowserStore, StorageScope };
