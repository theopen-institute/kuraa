// The Settings window's sections (decisions 0064, 0084, 0095), by who they apply
// to and where they are kept: you (this browser), the open document (its file),
// the open workspace (the workspace), and this host: this device's features (0417 §10: kept on it) and the host's
// settings (its settings file), one section (0485); then
// every component, with a column for each of the host, the workspace and you.
// Each place that opens Settings opens it at one of them, or at a place in
// Components: a kind's tab, and one component's own settings (0183). Last, the
// open-source projects Kuraa is built on (0267): nothing to set, so none of the
// places a component opens Settings at (SettingsPlace) names it.
import type { SettingsPlace } from '@kuraa-writer/page-kit';

export type { ComponentKind, SettingsPlace } from '@kuraa-writer/page-kit';

export type SettingsSection = SettingsPlace['section'] | 'acknowledgments';

/** A phone's width (0879), below which the Settings window is the whole screen (0345) and its list of sections a screen of its own; as style.css has it. */
export const PHONE_QUERY = '(max-width: 640px)';

/** The sections the window lists: a place naming `device` opens Host (0485). */
export const SETTINGS_SECTIONS: Exclude<SettingsSection, 'device'>[] = ['you', 'document', 'workspace', 'host', 'components', 'acknowledgments'];

/** Where in Components to open, of a place: its kind's tab, and the component. */
export type ComponentsPlace = Omit<Extract<SettingsPlace, { section: 'components' }>, 'section'>;
