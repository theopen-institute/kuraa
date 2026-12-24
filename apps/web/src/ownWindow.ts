// A window of its own for a document (1016), in a browser: Kuraa's page again, told what to show in its address's
// fragment (`#window=…`, which the browser never sends to a server: a sealed workspace's names are not a server's to
// see). It is of this page's origin, so it has the tab's storage as it was, the connection among it. Not in the iPhone's
// app, which has one window; the desktop app opens its own (its bridge's `openWindow`).
import type { Shell, WindowOpens } from '@kuraa-writer/client';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';

const PARAM = 'window';
/** What this window was opened for, kept for it, so that a reload is the same window. */
const KEPT = 'kuraa:window-opens';

const encode = (o: WindowOpens): string => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** What was said a window is for, or null: not one, or not as this page writes it. */
export function opensOf(said: string | null): WindowOpens | null {
  if (!said) return null;
  try {
    const text = said.startsWith('{') ? said : new TextDecoder().decode(Uint8Array.from(atob(said.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
    const o = JSON.parse(text) as Partial<WindowOpens>;
    return typeof o.id === 'string' && (o.workspace === undefined || typeof o.workspace === 'string') && o.shows !== undefined ? { id: o.id, ...(o.workspace !== undefined ? { workspace: o.workspace } : {}), shows: o.shows } : null;
  } catch {
    return null;
  }
}

/** The address of a window for this: this page's, with what to show after the `#`. */
export const windowAddress = (o: WindowOpens, at: string = location.href): string => {
  const url = new URL(at);
  url.search = '';
  url.hash = `${PARAM}=${encode(o)}`;
  return url.href;
};

/** The shell's part (1016): what this window was opened for, taken from its address, and another opened. */
export function ownWindow(): Pick<Shell, 'opens' | 'openWindow'> {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const said = opensOf(fragment.get(PARAM));
  if (fragment.has(PARAM)) {
    fragment.delete(PARAM);
    url.hash = fragment.toString();
    history.replaceState(history.state, '', url.href.replace(/#$/, ''));
  }
  const tab = browserStorage().tab;
  if (said) tab.set(KEPT, JSON.stringify(said));
  const opens = said ?? opensOf(tab.get(KEPT));
  const inApp = 'kuraaPlatform' in window;
  return {
    ...(opens ? { opens } : {}),
    ...(inApp ? {} : { openWindow: (o: WindowOpens) => !!window.open(windowAddress(o), '_blank', `popup,width=${Math.min(960, screen.availWidth)},height=${Math.min(900, screen.availHeight)}`) }),
  };
}
