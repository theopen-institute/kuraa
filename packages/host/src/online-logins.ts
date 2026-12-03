// The person's tokens for online copies over https (0285): a token for each site (github.com, a GitLab, any git
// host), kept as one of their credentials beside their key (`online/<site>.json`), as a reference library's key is
// (0177, 0181), never in a workspace, a commit, a log or a page; on all their computers where they choose (0206).
// Given to a fetch or push of an online copy at that site (syncGit.ts): libgit2 uses it as the sign-in; the git
// program, where it is beside libgit2, after the person's own credential helper (repositoryProgram.ts).
import { dirname, join } from 'node:path';
import { PersonCredentials } from './credentials.js';
import { personFile } from './peers/person.js';
import type { Login } from './repository.js';

/** A token kept for a site: `credential` the token; `account.name` the user name it is given with (or the site's). */
export interface KeptLogin {
  credential: string;
  account: { name: string };
  /** Taken from the person's other computers (0206): forgotten here when taken off there. */
  fromStore?: boolean;
}

/** The person's tokens for sites (`online/<site>.json` beside their key). */
export function onlineLogins(dir: string = join(dirname(personFile()), 'online')): PersonCredentials<KeptLogin> {
  return new PersonCredentials<KeptLogin>(dir, (v) => !!v.account && typeof v.account.name === 'string');
}

/**
 * The site of an https (or http) address, as tokens are kept by it: its host, with its port where it names one, in
 * lower case (`github.com`, `git.example.org_8443`, a file name on every system). Null for any other address (SSH, a
 * folder): those take no token.
 */
export function siteOf(url: string): string | null {
  const m = /^https?:\/\/(?:[^@/]*@)?([^/?#]+)/i.exec(url.trim());
  if (!m) return null;
  const site = m[1]!.toLowerCase().replace(/:/g, '_');
  return /^[a-z0-9[][a-z0-9._[\]-]*$/.test(site) ? site : null;
}

/** A site as a person reads it: its port with a colon again. */
export const shownSite = (site: string): string => site.replace(/_(\d+)$/, ':$1');

/**
 * The user name a site takes with a token where none is given: most hosts take any name with a token, and some (GitLab)
 * ask for this one; GitHub takes any.
 */
export const TOKEN_USER = 'oauth2';

/** The sign-in for an address: the token kept for its site, with its user name; null where none is kept. */
export async function loginFor(url: string, logins: PersonCredentials<KeptLogin> = onlineLogins()): Promise<Login | null> {
  const site = siteOf(url);
  const kept = site ? await logins.read(site) : null;
  return kept ? { username: kept.account.name, password: kept.credential } : null;
}
