// pdf.js's worker module ships no types of its own; the format only hands it to pdf.js (text.ts).
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown;
}
