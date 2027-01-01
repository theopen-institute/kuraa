// What the features in use contribute to the page's points that the core reads (0417 §1, §6, §7; step 4): the shell's
// (`shell.menus`, `shell.settings`, `shell.tabs`, `shell.document-surface`, `shell.views`, and its providers, a point
// each since 0434 §5:
// `shell.popup-menus`, `shell.citing`, `shell.search`, `shell.open-link`, `shell.folder-text`, `shell.new-document`, `shell.theme-editor`; its
// surfaces are surfaces.ts's, read
// through `refusal` here too), the editor's, the views of shown files' and file marks. Each consumer reads
// a point here: a feature's own contributions (`contributes`, what its page part gave while it runs), where its
// manifest names the point and in the point's major. One written for another major, or not named by its manifest
// (where the host has said its manifest), is refused, said in the console and in Settings › Components.
//
// The providers are slots (§7, step 5b): one contribution at a time, the feature chosen in Settings (the workspace's, or
// this device's for its pop-up menus), else the first in use that provides it (Kuraa's own, listed first). A component
// built against `shell.providers` 1 (retired, 0434 §5) has its contribution read as one to each point it gives to
// (pointsServed.ts), and its manifest naming `shell.providers` names those points (namesPoint, through its retirement's
// `names`). One built against `shell.tabs` 1 has its document tabs read as surfaces (`shell.document-surface`, 0434 §5),
// and its manifest naming `shell.tabs` 1 names that point (its step's `names`).
import { KURAA_FILE_MARKS, SHELL_CITING, SHELL_FOLDER_TEXT, SHELL_MENUS_2, SHELL_NEW_DOCUMENT, SHELL_NOTIFICATIONS, SHELL_OPEN_LINK, SHELL_POPUP_MENUS, SHELL_SEARCH, SHELL_DOCUMENT_SURFACE, SHELL_SETTINGS, SHELL_TABS_2, SHELL_THEME_EDITOR, SHELL_VIEWS, chosenOf, pointKey, type DocumentSurface, type ContributionPoint, type FeaturePoints, type FeatureStatus, type FolderTab, type PageTab, type SettingsPanel, type ProviderSlot, type SettingsPanelPlace, type ShellProviders } from '@kuraa-writer/page-kit';
import { EDITOR_FOOTER, SHOWN_PLACES } from '@kuraa-writer/editor/contract';
import { namesPoint, type ActiveFeature } from './features.js';
import type { Refusal } from './surfaces.js';

/** A contribution in use: the feature in use whose it is, and what it gives. */
export interface InUse<T> {
  active: ActiveFeature;
  value: T;
}

/** The page's slots (0417 §7), each by its name (as Settings keeps a choice of it), and its point (0434 §5). */
export const SLOT_POINTS = Object.freeze({
  popupMenus: SHELL_POPUP_MENUS,
  citing: SHELL_CITING,
  search: SHELL_SEARCH,
  openLink: SHELL_OPEN_LINK,
  folderText: SHELL_FOLDER_TEXT,
  draftText: SHELL_NEW_DOCUMENT,
  themeEditor: SHELL_THEME_EDITOR,
});

/** A page slot, by its name. */
export type Slot = keyof typeof SLOT_POINTS;

/** What a slot gives the part that asks for it (`ctx.provider(slot)`), as kuraa.page says it: the theme editor is offered, not asked for. */
export type SlotProvided = { [K in Exclude<ProviderSlot, 'themeEditor'>]: NonNullable<ShellProviders[K]> };

/** What a slot's provider contributes: its point's contract. */
export type SlotContribution<K extends Slot> = NonNullable<(typeof SLOT_POINTS)[K]['contribution']>;

/** The points read here, for what is refused of them (the editor's own its component reads: 0423 step 4). */
export const READ_POINTS: readonly ContributionPoint[] = [SHELL_MENUS_2, SHELL_SETTINGS, SHELL_NOTIFICATIONS, SHELL_TABS_2, SHELL_DOCUMENT_SURFACE, SHELL_VIEWS, ...Object.values(SLOT_POINTS), EDITOR_FOOTER, SHOWN_PLACES, KURAA_FILE_MARKS];

