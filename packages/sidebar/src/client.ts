// The sidebar's page part (0087; 0417 §3): a surface in the shell's navigation region (0417 §2), which gives navigation
// (it offers the workspaces, through the core's menu of workspaces, with its other views below them, and Settings, by ⚙
// at its foot: 0190). Put away, it is gone, and the core's quiet button at its lower left brings it back (0168,
// 0190); on a phone's width it is a drawer over the page (0294). It draws navigation, so it is started before the host
// has said how features stand (`navigation: true`).
//
// Sealed (0424), a component like any other: it imports only what the page shares with every component (the kits,
// feature-ui, Vue) and its own files, and reaches the app only through its frame (the core's navigation, the views of
// `shell.views` among it) and its context (`ctx.files.dropTarget` for files dragged onto it). Its look is its own
// (`styles`, from styles.css, every class it draws starting "sidebar-": 0426 §3); packages/component-test/test/sealed.test.ts
// builds it as a component from elsewhere is built, and checks it so.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import SidebarLayout from './SidebarLayout.vue';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

export const sidebarClient = definePage('sidebar', (ctx) => ({
  contributes: [contribute(SHELL_SURFACES, {
    id: 'sidebar',
    label: S.surface,
    place: { region: 'navigation' },
    narrow: 'drawer',
    mount(element, surface) {
      if (!surface.navigation) return;
      // Its feature's context, and the core's navigation, from the frame.
      const app = createApp(SidebarLayout, { ctx, nav: surface.navigation });
      app.mount(element);
      return () => app.unmount();
    },
  })],
  styles: STYLES,
}), { navigation: true });

// Its manifest's page module (0333): the feature's page part.
export default sidebarClient;
