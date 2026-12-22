// `kuraa.git-sites` (0422, 0466, 0544; named for what it is in 1000 K9, before it `kuraa.backup-kinds`): a git site a
// feature contributes, the words, the credential and the maker of a repository a personal backup there is made with.
import { contributionPoint } from '@kuraa-writer/feature-kit';
import type { CredentialDeclaration } from './credentials.js';

/**
 * A git site (0422, 0418's worked example; 1000 K9): somewhere a personal backup is kept, a place the core copies a
 * workspace's history to and brings it back from, for one person, at a git address. Every one is a git remote the core
 * syncs: the core does the copying (each save pushed, fetched and merged every few minutes and on Sync, never forced)
 * and judges what comes back as that person's own work (0115); the site says what people call it, how to get an address,
 * what it signs in there with, and may make a repository there. Contributed from the feature's definition
 * (`HostFeature.contributes`): data, and the maker. Its backups are the person's settings, by workspace, each of the
 * kind `<feature>.<id>`; it is offered where its feature is on for them (a person's feature, `"scope": "person"`).
 */
export interface GitSite {
  /** Its id among its feature's git sites (`git`): lowercase words joined by dashes. */
  id: string;
  /** What people call it: 'Personal backup'. */
  label: string;
  /** A sentence on what it does. */
  description?: string;
  /** An example address, for the field it is added by. */
  placeholder?: string;
  /** How to get an address, and what anyone who can reach it can do. */
  help?: string;
  /**
   * What it signs in to an address's site with, one for each site (`perSite`): a token for an https address. Kept by
   * the core for the person (`online/<site>`, shared with their other computers where it `travels`) and given to each
   * fetch and push there; over SSH, the person's own key, on a computer of theirs.
   */
  credential?: CredentialDeclaration;
  /**
   * Make a repository for a workspace on a site, with the token kept for that site (0466): where the person ticks it
   * as they make a workspace, the core asks for one and keeps it as that workspace's backup. Absent: an address is
   * always given.
   * @since kuraa.git-sites 1.1
   */
  make?: RepositoryMaker;
}

/**
 * What makes a repository for a backup on a site (0466): a private, empty one, named after the workspace, in the account
 * the site's token reaches.
 * @since kuraa.git-sites 1.1
 */
export interface RepositoryMaker {
  /** The sites it makes them on, as tokens are kept by (`github.com`): offered where a token for one is kept. */
  sites: string[];
  /** The hosts it reaches to make one (`api.github.com`): its `fetch` reaches them alone, over https. */
  hosts: string[];
  /** What is made, as the box offering it says (`'Back up to GitHub'`). */
  label: string;
  /**
   * Make one: its https address, to push to, and the id the site gave it (`id`, @since kuraa.git-sites 1.2): one
   * that stays the same while the repository is renamed or moved, kept with the backup so that `delete` may later find
   * that one and no other. A name taken is not an error: another is chosen (`notes-2`). Throws, in words for people,
   * where it could not be made (the token may not make repositories).
   */
  make(request: RepositoryMakeRequest, ctx: RepositoryMakeContext): Promise<{ url: string; id?: string }>;
  /**
   * Delete a repository it made (0544), found by the id `make` gave: only that one, and only where the site still says
   * it is the token's own, private, and shared with no one (no other person given access, no fork), else it throws,
   * saying why, and deletes nothing (one the site no longer shows the token too: gone already, or out of its
   * reach). Asked only where the person ticks it as they remove the backup; the core removes the backup once it is gone. Throws, in words for people, where it could not
   * be deleted (the token may not delete repositories).
   * @since kuraa.git-sites 1.2
   */
  delete?(request: RepositoryDeleteRequest, ctx: RepositoryMakeContext): Promise<void>;
}

/** @since kuraa.git-sites 1.2 */
export interface RepositoryDeleteRequest {
  /** The id `make` gave the repository. */
  id: string;
  /** The backup's address, as kept: what people were shown. */
  url: string;
  /** The site it was made on, one of `sites`. */
  site: string;
  /** The token kept for that site, and the user name kept with it. */
  token: string;
  user: string;
}

/** @since kuraa.git-sites 1.1 */
export interface RepositoryMakeRequest {
  /** The workspace's name, as people gave it ('My novel'): what the repository is named after. */
  name: string;
  /** The site it is made on, one of `sites`. */
  site: string;
  /** The token kept for that site, and the user name kept with it. */
  token: string;
  user: string;
}

/** @since kuraa.git-sites 1.1 */
export interface RepositoryMakeContext {
  /**
   * The network, to the maker's `hosts` alone.
   * @may network
   */
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
  log(message: string): void;
}
/** `kuraa.git-sites` 1.x, a contribution point and provider contract, passed on by `kuraa.backups` (`now().kinds`): a git site a personal backup is kept on (0422, 1000 K9), contributed from its feature's definition. */
export const GIT_SITES = contributionPoint<GitSite>('kuraa.git-sites', 1);
