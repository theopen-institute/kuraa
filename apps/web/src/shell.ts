// Works out which shell this page runs in, and the connection it supplies.
// This is the only place that knows about the different shells:
//
//   desktop app   the preload script exposes window.kuraa (a ShellBridge)
//   pnpm dev      Vite was started with the dev host's token; the host is
//                 behind Vite's proxy at this page's own origin
//   web           a host or hub serves this page; a link may carry ?token=… (with
//                 ?host=… if it is another server's, asked about first where this browser
//                 does not know it; on a hub ?w=<workspace>), remembered
//                 for this tab so reloads work; or #once=… (the desktop app's Open in
//                 Browser, 0976), a code good once that the page trades for the hub's
import { askConnectTo, knownHost, webPlatform, webShell, type FirstWords, type HeldUpdate, type PlatformBridge, type Settings, type Shell, type ShellBridge, type UpdateReady, type WindowOpens } from '@kuraa-writer/client';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { ONCE_PARAM } from '@kuraa-writer/kernel/once';
import { makePlatform, reportFor, type Platform } from '@kuraa-writer/platform-kit';
import { leaveGuards } from './leave.js';
import { linkConnection } from './link.js';
import { tradeOnce } from './once.js';
import { ownWindow } from './ownWindow.js';
import { signedInHere } from './scope.js';
import { signOut, signOutWhenIdle } from './signout.js';

export interface ResolvedShell {
  shell: Shell;
  /** Win over stored settings. */
  overrides: Partial<Settings>;
  /** Fill gaps in stored settings. */
  defaults: Partial<Settings>;
}

const TAB_KEY = 'kuraa:connection';

/**
 * What this device offers: the app's services as it reports them (`window.kuraaPlatform`, the desktop app's and the
 * iOS app's), else the browser's. Whichever way the page reaches its host: the platform is the device's.
 */
function platformOf(): Platform {
  const app = (window as { kuraaPlatform?: PlatformBridge }).kuraaPlatform;
  // Else what the page does by itself, only what a web standard really does (@kuraa-writer/client's webPlatform). Of the
  // app's, only the page's side: its host's (the system's search) are the host's to call.
  return makePlatform(reportFor('page', app?.report), app?.call, webPlatform(), app?.on);
}

