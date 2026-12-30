// Navigation's column (App.vue's): put away and shown again (0168), kept for you in this browser; and how wide it, the
// inspector's and a side peek are drawn (0186, 1112: keptWidth.ts).
import { computed, onBeforeUnmount, ref } from 'vue';
import { browserStorage } from '@kuraa-writer/page-kit';
import { useKeptWidth } from './keptWidth.js';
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

/** What a column dragged wide leaves the page at least. */
const PAGE_MIN = 360;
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
  const windowWidth = ref(window.innerWidth);
  const onWindowResize = () => (windowWidth.value = window.innerWidth);
  window.addEventListener('resize', onWindowResize);
  onBeforeUnmount(() => window.removeEventListener('resize', onWindowResize));
  // Its first width as the stylesheet has it: 280px; 236px in a narrow window.
  const navWidth = useKeptWidth('kuraa:navigation-width', {
    min: 180,
    first: () => (windowWidth.value <= ONE_PANE_WIDTH ? 236 : 280),
    most: () => Math.min(640, windowWidth.value - PAGE_MIN),
  });
  /** Navigation's room in the window now: none while it is put away, or a drawer over the page. */
  const navRoom = computed(() => (!ctx.drawn() || compact.value || navHidden.value ? 0 : navWidth.drawn.value));
  const inspectorWidth = useKeptWidth('kuraa:inspector-width', { min: 220, first: () => 272, most: () => Math.min(560, windowWidth.value - navRoom.value - PAGE_MIN) });
  // A side peek's (0490): half the page, and no less than 560px; as wide as the page at most.
  const peekWidth = useKeptWidth('kuraa:peek-width', { min: 360, first: () => Math.max(560, Math.round((windowWidth.value - navRoom.value) / 2)), most: () => windowWidth.value - navRoom.value });
  /** The columns' style: each one's width chosen, if any (navigation's, while it is shown). */
  const widthStyle = computed(() => ({
    ...(navRoom.value && navWidth.chosen.value !== null ? { '--nav': `${navWidth.drawn.value}px` } : {}),
    ...(inspectorWidth.chosen.value !== null ? { '--inspector': `${inspectorWidth.drawn.value}px` } : {}),
    ...(peekWidth.chosen.value !== null ? { '--peek': `${peekWidth.drawn.value}px` } : {}),
  }));
  return { navHidden, setNavHidden, compact, navWidth, inspectorWidth, peekWidth, widthStyle };
}
