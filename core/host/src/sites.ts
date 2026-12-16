// Sites, as a personal backup's tokens are kept by them (0285, 0422): read by syncing to say which site asks for a
// sign-in (syncGit.ts), without the credentials themselves (credentialed.ts), which bring the host with them (0601: the
// notes host joins and syncs without them).

/** A site as tokens are kept by it: its host, with its port where it names one, in lower case; a file name on every system. */
export const SITE = /^[a-z0-9[][a-z0-9._[\]-]*$/;

/**
 * The site of an https (or http) address (`github.com`, `git.example.org_8443`); null for any other address (SSH, a
 * folder): those take no token.
 */
export function siteOf(url: string): string | null {
  const m = /^https?:\/\/(?:[^@/]*@)?([^/?#]+)/i.exec(url.trim());
  if (!m) return null;
  const site = m[1]!.toLowerCase().replace(/:/g, '_');
  return SITE.test(site) ? site : null;
}

/** A site as a person reads it: its port with a colon again. */
export const shownSite = (site: string): string => site.replace(/_(\d+)$/, ':$1');
