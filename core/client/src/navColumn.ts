// Navigation's column (App.vue's): put away and shown again (0168), and how wide it is drawn (0186), each kept for you
// in this browser.
import { computed, onBeforeUnmount, ref } from 'vue';
import { browserStorage } from '@kuraa-writer/page-kit';
import { useShellState } from './shellState.js';
import { ONE_PANE_WIDTH, PHONE_QUERY, useNarrow } from './widths.js';

export interface NavColumnContext {
  /** Whether a surface draws navigation: with none, the column is not there to be styled. */
  /** A window of its own (1016): navigation put away at first, whether it is not kept. */
  own?: boolean;
  drawn: () => boolean;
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
  // Navigation hidden (0168): put away (still mounted, so its place and search are as they were), for a quieter page;
  // ⌘\ (Ctrl+\) shows it again, as does the quiet button at its lower left (0190). Kept for you in this browser.
  // In a window of its own (1016), put away at first, and the choice that window's alone.
  const storedHidden = ref(!!ctx.own || browserStorage().local.get(NAV_HIDDEN_KEY) === '1');
  // A window as narrow as a phone (0294): navigation a drawer over the page, closed until asked for and closed again
  // once something is opened from it; whether it is open is not kept, and leaves the choice above as it was.
  const drawerOpen = ref(false);
  const compact = useNarrow(PHONE_QUERY, () => (drawerOpen.value = false));
  const navHidden = computed(() => (compact.value ? !drawerOpen.value : storedHidden.value));
  function setNavHidden(hidden: boolean) {
    if (hidden === navHidden.value) return;
    // Put away with the focus in it: the focus to the page, where the writing is (on a phone, not: the page focused
    // would bring up the keyboard).
    const inside = hidden && !!document.activeElement?.closest('.layout-area');
    if (compact.value) drawerOpen.value = !hidden;
    else {
      storedHidden.value = hidden;
      if (ctx.own) { /* this window's, not kept */ }
      else if (hidden) browserStorage().local.set(NAV_HIDDEN_KEY, '1');
      else browserStorage().local.remove(NAV_HIDDEN_KEY);
    }
    if (inside) {
      (document.activeElement as HTMLElement | null)?.blur();
      if (!compact.value) ctx.focusPage();
    }
    // The drawer opened over a field being typed in (a document, a set's New document…): the field let go of, so a
    // phone's keyboard goes down and leaves the drawer whole (a press on a button does not take the focus there).
    const typing = !hidden && compact.value ? (document.activeElement as HTMLElement | null) : null;
    if (typing && !typing.closest('.layout-area') && typing.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) typing.blur();
  }
  // The drawer open: Escape closes it, where nothing took the key first: its search's field clears itself, and a menu
  // or dialog open over it (still drawn as the key comes here: they go as the page is next drawn) closes alone.
  useShellState().keys.register('drawer', {
    inDialog: () => true,
    hear: (e) => {
      if (e.key === 'Escape' && compact.value && drawerOpen.value && !document.querySelector('[role="menu"], dialog[open]')) setNavHidden(true);
      // Not kept to itself: a peek beneath it closes with it, as it did.
      return false;
    },
  });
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
  const navDrawn = computed(() => Math.min(navWidth.value ?? (windowWidth.value <= ONE_PANE_WIDTH ? 236 : 280), navMax.value));
  /** The column's style: the width chosen, if any, while it is shown. */
  const navStyle = computed(() => {
    if (!ctx.drawn() || compact.value || navHidden.value) return undefined;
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
