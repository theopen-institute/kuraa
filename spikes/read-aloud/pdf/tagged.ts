// Is a PDF tagged? MarkInfo and page 1's structure tree, as pdf.js reads them. tsx tagged.ts a.pdf b.pdf ...
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= pdfjsWorker;
for (const f of process.argv.slice(2)) {
  try {
    const doc = await getDocument({ data: new Uint8Array(readFileSync(f)), verbosity: 0, useWasm: false, isOffscreenCanvasSupported: false }).promise;
    const mi = await doc.getMarkInfo();
    const meta = await doc.getMetadata().catch(() => null);
    const p = await doc.getPage(Math.min(2, doc.numPages));
    const t = (await p.getStructTree()) as any;
    const count = (n: any): number => (n?.children ?? []).reduce((s: number, c: any) => s + 1 + count(c), 0);
    console.log(f.split('/').pop(), doc.numPages, 'pages; MarkInfo', JSON.stringify(mi), '; struct nodes p2', count(t), '; producer', (meta?.info as any)?.Producer, '/', (meta?.info as any)?.Creator);
    await doc.loadingTask.destroy();
  } catch (e) {
    console.log(f, 'error', (e as Error).message);
  }
}
