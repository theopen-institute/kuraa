// The Settings window's sections (decisions 0064, 0084, 0095), by who they apply
// to and where they are kept: you (this browser), the open document (its file),
// the open workspace (the workspace), and this host (its settings file), each the core's alone (1007); then
// every component and its settings, a tab for each of you, the workspace and this device.
// Each place that opens Settings opens it at one of them, or at a place in
// Components: a kind's tab, and one component's own settings (0183). Last, the
// open-source projects Kuraa is built on (0267): nothing to set, so none of the
// places a component opens Settings at (SettingsPlace) names it.
import type { SettingsPlace } from '@kuraa-writer/page-kit';

export type { ComponentKind, SettingsPlace } from '@kuraa-writer/page-kit';

export type SettingsSection = SettingsPlace['section'] | 'acknowledgments';

/** The sections the window lists: a place naming `device` opens Components' Device tab (1007; Host from 0485). */
export const SETTINGS_SECTIONS: Exclude<SettingsSection, 'device'>[] = ['you', 'document', 'workspace', 'host', 'components', 'acknowledgments'];

/** Where in Components to open, of a place: its kind's tab, and the component; or the tab of this device's (`device`). */
export type ComponentsPlace = Omit<Extract<SettingsPlace, { section: 'components' }>, 'section'> & { tab?: 'device' };
