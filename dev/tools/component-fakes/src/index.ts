// Fakes for a component's own tests (0417 §12): each context a component's code is given, in memory, without a host or
// a page, so that a part is tested by calling it. Importable where a test runs in a page-like environment too: nothing
// here reaches Node's own modules (`@kuraa-writer/component-fakes`, which `@kuraa-writer/component-test/fakes` gives authors; component-test's main entry starts a
// real host, and a package of Kuraa's own whose tests fake its contexts is a dependency of that host, so it takes the
// fakes from here).
//
//   fakeHostContext       a host part's context for a workspace: files in memory, commits, notices and what it tells
//                         its pages captured, events emitted by the test, the budget settable, the clock the test's,
//                         its settings as its feature's schema makes them (refused where it does not take them)
//   fakePersonContext     a host part's context for its person: the base, faked the same way, its settings for them,
//                         and what is contributed to its points (0427 §5)
//   fakeRendered          the core's `kuraa.rendered` (0427 §5): each document's PDF as the test gives it
//   fakeWorkspaces        the core's `kuraa.workspaces` (0629): the person's workspaces on a device, their documents and
//                         words as the test gives them, changes told as the hub tells them, edits recorded
//   fakePageContext       a page part's context: files and their marks in memory, notify, the window and the routes
//                         asked recorded, settings in memory (checked by a schema given), routes answered by the
//                         handlers given, `may` refused, how the workspace syncs (`kuraa.sync-state`, fakeSyncState),
//                         its drags (`ctx.drag`, 0426 H4: a drag played onto a target, where it lands as the test says)
//   fakeSurfaceFrame      a surface's frame (with fakeSurfaceDocument, the open document beside it)
//   fakeNavigation        what navigation gives a view of `shell.views`
//   fakeFooterDocument    the open document, as the foot of its ⋯ menu is made for it (`editor.footer`), and as its
//                         entries are given it (`shell.menus`' DocumentMenuContext)
//   fakeDocumentTabFrame  what a document's tab gives the surface showing it (`shell.document-surface`)
//   fakeOpenDocument      the open document as its surface gives it back to the shell (`OpenDocument`)
//   fakeEditorDocument    an open document as `editor.plugins` gives it, with a view (and fakeRoomState, its room's)
//   fakePlatform          the device's services, each recorded, each removable
//   fakeRooms             documents' rooms (`kuraa.rooms`): ready at once, their standing, who may change them,
//                         states and files as the test says, replaced or gone when it says, ProseMirror's adapter a
//                         plain one
//   fakeFormats           what a document's format does in an editor (`kuraa.formats`): its editor modules as given
//   fakeBlocks            the blocks drawn by renderers (`kuraa.blocks`): what was drawn and kept recorded
//   fakeCode              the open document's code session (`kuraa.code` 2), and 1's runners and drawers: a runner for each room, runs recorded
//   fakeRunning           what the host runs and its run routes (`kuraa.running`, 1000 M2): nothing runs, what is
//                         asked recorded, what the host runs changed when the test says
//   fakeServer            a server's part (1001): its context (its folder the test's, its options as the test sets
//                         them, the network as the test answers it, clocks on the test's time), its routes and requests
//                         asked as a server asks them, checked by their schemas, who may ask a request checked first
export { EVERY_MAY, FAKE_ME, FAKE_PERSON } from './base.js';
export { fakeHostContext, fakePersonContext, fakeRendered, YOURS_KEY, type FakeBase, type FakeBaseOptions, type FakeCommit, type FakeHostContext, type FakeHostOptions, type FakePersonContext, type FakePersonOptions, type FakeRendered, type FakeRenderedOptions } from './host.js';
export { contributionsOf, fakePageContext, fakeSyncState, type FakePageContext, type FakePageOptions, type FakeTransient } from './page.js';
export type { FakeDragFrom, FakeDragOptions, FakeDrags } from './drags.js';
export { fakeDocumentTabFrame, fakeEditorDocument, fakeFooterDocument, fakeHeader, fakeNavigation, fakeOpenDocument, fakeRoomState, fakeSurfaceDocument, fakeSurfaceFrame, PLAIN_PARAGRAPHS, type FakeDocumentTabFrame, type FakeDocumentTabFrameOptions, type FakeEditorDocument, type FakeEditorDocumentOptions, type FakeNavigation, type FakeNavigationOptions, type FakeOpenDocument, type FakeOpenDocumentOptions, type FakeSurfaceDocumentOptions, type FakeSurfaceFrame, type FakeSurfaceOptions } from './points.js';
export { fakePlatform, type FakePlatform } from './platform.js';
export { fakeWorkspaces, type FakeWorkspace, type FakeWorkspaceDocument, type FakeWorkspaces, type FakeWorkspacesOptions } from './workspaces.js';
export { FAKE_REMOTE, fakeRooms, type FakeRoom, type FakeRooms, type FakeRoomsOptions } from './rooms.js';
export { fakeBlocks, fakeCode, fakeFormats, fakePageNotifications, fakeRunning, type FakePageNotifications, type FakeBlocks, type FakeBlocksOptions, type FakeCode, type FakeCodeOptions, type FakeFormats, type FakeFormatsOptions, type FakeRunner, type FakeRunning, type FakeRunningOptions } from './services.js';
export { fakeServer, type FakeServer, type FakeServerOptions } from './server.js';
