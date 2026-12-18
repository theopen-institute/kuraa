// What an office document does in the client (decision 0219): LibreOffice's pages, painted in the host and drawn
// here as tiles, typed in and clicked, through the office format's service (ctx.request). Browser only; the host
// never loads this.
import { createApp, defineAsyncComponent, h } from 'vue';
import type { FormatView } from '@kuraa-writer/format-kit';

// Loaded when the first such file is shown, not as the app starts (0910).
const OfficeDocument = defineAsyncComponent(() => import('./OfficeDocument.vue'));

export const officeView: FormatView = {
  mount(element, ctx) {
    const app = createApp({ render: () => h(OfficeDocument, { ctx }) });
    app.mount(element);
    return () => app.unmount();
  },
};
