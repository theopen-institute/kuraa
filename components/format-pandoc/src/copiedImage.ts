// What Kuraa says of an image it copies (0543), on the clipboard's HTML: which file of the workspace it is and how it
// was placed, so that pasted into a document it is that file again, as it was. Read where HTML is (schema.ts, with text
// around it; editor/imageCopy.ts).

/** What Kuraa reads back of an image it copied: on the HTML's `<img>`, as `data-kuraa-image`. */
export interface CopiedImage {
  /** Its file in the workspace, where it is one. */
  file: string | null;
  /** The file's bytes, by `fingerprint`: the same file, in the workspace it is pasted in. */
  print: string | null;
  src: string;
  alt: string;
  title: string | null;
  attrs: string;
  altSource: string;
}

export const COPIED_ATTR = 'data-kuraa-image';

/** What an `<img>`'s attribute says of the image copied; null where it says none. */
export function saidOf(value: string | null): CopiedImage | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value) as Partial<CopiedImage> | null;
    if (typeof v?.src !== 'string') return null;
    const s = (x: unknown) => (typeof x === 'string' ? x : '');
    return {
      file: typeof v.file === 'string' ? v.file : null,
      print: typeof v.print === 'string' ? v.print : null,
      src: v.src,
      alt: s(v.alt),
      title: typeof v.title === 'string' ? v.title : null,
      attrs: s(v.attrs),
      altSource: s(v.altSource),
    };
  } catch {
    return null;
  }
}
