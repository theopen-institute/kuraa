// Fakes for a component's own tests (0417 §12): each context a component's code is given, in memory, without a host or
// a page, so that a part is tested by calling it. Importable where a test runs in a page-like environment too: nothing
// here reaches Node's own modules (`@kuraa/component-test/fakes`; the package's main entry starts a real host).
//
//   fakeHostContext       a host part's context for a workspace: files in memory, commits, notices and what it tells
//                         its pages captured, events emitted by the test, the budget settable, the clock the test's
//   fakePersonContext     a host part's context for its person: the base, faked the same way
//   fakePageContext       a page part's context: files and their marks in memory, notify, the window and the routes
//                         asked recorded, settings in memory, routes answered by the handlers given, `may` refused
//   fakeSurfaceFrame      a surface's frame (with fakeSurfaceDocument, the open document beside it)
//   fakeNavigation        what navigation gives a view of `sidebar.views`
//   fakeFooterDocument    the open document, as the foot of its ⋯ menu is made for it (`editor.footer`)
//   fakeEditorDocument    an open document as `editor.plugins` gives it, with a view (and fakeRoomState, its room's)
//   fakePlatform          the device's services, each recorded, each removable
export { EVERY_MAY, FAKE_ME, FAKE_PERSON } from './fakes/base.js';
export { fakeHostContext, fakePersonContext, type FakeBase, type FakeBaseOptions, type FakeCommit, type FakeHostContext, type FakeHostOptions, type FakePersonContext, type FakePersonOptions } from './fakes/host.js';
export { contributionsOf, fakePageContext, type FakePageContext, type FakePageOptions, type FakeTransient } from './fakes/page.js';
export { fakeEditorDocument, fakeFooterDocument, fakeHeader, fakeNavigation, fakeRoomState, fakeSurfaceDocument, fakeSurfaceFrame, PLAIN_PARAGRAPHS, type FakeEditorDocument, type FakeEditorDocumentOptions, type FakeNavigation, type FakeNavigationOptions, type FakeSurfaceDocumentOptions, type FakeSurfaceFrame, type FakeSurfaceOptions } from './fakes/points.js';
export { fakePlatform, type FakePlatform } from './fakes/platform.js';
