// `platform.open` (0369, step 3): opening elsewhere. A file for each point since 0792 R7; the kit's entry gives them all.
import type { PlatformFile } from './files.js';

/** Opening elsewhere (0369, step 3): an address in its own app (the browser, mail), a file in another app. */
export interface OpenService {
  /** An address opened in its own app (the system's browser for the web, its mail app for `mailto:`), never in the page. */
  link(url: string): void;
  /**
   * A file offered to the device's other apps to open (an iPhone's Open In…), resolving once one has it or the person
   * closed the choice; rejects where no app opens it. Absent where the device cannot (a browser: saved instead).
   */
  file?(file: PlatformFile): Promise<void>;
}
