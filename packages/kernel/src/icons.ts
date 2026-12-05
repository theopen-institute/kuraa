// A document's icon (0413): the `icon` field of its header, read as the host lists it and as the page draws it. An
// emoji (`icon: 🦊`), kept whole however many code points it takes (a skin tone, a flag, a family), or the name of
// one of the app's icons (`icon: book-open`, Lucide's): lowercase words and digits joined by `-`.

/** The header field a document's icon is kept in. */
export const ICON_FIELD = 'icon';

/** A document's icon: an emoji (or any character) shown as text, or an icon by name. */
export type DocumentIcon = { text: string } | { name: string };

/** An icon's name: lowercase words and digits joined by `-`. */
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

let graphemes: Intl.Segmenter | null | undefined;

/** The first grapheme of a text (what a reader takes for one character), or the text's first code point where it cannot be told. */
function firstGrapheme(text: string): string {
  if (graphemes === undefined) graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  if (graphemes) {
    for (const { segment } of graphemes.segment(text)) return segment;
    return '';
  }
  return String.fromCodePoint(text.codePointAt(0) ?? 0);
}

/** A header's `icon` as an icon: a name, else its first character; null where it has none (or it is not text). */
export function documentIcon(value: unknown): DocumentIcon | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v) return null;
  if (NAME.test(v)) return { name: v };
  const text = firstGrapheme(v);
  return text.trim() ? { text } : null;
}

/** The value written to the header for an icon. */
export const iconValue = (icon: DocumentIcon): string => ('name' in icon ? icon.name : icon.text);
