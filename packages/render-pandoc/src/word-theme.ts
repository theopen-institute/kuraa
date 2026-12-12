// A Word file's theme colours fixed (0683): Word names its theme's text and page colours by the system's
// (`<a:sysClr val="windowText" lastClr="000000"/>`), which shows as white text on a white page where the system is
// dark (Quick Look, Pages, a phone in dark mode). Made the colours they stand for, as the office format does for an
// Office file added to a workspace (format-office's kept.ts).

/** What each system colour stands for where a file does not say (its `lastClr`). */
const STANDS_FOR: Record<string, string> = { windowText: '000000', window: 'FFFFFF' };

/** A theme's system colours made the colours they stand for; the theme as it was where it has none. */
export function fixedThemeColours(xml: string): string {
  return xml.replace(/<a:sysClr\b([^>]*?)(\/?)>(?:([\s\S]*?)<\/a:sysClr>)?/g, (whole, attrs: string, closed: string, inner: string | undefined) => {
    const val = /\bval="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const last = /\blastClr="([0-9A-Fa-f]{6})"/.exec(attrs)?.[1] ?? STANDS_FOR[val];
    if (!last) return whole;
    return closed || inner === undefined ? `<a:srgbClr val="${last.toUpperCase()}"/>` : `<a:srgbClr val="${last.toUpperCase()}">${inner}</a:srgbClr>`;
  });
}
