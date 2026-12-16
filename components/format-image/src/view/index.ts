// What an image does in the client (0209): drawn whole in its pane, or at its own
// size and zoomed, once its bytes have come from the host. Browser only; the host
// never loads this.
import { createApp, h } from 'vue';
import type { FormatView } from '@kuraa-writer/format-kit';
import ImageFile from './ImageFile.vue';

export const imageView: FormatView = {
  mount(element, ctx) {
    const app = createApp({ render: () => h(ImageFile, { ctx }) });
    app.mount(element);
    return () => app.unmount();
  },
};
