// A saved page as its frame is given it (1155). What holds that nothing in it runs is the frame's sandbox (./index.ts),
// which lets no script run and gives the page an origin of its own; the policy put in it here keeps it from the web, so
// that opening a saved page tells no one that it was opened. Pictures, styles and fonts kept in the page itself (as
// Zotero and browsers' savers keep them) are shown.

export const PAGE_CSP = "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline' data:; font-src data:; media-src data: blob:";

/** Whether a file is an archive: an older snapshot of Zotero's, its pictures and styles in files beside the page. */
export const isArchive = (bytes: Uint8Array): boolean => bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;

/** A page's text: in the encoding it says it is in (its mark, or its `<meta>` near its start), else UTF-8. */
export function pageText(bytes: Uint8Array): string {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null;
  const start = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  const said = utf16 ?? /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(start)?.[1];
  try {
    return new TextDecoder(said ?? 'utf-8').decode(bytes);
  } catch {
    // An encoding no browser knows by that name.
    return new TextDecoder().decode(bytes);
  }
}

/**
 * The page to draw: its policy first in its head, what would send it elsewhere taken out (`<base>`, a refresh), and its
 * links to the web opened in the browser. A link within it goes on working; any other leads nowhere.
 */
export function pageToShow(html: string, parser: { parseFromString(text: string, type: 'text/html'): Document } = new DOMParser()): string {
  const doc = parser.parseFromString(html, 'text/html');
  for (const el of doc.querySelectorAll('script, base, meta[http-equiv], meta[charset]')) el.remove();
  for (const a of doc.querySelectorAll('a[href], area[href]')) {
    const href = (a.getAttribute('href') ?? '').trim();
    if (href.startsWith('#')) a.removeAttribute('target');
    else if (/^(https?|mailto):/i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    } else a.removeAttribute('href');
  }
  // As the page says it is read (a page with no doctype keeps its old layout), in UTF-8, as it is now written.
  const head = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PAGE_CSP}">`;
  doc.head.insertAdjacentHTML('afterbegin', head);
  return `${/^\s*(?:<!--[\s\S]*?-->\s*)*<!doctype/i.test(html) ? '<!doctype html>' : ''}${doc.documentElement.outerHTML}`;
}
