// The iOS app's side of the platform's services (0369, 0399 step 4), as `window.kuraaPlatform`, put in its window
// before the page's own scripts (mobile.rs, bundled into build/phone-bridge.js): each method a command of mobile.rs's,
// which asks the app's Swift (apps/ios/plugin). The window shows only the host on the phone, the app's own, so the page
// is given everything the app reports. The app tells the page of a service's event through `__kuraaShell.emit`, as
// the desktop app does.
//
// And `window.kuraa`, the ShellBridge, as far as a phone has one: the host the page is shown from is the app's own, on
// this phone (Host.swift loads its page with `#token=`, in the fragment, which is never sent to the host, 0972), so the page knows it manages its host. Without it the page
// took itself for a browser's, and Settings › You offered to point the phone's app at another host (the tester's
// "Host" card), and the welcome did not ask the device's name (0332). Kept for the tab, so a reload keeps it.
import type { ShellBridge, ShellConfig } from '@kuraa-writer/client';
import { definePlatform, invoke, platformTold } from './platform.js';

window.__kuraaShell = {
  emit(event, value) {
    if (event === 'platform') platformTold(value);
  },
};
definePlatform(window.__kuraaPlatform ?? {});

const KEY = 'kuraa:shell-config';
/** Which start of the host this is (Host.swift): only so that its page is loaded, not kept; out of the address at once. */
const START = 'start';
{
  const url = new URL(location.href);
  if (url.searchParams.has(START)) {
    url.searchParams.delete(START);
    history.replaceState(history.state, '', url);
  }
}
/** The app's own host's connection: the address the page is shown from and its access code, from the page's address. */
function ownHost(): ShellConfig | null {
  const params = new URLSearchParams(location.search);
  // In the fragment, as Host.swift and a person's page's address (personPageAddress) give it (0972).
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  if (token && /^https?:$/.test(location.protocol)) {
    const workspace = params.get('w') ?? undefined;
    const config: ShellConfig = { hostUrl: location.origin, token, name: '', email: '', managesHost: true, ...(workspace ? { workspace } : {}) };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(config));
    } catch {
      // Storage refused: this load keeps it all the same.
    }
    return config;
  }
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as ShellConfig | null;
    return kept?.hostUrl === location.origin ? kept : null;
  } catch {
    return null;
  }
}
const config = ownHost();
if (config) {
  // The phone's app shows its own host alone: nothing to leave or open, and a page that lost its host is given the new
  // address by the app (Host.swift), so going home is loading this page again.
  const bridge: ShellBridge = {
    config: () => config,
    openFolder: async () => undefined,
    leave: async () => location.reload(),
    home: async () => location.reload(),
    // The first page's words in the language chosen (1155), for the next start.
    keepWords: (words) => void invoke('keep_words', { words }).catch(() => undefined),
  };
  Object.defineProperty(window, 'kuraa', { value: Object.freeze(bridge), configurable: false, writable: false });
}
