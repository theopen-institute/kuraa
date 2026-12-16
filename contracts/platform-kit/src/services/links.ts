// `platform.links` (0391, step 2): links to Kuraa that other apps open. A file for each point since 0792 R7; the kit's entry gives them all.

/**
 * Links to Kuraa that other apps open (0391, step 2): `kuraa://open?workspace=…&path=…`, and `new`, `add`, `command`,
 * from Shortcuts, a launcher, a script, a web page. The app registers the scheme with the system and tells its own
 * page of each, whole, as it came; the page does what it says.
 */
export interface LinksService {
  /**
   * Told of each link as it comes, and of those that came before anything listened (one that started the app): each
   * once. Returns how to stop.
   */
  onLink(fn: (url: string) => void): () => void;
}
