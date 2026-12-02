// Navigation's column (App.vue's): put away and shown again (0168), and how wide it is drawn (0186), each kept for you
// in this browser.
import { computed, onBeforeUnmount, ref } from 'vue';
import { browserStorage } from '@kuraa/feature-kit/client';

export interface NavColumnContext {
  /** Whether a layout draws navigation: with none, the column is not there to be styled. */
  drawn: () => boolean;
  /** The layout's column's width while navigation is put away (0180), where it has a narrow form. */
  narrow: () => number | null;
  /** Where the focus goes when the column is put away with it inside: the open document's page. */
  focusPage: () => void;
}

// Navigation's width (0186): its column's edge dragged (NavDivider), between NAV_MIN and NAV_MAX (and never more
// than leaves the page NAV_PAGE_MIN), kept for you in this browser; none chosen, the column's first width (--nav).
const NAV_WIDTH_KEY = 'kuraa:navigation-width';
export const NAV_MIN = 180;
const NAV_MAX = 640;
const NAV_PAGE_MIN = 360;
const NAV_HIDDEN_KEY = 'kuraa:navigation-hidden';

export function useNavColumn(ctx: NavColumnContext) {
  // Navigation hidden (0168): the layout put away (still mounted, so its place and search are as they were), for a
  // quieter page; ⌘\ (Ctrl+\) shows it again, as does the layout drawn narrow meanwhile where it has a narrow form
  // (0180), else the quiet button at its lower left (0190). Kept for you in this browser.
  const navHidden = ref(browserStorage().local.get(NAV_HIDDEN_KEY) === '1');
  function setNavHidden(hidden: boolean) {
    if (hidden === navHidden.value) return;
    // Put away with the focus in it: the focus to the page, where the writing is.
    const inside = hidden && !!document.activeElement?.closest('.layout-area');
    navHidden.value = hidden;
    if (hidden) browserStorage().local.set(NAV_HIDDEN_KEY, '1');
    else browserStorage().local.remove(NAV_HIDDEN_KEY);
    if (inside) {
      (document.activeElement as HTMLElement | null)?.blur();
      ctx.focusPage();
    }
  }
  const readNavWidth = () => {
    const n = Number(browserStorage().local.get(NAV_WIDTH_KEY) ?? NaN);
    return Number.isFinite(n) && n >= NAV_MIN && n <= NAV_MAX ? n : null;
  };
  const navWidth = ref<number | null>(readNavWidth());
  const windowWidth = ref(window.innerWidth);
  const onWindowResize = () => (windowWidth.value = window.innerWidth);
  window.addEventListener('resize', onWindowResize);
  onBeforeUnmount(() => window.removeEventListener('resize', onWindowResize));
  const navMax = computed(() => Math.max(NAV_MIN, Math.min(NAV_MAX, windowWidth.value - NAV_PAGE_MIN)));
  /** The column as drawn: the width chosen, else the first (280px; 236px in a narrow window, as the stylesheet has it). */
  const navDrawn = computed(() => Math.min(navWidth.value ?? (windowWidth.value <= 900 ? 236 : 280), navMax.value));
  /** The column's style: put away, its narrow form's width (0180), where it has one; else the width chosen, if any. */
  const navStyle = computed(() => {
    if (!ctx.drawn()) return undefined;
    if (navHidden.value) {
      const narrow = ctx.narrow();
      return narrow !== null ? { '--nav': `${narrow}px` } : undefined;
    }
    return navWidth.value !== null ? { '--nav': `${navDrawn.value}px` } : undefined;
  });
  function navWidthDone() {
    if (navWidth.value === null) browserStorage().local.remove(NAV_WIDTH_KEY);
    else browserStorage().local.set(NAV_WIDTH_KEY, String(navWidth.value));
  }
  function navWidthReset() {
    navWidth.value = null;
    navWidthDone();
  }
  return { navHidden, setNavHidden, navWidth, navMax, navDrawn, navStyle, navWidthDone, navWidthReset };
}
