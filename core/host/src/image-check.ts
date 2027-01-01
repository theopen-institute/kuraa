// The one check of an image the app adds to a workspace (0108, 0976): known by its bytes, not its name, and kept only
// cleaned of its details (where it was taken, the camera, when, who), by the image format's `clean` (0630); one no
// format here cleans, or whose details could not be found with certainty, is left out. Every way the app adds a file
// goes through it (file-making.ts: new files, an import of each kind, files added or dropped, a component's; a
// folder's files replaced; a document's own files), so that a photo's location never enters a workspace with it. A
// file another program put in the folder is not the app adding it, and is left alone.
//
// Which kinds are asked to be cleaned is the core's; how each is read is its format's (0630). SVG, which is text, is
// one by its name alone: a page or a note that begins with a comment and holds a drawing is not taken for a picture.
import { sniffImage, type CleanedImage, type ImageType } from '@kuraa-writer/kernel/images';
import { shownTypeFor, type ShownType } from '@kuraa-writer/kernel';

/**
 * An image's bytes as kept (0108), cleaned by the shown type of this host that cleans a file of its name (0630: the image
 * format's `clean`, no longer the kernel's): 'none' where no type here cleans it, null where it could not be read.
 */
export function cleanBy(shown: readonly ShownType[], path: string, bytes: Uint8Array): CleanedImage | null | 'none' {
  const type = shownTypeFor(shown.filter((t) => t.clean), path);
  return type?.clean ? type.clean(bytes) : 'none';
}

/** Said of an image whose details could not be found (left out). */
export const DAMAGED = 'an image whose details could not be found (it may be damaged)';
/** Said of an image of a kind no format here cleans (left out: 0108). */
export const NOT_CLEANED = 'an image none of the formats here can remove the details of';

/**
 * The kinds of image a file's bytes can be: those a format here may clean (ImageType's, HEIC, AVIF and TIFF), those none
 * does (the camera files made on TIFF, JPEG XL, JPEG 2000, Photoshop's, Canon's CR3), and BMP, which carries
 * no such details at all.
 */
export type ImageKind = ImageType | 'heic' | 'avif' | 'tiff' | 'jxl' | 'jp2' | 'psd' | 'raw' | 'bmp';

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const AVIF = new Set(['avif', 'avis', 'avio']);
const HEIF = new Set(['mif1', 'msf1', 'mif2', 'heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'heif']);

/** An ISO base media file's brands (its `ftyp`), or null. */
function brands(b: Uint8Array): string[] | null {
  if (b.length < 16 || ascii(b, 4, 4) !== 'ftyp') return null;
  const size = ((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0;
  if (size < 16 || size > b.length) return null;
  const out = [ascii(b, 8, 4)];
  for (let at = 16; at + 4 <= size; at += 4) out.push(ascii(b, at, 4));
  return out;
}

/** A camera's raw file made on TIFF, by its name (1147): cleaned, it could not be developed, so none is (left out). */
const RAW_NAME = /\.(dng|cr2|nef|nrw|arw|sr2|srf|pef|3fr|erf|kdc|dcr|mos|iiq|rwl)$/i;

/** The kind of image the bytes are, whatever the file is named; SVG where it is named so too. Null: not an image. */
export function imageKindOf(path: string, b: Uint8Array): ImageKind | null {
  const kind = sniffImage(b);
  if (kind === 'svg') return /\.svg$/i.test(path) ? 'svg' : null;
  if (kind) return kind;
  const ftyp = brands(b);
  if (ftyp) {
    if (ftyp.some((x) => AVIF.has(x))) return 'avif';
    if (ftyp.some((x) => HEIF.has(x))) return 'heic';
    if (ftyp[0] === 'crx ') return 'raw';
    return null;
  }
  if (b.length >= 4 && ((b[0] === 0x49 && b[1] === 0x49 && (b[2] === 0x2a || b[2] === 0x2b) && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && (b[3] === 0x2a || b[3] === 0x2b)))) return RAW_NAME.test(path) || ascii(b, 8, 2) === 'CR' ? 'raw' : 'tiff';
  // Olympus' and Panasonic's raw files: TIFF by another mark (IIRO, IIU).
  if (b.length >= 4 && b[0] === 0x49 && b[1] === 0x49 && ((b[2] === 0x52 && b[3] === 0x4f) || (b[2] === 0x55 && b[3] === 0))) return 'raw';
  // JPEG XL's bare codestream: two bytes alone, so its name too.
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0x0a && /\.jxl$/i.test(path)) return 'jxl';
  if (b.length >= 12 && ascii(b, 4, 8) === 'JXL \r\n\x87\n') return 'jxl';
  if (b.length >= 12 && ascii(b, 4, 8) === 'jP  \r\n\x87\n') return 'jp2';
  if (b.length >= 4 && ascii(b, 0, 4) === '8BPS') return 'psd';
  if (b.length >= 14 && ascii(b, 0, 2) === 'BM') return 'bmp';
  return null;
}

/** The names of images, by which a file whose bytes are no image known is still not taken as it came (it may be damaged). */
const IMAGE_NAME = /\.(png|jpe?g|gif|webp|svg|avif|heic|heif|tiff?|jxl|jp2|psd|dng|cr[23]|nef|arw|orf|rw2|raf)$/i;

/** The name a kind's cleaner is asked by: HEIC is HEIF, as AVIF is, and the format that cleans the one cleans the other. TIFF, which is not shown, is asked of photos' own. */
const CLEANED_AS: Partial<Record<ImageKind, string>> = { png: 'png', jpg: 'jpg', gif: 'gif', webp: 'webp', svg: 'svg', avif: 'avif', heic: 'avif', tiff: 'jpg' };

/**
 * A file the app adds, as the workspace keeps it: as given where it is no image, or one that carries no details (BMP);
 * cleaned, where it is one a format here cleans; else left out, and why.
 */
export function imageAsKept(shown: readonly ShownType[], path: string, bytes: Uint8Array): { bytes: Uint8Array } | { skip: string } {
  const kind = imageKindOf(path, bytes);
  if (!kind) return IMAGE_NAME.test(path) ? { skip: DAMAGED } : { bytes };
  if (kind === 'bmp') return { bytes };
  const as = CLEANED_AS[kind];
  if (!as) return { skip: NOT_CLEANED };
  const clean = cleanBy(shown, `image.${as}`, bytes);
  if (clean === 'none') return { skip: NOT_CLEANED };
  if (!clean) return { skip: DAMAGED };
  return { bytes: clean.bytes };
}