/**
 * Why a feature's own contributions to a point are not used, in words, or null: its manifest does not name the point
 * (where the host has said its manifest: before, as navigation is drawn as the page starts, they are taken), or they
 * were written for another major. A shell's point is named in `requires` (its contributions are nothing without it),
 * another in `uses`.
 */
export function refusal(active: ActiveFeature, point: ContributionPoint): string | null {
  const own = active.feature.contributes.filter((c) => c.point.id === point.id);
  if (!own.length) return null;
  const points = active.status.points;
  if (points && !namesPoint(points, point.id)) return `its contributions to ${point.id} are not used: its manifest does not name it ("${point.id.startsWith('shell.') ? 'requires' : 'uses'}": { "${point.id}": "${point.version}.0" })`;
  const other = own.find((c) => c.point.version !== point.version);
  if (other) return `a contribution written for ${pointKey(other.point)}, which this Kuraa does not offer (it offers ${pointKey(point)}): not used`;
  return null;
}

/** A feature's own contributions to a point that are used, in its order: none where they are refused. */
export function ownTo<T>(active: ActiveFeature, point: ContributionPoint<T>): T[] {
  if (refusal(active, point)) return [];
  return active.feature.contributes.filter((c) => c.point.id === point.id && c.contribution !== undefined && c.contribution !== null).map((c) => c.contribution as T);
}

/** What the features in use contribute to a point, in their order. */
export function contributedTo<T>(features: readonly ActiveFeature[], point: ContributionPoint<T>): InUse<T>[] {
  return features.flatMap((active) => ownTo(active, point).map((value) => ({ active, value })));
}

/** Whether a feature in use contributes to a point. */
export const contributes = (active: ActiveFeature, point: ContributionPoint): boolean => ownTo(active, point).length > 0;

/** What is refused of the features' contributions to the points read here, in words. */
export function pointRefusals(features: readonly ActiveFeature[]): Refusal[] {
  return features.flatMap((active) => READ_POINTS.flatMap((point) => {
    const text = refusal(active, point);
    return text ? [{ feature: active.feature.id, text }] : [];
  }));
}

/** A provider of a slot: the feature in use whose it is, and its contribution to the slot's point, which fills the slot. */
export type Provider<K extends Slot> = { active: ActiveFeature; given: SlotContribution<K> };

/** The features in use that fill a slot (0417 §7), in their order: its candidates, each by its contribution to its point. */
export function providersFor<K extends Slot>(inUse: readonly ActiveFeature[], slot: K): Provider<K>[] {
  return contributedTo(inUse, SLOT_POINTS[slot] as ContributionPoint<SlotContribution<K>>).map(({ active, value }) => ({ active, given: value }));
}

/**
 * The one provider a slot uses (0417 §7): the feature chosen (by its id), where it is in use and fills it; else the
 * first that does (Kuraa's own, listed first); none where none does.
 */
export function providerFor<K extends Slot>(inUse: readonly ActiveFeature[], slot: K, chosen?: string): Provider<K> | null {
  return chosenOf(providersFor(inUse, slot), chosen, (p) => p.active.feature.id) ?? null;
}

/** A folder's text's two points (1000 K10): the host's half and the page's, one slot. */
const FOLDER_TEXT_POINTS = ['kuraa.folder-text', 'shell.folder-text'] as const;

/**
 * The features a folder's text may be asked of, on either half, and the one it is (1000 K10): those in use whose
 * manifests name either half's point (or that give the page's half, where the host has not said the manifest yet), in
 * the host's order; the chosen where it is among them, else the first. The host chooses the same way (its features.ts'
 * folderTextFrom), so the file tree and the compile ask one feature; a half it does not fill gives none.
 */
