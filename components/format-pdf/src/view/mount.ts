// The PDF view itself (0198, 0357), loaded the first time a PDF is shown (0664): pdf.js, its viewer and the viewer's
// stylesheet are not read as the app starts, only when they are needed. ./index.ts is what the page half holds.
import { createApp, h } from 'vue';
import type { FormatViewContext } from '@kuraa-writer/format-kit';
import PdfFile from './PdfFile.vue';
import VIEWER from './pdf-viewer.css?inline';

/**
 * pdf.js's viewer stylesheet (kept to .format-pdf-view), put on the page with the first PDF shown and left there. It goes
 * just before the format's own `styles` (formats.ts puts those in `style[data-format="pdf"]`), where it was when it was
 * part of them, so that the format's rules still win where both say.
 */
function viewerStylesheet() {
  if (document.querySelector('style[data-format-viewer="pdf"]')) return;
  const el = document.createElement('style');
  el.dataset.formatViewer = 'pdf';
  el.textContent = VIEWER;
  const own = document.querySelector('style[data-format="pdf"]');
  if (own) own.before(el);
  else document.head.append(el);
}

/** Show the PDF in `element`; the function returned takes it away. */
export function mountPdf(element: HTMLElement, ctx: FormatViewContext): () => void {
  viewerStylesheet();
  const app = createApp({ render: () => h(PdfFile, { ctx }) });
  app.mount(element);
  return () => app.unmount();
}
