// pdf.js and its viewer (0357). The viewer (pdfjs-dist/legacy/web/pdf_viewer.mjs) reads pdf.js from a global, as pdf.js's
// own viewer page sets it: this module sets it before the viewer is loaded, so it is imported first.
//
// pdf.js's legacy build (0845), with the polyfills it carries for what Safari before 18.4 lacks (Promise.try, URL.parse,
// RegExp.escape, Uint8Array's base64, Math.sumPrecise): its modern build calls them as Safari 26 has them, and a PDF
// opened in an older Safari showed nothing. What the legacy build still leaves to the page (Promise.withResolvers,
// AbortSignal.any) the page fills in (apps/web/src/polyfills.ts). The page lets no worker start (index.html's
// worker-src), so pdf.js runs its worker's code on the page, those polyfills with it.
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

(globalThis as { pdfjsLib?: typeof pdfjsLib }).pdfjsLib = pdfjsLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjsLib };
