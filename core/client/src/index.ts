// The kuraa client: one web application, wrapped per platform by a shell.
import { createApp } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './App.vue';
import { drawHelp, pageQueryClient } from '@kuraa-writer/feature-ui/queries';
import HelpTip from './HelpTip.vue';
import { longPress } from './longPress.js';
import { keyboardFit } from './keyboard.js';
import { putCommonStyles } from './style.js';
import { refuseStrayDrops } from './strayDrops.js';
import { trackLastInput } from './focusRing.js';
import { trackScrollBars } from './scrollBars.js';
import type { AppProps } from './types.js';
import { keepPageConsole } from './pageConsole.js';
import { startMark } from './startMarks.js';

export { App };
export type { AppProps };
export { HostApi, ApiError, type WorkspaceInfo, type TreeFile, type RoomInfo, type CommitInfo } from './api.js';
export type { EditorContext, FormatEditor } from '@kuraa-writer/prosemirror-kit';
export type { Page } from '@kuraa-writer/page-kit';
export type { MenuBarMenu } from '@kuraa-writer/platform-kit';
export { webPlatform, webSave, webShare, webOpen } from './webPlatform.js';
export type { FirstWords } from './firstWords.js';
export { webShell, type Shell, type ShellBridge, type ShellConfig, type PlatformBridge, type PersonShell, type PersonInfo, type FolderPurpose, type HeldUpdate, type ReleaseNotes, type UpdateReady, type WindowOpens } from './shell.js';
export { loadSettings, saveSettings, isComplete, knownHost, type Settings } from './settings.js';
export { askConnectTo } from './ask.js';

/** Mount the client into an element. Returns how to unmount it. */
export function mountApp(element: HTMLElement, props: AppProps): () => void {
  // What the page says on its console, kept for a report (0936): before anything else can say it.
  keepPageConsole(element.ownerDocument.defaultView ?? window);
  // A long press on a touch screen does what a right-click does (0309): before the app is drawn, so it hears WebKit's
  // own long press beginning (a drag) before anything the app draws does (0342).
  const stopLongPress = longPress(element.ownerDocument);
  // The page's common classes (0426 H1), before anything is drawn with them.
  putCommonStyles(element.ownerDocument);
  // The (?) components show is the page's own (1157).
  drawHelp(HelpTip);
  // No focus ring on a button after a click, in WebKit as in Chromium (0462).
  const stopLastInput = trackLastInput(element.ownerDocument);
  // Scroll bars that take room drawn thin, and shown only under the pointer.
  const stopScrollBars = trackScrollBars(element.ownerDocument);
  const app = createApp(App, { ...props });
  // What Settings reads of a host, kept and asked for by TanStack Query (forApi.ts, 0363): the page's one cache, which
  // components' parts read too, through feature-ui's useForHost, in whatever app they mount (0524).
  app.use(VueQueryPlugin, { queryClient: pageQueryClient() });
  app.mount(element);
  startMark('mounted');
  // The page fitted above the on-screen keyboard (0314).
  const stopKeyboard = keyboardFit(element.ownerDocument.defaultView ?? window);
  // Files dropped where nothing takes them refused, not opened in place of the app (0447).
  const stopStrayDrops = refuseStrayDrops(element.ownerDocument.defaultView ?? window);
  return () => {
    stopLongPress();
    stopKeyboard();
    stopStrayDrops();
    stopLastInput();
    stopScrollBars();
    app.unmount();
  };
}
