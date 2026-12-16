// `platform.searchIndex` (0391, step 3; 1.1 a person's, 0479): the system's search. A file for each point since 0792 R7; the kit's entry gives them all.

/** A document as the system's search is given it (0391, step 3). */
export interface SearchItem {
  /** The workspace it is in, by its id on the device's list: what a click opens it in. */
  workspace: string;
  /** Its path in the workspace: with the workspace, what it is known by. */
  path: string;
  /** What the search shows it as. */
  title: string;
  /** A line shown under its title. */
  description?: string;
  /** Its words, which it is found by and are not shown. */
  text?: string;
  /**
   * Whose it is, on a device several people are signed in on at once (0479): a word of letters and digits naming them
   * on this device. Kept with their own (its domain `<person>.<workspace>`), its link saying it (`&person=`).
   * @since platform.searchIndex 1.1
   */
  person?: string;
}

/**
 * The system's search (0391, step 3: Spotlight, through CoreSpotlight on a Mac and an iPhone): the device's
 * documents given to its own index, each found there by its title and words, a click opening it in Kuraa (the app
 * opens `kuraa://open?workspace=…&path=…`, as a link from another app). The host's side only: the host keeps it in
 * step with the workspaces.
 */
export interface SearchIndexService {
  /** Each given, in place of what the index had of the same document. */
  put(items: SearchItem[]): Promise<void>;
  /** These of a workspace's documents, by path, taken out: `person`'s, where they were given as theirs. */
  remove(workspace: string, paths: string[], person?: string): Promise<void>;
  /** All of a workspace's taken out: `person`'s, where they were given as theirs. */
  forget(workspace: string, person?: string): Promise<void>;
  /** All of Kuraa's taken out; `person`, all of theirs alone (0479, since platform.searchIndex 1.1). */
  clear(person?: string): Promise<void>;
}
