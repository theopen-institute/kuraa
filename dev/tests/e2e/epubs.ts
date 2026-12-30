// EPUBs made for the browser tests (0460, 0693): a zip stored as an EPUB is, and a small book of chapters; and the frame
// a chapter is drawn in, found by its words (foliate-js's frames are in closed shadow roots).
import type { Frame, Page } from '@playwright/test';
import { crc32 } from 'node:zlib';

/** A zip of the files given, stored (not compressed), in their order: what an EPUB is, its `mimetype` first. */
export function zip(files: [name: string, text: string][]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text, 'utf8');
    const fileName = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, fileName, data);
    centrals.push(central, fileName);
    offset += local.length + fileName.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** A chapter's XHTML. */
export const xhtml = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en"><head><title>${title}</title></head><body>${body}</body></html>`;

/** A book of the chapters given (each its title and its body's markup), in that order, with its contents. */
export function simpleBook(title: string, chapters: [title: string, body: string][]): Buffer {
  const items = chapters.map((_, i) => `<item id="c${i + 1}" href="c${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('');
  const spine = chapters.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('');
  const toc = chapters.map(([t], i) => `<li><a href="c${i + 1}.xhtml">${t}</a></li>`).join('');
  return zip([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`],
    ['OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:5b0c4a0e-0693-4f00-9e00-000000000693</dc:identifier><dc:title>${title}</dc:title><dc:language>en</dc:language>
<meta property="dcterms:modified">2026-12-12T00:00:00Z</meta></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${items}</manifest>
<spine>${spine}</spine></package>`],
    ['OEBPS/nav.xhtml', xhtml('Contents', `<nav epub:type="toc"><ol>${toc}</ol></nav>`)],
    ...chapters.map(([t, body], i): [string, string] => [`OEBPS/c${i + 1}.xhtml`, xhtml(t, body)]),
  ]);
}

/**
 * A book written as books are found: a chapter of XHTML 1.1 with HTML's entities, anchors closed in themselves, a table,
 * a verse kept line by line and what is hidden; one that is not well formed, read as HTML; a picture that is a chapter;
 * one whose file is missing; a type written in capitals; and notes apart from its reading order. Its package names its
 * parts with a prefix, one of them in a folder of its own with a space in its name. `word` is in the last but one.
 */
export function foundBook(word: string): Buffer {
  const chapters: [id: string, href: string, type: string, name: string | null, text: string][] = [
    ['one', 'Text/one.xhtml', 'application/xhtml+xml', 'OEBPS/Text/one.xhtml', `<?xml version="1.0" encoding="utf-8"?>\r\n<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">\r
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title><style type="text/css">p { margin: 0 }</style></head><body>
<h1><a id="c1"/>I.&nbsp;The   Shore</h1><!-- not said --><p>Caf&eacute;s &amp; boats&mdash;the <i>caf\u00e9</i><br/>by the sea, \u{1f30a}\r\nwide.</p>
<pre>first line\r\n  second line</pre><p hidden="hidden">Hidden.</p><p style="display:none">Nor this.</p>
<table><tr><td>A</td><td>B</td></tr></table><p><![CDATA[1 < 2]]> and on</p></body></html>`],
    ['two', 'Text/two.xhtml', 'Application/XHTML+XML; charset=utf-8', 'OEBPS/Text/two.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Two</title></head><body><p>Not well&nbsp;formed<br>a line on & more<p>Another<ul><li>One<li>Two</ul></body></html>'],
    ['map', 'map.svg', 'image/svg+xml', 'OEBPS/map.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><title>A map</title><text x="0" y="20">North</text></svg>'],
    ['gone', 'gone.xhtml', 'application/xhtml+xml', null, ''],
    ['five', 'Text%20apart/five.xhtml', 'application/xhtml+xml', 'OEBPS/Text apart/five.xhtml', xhtml('Five', `<h1>V</h1><p>Long after, the ${word} came back to the caf\u00e9.</p>`)],
    ['notes', 'notes.xhtml', 'application/xhtml+xml', 'OEBPS/notes.xhtml', xhtml('Notes', '<p>A note apart.</p>')],
  ];
  return zip([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?>
<opf:package xmlns:opf="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id"><opf:metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:5b0c4a0e-0460-4f00-9e00-000000000461</dc:identifier><dc:title>Found</dc:title><dc:language>en</dc:language><opf:meta name="cover" content="none"/></opf:metadata>
<opf:manifest>${chapters.map(([id, href, type]) => `<opf:item id="${id}" href="${href}" media-type="${type}"/>`).join('')}</opf:manifest>
<opf:spine>${chapters.map(([id]) => `<opf:itemref idref="${id}"${id === 'notes' ? ' linear="no"' : ''}/>`).join('')}<opf:itemref idref="nowhere"/></opf:spine></opf:package>`],
    ...chapters.flatMap(([, , , name, text]): [string, string][] => (name ? [[name, text]] : [])),
  ]);
}

/** The frame a chapter is drawn in whose text has `words`. */
export async function chapterWith(page: Page, words: string): Promise<Frame | undefined> {
  for (const f of page.frames()) {
    if (f === page.mainFrame()) continue;
    const text = await f.evaluate(() => document.body?.textContent ?? '').catch(() => '');
    if (text.includes(words)) return f;
  }
  return undefined;
}

/** Select `words` in a chapter drawn, as a person would by dragging over them, and let go. */
export async function selectIn(frame: Frame, words: string): Promise<void> {
  await frame.evaluate((w) => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.textContent!.indexOf(w);
      if (at < 0) continue;
      const r = document.createRange();
      r.setStart(n, at);
      r.setEnd(n, at + w.length);
      const sel = document.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(r);
      n.parentElement!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      return;
    }
    throw new Error(`no "${w}" in the chapter`);
  }, words);
}
