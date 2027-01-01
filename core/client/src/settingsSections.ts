// The Settings window's sections (decisions 0064, 0084, 0095), by who they apply
// to and where they are kept: you (this browser), the open document (its file),
// the open workspace (the workspace), and this host (its settings file), each the core's alone (1007); then
// what components bring: the topics their settings are listed under (1009: Editor, Notifications, Connections, Running code), and every component,
// a tab for each of you, the workspace and this device.
// Each place that opens Settings opens it at one of them, or at a place in
// Components: a kind's tab, and one component's own settings (0183). Last, the
// open-source projects Kuraa is built on (0267): nothing to set, so none of the
// places a component opens Settings at (SettingsPlace) names it.
import { SETTINGS_TOPICS, type SettingsTopic } from '@kuraa-writer/feature-kit';
import type { SettingsPlace } from '@kuraa-writer/page-kit';

export type { ComponentKind, SettingsPlace } from '@kuraa-writer/page-kit';

export type SettingsSection = SettingsPlace['section'] | SettingsTopic | 'acknowledgments';

/** A topic components' settings are listed under (1009), of a section or a manifest's `settingsTopic`; null for any other. */
export const topicOf = (name: string | null | undefined): SettingsTopic | null => SETTINGS_TOPICS.find((t) => t === name) ?? null;

/**
 * The sections the window lists, in three groups kept apart (1009): the core's own; what components bring, by topic, then
 * all of them; and what Kuraa is built on, at the foot. A place naming `device` opens Components' Device tab (1007).
 */
export const SETTINGS_GROUPS: { id: 'core' | 'components' | 'about'; sections: Exclude<SettingsSection, 'device'>[] }[] = [
  { id: 'core', sections: ['you', 'document', 'workspace', 'host'] },
  { id: 'components', sections: [...SETTINGS_TOPICS, 'components'] },
  { id: 'about', sections: ['acknowledgments'] },
];

/** Where in Components to open, of a place: its kind's tab, and the component; or the tab of this device's (`device`). */
export type ComponentsPlace = Omit<Extract<SettingsPlace, { section: 'components' }>, 'section'> & {
  tab?: 'device';
  /** One of Your components (0925), its row there brought into view (1143). */
  added?: string;
};
