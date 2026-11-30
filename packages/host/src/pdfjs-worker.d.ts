// pdf.js's worker module ships no types of its own; the host only hands it to pdf.js (pdf-text.ts).
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown;
}
