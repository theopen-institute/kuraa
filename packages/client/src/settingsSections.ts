// The Settings window's sections (decisions 0064, 0084, 0095), by who they apply
// to and where they are kept: you (this browser), this device (its features, 0417
// §10: kept on it), the open document (its file),
// the open workspace (the workspace), and the host (its settings file); then
// every component, with a column for each of the host, the workspace and you.
// Each place that opens Settings opens it at one of them, or at a place in
// Components: a kind's tab, and one component's own settings (0183). Last, the
// open-source projects Kuraa is built on (0267): nothing to set, so none of the
// places a component opens Settings at (SettingsPlace) names it.
import type { SettingsPlace } from '@kuraa-writer/feature-kit/client';

export type { ComponentKind, SettingsPlace } from '@kuraa-writer/feature-kit/client';

// Account (0433): who you are and on which devices, beside You; the client's own, as no component opens Settings there.
export type SettingsSection = SettingsPlace['section'] | 'account' | 'acknowledgments';

export const SETTINGS_SECTIONS: SettingsSection[] = ['you', 'account', 'device', 'document', 'workspace', 'host', 'components', 'acknowledgments'];

/** Where in Components to open, of a place: its kind's tab, and the component. */
export type ComponentsPlace = Omit<Extract<SettingsPlace, { section: 'components' }>, 'section'>;
