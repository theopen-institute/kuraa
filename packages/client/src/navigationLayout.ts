// Navigation as the page draws it (0087, App.vue's): what gives navigation mounted in its column, anew only for another
// one; a surface in the navigation region (0417 §2) in the shell's frame, or a layout (deprecated, read beside surfaces
// until feature 5.0's step 4) with its context; a layout's narrow form while put away (0180), a surface's form on a
// phone's width (a drawer, the whole window, or hidden); one that could not draw itself none (0189); and what the views
// add to ＋.
import { computed } from 'vue';
import type { SurfaceFrame, SurfaceNarrow } from '@kuraa/feature-kit/client';
import type { FeatureHost } from './featureHost.js';
import { layoutContext, navigationRegion, viewNavigation, viewNewItems, type NavigationApp, type NavigationEvents } from './navigation.js';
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
  /** A layout's column's width while navigation is put away (0180), where it has a narrow form; else none, the column gone. */
  const navNarrow = computed(() => (nav.value && !nav.value.surface ? nav.value.active.feature.layout?.narrow ?? null : null));
  /** Navigation's form at a phone's width (0294, 0417 §2): a surface's, or a layout's drawer. */
  const navForm = computed((): SurfaceNarrow => (nav.value?.surface ? narrowForm(nav.value.surface) ?? 'drawer' : 'drawer'));
  const navLayoutKey = computed(() => nav.value?.key ?? '');
  /** What is drawn: anew only for another layout or surface, never because how features stand changed. */
  let drawn: { key: string; mount: (el: HTMLElement) => () => void } | null = null;
  const layoutMount = computed(() => {
    const key = navLayoutKey.value;
    const n = nav.value;
    // One that could not draw itself is none (0189): the core's own menu, not an empty column.
    if (!key || !n || fh.layoutFailed.value === key) return null;
    if (drawn?.key !== key) {
      const { active, surface } = n;
      drawn = {
        key,
        mount: (el: HTMLElement) => {
          try {
            if (!surface) return active.feature.layout!.mount(el, layoutContext(active.ctx, navApp, navEvents));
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
            const stop = surface.mount(el, frame, active.ctx);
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

  return { viewItems, navNarrow, navForm, navLayoutKey, layoutMount };
}
