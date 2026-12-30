// The window's row, out of App.vue (0514, WindowRow.vue): where it is drawn (along the window's top, short over the
// panes' corner, or beside navigation over the centre column; 0564, 0565), what it shows (the window's buttons' room, the
// only pane's tabs and ⋯, whose window it is, what waits: the mark, 1114 §1), what is at the window's lower right, and the panes along the
// window's top that it leaves to drag the window by. App.vue draws it; this says where and what.
// Browser specs: navigation.spec.ts, panes.spec.ts, touch.spec.ts, collab.spec.ts
import { computed, nextTick, onBeforeUnmount, ref, watch, watchEffect, type Ref, type ShallowRef } from 'vue';
import type { NotificationListed } from '@kuraa-writer/feature-kit';
import type { RoomStatus } from './types.js';
import { waitingOf } from './notificationList.js';
import { useShellState } from './shellState.js';
import type { Shell } from './shell.js';
import type { UpdateWaiting } from './appKeys.js';
import type { PaneGroupApp, PaneView } from './PaneGroup.vue';
import type * as L from './layout.js';
import { S } from './strings.js';

/**
 * What the row is placed by, and what it shows; the window's shared state (0635) gives the panes, the note, your
 * settings and whether they are being edited.
 */
export interface WindowRowOptions {
  shell: () => Shell;
  /** The page alone (0120): no row. */
  pageAlone: Readonly<Ref<boolean>>;
  /** A phone's width (0294). */
  compact: Readonly<Ref<boolean>>;
  /** One pane seen at a time (0343, 0443). */
  oneAtATime: Readonly<Ref<boolean>>;
  /** Navigation's layout drawn (none: no layout gives navigation), gone away at a phone's width, put away, as wide as drawn. */
  layoutMount: Readonly<Ref<unknown>>;
  navAway: Readonly<Ref<boolean>>;
  navHidden: Readonly<Ref<boolean>>;
  navDrawn: Readonly<Ref<number>>;
  /** The panes in the tree, as drawn, where they are placed, and the main area they are in. */
  treeViews: Readonly<Ref<readonly PaneView[]>>;
  placed: Readonly<Ref<L.Placed>>;
  panesArea: Readonly<ShallowRef<HTMLElement | null>>;
  /** The open document's room's standing: who else is in it. */
  status: Readonly<Ref<RoomStatus | null>>;
  docMenu: Readonly<Ref<{ anchor: HTMLElement } | null>>;
  /** An update waiting (0514), its notice said again where it is pressed. */
  updateWaiting: Readonly<Ref<UpdateWaiting | null>>;
  /** Your recovery key on this device only (0577, 0949), and Save it… in Settings › You, where it is pressed. */
  recoveryHere: Readonly<Ref<boolean>>;
  openRecovery: () => void;
  /**
   * The device's notifications (1113), as its hub lists them; and one of them opened from the mark, where no list
   * shows them: what it is about, or what it says said again.
   */
  notifications: Readonly<Ref<readonly NotificationListed[]>>;
  openNotification: (n: NotificationListed) => void;
  /** Several people signed in at once (0479), and you. */
  severalSignedIn: Readonly<Ref<boolean>>;
  /** What a pane reads of the app, for the only pane's tabs drawn in the row. */
  paneApp: () => PaneGroupApp;
}

/**
 * What waits for you, as the row or the window's lower right shows it (the mark, 1114 §1): its kind (for its sign), the
 * most pressing thing in a word and how many more, a tooltip.
 */
export type Waiting = { kind: 'update' | 'recovery' | 'notification'; label: string; title: string };