export async function resolveShell(): Promise<ResolvedShell> {
  const bridge = (window as { kuraa?: ShellBridge }).kuraa;
  if (bridge) {
    const config = bridge.config();
    return {
      shell: {
        managesHost: config?.managesHost ?? false,
        workspace: config?.workspace,
        leave: () => void bridge.leave(),
        // Its own workspaces again, with the hub's current address and access code.
        ...(config?.managesHost ? { reconnect: () => void bridge.home() } : {}),
        // The app's own folder dialog, and its menu's Preferences.
        ...(bridge.onPreferences ? { onPreferences: (show: () => void) => bridge.onPreferences!(show) } : {}),
        // The app updating itself (decision 0051): Restart now, once an update is downloaded, and its release notes (0143).
        ...(bridge.onUpdateReady ? { onUpdateReady: (show: (update: UpdateReady) => void) => bridge.onUpdateReady!(show) } : {}),
        ...(bridge.restartToUpdate ? { restartToUpdate: () => bridge.restartToUpdate!() } : {}),
        // Restart Kuraa: a component removed is in use until the app starts again (0900).
        ...(bridge.restartApp ? { restartApp: () => bridge.restartApp!() } : {}),
        // The host alone started again, the window kept (0944 §5).
        ...(bridge.restartHost ? { restartHost: () => bridge.restartHost!() } : {}),
        // An update held, as it would leave servers behind, and Update Anyway (0293).
        ...(bridge.onUpdateHeld ? { onUpdateHeld: (show: (held: HeldUpdate) => void) => bridge.onUpdateHeld!(show) } : {}),
        ...(bridge.updateAnyway ? { updateAnyway: () => bridge.updateAnyway!() } : {}),
        // Signing out from the app's Accounts menu (0554): the page says so while it takes.
        ...(bridge.onSigningOut ? { onSigningOut: (show: (on: boolean) => void) => bridge.onSigningOut!(show) } : {}),
        // The window's title bar over the page's top (0514: a Mac's): the page's row drawn there.
        ...(bridge.frame ? { frame: bridge.frame } : {}),
        // A document in a window of its own (1016): what this one is for, and another opened, by the app.
        ...(config?.opens ? { opens: config.opens } : {}),
        ...(bridge.openWindow ? { openWindow: (o: WindowOpens) => bridge.openWindow!(o) } : {}),
        // Those there were as the app last quit, opened again (1137).
        ...(bridge.windowsBefore ? { windowsBefore: () => bridge.windowsBefore!() } : {}),
        ...(bridge.windowShows ? { windowShows: (o: WindowOpens) => bridge.windowShows!(o) } : {}),
        // The words of its own first and closing pages (1155).
        ...(bridge.keepWords ? { keepWords: (words: FirstWords | null) => bridge.keepWords!(words) } : {}),
        // What it offers of the platform's services (0369): its spell checker, its voices, as it reports them.
        platform: platformOf(),
      },
      overrides: config ? { hostUrl: config.hostUrl, token: config.token } : {},
      defaults: config ? { name: config.name, email: config.email } : {},
    };
  }

  // A document in a window of its own (1016), a browser's.
  const own = ownWindow();

  const devToken = import.meta.env.VITE_KURAA_DEV_TOKEN;
  if (devToken) {
    return {
      shell: { managesHost: true, ...own, ...leaveGuards(), platform: platformOf() },
      overrides: { hostUrl: location.origin, token: devToken },
      defaults: { name: import.meta.env.VITE_KURAA_DEV_NAME ?? '', email: import.meta.env.VITE_KURAA_DEV_EMAIL ?? '' },
    };
  }

  // Signed in to a server from this browser (0170): this page is the person's server device there, the server keeping its
  // access code (it puts its own in each request); the page says who, in a tag the server adds to it.
  // Its storage here is the server device's (0173: set by scope.ts before the app loaded), forgotten as they sign out.
  const who = signedInHere();
  if (who) {
    const { scope, shared } = browserStorage();
    const out = () => signOut(scope);
    // A shared computer: signed out once no one has used the page for a while.
    if (shared) signOutWhenIdle(out);
    return {
      shell: {
        managesHost: true,
        ...own,
        ...leaveGuards(),
        platform: platformOf(),
        signedIn: {
          name: who.name ?? '',
          server: who.server ?? location.host,
          shared,
          account: () => location.assign('/auth/account'),
          signOut: out,
        },
      },
      overrides: { hostUrl: location.origin, token: 'signed-in' },
      defaults: { name: who.name ?? '' },
    };
  }

  // Host and token from the link override stored settings; name and email only
  // fill gaps. They leave the address bar so the token does not linger in history.
  // In the query, or in the fragment (`#token=…`: a person's page, the iPhone's, the command's address; 0613 L23, 0972),
  // which the browser never sends to the server. The desktop app's Open in Browser gives `#once=…` instead (0976): a code
  // good once and for a minute, traded below for this page's hub's access code, as the browser's command line, which
  // other accounts can read, has it.
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const take = (param: string) => {
    const value = url.searchParams.get(param) ?? fragment.get(param) ?? '';
    url.searchParams.delete(param);
    if (fragment.has(param)) {
      fragment.delete(param);
      url.hash = fragment.toString();
    }
    return value;
  };
  // A code is for the server named with it, else for this page's own (link.ts); a server this browser does not know is
  // connected to only once the person says so (M4, 0613), else the link is as if it named none.
  const once = take(ONCE_PARAM);
  const link = linkConnection(take('host'), take('token'), location.origin, (host) => knownHost(host, location.origin));
  const defaults = { name: take('name'), email: take('email') };
  // On a hub, ?w=<id> opens that workspace.
  const workspace = take('w');
  if (url.href !== location.href) history.replaceState(null, '', url);
  // A code good once, out of the address already: traded at this page's own hub, which made it. One refused goes on as
  // given, so that the hub refuses it as any wrong access code, and the page says so as it does for one.
  const fromOnce: Partial<Settings> | null = once ? { hostUrl: location.origin, token: (await tradeOnce(once, location.origin)) ?? once } : null;
  const fromLink: Partial<Settings> = fromOnce ?? (link.hostUrl && link.token && (!link.ask || (await askConnectTo(link.ask))) ? { hostUrl: link.hostUrl, token: link.token } : {});

  // Remembered for this tab, so a reload keeps the connection and the suggested name.
  let tab: { overrides: Partial<Settings>; defaults: Partial<Settings> };
  try {
    const stored = JSON.parse(sessionStorage.getItem(TAB_KEY) ?? '{}') as Partial<typeof tab>;
    tab = { overrides: stored.overrides ?? {}, defaults: stored.defaults ?? {} };
    if (fromLink.hostUrl || fromLink.token) tab.overrides = fromLink;
    if (defaults.name || defaults.email) tab.defaults = defaults;
    sessionStorage.setItem(TAB_KEY, JSON.stringify(tab));
  } catch {
    tab = { overrides: fromLink, defaults };
  }
  // A tab in a browser: it asks before it is closed with edits not yet sent (0136). Never the desktop apps (above).
  return { shell: { ...webShell, ...own, ...(workspace ? { workspace } : {}), ...leaveGuards(), platform: platformOf() }, ...tab };
}
