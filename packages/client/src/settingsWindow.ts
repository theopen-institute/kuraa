// The Settings window (decisions 0060, 0064; App.vue's): you, the open document, the open workspace, and the host,
// opened at You unless a section is asked for (0483); in Components at one component's own settings (0183).
import { ref, shallowRef, type Ref } from 'vue';
import type { ComponentsPlace, SettingsPlace, SettingsSection } from './settingsSections.js';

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
  function openSettings(section: SettingsSection = 'you') {
    ctx.docMenu.value = null;
    settingsSection.value = section;
    settingsAt.value = null;
    settingsOpen.value = true;
  }
  /** Settings at a place (0183): a section, or in Components a kind's tab and one component's own settings. */
  function openSettingsAt(place: SettingsPlace) {
    const { section, ...at } = place;
    openSettings(section);
    if (section === 'components') settingsAt.value = at;
  }
  /** The host's settings saved: it has reopened every workspace with them; the page starts again with them too. */
  function hostSettingsSaved() {
    location.reload();
  }

  return { settingsOpen, settingsSection, settingsAt, openSettings, openSettingsAt, hostSettingsSaved };
}
