// Per-user settings, kept in this browser (for whoever is signed in here: 0173).
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
//
// Access codes are kept by the host they were given for (its origin), and a
// code is only ever sent to that host: a link naming another host, or the
// address changed, never takes a code with it.
export interface Settings {
  name: string;
  email: string;
  color: string;
  hostUrl: string;
  /** The access code for hostUrl. */
  token: string;
}

/** As kept: the codes by host, not the one in use. */
interface Stored extends Partial<Omit<Settings, 'token'>> {
  tokens?: Record<string, string>;
  /** Before codes were kept by host: the code for hostUrl. */
  token?: string;
}

const KEY = 'kuraa:settings';
/** The most hosts whose codes are kept. */
const KEPT_HOSTS = 10;
const COLORS = ['#e5484d', '#0090ff', '#30a46c', '#f76b15', '#8e4ec6', '#d6409f', '#12a594', '#ffb224'];

export function defaultSettings(): Settings {
  return {
    name: '',
    email: '',
    color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
    hostUrl: typeof location !== 'undefined' && location.protocol.startsWith('http') ? location.origin : 'http://127.0.0.1:4321',
    token: '',
  };
}

/** The host an address names, as codes are kept by: its origin (the address itself, if it is not a URL). */
export function hostOf(hostUrl: string): string {
  try {
    return new URL(hostUrl).origin;
  } catch {
    return hostUrl.trim().replace(/\/$/, '');
  }
}

/**
 * Whether this browser knows the host an address names (M4, 0613): the page's own (`page`, its origin), the host kept in
 * its settings, or one it keeps a code for. A link naming any other is asked about before the page connects to it.
 */
export function knownHost(hostUrl: string, page: string): boolean {
  const host = hostOf(hostUrl);
  if (host === hostOf(page)) return true;
  const stored = readStored();
  return (!!stored.hostUrl && hostOf(stored.hostUrl) === host) || host in tokensOf(stored);
}

function readStored(): Stored {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? '{}') as Stored;
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** The codes kept, each by its host; a code kept the old way is taken as hostUrl's. */
function tokensOf(stored: Stored): Record<string, string> {
  const tokens = { ...(stored.tokens && typeof stored.tokens === 'object' ? stored.tokens : {}) };
  if (stored.token && stored.hostUrl && !tokens[hostOf(stored.hostUrl)]) tokens[hostOf(stored.hostUrl)] = stored.token;
  return tokens;
}

/**
 * Stored settings, with `defaults` filling gaps and `overrides` winning. The
 * code is the override's, when it names the address too, else the one kept for
 * the address used: never a code kept for another host.
 */
export function loadSettings(overrides: Partial<Settings> = {}, defaults: Partial<Settings> = {}): Settings {
  const stored = readStored();
  const clean = (o: Partial<Settings>) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v && k !== 'token')) as Partial<Settings>;
  const kept = { name: stored.name, email: stored.email, color: stored.color, hostUrl: stored.hostUrl };
  const s: Settings = { ...defaultSettings(), ...clean(defaults), ...clean(kept), ...clean(overrides), token: '' };
  // An override's code goes with the address it names, never alone.
  s.token = (overrides.hostUrl && overrides.token) || tokensOf(stored)[hostOf(s.hostUrl)] || '';
  return s;
}

export function saveSettings(s: Settings): void {
  try {
    const tokens = tokensOf(readStored());
    // The host saved last goes last; only the latest few are kept (the desktop app's own is at a new port each time).
    delete tokens[hostOf(s.hostUrl)];
    if (s.token) tokens[hostOf(s.hostUrl)] = s.token;
    for (const old of Object.keys(tokens).slice(0, -KEPT_HOSTS)) delete tokens[old];
    const kept: Stored = { name: s.name, email: s.email, color: s.color, hostUrl: s.hostUrl, tokens };
    browserStorage().local.set(KEY, JSON.stringify(kept));
  } catch {
    // Storage unavailable: settings last for this page only.
  }
}

export const isComplete = (s: Settings) => Boolean(s.name && s.hostUrl && s.token);

/** The name this browser kept for the page's person (0173), as it is now; '' where none. */
export function keptName(): string {
  const name = readStored().name;
  return typeof name === 'string' ? name : '';
}

/**
 * Whether the name in `s` is one this browser kept alone (0637): none given for this page now (`overrides` or
 * `defaults`: a link's, the app's, git's) says it. Such a name may be someone else's, kept by a folder or an address
 * that is now another person's.
 */
export function nameOnlyKept(s: Settings, overrides: Partial<Settings> = {}, defaults: Partial<Settings> = {}): boolean {
  const name = s.name.trim();
  return !!name && name === keptName().trim() && name !== (overrides.name ?? '').trim() && name !== (defaults.name ?? '').trim();
}
