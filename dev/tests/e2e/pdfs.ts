// PDFs for the tests (the browser's, and the host's and formats' too), made here rather than kept as files.

/** A PDF of one page saying `text`, as small as one can be, its cross-references right. */
export function tinyPdf(text: string): Uint8Array {
  const stream = `BT /F1 24 Tf 40 100 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objects.forEach((o, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

/** Text as a PDF string literal: its backslashes and brackets escaped (ASCII alone, as Helvetica's encoding has it). */
const literal = (s: string) => `(${s.replace(/[\\()]/g, (c) => `\\${c}`)})`;

/**
 * A PDF of pages, each of lines of text in Helvetica, one under another, from the top: each line a text item of its
 * own, so that pdf.js reads each as one item, ended by a line end.
 */
/** A line of a page made a link: to an address outside the PDF (`uri`), or to another of its pages (`toPage`, from 1). */
export interface PdfLink { page: number; line: number; uri?: string; toPage?: number }

/** `outline`: its own bookmarks, in order, all at one level. */
export function pagesPdf(pages: string[][], o: { size?: number; width?: number; height?: number; links?: PdfLink[]; outline?: { title: string; toPage: number }[] } = {}): Uint8Array {
  const size = o.size ?? 12;
  const width = o.width ?? 400;
  const height = o.height ?? Math.max(200, 60 + Math.max(1, ...pages.map((p) => p.length)) * size * 1.5);
  // Objects: 1 catalog, 2 pages, 3 font, then each page and its content.
  const objects: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids: string[] = [];
  // Each page is two objects (the page, its content) from 4; links' annotations after every page's.
  const pageRef = (n: number) => `${4 + 2 * (n - 1)} 0 R`;
  const annots: string[] = [];
  pages.forEach((lines, i) => {
    const page = objects.length + 1;
    kids.push(`${page} 0 R`);
    const refs = (o.links ?? []).filter((l) => l.page === i + 1).map((l) => {
      const y = height - 40 - size - l.line * size * 1.5;
      const action = l.uri ? `/A << /S /URI /URI ${literal(l.uri)} >>` : `/Dest [${pageRef(l.toPage ?? 1)} /Fit]`;
      annots.push(`<< /Type /Annot /Subtype /Link /Rect [40 ${y - 3} ${width - 40} ${y + size}] /Border [0 0 0] ${action} >>`);
      return `${3 + 2 * pages.length + annots.length} 0 R`;
    });
    // The first line 40 points in, `size` below the top less a margin; each next line 1.5 sizes lower (T*).
    const stream = lines.length
      ? `BT /F1 ${size} Tf ${size * 1.5} TL 40 ${height - 40 - size} Td ${lines.map((l, i) => `${i ? 'T* ' : ''}${literal(l)} Tj`).join(' ')} ET`
      : '';
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents ${page + 1} 0 R /Resources << /Font << /F1 3 0 R >> >>${refs.length ? ` /Annots [${refs.join(' ')}]` : ''} >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  objects.push(...annots);
  if (o.outline?.length) {
    const root = objects.length + 1;
    const item = (i: number) => `${root + 1 + i} 0 R`;
    const last = o.outline.length - 1;
    objects[0] = `<< /Type /Catalog /Pages 2 0 R /Outlines ${root} 0 R >>`;
    objects.push(`<< /Type /Outlines /First ${item(0)} /Last ${item(last)} /Count ${last + 1} >>`);
    o.outline.forEach((b, i) => objects.push(`<< /Title ${literal(b.title)} /Parent ${root} 0 R${i ? ` /Prev ${item(i - 1)}` : ''}${i < last ? ` /Next ${item(i + 1)}` : ''} /Dest [${pageRef(b.toPage)} /Fit] >>`));
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objects.forEach((obj, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
