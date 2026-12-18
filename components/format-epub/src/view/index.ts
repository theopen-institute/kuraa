// What an EPUB does in the client (0460): the book laid out in pages by foliate-js, once its bytes have come from the
// host. Browser only; the host never loads this.
import { createApp, defineAsyncComponent, h } from 'vue';
import type { FormatView } from '@kuraa-writer/format-kit';

// Loaded when the first such file is shown, not as the app starts (0910).
const EpubFile = defineAsyncComponent(() => import('./EpubFile.vue'));

export const epubView: FormatView = {
  mount(element, ctx) {
    const app = createApp({ render: () => h(EpubFile, { ctx }) });
    app.mount(element);
    return () => app.unmount();
  },
};
