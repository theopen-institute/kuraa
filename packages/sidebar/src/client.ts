// The sidebar's client half (0087): a surface in the shell's navigation region (0417 §2), which gives navigation (it
// offers the workspaces, through the core's menu of workspaces, with its other views below them, and Settings, by ⚙
// at its foot: 0190). Put away, it is gone, and the core's quiet button at its lower left brings it back (0168,
// 0190); on a phone's width it is a drawer over the page (0294).
import { createApp } from 'vue';
import { contribute, defineClientFeature, SHELL_SURFACES } from '@kuraa/feature-kit/client';
import SidebarLayout from './SidebarLayout.vue';
import { S } from './strings.js';

export const sidebarClient = defineClientFeature({
  id: 'sidebar',
  contributes: [contribute(SHELL_SURFACES, {
    id: 'sidebar',
    label: S.surface,
    place: { region: 'navigation' },
    narrow: 'drawer',
    mount(element, surface, ctx) {
      if (!surface.navigation) return;
      // What a layout was given: its feature's context, and the core's navigation, from the frame.
      const app = createApp(SidebarLayout, { ctx: { ...ctx, ...surface.navigation } });
      app.mount(element);
      return () => app.unmount();
    },
  })],
});

// Its manifest's client module (0333): the feature's client half.
export default sidebarClient;