export function folderTextFrom(status: readonly FeatureStatus[], inUse: (s: FeatureStatus) => boolean, pageProviders: readonly string[], chosen?: string): { candidates: string[]; used: string | undefined } {
  const candidates = status.filter((s) => inUse(s) && (pageProviders.includes(s.id) || FOLDER_TEXT_POINTS.some((point) => namesPoint(s.points, point)))).map((s) => s.id);
  return { candidates, used: chosenOf(candidates, chosen, (id) => id) };
}

/**
 * What a part asking for a slot is given (`ctx.provider(slot)`, SlotProvided) from its provider's contribution: the
 * function itself where the point's contract is one (`citing`, `openLink`, `folderText`), asked as its member; else the
 * contribution.
 */
export function slotProvided<K extends keyof SlotProvided>(slot: K, given: SlotContribution<K> | null): SlotProvided[K] | null {
  if (!given) return null;
  const fn = (given as unknown as { [name: string]: unknown })[slot];
  if (slot === 'citing' || slot === 'openLink' || slot === 'folderText') return typeof fn === 'function' ? ((...args: unknown[]) => (fn as (...a: unknown[]) => unknown).apply(given, args)) as SlotProvided[K] : null;
  return given as SlotProvided[K];
}

/** A feature's settings panels, the first for each place it draws one. */
export function settingsOf(active: ActiveFeature | null | undefined): { [place in SettingsPanelPlace]?: SettingsPanel } {
  const out: { [place in SettingsPanelPlace]?: SettingsPanel } = {};
  if (!active) return out;
  for (const panel of ownTo(active, SHELL_SETTINGS)) if (!out[panel.place]) out[panel.place] = panel;
  return out;
}

/**
 * The tabs of the features in use, by what they show, each by its feature's id and its own (`feature:id`): folders'
 * views and pages (`shell.tabs`), and the surfaces that draw documents (`shell.document-surface`, 0434 §5).
 */
export function tabsOf(inUse: readonly ActiveFeature[]): { folders: { active: ActiveFeature; view: FolderTab; key: string }[]; pages: { active: ActiveFeature; page: PageTab; key: string }[]; documents: { active: ActiveFeature; tab: DocumentSurface; key: string }[] } {
  const folders: { active: ActiveFeature; view: FolderTab; key: string }[] = [];
  const pages: { active: ActiveFeature; page: PageTab; key: string }[] = [];
  const documents: { active: ActiveFeature; tab: DocumentSurface; key: string }[] = [];
  for (const { active, value: tab } of contributedTo(inUse, SHELL_TABS_2)) {
    if (tab.shows === 'folder') folders.push({ active, view: tab, key: `${active.feature.id}:${tab.id}` });
    else if (tab.shows === 'page') pages.push({ active, page: tab, key: `${active.feature.id}:${tab.id}` });
  }
  for (const { active, value: tab } of contributedTo(inUse, SHELL_DOCUMENT_SURFACE)) {
    if (typeof tab.mount === 'function') documents.push({ active, tab, key: `${active.feature.id}:${tab.id}` });
  }
  return { folders, pages, documents };
}

/**
 * The component Settings is opened at where no surface in use opens a document (0423 §2, 0613 §4.8): of the features
 * not in use whose manifests name `shell.document-surface`, Kuraa's own first, as their manifests are listed (its editor
 * first), then the others as the host lists them; none where none does. Not the core's own idea of which that is.
 */
export function surfaceToTurnOn(status: readonly FeatureStatus[], inUse: ReadonlySet<string>, own: readonly string[], pointsOf: (s: FeatureStatus) => FeaturePoints | undefined = (s) => s.points): string | null {
  const rank = (id: string) => (own.includes(id) ? own.indexOf(id) : own.length);
  const naming = status.filter((s) => !inUse.has(s.id) && namesPoint(pointsOf(s), SHELL_DOCUMENT_SURFACE.id));
  return [...naming].sort((a, b) => rank(a.id) - rank(b.id))[0]?.id ?? null;
}
