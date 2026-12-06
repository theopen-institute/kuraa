// What a PDF does in the client (0198): its pages drawn by pdf.js, with the
// viewer it shares with components (./PdfView.vue, 0334), once its bytes have
// come from the host. Browser only; the host never loads this.
import { createApp, h } from 'vue';
import type { FormatView } from '@kuraa-writer/format-kit';
import PdfFile from './PdfFile.vue';

export const pdfView: FormatView = {
  mount(element, ctx) {
    const app = createApp({ render: () => h(PdfFile, { ctx }) });
    app.mount(element);
    return () => app.unmount();
  },
};
