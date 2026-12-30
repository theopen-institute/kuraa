// The app's own keys (App.vue's), registered with the page's (pageKeys.ts), a mouse's back and forward buttons, and what the desktop app's own menu asks of the
// page. While a dialog is open, what would act on the page beneath it waits.
import { computed, onBeforeUnmount, onMounted, type Ref } from 'vue';
import type { KeyOwner } from './commands.js';
import { dialogOpen } from './focus.js';
import { APP_KEYS, backspaceGoesBack, keyMatches, RESERVED_KEYS, specOnlyTypes, TAB_KEYS, tabKeyOf, tabNumberSpec, typesText, WORKSPACE_NUMBERS, type AppKeyName } from './keys.js';
import type { Side } from './layout.js';
import { useShellState } from './shellState.js';
import type { ReleaseNotes, Shell } from './shell.js';
import { S } from './strings.js';
import type { Notice } from './types.js';

/** An update that waits for the person (0514): ready to put in place, or held (0293); its notice, to say again. */
export interface UpdateWaiting {
  kind: 'ready' | 'held';
  version: string;
  notice: Notice;
}

/**
 * The window's shared state (0635) gives the rest: whether a workspace is open, the panes, the note, and the last file
 * action undone or done again (0397: fileOps).
 */
export interface AppKeysContext {
  shell: () => Shell;
  helpOpen: Readonly<Ref<boolean>>;
  settingsOpen: Readonly<Ref<boolean>>;
  pageAlone: Readonly<Ref<boolean>>;
  /** Whether a layout draws navigation (it can be put away only then). */
  navigationDrawn: () => boolean;
  navHidden: Readonly<Ref<boolean>>;
  setNavHidden: (hidden: boolean) => void;
  /** The update waiting, kept after its notice goes, for the window's row to show (0514). */
  updateWaiting: Ref<UpdateWaiting | null>;
  /** Show an update's release notes in the app (0262), and those of the releases since the version running, newest first (0296). */
  showReleaseNotes: (releases: ReleaseNotes[]) => void;
  openSettings: () => void;
  /**
   * The servers you own among those given, by their own keys (0953): to offer Update… for each from an update held for
   * them (0951's, in its view). None where the hub keeps no servers of yours.
   */
  ownedServers?: (keys: string[]) => Promise<{ key: string; name: string }[]>;
  /** Settings › You at one of your servers' own view (0953), where its Update… is. */
  openYourServer?: (key: string) => void;
  toggleHelp: () => void;
  newDocument: () => void;
  /** The active pane split right or down (0489). */
  splitPane: (side: 'right' | 'down') => void;
  goTab: (dir: -1 | 1, group?: string) => void;
  /** Whether the tabs and the panes have keys (0993): in the app, not in a browser, which keeps them for its own tabs. */
  tabKeys: boolean;
  /** The next or the previous tab of the pane worked in, one by its place (9 its last), the next or the previous pane (0993). */
  stepTab: (step: -1 | 1) => void;
  showTabAt: (n: number) => void;
  stepPane: (step: -1 | 1) => void;
  /** The pane on a side of the one worked in gone to; the pane moved that way; its tab moved along its row (1117). */
  goToPane: (side: Side) => void;
  movePane: (side: Side) => void;
  moveTab: (step: -1 | 1) => void;
  /** A feature's command or panel, by its keys; and whether any of theirs only types (`specOnlyTypes`). */
  commandKey: (e: KeyboardEvent) => boolean;
  commandsTyped: () => boolean;
}

/** Redo as the editors also take it (editing.ts), beside ⇧⌘Z. */
const REDO_ELSEWHERE = 'Mod-y';

/** APP_KEYS a place of their own answers: Back and Forward; Source, one of the core's commands; a code chunk's, a component's. */
const NOT_THE_APPS: readonly AppKeyName[] = ['back', 'forward', 'source', 'runChunk', 'runLine'];
/** Some of APP_KEYS as claimed: each as it is now, and whose. */
const ofApp = (names: readonly AppKeyName[]): KeyOwner[] => names.map((n) => ({ keys: APP_KEYS[n], by: `the app (${n})` }));

