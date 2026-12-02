// The Settings window (decisions 0060, 0064; App.vue's): you, the open document, the open workspace, and the host,
// opened at one of them; in Components at one component's own settings (0183).
import { ref, shallowRef, type Ref } from 'vue';
import type { ComponentsPlace, SettingsPlace, SettingsSection } from './settingsSections.js';

export interface SettingsWindowContext {
  /** The document's ⋯ menu, closed as Settings opens. */
  docMenu: Ref<unknown>;
  /** Whether a document is open, as itself (not a past version in its place); whether a workspace is. */
  documentOpen: () => boolean;
  workspaceOpen: () => boolean;
}

export function useSettingsWindow(ctx: SettingsWindowContext) {
  /**
   * The Settings window (decisions 0060, 0064): you, the open document, the open
   * workspace, and the host, opened at one of them: the one asked for, else
   * the one last shown.
   */
  const settingsOpen = ref(false);
  const settingsSection = ref<SettingsSection>('you');
  /** Where in Components it opens (0183: a component's link to where something is set), if anywhere. */
  const settingsAt = shallowRef<ComponentsPlace | null>(null);
  function openSettings(section?: SettingsSection) {
    ctx.docMenu.value = null;
    if (section) settingsSection.value = section;
    settingsAt.value = null;
    settingsOpen.value = true;
  }
  /** Settings at a place (0183): a section, or in Components a kind's tab and one component's own settings. */
  function openSettingsAt(place: SettingsPlace) {
    const { section, ...at } = place;
    openSettings(section);
    if (section === 'components') settingsAt.value = at;
  }
  /** ⌘,: Settings, at what is in front of you: the open document, else the workspace. */
  function openSettingsHere() {
    openSettings(ctx.documentOpen() ? 'document' : ctx.workspaceOpen() ? 'workspace' : 'you');
  }
  /** The host's settings saved: it has reopened every workspace with them; the page starts again with them too. */
  function hostSettingsSaved() {
    location.reload();
  }

  return { settingsOpen, settingsSection, settingsAt, openSettings, openSettingsAt, openSettingsHere, hostSettingsSaved };
}
