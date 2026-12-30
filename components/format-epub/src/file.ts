// What an EPUB's file says of itself, read alike by its view (./view) and by the host as it reads its text (./text.ts):
// whether it is locked, and what kind of file each of its files is.

/**
 * The obfuscations of a book's fonts (IDPF's and Adobe's), which every reader undoes and which lock nothing. A book
 * whose `META-INF/encryption.xml` names any other algorithm is locked (DRM): its chapters cannot be read here.
 */
const FONT_OBFUSCATIONS = new Set(['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']);

/** Whether a book is locked, by its `META-INF/encryption.xml` (null: it has none). */
export function isLocked(encryptionXml: string | null | undefined): boolean {
  if (!encryptionXml) return false;
  const algorithms = [...encryptionXml.matchAll(/<(?:\w+:)?EncryptionMethod\b[^>]*\bAlgorithm\s*=\s*["']([^"']*)["']/g)].map((m) => m[1]!.trim());
  return algorithms.some((a) => !FONT_OBFUSCATIONS.has(a));
}

/**
 * A media type's essence, as a browser reads one: its case and its parameters left out, so that
 * `APPLICATION/XHTML+XML; charset=utf-8` is `application/xhtml+xml`, which a frame shows as XHTML (0972).
 */
export const essenceOf = (type: string) => (type.split(';')[0] ?? '').trim().toLowerCase();

export const XHTML = 'application/xhtml+xml';
export const HTML = 'text/html';
export const SVG = 'image/svg+xml';
/** The kinds of file a chapter's text is read from: markup, as a browser parses it. A chapter of any other kind has none. */
export const CHAPTERS = new Set([XHTML, HTML, SVG, 'application/xml', 'text/xml']);
