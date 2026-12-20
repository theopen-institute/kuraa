// An Office file as the workspace keeps it when it is added (0683). Word, Excel and PowerPoint files name their
// theme's text and page colours by the system's (`<a:sysClr val="windowText" lastClr="000000"/>`): black on white where
// it was written, but white text where it is shown on a system that is dark (Quick Look, Pages, a phone in dark
// mode), on a page that stays white. Kept, those colours are the ones they stood for where the file was written: fixed.
import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate';
import { officeParts } from './zip.js';

/** A theme's parts, in a Word, Excel or PowerPoint file. */
const THEME = /^(?:word|xl|ppt)\/theme\/[^/]+\.xml$/;
/** What each system colour stands for where a file does not say (its `lastClr`). */
const STANDS_FOR: Record<string, string> = { windowText: '000000', window: 'FFFFFF' };

/** A theme's system colours made the colours they stand for; the theme as it was where it has none. */
export function fixedColours(xml: string): string {
  return xml.replace(/<a:sysClr\b([^>]*?)(\/?)>(?:([\s\S]*?)<\/a:sysClr>)?/g, (whole, attrs: string, closed: string, inner: string | undefined) => {
    const val = /\bval="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const last = /\blastClr="([0-9A-Fa-f]{6})"/.exec(attrs)?.[1] ?? STANDS_FOR[val];
    if (!last) return whole;
    return closed || inner === undefined ? `<a:srgbClr val="${last.toUpperCase()}"/>` : `<a:srgbClr val="${last.toUpperCase()}">${inner}</a:srgbClr>`;
  });
}

/** The file with its themes' colours fixed; null where it has none to fix, or is not a file of parts (a zip) at all. */
export function keptOffice(bytes: Uint8Array): Uint8Array | null {
  // A zip begins `PK`; an older binary file (.doc) or a damaged one is kept as it is.
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return null;
  let files: Record<string, Uint8Array>;
  try {
    // Within bounds (0972): a file past them is kept as it came.
    files = officeParts(bytes);
  } catch {
    return null;
  }
  let changed = false;
  for (const [name, part] of Object.entries(files)) {
    if (!THEME.test(name)) continue;
    const before = strFromU8(part);
    const after = fixedColours(before);
    if (after === before) continue;
    files[name] = strToU8(after);
    changed = true;
  }
  if (!changed) return null;
  // `[Content_Types].xml` first, as Office writes it (some readers look for it there).
  const ordered: Zippable = {};
  const first = '[Content_Types].xml';
  if (files[first]) ordered[first] = files[first];
  for (const [name, part] of Object.entries(files)) if (name !== first) ordered[name] = part;
  return zipSync(ordered, { level: 6 });
}
