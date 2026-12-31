// The platform contract (0369): what the device a page runs on offers (the system's spell checker, its voices; later
// sharing, saving, menus, haptics…), through one interface, whichever app or browser that is. Features ask what is
// there, never which device they are on.
//
// Each app implements what it can, in its own native code (on iOS it may not be downloaded), and reports it: each
// service it gives, at the version it offers (`major.minor`, each service a point of its own, 0403: `platform.notify`).
// The page makes the catalog from that report and one way of calling the app, and gives a feature each service its
// manifest names (`platform.<name>`) by `ctx.platform(name)`, where the app's offer serves the version named (the same
// major, a minor no older), or null. A feature whose manifest requires one is not started where it is not offered so
// (0369, *Decided* 2): a device never pretends to have what it has not.
//
// Nothing here names the page (no DOM type): the same catalog is to be given to the device's own host later (the
// desktop app's hub, the phone's host, never a server's), over the app's own channel to it (0369, *Decided* 1).
//
// A file for each point (0792 R7): each service's in services/, the catalog (catalog.ts), each made from calls to the
// app (calls.ts); this entry gives them all.
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';

// No version of the platform as a whole (0403): each service is a point with its own (POINTS' `platform.…`), a member
// added to one marked `@since platform.<name> 1.n`. popupMenus 1.1: an item's `keys` (0394), 1.2: its `muted` (0496), 1.3: its `edit` (0791); notify 1.1: `clear`
// (0402), 1.3: `withdraw` (0651), 1.4: `badge` (1114), 1.5: `openSettings` (1123); menuBar 1.1: an item's `disabled` (0488); keyStore 1.1: `unlock` (0578), 1.2: `hold`, `make`, `unlockHold` (0743), 1.3: X-Wing keys
// held and made (0755); speech 1.1:
// `player` (0695).

export * from './services/spelling.js';
export * from './services/speech.js';
export * from './services/files.js';
export * from './services/save.js';
export * from './services/share.js';
export * from './services/open.js';
export * from './services/menu-bar.js';
export * from './services/pick.js';
export * from './services/popup-menus.js';
export * from './services/haptics.js';
export * from './services/drag-out.js';
export * from './services/device.js';
export * from './services/notify.js';
export * from './services/links.js';
export * from './services/search-index.js';
export * from './services/key-store.js';
export * from './services/trash.js';
export * from './services/onnx.js';
export * from './services/bookmarks.js';
export * from './services/wake.js';
export * from './catalog.js';
export * from './calls.js';
