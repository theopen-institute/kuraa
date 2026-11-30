// The Settings window's sections (decisions 0064, 0084, 0095), by who they apply
// to and where they are kept: you (this browser), the open document (its file),
// the open workspace (the workspace), and the host (its settings file); then
// every component, with a column for each of the host, the workspace and you.
// Each place that opens Settings opens it at one of them, or at a place in
// Components: a kind's tab, and one component's own settings (0183).
import type { SettingsPlace } from '@kuraa/feature-kit/client';

export type { ComponentKind, SettingsPlace } from '@kuraa/feature-kit/client';

export type SettingsSection = SettingsPlace['section'];

export const SETTINGS_SECTIONS: SettingsSection[] = ['you', 'document', 'workspace', 'host', 'components'];

/** Where in Components to open, of a place: its kind's tab, and the component. */
export type ComponentsPlace = Omit<Extract<SettingsPlace, { section: 'components' }>, 'section'>;
