// What the features in use contribute to the page's points that the core reads (0417 §1, §6, §7; step 4): the shell's
// (`shell.menus`, `shell.settings`, `shell.tabs`, `shell.views`, `shell.providers`; its surfaces are surfaces.ts's, read
// through `refusal` here too), the editor's, the views of shown files' and file marks. Each consumer reads
// a point here: a feature's own contributions (`contributes`, what its page part gave while it runs), where its
// manifest names the point and in the point's major. One written for another major, or not named by its manifest
// (where the host has said its manifest), is refused, said in the console and in Settings › Components.
//
// The providers are slots (§7, step 5b): one contribution at a time, the feature chosen in Settings (the workspace's, or
// this device's for its pop-up menus), else the first in use that provides it (Kuraa's own, listed first).
import { KURAA_FILE_MARKS, SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_TABS, SHELL_VIEWS, chosenOf, pointKey, type DocumentTab, type ExtensionPoint, type FolderTab, type PageTab, type ProviderSlot, type SettingsPanel, type SettingsPanelPlace, type ShellProviders } from '@kuraa-writer/feature-kit/client';
import { EDITOR_FOOTER, EDITOR_OVER_TITLE, EDITOR_PLUGINS, EDITOR_UNDER_TITLE, SHOWN_PLACES } from '@kuraa-writer/editor/contract';
import { namesPoint, type ActiveFeature } from './features.js';
import type { Refusal } from './surfaces.js';

/** A contribution in use: the feature in use whose it is, and what it gives. */
export interface InUse<T> {
  active: ActiveFeature;
  value: T;
}

/** The points read here, for what is refused of them. */
export const READ_POINTS: readonly ExtensionPoint[] = [SHELL_MENUS, SHELL_SETTINGS, SHELL_TABS, SHELL_VIEWS, SHELL_PROVIDERS, EDITOR_PLUGINS, EDITOR_OVER_TITLE, EDITOR_UNDER_TITLE, EDITOR_FOOTER, SHOWN_PLACES, KURAA_FILE_MARKS];

/**
 * Why a feature's own contributions to a point are not used, in words, or null: its manifest does not name the point
 * (where the host has said its manifest: before, as navigation is drawn as the page starts, they are taken), or they
 * were written for another major. A shell's point is named in `requires` (its contributions are nothing without it),
 * another in `uses`.
 */
export function refusal(active: ActiveFeature, point: ExtensionPoint): string | null {
  const own = active.feature.contributes.filter((c) => c.point.id === point.id);
  if (!own.length) return null;
  const points = active.status.points;
  if (points && !namesPoint(points, point.id)) return `its contributions to ${point.id} are not used: its manifest does not name it ("${point.id.startsWith('shell.') ? 'requires' : 'uses'}": { "${point.id}": "${point.version}.0" })`;
  const other = own.find((c) => c.point.version !== point.version);
  if (other) return `a contribution written for ${pointKey(other.point)}, which this Kuraa does not offer (it offers ${pointKey(point)}): not used`;
  return null;
}

/** A feature's own contributions to a point that are used, in its order: none where they are refused. */
export function ownTo<T>(active: ActiveFeature, point: ExtensionPoint<T>): T[] {
  if (refusal(active, point)) return [];
  return active.feature.contributes.filter((c) => c.point.id === point.id && c.contribution !== undefined && c.contribution !== null).map((c) => c.contribution as T);
}

/** What the features in use contribute to a point, in their order. */
export function contributedTo<T>(features: readonly ActiveFeature[], point: ExtensionPoint<T>): InUse<T>[] {
  return features.flatMap((active) => ownTo(active, point).map((value) => ({ active, value })));
}

/** Whether a feature in use contributes to a point. */
export const contributes = (active: ActiveFeature, point: ExtensionPoint): boolean => ownTo(active, point).length > 0;

/** What is refused of the features' contributions to the points read here, in words. */
export function pointRefusals(features: readonly ActiveFeature[]): Refusal[] {
  return features.flatMap((active) => READ_POINTS.flatMap((point) => {
    const text = refusal(active, point);
    return text ? [{ feature: active.feature.id, text }] : [];
  }));
}

/** A provider of a slot: the feature in use whose it is, and its contribution, which fills the slot. */
export type Provider<K extends ProviderSlot> = { active: ActiveFeature; given: ShellProviders & Required<Pick<ShellProviders, K>> };

/** The features in use that fill a slot (0417 §7), in their order: its candidates. */
export function providersFor<K extends ProviderSlot>(inUse: readonly ActiveFeature[], slot: K): Provider<K>[] {
  return contributedTo(inUse, SHELL_PROVIDERS)
    .filter((x): x is InUse<ShellProviders & Required<Pick<ShellProviders, K>>> => x.value[slot] !== undefined)
    .map(({ active, value }) => ({ active, given: value }));
}

/**
 * The one provider a slot uses (0417 §7): the feature chosen (by its id), where it is in use and fills it; else the
 * first that does (Kuraa's own, listed first); none where none does.
 */
export function providerFor<K extends ProviderSlot>(inUse: readonly ActiveFeature[], slot: K, chosen?: string): Provider<K> | null {
  return chosenOf(providersFor(inUse, slot), chosen, (p) => p.active.feature.id) ?? null;
}

/** A feature's settings panels, the first for each place it draws one. */
export function settingsOf(active: ActiveFeature | null | undefined): { [place in SettingsPanelPlace]?: SettingsPanel } {
  const out: { [place in SettingsPanelPlace]?: SettingsPanel } = {};
  if (!active) return out;
  for (const panel of ownTo(active, SHELL_SETTINGS)) if (!out[panel.place]) out[panel.place] = panel;
  return out;
}

/** The tabs of the features in use, by what they show, each by its feature's id and its own (`feature:id`). */
export function tabsOf(inUse: readonly ActiveFeature[]): { folders: { active: ActiveFeature; view: FolderTab; key: string }[]; pages: { active: ActiveFeature; page: PageTab; key: string }[]; documents: { active: ActiveFeature; tab: DocumentTab; key: string }[] } {
  const folders: { active: ActiveFeature; view: FolderTab; key: string }[] = [];
  const pages: { active: ActiveFeature; page: PageTab; key: string }[] = [];
  const documents: { active: ActiveFeature; tab: DocumentTab; key: string }[] = [];
  for (const { active, value: tab } of contributedTo(inUse, SHELL_TABS)) {
    if (tab.shows === 'folder') folders.push({ active, view: tab, key: `${active.feature.id}:${tab.id}` });
    else if (tab.shows === 'page') pages.push({ active, page: tab, key: `${active.feature.id}:${tab.id}` });
    else if (tab.shows === 'document' && typeof tab.mount === 'function') documents.push({ active, tab, key: `${active.feature.id}:${tab.id}` });
  }
  return { folders, pages, documents };
}
