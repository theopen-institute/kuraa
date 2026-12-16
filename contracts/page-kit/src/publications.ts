// `kuraa.publications` (0268, 0328): a document's pages published, as the core's service to page parts gives them.
// Apart from index.ts since 0792 R7.
import { coreServicePoint } from './services.js';

/** `kuraa.publications` 1.x, a service point of the core's, always given: a document's pages published (0268, 0328). @since kuraa.publications 1.0 */
export const KURAA_PUBLICATIONS = coreServicePoint<PublicationService>('kuraa.publications', 1);

/**
 * A document's pages published (0268), for anyone with a link, served by the workspace's servers with a web address
 * (0328: the Publish dialog a feature's, @kuraa-writer/publish). Who may publish, and the signed change to the workspace's
 * policy that publishing is, stay the core's: each call is refused, saying why, where this person may not.
 */
export interface PublicationService {
  /** Whether pages can be published from this workspace: it is shared through a server (else the Publish dialog is not offered). */
  offered(): boolean;
  /** A document's pages published, and whether this person may publish it, or why not. */
  list(path: string): Promise<Publications>;
  /**
   * Publish it: a page made from the commit that holds it as it is now (what is being typed committed first); with
   * `update`, a page of it already published shown as it is now instead, at the same link.
   */
  publish(path: string, update?: string): Promise<Publications>;
  /** Take a page away, for good: its link shows nothing from now on. */
  unpublish(path: string, id: string): Promise<Publications>;
}

/** A document's pages published (PublicationService.list), as its Publish dialog shows them. */
export interface Publications {
  path: string;
  /** Whether this person may publish it (and update or unpublish its pages); else why not. */
  may: boolean;
  why: string | null;
  /** It is in a space (0066): read by some people in the workspace, not all, while anyone with the link reads its page. */
  inSpace: boolean;
  /** The web sides of the workspace's servers, where its pages are (`https://<domain>`): none, nothing is served. */
  servers: string[];
  pages: PublishedPage[];
}

/** One page of a document published (0268). */
export interface PublishedPage {
  id: string;
  /** The commit it shows, and when that was made (ms since 1970). */
  version: string;
  at: number | null;
  /** Who last published it (their name here, or 'you'), and whether that was this person. */
  by: string;
  mine: boolean;
  /** Its link on each of the workspace's servers. */
  links: string[];
  /** Versions of the file saved since (counted to 100), and whether its text is other now. */
  changes: number;
  changed: boolean;
}
