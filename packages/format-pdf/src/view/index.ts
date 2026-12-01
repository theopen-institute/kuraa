// What a PDF does in the client (0197): its pages drawn by pdf.js, with the
// viewer components share (@kuraa/feature-ui/PdfView.vue), once its bytes have
// come from the host. Browser only; the host never loads this.
import { createApp, h } from 'vue';
import type { FormatView } from '@kuraa/editor-kit';
import PdfFile from './PdfFile.vue';

export const pdfView: FormatView = {
  mount(element, ctx) {
    const app = createApp({ render: () => h(PdfFile, { ctx }) });
    app.mount(element);
    return () => app.unmount();
  },
};
