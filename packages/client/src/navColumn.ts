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
/** A phone's width (0294): below it, navigation is a drawer over the page, not a column beside it. */
export const COMPACT_QUERY = '(max-width: 700px)';
/** Too narrow for panes side by side (0178, 0343): one seen at a time, as style.css has it. */
export const ONE_PANE_QUERY = '(max-width: 900px)';

export function useNavColumn(ctx: NavColumnContext) {
  // Navigation hidden (0168): the layout put away (still mounted, so its place and search are as they were), for a
  // quieter page; ⌘\ (Ctrl+\) shows it again, as does the layout drawn narrow meanwhile where it has a narrow form
  // (0180), else the quiet button at its lower left (0190). Kept for you in this browser.
  const storedHidden = ref(browserStorage().local.get(NAV_HIDDEN_KEY) === '1');
  // A window as narrow as a phone (0294): navigation a drawer over the page, closed until asked for and closed again
  // once something is opened from it; whether it is open is not kept, and leaves the choice above as it was.
  const compactQuery = window.matchMedia(COMPACT_QUERY);
  const compact = ref(compactQuery.matches);
  const drawerOpen = ref(false);
  const onCompact = (e: MediaQueryListEvent) => {
    compact.value = e.matches;
    drawerOpen.value = false;
  };
  compactQuery.addEventListener('change', onCompact);
  onBeforeUnmount(() => compactQuery.removeEventListener('change', onCompact));
  const navHidden = computed(() => (compact.value ? !drawerOpen.value : storedHidden.value));
  function setNavHidden(hidden: boolean) {
    if (hidden === navHidden.value) return;
    // Put away with the focus in it: the focus to the page, where the writing is (on a phone, not: the page focused
    // would bring up the keyboard).
    const inside = hidden && !!document.activeElement?.closest('.layout-area');
    if (compact.value) drawerOpen.value = !hidden;
    else {
      storedHidden.value = hidden;
      if (hidden) browserStorage().local.set(NAV_HIDDEN_KEY, '1');
      else browserStorage().local.remove(NAV_HIDDEN_KEY);
    }
    if (inside) {
      (document.activeElement as HTMLElement | null)?.blur();
      if (!compact.value) ctx.focusPage();
    }
  }
  // The drawer open: Escape closes it, where nothing took the key first: its search's field clears itself, and a menu
  // or dialog open over it (still drawn as the key comes here: they go as the page is next drawn) closes alone.
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !compact.value || !drawerOpen.value) return;
    if (document.querySelector('[role="menu"], dialog[open]')) return;
    setNavHidden(true);
  };
  window.addEventListener('keydown', onKey);
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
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
    if (!ctx.drawn() || compact.value) return undefined;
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
  return { navHidden, setNavHidden, compact, navWidth, navMax, navDrawn, navStyle, navWidthDone, navWidthReset };
}
