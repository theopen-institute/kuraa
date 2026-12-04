// Works out which shell this page runs in, and the connection it supplies.
// This is the only place that knows about the different shells:
//
//   desktop app   the preload script exposes window.kuraa (a ShellBridge)
//   pnpm dev      Vite was started with the dev host's token; the host is
//                 behind Vite's proxy at this page's own origin
//   web           a host or hub serves this page; a link may carry ?token=… (with
//                 ?host=… if it is another server's; on a hub ?w=<workspace>), remembered
//                 for this tab so reloads work
import { webShell, type FolderPurpose, type HeldUpdate, type PlatformBridge, type Settings, type Shell, type ShellBridge, type UpdateReady } from '@kuraa/client';
import { browserStorage } from '@kuraa/feature-kit/storage';
import { makePlatform, type Platform, type PlatformServices } from '@kuraa/feature-kit/platform';
import { leaveGuard } from './leave.js';
import { signedInHere } from './scope.js';
import { signOut, signOutWhenIdle } from './signout.js';
import { signPresent } from './present.js';

export interface ResolvedShell {
  shell: Shell;
  /** Win over stored settings. */
  overrides: Partial<Settings>;
  /** Fill gaps in stored settings. */
  defaults: Partial<Settings>;
}

const TAB_KEY = 'kuraa:connection';

/**
 * What the browser itself offers of the platform's services (0369): only what a web standard really does, never a
 * stand-in. None yet: the services so far (the spell checker's suggestions, the system's voices) are the apps'.
 */
const WEB: Partial<PlatformServices> = {};

/**
 * What this device offers: the app's services as it reports them (`window.kuraaPlatform`, the desktop app's and the
 * iOS app's), else the browser's. Whichever way the page reaches its host: the platform is the device's.
 */
function platformOf(): Platform {
  const app = (window as { kuraaPlatform?: PlatformBridge }).kuraaPlatform;
  return makePlatform(app?.report, app?.call, WEB);
}

export function resolveShell(): ResolvedShell {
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
        // The app's own folder dialog, and its menu's Preferences, Open Folder, Help and New Document.
        ...(bridge.chooseFolder ? { chooseFolder: (purpose: FolderPurpose) => bridge.chooseFolder!(purpose) } : {}),
        ...(bridge.onPreferences ? { onPreferences: (show: () => void) => bridge.onPreferences!(show) } : {}),
        ...(bridge.onOpenFolder ? { onOpenFolder: (show: () => void) => bridge.onOpenFolder!(show) } : {}),
        ...(bridge.onHelp ? { onHelp: (show: () => void) => bridge.onHelp!(show) } : {}),
        ...(bridge.onNewDocument ? { onNewDocument: (make: () => void) => bridge.onNewDocument!(make) } : {}),
        // The app updating itself (decision 0051): Restart now, once an update is downloaded, and its release notes (0143).
        ...(bridge.onUpdateReady ? { onUpdateReady: (show: (update: UpdateReady) => void) => bridge.onUpdateReady!(show) } : {}),
        ...(bridge.restartToUpdate ? { restartToUpdate: () => bridge.restartToUpdate!() } : {}),
        // An update held, as it would leave servers behind, and Update Anyway (0293).
        ...(bridge.onUpdateHeld ? { onUpdateHeld: (show: (held: HeldUpdate) => void) => bridge.onUpdateHeld!(show) } : {}),
        ...(bridge.updateAnyway ? { updateAnyway: () => bridge.updateAnyway!() } : {}),
        // What it offers of the platform's services (0369): its spell checker, its voices, as it reports them.
        platform: platformOf(),
      },
      overrides: config ? { hostUrl: config.hostUrl, token: config.token } : {},
      defaults: config ? { name: config.name, email: config.email } : {},
    };
  }

  const devToken = import.meta.env.VITE_KURAA_DEV_TOKEN;
  if (devToken) {
    return {
      shell: { managesHost: true, unsent: leaveGuard(), platform: platformOf() },
      overrides: { hostUrl: location.origin, token: devToken },
      defaults: { name: import.meta.env.VITE_KURAA_DEV_NAME ?? '', email: import.meta.env.VITE_KURAA_DEV_EMAIL ?? '' },
    };
  }

  // Signed in to a server from this browser (0170): this page is the person's seat there, the server keeping its
  // access code (it puts its own in each request); the page says who, in a tag the server adds to it.
  // Its storage here is the seat's (0173: set by scope.ts before the app loaded), forgotten as they sign out.
  const who = signedInHere();
  if (who) {
    const { scope, shared } = browserStorage();
    const out = () => signOut(scope);
    // A shared computer: signed out once no one has used the page for a while.
    if (shared) signOutWhenIdle(out);
    return {
      shell: {
        managesHost: true,
        unsent: leaveGuard(),
        platform: platformOf(),
        signedIn: {
          name: who.name ?? '',
          server: who.server ?? location.host,
          shared,
          account: () => location.assign('/auth/account'),
          signOut: out,
          // Their identity in this browser (0174, step 2): changes to the workspace signed here, opened by the passkey.
          ...(who.keys ? { signPresent } : {}),
        },
      },
      overrides: { hostUrl: location.origin, token: 'signed-in' },
      defaults: { name: who.name ?? '' },
    };
  }

  // Host and token from the link override stored settings; name and email only
  // fill gaps. They leave the address bar so the token does not linger in history.
  const url = new URL(location.href);
  const take = (param: string) => {
    const value = url.searchParams.get(param) ?? '';
    url.searchParams.delete(param);
    return value;
  };
  // A code is for the server named with it, else for this page's own: an address
  // alone is ignored, so a link can never send a code kept here somewhere else.
  const linkHost = take('host');
  const linkToken = take('token');
  const fromLink: Partial<Settings> = linkToken ? { hostUrl: linkHost || location.origin, token: linkToken } : {};
  const defaults = { name: take('name'), email: take('email') };
  // On a hub, ?w=<id> opens that workspace.
  const workspace = take('w');
  if (url.href !== location.href) history.replaceState(null, '', url);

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
  return { shell: { ...webShell, ...(workspace ? { workspace } : {}), unsent: leaveGuard(), platform: platformOf() }, ...tab };
}