export function useAppKeys(ctx: AppKeysContext) {
  const state = useShellState();
  const { ready, layout, notice } = state;
  const { helpOpen, pageAlone } = ctx;
  const { register } = state.keys;

  // Backspace where no text is typed never takes the window back a page (the desktop app's WebKit would,
  // to its starting page): once everything on the page has had the key.
  register('backspace', {
    typed: () => true,
    inDialog: () => true,
    hear: (e) => {
      if (!backspaceGoesBack(e)) return false;
      e.preventDefault();
      return true;
    },
  });

  // ⌘, (Ctrl+,) opens Settings, at You (0483), as ⌥⌘, does; ⌘/ the Markdown and shortcuts sheet; ⇧⌘F
  // searches every file; ⇧⌘R renders the document to preview it; ⌥⌘N is a new document (0156). While another dialog is open they wait,
  // but for the sheet's own, which closes it.
  const appKeyNames = (Object.keys(APP_KEYS) as AppKeyName[]).filter((n) => !NOT_THE_APPS.includes(n));
  const appTyped = computed(() => appKeyNames.some((n) => specOnlyTypes(APP_KEYS[n])));
  const onAppKey = (e: KeyboardEvent): boolean => {
    const k = (spec: string) => keyMatches(e, spec);
    if (k(APP_KEYS.help)) {
      e.preventDefault();
      ctx.toggleHelp();
    } else if (dialogOpen()) {
      return false;
    } else if (k(APP_KEYS.menu) || k(APP_KEYS.preferences)) {
      e.preventDefault();
      ctx.openSettings();
    } else if (k(APP_KEYS.newDocument)) {
      e.preventDefault();
      ctx.newDocument();
    } else if (k(APP_KEYS.navigation) && ctx.navigationDrawn() && !pageAlone.value) {
      e.preventDefault();
      ctx.setNavHidden(!ctx.navHidden.value);
    } else if ((k(APP_KEYS.beside) || k(APP_KEYS.splitDown)) && ready.value && !pageAlone.value) {
      // The active pane split right, or down (0489).
      e.preventDefault();
      ctx.splitPane(k(APP_KEYS.beside) ? 'right' : 'down');
    } else if ((k(APP_KEYS.undo) || k(APP_KEYS.redo) || k(REDO_ELSEWHERE)) && ready.value && !typesText(e.target) && state.fileOps().undo(!k(APP_KEYS.undo))) {
      // Where no text is typed (the file list, nothing focused), the last change to files undone or done again (0397).
      e.preventDefault();
    } else {
      return false;
    }
    return true;
  };
  register('app', {
    keys: () => [...ofApp(appKeyNames), { keys: REDO_ELSEWHERE, by: 'the app (redo)' }],
    typed: () => appTyped.value,
    inDialog: () => helpOpen.value,
    hear: onAppKey,
  });
  // A feature's command or panel, by its keys (0082, 0089, 0091): claimed after every key above (featureCommands.ts).
  register('components', { typed: ctx.commandsTyped, hear: ctx.commandKey });
  // Kept, though heard here by nothing: the desktop app's menu's, the browser's, editing's (0189).
  register('kept', { keys: () => Object.entries(RESERVED_KEYS).map(([what, keys]) => ({ keys, by: `the app or the browser (${what})` })) });

  // Back and forward in the active pane's tab (0192), before anything in the page has the keys: they are never a
  // component's, and an editor took ⌃⌘← for a step left (ProseMirror selected a horizontal line just before the
  // cursor, and the tab stayed where it was). While a dialog is open they wait, as the page's keys do.
  register('history', {
    keys: () => ofApp(['back', 'forward']),
    hear: (e) => {
      if (!ready.value) return false;
      const back = keyMatches(e, APP_KEYS.back);
      if (!back && !keyMatches(e, APP_KEYS.forward)) return false;
      e.preventDefault();
      e.stopPropagation();
      ctx.goTab(back ? -1 : 1);
      return true;
    },
  });

  // Among the tabs and the panes (0993): ⌃Tab and ⌃⇧Tab, a tab by its place (⌃1–⌃9; Alt+1–9 elsewhere), ⌃` and ⌃⇧`.
  // In the app alone, before anything in the page has them (an editor's Tab is never one of them); they wait while a
  // dialog is open, and a pane is not gone to while the page is shown alone.
  register('tabs', {
    // Kept in a browser too; a tab's by its place (⌃1–⌃9 on a Mac, Alt+1–9 elsewhere) both, as a component's keys are
    // the same on each.
    keys: () => [
      ...Object.entries(TAB_KEYS).map(([what, keys]) => ({ keys, by: `the app or the browser (${what})` })),
      ...WORKSPACE_NUMBERS.flatMap((n) => [tabNumberSpec(n, true), tabNumberSpec(n, false)].map((keys) => ({ keys, by: `the app (tab ${n})` }))),
    ],
    hear: (e) => {
      if (!ctx.tabKeys || !ready.value) return false;
      const key = tabKeyOf(e);
      if (!key || (('pane' in key || 'toward' in key || 'movePane' in key) && pageAlone.value)) return false;
      e.preventDefault();
      e.stopPropagation();
      if ('tab' in key) ctx.stepTab(key.tab);
      else if ('pane' in key) ctx.stepPane(key.pane);
      else if ('toward' in key) ctx.goToPane(key.toward);
      else if ('movePane' in key) ctx.movePane(key.movePane);
      else if ('moveTab' in key) ctx.moveTab(key.moveTab);
      else ctx.showTabAt(key.at);
      return true;
    },
  });

  /** A mouse's own back and forward buttons (0192): in the tab of the pane under it, as a browser's tab goes. */
  function onMouseBack(e: MouseEvent) {
    if ((e.button !== 3 && e.button !== 4) || !ready.value || dialogOpen()) return;
    const group = (e.target as Element | null)?.closest?.<HTMLElement>('[data-testid="pane"]')?.dataset.group;
    e.preventDefault();
    ctx.goTab(e.button === 3 ? -1 : 1, group && layout.value.groups[group] ? group : layout.value.active);
  }

  onMounted(() => {
    window.addEventListener('mouseup', onMouseBack);
    const shell = ctx.shell();
    // The desktop app's own menus: Settings… (its menu bar icon's, 0244) is the page's, as in a browser. New Document,
    // Add a workspace…, the shortcuts and Settings in its menu bar are the System menu bar component's (0369, step 4),
    // as commands.
    shell.onPreferences?.(() => {
      if (!ctx.settingsOpen.value) ctx.openSettings();
    });
    // The desktop app downloaded an update (decision 0051): it installs when the app quits, or now; what is new in it
    // is in its release notes, shown in the app where the release has them (0262), else its page in the browser (0143);
    // with them, those of each release since the version running (0296). A newer one downloaded since says so again.
    shell.onUpdateReady?.(({ version, url: notes, text, earlier }) => {
      // Restart now last, at the right of the notice's buttons; Release notes, if any, at the left.
      const restart = () => ctx.shell().restartToUpdate?.();
      const actions: NonNullable<Notice['actions']> = [{ label: S.app.restartToUpdate, run: restart, testid: 'update-restart' }];
      const url = notes && /^https:\/\//i.test(notes) ? notes : null;
      const releases = [...(text ? [{ version, url, text }] : []), ...earlier];
      if (releases.length) actions.unshift({ label: S.app.releaseNotes, run: () => ctx.showReleaseNotes(releases), testid: 'update-notes' });
      else if (url) actions.unshift({ label: S.app.releaseNotes, run: () => void window.open(url, '_blank', 'noopener'), testid: 'update-notes' });
      notice.value = { kind: 'info', text: S.app.updateReady(version), actions };
      ctx.updateWaiting.value = { kind: 'ready', version, notice: notice.value };
    });
    // An update held, not downloaded, as it would no longer sync with servers that do not update themselves (0293): a
    // warning, with Update Anyway last, and its notes.
    shell.onUpdateHeld?.(({ version, servers, notes, text, earlier }) => {
      const actions: NonNullable<Notice['actions']> = [{ label: S.app.updateAnyway, run: () => ctx.shell().updateAnyway?.(), testid: 'update-anyway' }];
      const url = notes && /^https:\/\//i.test(notes) ? notes : null;
      // Its notes and those of each release since the version running (0296), newest first.
      const releases = [...(text ? [{ version, url, text }] : []), ...earlier];
      if (releases.length) actions.unshift({ label: S.app.releaseNotes, run: () => ctx.showReleaseNotes(releases), testid: 'update-notes' });
      else if (url) actions.unshift({ label: S.app.releaseNotes, run: () => void window.open(url, '_blank', 'noopener'), testid: 'update-notes' });
      notice.value = { kind: 'warn', text: S.app.updateHeld(version, servers), actions };
      ctx.updateWaiting.value = { kind: 'held', version, notice: notice.value };
      // A server named that you own (0953): Update… for it, before Update anyway, in its view (0951), where it is asked
      // and its progress said. Looked up after: the notice is not kept waiting for the hub.
      const keys = [...new Set(servers.map((s) => s.key).filter((k): k is string => !!k))];
      const said = notice.value;
      if (keys.length && ctx.ownedServers && ctx.openYourServer) {
        const open = ctx.openYourServer;
        void ctx.ownedServers(keys).then((owned) => {
          if (!owned.length || notice.value !== said) return;
          const update = owned.map((o) => ({ label: S.app.updateServer(o.name), run: () => open(o.key), testid: `update-server:${o.key}` }));
          const now: Notice = { ...said, actions: [...actions.slice(0, -1), ...update, ...actions.slice(-1)] };
          notice.value = now;
          if (ctx.updateWaiting.value?.notice === said) ctx.updateWaiting.value = { kind: 'held', version, notice: now };
        }).catch(() => undefined);
      }
    });
  });
  onBeforeUnmount(() => {
    window.removeEventListener('mouseup', onMouseBack);
  });
}
