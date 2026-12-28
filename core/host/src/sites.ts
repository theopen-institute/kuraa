// Sites, as a personal backup's tokens are kept by them (0285, 0422): read by syncing to say which site asks for a
// sign-in (syncGit.ts), without the credentials themselves (credentialed.ts), which bring the host with them (0601: the
// notes host joins and syncs without them).

/** A site as tokens are kept by it: its host, with its port where it names one, in lower case; a file name on every system. */
export const SITE = /^[a-z0-9[][a-z0-9._[\]-]*$/;

/** Where an http(s) address leads: its scheme, and its host with the port it names where not the scheme's own, in lower case. */
export interface AddressOrigin {
  protocol: 'http' | 'https';
  host: string;
}

/** An address's part between `scheme://` and the path (`user@host:port`), or null where it has no `scheme://`. */
const authorityOf = (url: string): string | null => /^[a-z][a-z0-9+.-]*:\/\/([^/]*)/i.exec(url.trim())?.[1] ?? null;

/**
 * Whether an address could be read two ways (0968): a `?`, `#`, backslash, space or a second `@` before its path, where
 * one reader ends the host and another goes on (`https://evil.example?@github.com/x` is github.com to a careless reader,
 * evil.example to git). Such an address is never taken in.
 */
export function oddAddress(url: string): boolean {
  const authority = authorityOf(url);
  return authority !== null && (/[?#\\\s]/.test(authority) || authority.indexOf('@') !== authority.lastIndexOf('@'));
}

/**
 * Where an http(s) address leads, as git and libgit2 connect to it (0968): taken from the address as a URL is read, and
 * only where the address says the same written out (no odd form: `oddAddress`; no host a URL reads otherwise, as
 * `0x7f.1` or an escaped name). Null for any other address (SSH, a folder), or one that could be read two ways.
 */
export function addressOrigin(url: string): AddressOrigin | null {
  const m = /^(https?):\/\//i.exec(url.trim());
  const authority = authorityOf(url);
  if (!m || authority === null || oddAddress(url)) return null;
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const protocol = m[1]!.toLowerCase() as 'http' | 'https';
  const host = u.host.toLowerCase();
  const written = authority.slice(authority.lastIndexOf('@') + 1).toLowerCase();
  if (!host || (written !== host && written !== `${host}:${protocol === 'https' ? 443 : 80}`)) return null;
  return { protocol, host };
}

/** The hosts git may say it asks for (`host=` to a credential helper) when it asks for `origin`: with its port written out too. */
export const hostsAsked = (origin: AddressOrigin): string[] =>
  /:\d+$/.test(origin.host) ? [origin.host] : [origin.host, `${origin.host}:${origin.protocol === 'https' ? 443 : 80}`];

/**
 * The site of an https (or http) address (`github.com`, `git.example.org_8443`); null for any other address (SSH, a
 * folder), which takes no token, and for one that could be read two ways (addressOrigin).
 */
export function siteOf(url: string): string | null {
  const origin = addressOrigin(url);
  if (!origin) return null;
  const site = origin.host.replace(/:/g, '_');
  return SITE.test(site) ? site : null;
}

/** A site as a person reads it: its port with a colon again. */
export const shownSite = (site: string): string => site.replace(/_(\d+)$/, ':$1');

/** A backup's address as the list shows it: the site and path, with no scheme, password or `.git`. */
export const shownBackup = (url: string): string => url.replace(/^[a-z+]+:\/\/(?:[^@/]*@)?/i, '').replace(/\.git$/, '');

/** An address as two of one repository compare (0788): shown (no scheme, sign-in or `.git`), ssh's `user@host:path` as `host/path`, any case. */
export const sameAddress = (url: string): string => shownBackup(url.trim().replace(/^[\w.-]+@([\w.-]+):(?!\/)/, '$1/')).replace(/\/+$/, '').toLowerCase();
