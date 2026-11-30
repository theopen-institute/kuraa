// The sidebar's client half (0087): a layout that gives navigation (it offers
// the workspaces, through the core's menu of workspaces, and Settings, by ⚙ at
// the foot of its strip: 0183).
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import SidebarLayout from './SidebarLayout.vue';

export const sidebarClient = defineClientFeature({
  id: 'sidebar',
  layout: {
    id: 'sidebar',
    label: 'Sidebar',
    navigation: true,
    // Put away (0180): the strip of icons alone (40px and its edge), the connection's light above it.
    narrow: 41,
    mount(element, ctx) {
      const app = createApp(SidebarLayout, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  },
});
