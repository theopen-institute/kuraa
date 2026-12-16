// A person's monogram (0514, 0565): the first letter of their name, in letters that read on their colour. Who else is
// here (the window's lower right) and whose window it is (the page's top right).

/** A name's monogram: its first letter. */
export const initialOf = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '?';

/** Dark or light letters, whichever reads on a colour (a person's, as `#rrggbb`; else light). */
export function inkOn(color: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color.trim());
  if (!m) return '#fff';
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#1d1c1a' : '#fff';
}
