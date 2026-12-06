// Navigation as the page draws it (0087, App.vue's): the surface in the navigation region (0417 §2) mounted in its
// column, in the shell's frame, anew only for another one; its form on a phone's width (a drawer, the whole window, or
// hidden); one that could not draw itself none (0189); and what the views add to ＋.
import { computed } from 'vue';
import type { SurfaceFrame, SurfaceNarrow } from '@kuraa-writer/feature-kit/client';
import type { FeatureHost } from './featureHost.js';
import { navigationRegion, viewNavigation, viewNewItems, type NavigationApp, type NavigationEvents } from './navigation.js';
import { frameRole, isNarrow, narrowForm } from './surfaces.js';

export interface NavigationLayoutContext {
  /** Navigation and views in use (the features' runtime). */
  fh: Pick<FeatureHost, 'navigation' | 'views' | 'layoutFailed' | 'layoutCouldNotDraw' | 'menuItems'>;
  /** Navigation as components are given it, with its events. */
  navApp: NavigationApp;
  navEvents: NavigationEvents;
}

export function useNavigationLayout(ctx: NavigationLayoutContext) {
  const { fh, navApp, navEvents } = ctx;
  const nav = fh.navigation;
  const views = fh.views;

  /** What the views add to ＋. */
  const viewItems = () => viewNewItems(views.value.filter(({ view }) => view.newItems).map(({ active, view }) => () => fh.menuItems(active.feature.id, view.newItems!(viewNavigation(navApp, navEvents)))));
  /** Navigation's form at a phone's width (0294, 0417 §2): its surface's, else a drawer. */
  const navForm = computed((): SurfaceNarrow => (nav.value ? narrowForm(nav.value.surface) ?? 'drawer' : 'drawer'));
  const navLayoutKey = computed(() => nav.value?.key ?? '');
  /** What is drawn: anew only for another surface, never because how features stand changed. */
  let drawn: { key: string; mount: (el: HTMLElement) => () => void } | null = null;
  const layoutMount = computed(() => {
    const key = navLayoutKey.value;
    const n = nav.value;
    // One that could not draw itself is none (0189): the core's own menu, not an empty column.
    if (!key || !n || fh.layoutFailed.value === key) return null;
    if (drawn?.key !== key) {
      const { surface } = n;
      drawn = {
        key,
        mount: (el: HTMLElement) => {
          try {
            // The shell's frame (0417 §2): its role and label, the core's navigation, put away by `close`.
            el.setAttribute('role', frameRole(surface));
            el.setAttribute('aria-label', surface.label);
            const frame: SurfaceFrame = {
              id: surface.id,
              arg: () => undefined,
              onShown: (fn) => navEvents.shown.add(() => fn(undefined)),
              close: () => navApp.hideNavigation(),
              narrow: () => isNarrow(surface),
              editor: null,
              document: null,
              hold: () => undefined,
              navigation: navigationRegion(navApp, navEvents),
            };
            const stop = surface.mount(el, frame);
            return () => stop?.('replaced');
          } catch (e) {
            fh.layoutCouldNotDraw(key);
            throw e;
          }
        },
      };
    }
    return drawn.mount;
  });

  return { viewItems, navForm, navLayoutKey, layoutMount };
}
