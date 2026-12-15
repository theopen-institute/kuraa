// `platform.share` (0369, step 3): the system's sharing. A file for each point since 0792 R7; the kit's entry gives them all.
import type { PlatformFile } from './files.js';

/** What is shared: a title, words, an address, files; any of them. */
export interface Shared {
  title?: string;
  text?: string;
  url?: string;
  files?: PlatformFile[];
}

/**
 * The system's sharing (0369, step 3): an iPhone's share sheet, a browser's (`navigator.share`) where it has one. Where
 * there is none, a feature does what it would without (copies the link), in its own words: never a share that says it
 * shared.
 */
export interface ShareService {
  /** Whether it can share this (some share an address and words, not files). */
  can(what: Shared): boolean;
  /** Shared: true; the person cancelled: false. Rejects where it could not be. */
  share(what: Shared): Promise<boolean>;
}
