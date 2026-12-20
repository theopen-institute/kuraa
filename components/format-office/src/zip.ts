// An office file's parts, unzipped (Word, Excel, PowerPoint, OpenDocument: each a zip of parts), within bounds (0969):
// a file of a few megabytes can say its parts unpack to gigabytes (a part of one byte repeated compresses a
// thousandfold), and unzipping it whole, in one call on the host's thread, stopped the host of each person who opened
// it or looked at its fields. The parts it would unpack are counted as they are listed, before any is unpacked, and the
// file refused past the bounds: what the callers do with a file that is not one (its fonts not read, its fields not
// shown, kept as it came).
import { unzipSync } from 'fflate';

/** The most an office file's parts may unpack to, and how many parts it may hold. */
export const OFFICE_ZIP_MOST = { bytes: 256 * 1024 * 1024, parts: 10_000 };

/** An office file whose parts would unpack past the bounds. */
export class OfficeZipTooLarge extends Error {}

/**
 * The parts of an office file (a zip), those `keep` keeps (every one without it). Throws where it is not a zip, or
 * where it holds more than `most.parts` parts or the kept ones would unpack to more than `most.bytes`: by the sizes
 * the zip declares, which the unpacking holds each part to. A part stored as it is (not compressed) is counted too.
 */
export function officeParts(bytes: Uint8Array, keep?: (name: string, size: number) => boolean, most = OFFICE_ZIP_MOST): Record<string, Uint8Array> {
  let total = 0;
  let count = 0;
  return unzipSync(bytes, {
    filter: (f) => {
      if (++count > most.parts) throw new OfficeZipTooLarge(`it holds more than ${most.parts} parts`);
      if (keep && !keep(f.name, f.originalSize)) return false;
      total += f.compression === 0 ? f.size : f.originalSize;
      if (total > most.bytes) throw new OfficeZipTooLarge(`its parts unpack to more than ${most.bytes / 1024 / 1024} MB`);
      return true;
    },
  });
}