/** The window's row, and the window's lower right. */
export function useWindowRow(o: WindowRowOptions) {
  const { pageAlone, compact, oneAtATime, layoutMount, navAway, navHidden, navDrawn, treeViews, placed, panesArea, status, docMenu, updateWaiting, recoveryHere, notifications, severalSignedIn } = o;
  const { layout, editingSettings, notice, settings } = useShellState();
  // The window's row (0514, WindowRow.vue): along its top, unless the page is alone (0120). At a phone's width (0294) only
  // where the window's title bar is over the page (a Mac's, `shell.frame`), for its buttons and to drag it by; navigation's
  // button is the drawer's there, and each pane keeps its own tabs where one is seen at a time (0343).
  const overlay = computed(() => o.shell().frame === 'overlay');
  /** The window full screen: its buttons are not drawn over the page then. */
  const fullScreen = ref(false);
  {
    const measure = () => (fullScreen.value = window.outerWidth >= screen.width && window.outerHeight >= screen.height);
    measure();
    window.addEventListener('resize', measure);
    onBeforeUnmount(() => window.removeEventListener('resize', measure));
  }
  const rowShown = computed(() => !pageAlone.value && (!compact.value || overlay.value));
  /** The window's buttons over the page: its title bar drawn over it (a Mac's), not full screen. */
  const rowButtons = computed(() => overlay.value && !fullScreen.value);
  /** Navigation drawn, to be put away (not with no layout, nor gone away: 0466). */
  const navDrawable = computed(() => !!layoutMount.value && !navAway.value);
  /**
   * The row along the window's top, whole (0514): at a phone's width where the window's buttons are over the page (0294),
   * and on a Mac's window with no navigation to leave room for them. Elsewhere navigation's column runs to the window's
   * top (0565), its top line leaving room for the window's buttons where they are over the page (`windowButtons`).
   */
  const rowTop = computed(() => rowShown.value && (compact.value || (rowButtons.value && !navDrawable.value)));
  /** The only pane, where its Back, Forward and tabs are the row's: while it has several tabs (0564). */
  const rowPane = computed(() => (rowShown.value && !compact.value && !oneAtATime.value && treeViews.value.length === 1 && treeViews.value[0]!.tabsShown ? treeViews.value[0]! : null));
  /** The row beside navigation, over the centre column (WindowRow's `beside`): only while the only pane has several tabs (0564). */
  const rowBeside = computed(() => rowShown.value && !rowTop.value && !!rowPane.value);
  /**
   * Navigation put away on a Mac's window, no tabs (0565): the row short, the room for the window's buttons alone, over the
   * panes' top left corner, the pane under it moving what is at its top clear of it.
   */
  const rowShort = computed(() => rowShown.value && !rowTop.value && !rowPane.value && rowButtons.value && navHidden.value);
  /**
   * Room at navigation's top line for the window's buttons (0565, 0568): window_buttons.rs puts them 16px in, three of them
   * 60px wide on macOS 27 (54px before), and 12px clear of what follows.
   */
  const WINDOW_BUTTONS_ROOM = 88;
  const navWindowButtons = computed(() => (rowShown.value && !rowTop.value && rowButtons.value ? WINDOW_BUTTONS_ROOM : 0));
  /**
   * Who else has the open document open, each once, with their colour: the same list kept while they are the same, as
   * the standing changes at each keystroke (0831 R5).
   */
  const rowOthers = computed<{ name: string; color: string }[]>((was) => {
    const seen = new Set<string>();
    const now = (status.value?.peers ?? []).filter((p) => !p.self).flatMap((p) => {
      const name = p.name || S.common.anonymous;
      const key = `${name}|${p.color}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ name, color: p.color || 'var(--muted)' }];
    });
    return was && was.length === now.length && was.every((o, i) => o.name === now[i]!.name && o.color === now[i]!.color) ? was : now;
  });
  /** The core's own that wait (0514): an update first; then your recovery key, until it is saved elsewhere (0949). */
  const ownWaiting = computed((): Waiting[] => {
    const w = updateWaiting.value;
    const update: Waiting | null = !w ? null : w.kind === 'ready' ? { kind: 'update', label: S.app.updateReadySign, title: S.app.updateReadySignTip(w.version) } : { kind: 'update', label: S.app.updateHeldSign, title: S.app.updateHeldSignTip(w.version) };
    const recovery: Waiting | null = recoveryHere.value ? { kind: 'recovery', label: S.app.recoverySign, title: S.account.recoveryHere } : null;
    return [...(update ? [update] : []), ...(recovery ? [recovery] : [])];
  });
  /**
   * The mark (1114 §1): the most pressing thing that waits in a word, and how many more (the core's own, the list's
   * conditions true and not dismissed, and what is new); where nothing waits but something is new, how many. Nothing
   * otherwise.
   */
  const rowWaiting = computed((): Waiting | null => {
    const own = ownWaiting.value;
    const { waits, news } = waitingOf(notifications.value);
    const first: Waiting | null = own[0] ?? (waits[0] ? { kind: 'notification', label: waits[0].title, title: waits[0].body ?? waits[0].title } : null);
    if (!first) return news.length ? { kind: 'notification', label: S.app.notificationsNew(news.length), title: news[0]!.title } : null;
    const more = own.length + waits.length - 1 + news.length;
    return more ? { ...first, label: S.app.waitingAndMore(first.label, more) } : first;
  });
  /** The only pane's document, or file shown as it is (0764), where the row has its ⋯ (0564): whether its menu is open. */
  const rowMenu = computed(() => {
    const v = rowPane.value;
    return v && v.path && (v.type ? !v.mismatch : !!v.shownMount) && !editingSettings.value && !v.pane.viewing ? { open: v.active && !!docMenu.value } : null;
  });
  /** Whose window this is, where several people are signed in (0479): at the page's top right, in ⋯'s place (0565, 0568). */
  const rowPerson = computed(() => (severalSignedIn.value && rowShown.value ? { name: settings.value.name || S.common.anonymous, color: settings.value.color } : null));
  /** What the row shows, wherever it is drawn. */
  const rowProps = computed(() => ({
    // Room for the window's buttons at its left: along the window's top, or beside navigation put away.
    buttons: rowButtons.value && (rowTop.value || navHidden.value || !navDrawable.value),
    // Along the window's top alone (0514); else at the window's lower right (0564).
    waiting: rowTop.value ? rowWaiting.value : null,
    pane: rowPane.value,
    menu: rowMenu.value,
    person: rowBeside.value ? rowPerson.value : null,
    app: o.paneApp(),
  }));
  /** At the window's lower right (0564): who else has the open document open; and what waits, but where the row is along the window's top. */
  const cornerWaiting = computed(() => (rowTop.value ? null : rowWaiting.value));
  const cornerShown = computed(() => !pageAlone.value && !compact.value && (rowOthers.value.length > 0 || !!cornerWaiting.value));
  /**
   * At a phone's width (1000 C2) the lower right is the formatting bar's and the keyboard's: who else has the open
   * document open is in its pane's top band, before its ⋯ (OthersHere.vue).
   */
  const bandOthers = computed(() => (compact.value && !pageAlone.value ? rowOthers.value : []));
  /** How far the short row over the panes' corner reaches into them (px), for what is drawn at their top to clear it. */
  const rowOver = ref(0);
  const shortRowEl = ref<{ $el: HTMLElement } | null>(null);
  {
    let seen: ResizeObserver | null = null;
    const measure = () => {
      const el = shortRowEl.value?.$el;
      const area = panesArea.value;
      rowOver.value = el && area && rowShort.value ? Math.max(0, Math.ceil(el.getBoundingClientRect().right - area.getBoundingClientRect().left)) : 0;
    };
    watch([shortRowEl, rowShort, navDrawn, panesArea], () => {
      seen?.disconnect();
      seen = null;
      void nextTick(measure);
      const el = shortRowEl.value?.$el;
      if (el && typeof ResizeObserver !== 'undefined') {
        seen = new ResizeObserver(measure);
        seen.observe(el);
      }
    });
    onBeforeUnmount(() => seen?.disconnect());
  }
  /** The pane at the panes' top left, under the short row there (0564): its top band clear of it. */
  const cornerPane = computed(() => {
    if (!rowShort.value) return null;
    const at = Object.entries(placed.value.groups).find(([id, r]) => r.x === 0 && r.y === 0 && id !== layout.value.peek?.group);
    return at?.[0] ?? null;
  });
  /** The panes along the window's top with no row over them (0564), where it is dragged by what in their bands is not a control. */
  const topPanes = computed(() => {
    if (!rowShown.value || !rowButtons.value || rowTop.value || rowPane.value) return new Set<string>();
    return new Set(Object.entries(placed.value.groups).filter(([, r]) => r.y === 0).map(([id]) => id));
  });
  /** The pane at the panes' top right, where whose window it is is drawn after its ⋯ (0565), but where the row has it. */
  const personPane = computed(() => {
    if (!rowPerson.value || rowBeside.value) return null;
    const at = Object.entries(placed.value.groups).find(([id, r]) => r.y === 0 && Math.abs(r.x + r.w - 1) < 1e-6 && id !== layout.value.peek?.group);
    return at?.[0] ?? null;
  });
  // A page that draws its row says so to the app (bridge.ts): its title bar's stand-in, a strip to drag it by, goes.
  watchEffect(() => {
    if (overlay.value) document.documentElement.toggleAttribute('data-window-row', rowShown.value);
  });
  onBeforeUnmount(() => document.documentElement.removeAttribute('data-window-row'));
  /**
   * The mark pressed: the update waiting, said again (its notice, with Restart now or Update anyway); your recovery
   * key, Save it…; else the first of the list that waits, or the newest that is new, opened.
   */
  function sayWaiting() {
    if (updateWaiting.value) notice.value = updateWaiting.value.notice;
    else if (recoveryHere.value) o.openRecovery();
    else {
      const { waits, news } = waitingOf(notifications.value);
      const n = waits[0] ?? news[0];
      if (n) o.openNotification(n);
    }
  }

  return { rowShown, rowTop, rowPane, rowBeside, rowShort, navWindowButtons, rowOthers, rowPerson, rowProps, rowWaiting, cornerWaiting, cornerShown, bandOthers, rowOver, shortRowEl, cornerPane, topPanes, personPane, sayWaiting };
}
