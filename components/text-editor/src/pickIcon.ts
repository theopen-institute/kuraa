// The icon picker shown in a dialog of the window's (0423 step 4), for a document's icon (0413) and a folder's (1131).
import { createApp } from 'vue';
import type { PageContext, WindowTransient } from '@kuraa-writer/page-kit';
import IconPicker from './IconPicker.vue';
import { S } from './strings.js';

/** Asks for an icon: `chosen` told what was chosen, as a header writes it, or null for none; nothing where it is closed. `has`: there is one to remove. */
export const pickIcon = (dialog: PageContext['window']['dialog'], has: boolean, chosen: (icon: string | null) => void): WindowTransient =>
  dialog((element, transient) => {
    const app = createApp(IconPicker, {
      has,
      onChosen: (icon: string | null) => {
        transient.close();
        chosen(icon);
      },
      onClose: () => transient.close(),
    });
    app.mount(element);
    return () => app.unmount();
  }, { label: S.overTitle.pickerTitle, testid: 'icon-picker', className: 'modal editor-icon-picker', away: true });
