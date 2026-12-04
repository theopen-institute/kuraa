// pdf.js and its viewer (0357). The viewer (pdfjs-dist/web/pdf_viewer.mjs) reads pdf.js from a global, as pdf.js's own
// viewer page sets it: this module sets it before the viewer is loaded, so it is imported first.
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

(globalThis as { pdfjsLib?: typeof pdfjsLib }).pdfjsLib = pdfjsLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjsLib };
