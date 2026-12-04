// The sidebar's client half (0087): a layout that gives navigation (it offers
// the workspaces, through the core's menu of workspaces, with its other views
// below them, and Settings, by ⚙ at its foot: 0190). Put away, it is gone, and
// the core's quiet button at its lower left brings it back (0168, 0190).
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import SidebarLayout from './SidebarLayout.vue';

export const sidebarClient = defineClientFeature({
  id: 'sidebar',
  layout: {
    id: 'sidebar',
    label: 'Sidebar',
    navigation: true,
    mount(element, ctx) {
      const app = createApp(SidebarLayout, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  },
});

// Its manifest's client module (0333): the feature's client half.
export default sidebarClient;
