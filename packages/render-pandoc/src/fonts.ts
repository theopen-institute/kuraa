// What a font a style brings (0470) says of itself, for an HTML page's and an EPUB's `@font-face`: its family, weight
// and style, read from the font by fontkit (pdf-lib's, as the theme editor reads a theme's: 0407), WOFF2 too. Typst
// reads its fonts itself, and needs none of this.
import type { FontFace } from './style.js';

type Fontkit = { create: (bytes: Uint8Array) => unknown };
let loading: Promise<Fontkit> | null = null;
// Its module's default is fontkit, where its types say it exports `create` itself.
const fontkit = () => (loading ??= import('@pdf-lib/fontkit').then((m) => ((m as unknown as { default?: Fontkit }).default ?? (m as unknown as Fontkit))));

/** What fontkit gives that its types leave out. */
interface Read {
  familyName: string | null;
  subfamilyName: string | null;
  italicAngle: number;
  characterSet?: number[];
  getName?: (key: string) => string | null;
  'OS/2'?: { usWeightClass?: number; fsSelection?: { italic?: boolean; oblique?: boolean } };
  head?: { macStyle?: { italic?: boolean } };
}

/** A font file's kind, by its first bytes: one a page or Typst reads, or null. */
export function fontKind(b: Uint8Array): 'ttf' | 'otf' | 'woff' | 'woff2' | null {
  const tag = String.fromCharCode(...b.subarray(0, 4));
  if (tag === 'wOF2') return 'woff2';
  if (tag === 'wOFF') return 'woff';
  if (tag === 'OTTO') return 'otf';
  if ((b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0) || tag === 'true') return 'ttf';
  return null;
}

/** Its family, weight and style; null where it cannot be read (a collection, which has no one name, among them). */
export async function fontFace(bytes: Uint8Array): Promise<FontFace | null> {
  try {
    const font = (await fontkit()).create(bytes) as Read;
    if (!font || typeof font.characterSet === 'undefined') return null;
    const family = (font.getName?.('preferredFamily') ?? font.familyName ?? '').trim();
    if (!family) return null;
    const os2 = font['OS/2'];
    const italic = !!(os2?.fsSelection?.italic || os2?.fsSelection?.oblique || font.head?.macStyle?.italic || (font.italicAngle && font.italicAngle !== 0) || /italic|oblique/i.test(font.subfamilyName ?? ''));
    const weight = Math.min(900, Math.max(100, Math.round((os2?.usWeightClass ?? 400) / 100) * 100));
    return { family, weight, style: italic ? 'italic' : 'normal' };
  } catch {
    return null;
  }
}
