// `platform.save` (0369, step 3): a file saved where the person says. A file for each point since 0792 R7; the kit's entry gives them all.
import type { PlatformFile } from './files.js';

/**
 * A file saved where the person says (0369, step 3): the desktop app's save dialog, an iPhone's share sheet (Save to
 * Files, AirDrop…), a browser's downloads. Every device has it.
 */
export interface SaveService {
  /** Handed over to be saved; resolves once it is (where to, and whether, is the person's to say: not told). */
  save(file: PlatformFile): Promise<void>;
}
