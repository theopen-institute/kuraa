// The Settings window (decisions 0060, 0064; App.vue's): you, the open document, the open workspace, and the host,
// opened at You unless a section is asked for (0483); in Components at one component's own settings (0183); in You at
// Add a device… or Sign in here, as a link asks (0502).
import { ref, shallowRef, type Ref } from 'vue';
import type { AccountGiven, LinkPlace, YouPart } from './appLinks.js';
import type { ComponentsPlace, SettingsPlace, SettingsSection } from './settingsSections.js';

/** Where in You it opens (0502: a link's), and a server's address for a browser's sign-in there. */
export interface YouPlace {
  open: YouPart;
  server?: string;
  /** An account on that server, as its mail's link fills it in (0639). */
  account?: AccountGiven;
}

export interface SettingsWindowContext {
  /** The document's ⋯ menu, closed as Settings opens. */
  docMenu: Ref<unknown>;
}

export function useSettingsWindow(ctx: SettingsWindowContext) {
  /**
   * The Settings window (decisions 0060, 0064): you, the open document, the open
   * workspace, and the host. It opens at the section asked for, else at You,
   * the first (0483): never at what is in front of you, nor at the one last shown.
   */
  const settingsOpen = ref(false);
  const settingsSection = ref<SettingsSection>('you');
  /** Where in Components it opens (0183: a component's link to where something is set), if anywhere. */
  const settingsAt = shallowRef<ComponentsPlace | null>(null);
  /** Where in You it opens (0502), if anywhere: each asking a new object, so the window open already goes there too. */
  const settingsYouAt = shallowRef<YouPlace | null>(null);
  function openSettings(section: SettingsSection = 'you') {
    ctx.docMenu.value = null;
    settingsSection.value = section;
    settingsAt.value = null;
    settingsYouAt.value = null;
    settingsOpen.value = true;
  }
  /**
   * Settings at a place (0183): a section, or in Components a kind's tab and one component's own settings; a link's
   * (0502), in You a part of it too. Open already, it goes there (SettingsWindow watches the section asked for).
   */
  function openSettingsAt(place: SettingsPlace | LinkPlace) {
    openSettings(place.section);
    if (place.section === 'components') settingsAt.value = { ...(place.kind ? { kind: place.kind } : {}), ...(place.id ? { id: place.id } : {}) };
    if (place.section === 'you' && 'open' in place && place.open) settingsYouAt.value = { open: place.open, ...(place.server ? { server: place.server } : {}), ...('account' in place && place.account ? { account: place.account } : {}) };
    asked.value++;
  }
  /** How many times a place was asked for: the window open already goes to each. */
  const asked = ref(0);
  /** The host's settings saved: it has reopened every workspace with them; the page starts again with them too. */
  function hostSettingsSaved() {
    location.reload();
  }

  return { settingsOpen, settingsSection, settingsAt, settingsYouAt, settingsAsked: asked, openSettings, openSettingsAt, hostSettingsSaved };
}
