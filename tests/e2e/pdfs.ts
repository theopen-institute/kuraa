// PDFs for the browser tests, made here rather than kept as files.

/** A PDF of one page saying `text`, as small as one can be, its cross-references right. */
export function tinyPdf(text: string): Uint8Array {
  return pagesPdf([text], [400, 200]);
}

/**
 * A PDF of a page for each of `texts`, each saying its text (Helvetica, 24pt, near its top), its cross-references
 * right. Pages `size` points (a letter page by default, tall enough to scroll between them).
 */
export function pagesPdf(texts: string[], size: [number, number] = [612, 792]): Uint8Array {
  const [w, h] = size;
  const n = texts.length;
  // 1 the catalog, 2 the pages, 3 the font; then each page and its content.
  const kids = texts.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  texts.forEach((text, i) => {
    const stream = `BT /F1 24 Tf 40 ${h - 100} Td (${text}) Tj ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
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
