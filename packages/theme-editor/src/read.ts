// What a font file says of itself (0407): its family, weight, style and characters, read from the font, WOFF2 too, by
// fontkit (pdf-lib's, as the reMarkable component has it), loaded only when fonts are added. Null where it cannot be
// read; the editor then reads its file's name, as it did before.
import { familyOf, weightOf, type FontFacts } from './model.js';

type Fontkit = { create: typeof import('@pdf-lib/fontkit').create };
let loading: Promise<Fontkit> | null = null;
// Its module's default is fontkit, where its types say it exports `create` itself.
const fontkit = () => (loading ??= import('@pdf-lib/fontkit').then((m) => ((m as unknown as { default?: Fontkit }).default ?? m)));

/** What fontkit gives that its types leave out. */
interface Read {
  familyName: string | null;
  subfamilyName: string | null;
  italicAngle: number;
  characterSet: number[];
  getName?: (key: string) => string | null;
  variationAxes?: Record<string, { min: number; max: number }>;
  'OS/2'?: { usWeightClass?: number; fsSelection?: { italic?: boolean; oblique?: boolean } };
  head?: { macStyle?: { italic?: boolean } };
  post?: { isFixedPitch?: boolean | number };
}

export async function readFont(bytes: ArrayBuffer): Promise<FontFacts | null> {
  try {
    const font = (await fontkit()).create(new Uint8Array(bytes)) as unknown as Read;
    // A collection (.ttc) has no names of its own: not a font a theme takes.
    if (!font || typeof font.characterSet === 'undefined') return null;
    const wght = font.variationAxes?.wght;
    const os2 = font['OS/2'];
    const italic = !!(os2?.fsSelection?.italic || os2?.fsSelection?.oblique || font.head?.macStyle?.italic || (font.italicAngle && font.italicAngle !== 0) || /italic|oblique/i.test(font.subfamilyName ?? ''));
    return {
      family: familyOf(font.familyName, font.getName?.('preferredFamily')),
      weight: weightOf(os2?.usWeightClass, wght),
      style: italic ? 'italic' : 'normal',
      variable: !!wght && wght.max > wght.min,
      fixed: !!font.post?.isFixedPitch,
      codePoints: font.characterSet,
    };
  } catch {
    return null;
  }
}
