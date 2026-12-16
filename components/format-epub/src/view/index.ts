// What an EPUB does in the client (0460): the book laid out in pages by foliate-js, once its bytes have come from the
// host. Browser only; the host never loads this.
import { createApp, h } from 'vue';
import type { FormatView } from '@kuraa-writer/format-kit';
import EpubFile from './EpubFile.vue';

export const epubView: FormatView = {
  mount(element, ctx) {
    const app = createApp({ render: () => h(EpubFile, { ctx }) });
    app.mount(element);
    return () => app.unmount();
  },
};
