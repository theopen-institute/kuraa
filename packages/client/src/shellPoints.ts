// The shell's points beside its surfaces (0417 §1, step 4b): what the features in use contribute to `shell.menus`,
// `shell.settings`, `shell.tabs` and `shell.providers`, which is all the shell reads of them. A feature's are its own
// contributions to the point (`contribute`; `contributeOpened`, made once from its context, for a feature 4 page half
// whose contribution needs it), used only where its manifest names the point (0403), as surfaces are; and its feature 4
// members, as contributions (feature4Shell.ts), until the last page half is moved. One written for another version of
// a point, or not named by its manifest, is refused, said in the console and in Settings › Components.
//
// The providers are slots (§7): one contribution at a time, the first feature in use that provides it, until Settings
// chooses (step 5). Where the core asks each in turn until one answers (a link, a menu drawn, a folder's text), it
// still does.
import { SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_TABS, pointKey, type ClientFeature, type Contribution, type ExtensionPoint, type FolderTab, type PageTab, type ProviderSlot, type SettingsPanel, type SettingsPanelPlace, type ShellProviders, type ThemeEditorPanel } from '@kuraa/feature-kit/client';
import { feature4Shell, feature4Static } from './feature4Shell.js';
import { namesPoint, type ActiveFeature } from './features.js';
import type { Refusal } from './surfaces.js';

/** The shell's points this page reads of features, beside `shell.surfaces` (surfaces.ts). */
export const SHELL_POINTS: readonly ExtensionPoint[] = [SHELL_MENUS, SHELL_SETTINGS, SHELL_TABS, SHELL_PROVIDERS];

/** Each feature in use's contributions as made: its feature 4 members', and those made from its context. */
const made = new WeakMap<ActiveFeature, { adapted: Contribution[]; opened: Map<Contribution, unknown> }>();

function madeFor(active: ActiveFeature) {
  let m = made.get(active);
  if (!m) {
    m = { adapted: feature4Shell(active.feature, active.ctx), opened: new Map() };
    made.set(active, m);
  }
  return m;
}

/** Its own contributions to a point, by id: those to its major, and those to another (refused). */
const ownTo = (feature: ClientFeature, point: ExtensionPoint) => (feature.contributes ?? []).filter((c) => c.point.id === point.id);

/**
 * What a feature in use contributes to one of the shell's points, in its order: its own, where its manifest names the
 * point and they are of its version, then its feature 4 members'.
 */
export function shellOf<T>(active: ActiveFeature, point: ExtensionPoint<T>): T[] {
  const m = madeFor(active);
  const out: T[] = [];
  if (namesPoint(active.status.points, point.id)) {
    for (const c of ownTo(active.feature, point)) {
      if (c.point.version !== point.version) continue;
      if (!c.opened) {
        out.push(c.contribution as T);
        continue;
      }
      // Made once from its own context, the first time it is read (one that fails is said, and left out).
      if (!m.opened.has(c)) {
        let value: unknown;
        try {
          value = c.opened(active.ctx as never);
        } catch (e) {
          console.error(`[kuraa] the feature ${active.feature.id} could not make its contribution to ${pointKey(point)}`, e);
        }
        m.opened.set(c, value);
      }
      const value = m.opened.get(c);
      if (value) out.push(value as T);
    }
  }
  for (const c of m.adapted) if (c.point.id === point.id) out.push(c.contribution as T);
  return out;
}

/** What is refused of the features' contributions to the shell's points, in words (as surfaces' are). */
export function shellRefusals(inUse: readonly ActiveFeature[]): Refusal[] {
  const out: Refusal[] = [];
  for (const active of inUse) {
    for (const point of SHELL_POINTS) {
      const own = ownTo(active.feature, point);
      if (!own.length) continue;
      if (!namesPoint(active.status.points, point.id)) {
        out.push({ feature: active.feature.id, text: `its contributions to ${point.id} are not used: its manifest does not name ${point.id} ("requires": { "${point.id}": "${point.version}.0" })` });
        continue;
      }
      for (const c of own) {
        if (c.point.version !== point.version) out.push({ feature: active.feature.id, text: `a contribution written for ${pointKey(c.point)}, which this shell does not offer (it offers ${pointKey(point)}): not used` });
      }
    }
  }
  return out;
}

/** The features in use that fill a slot (0417 §7), in their order: the first is the one used, where one is. */
export function providersFor<K extends ProviderSlot>(inUse: readonly ActiveFeature[], slot: K): { active: ActiveFeature; given: ShellProviders & Required<Pick<ShellProviders, K>> }[] {
  return inUse.flatMap((active) => shellOf(active, SHELL_PROVIDERS)
    .filter((given): given is ShellProviders & Required<Pick<ShellProviders, K>> => !!given && given[slot] !== undefined)
    .map((given) => ({ active, given })));
}

/** A feature's settings panels, the first for each place it draws one. */
export function settingsOf(active: ActiveFeature | null | undefined): { [place in SettingsPanelPlace]?: SettingsPanel } {
  const out: { [place in SettingsPanelPlace]?: SettingsPanel } = {};
  if (!active) return out;
  for (const panel of shellOf(active, SHELL_SETTINGS)) if (panel && !out[panel.place]) out[panel.place] = panel;
  return out;
}

/** The tabs of the features in use, by what they show, each by its feature's id and its own (`feature:id`). */
export function tabsOf(inUse: readonly ActiveFeature[]): { folders: { active: ActiveFeature; view: FolderTab; key: string }[]; pages: { active: ActiveFeature; page: PageTab; key: string }[] } {
  const folders: { active: ActiveFeature; view: FolderTab; key: string }[] = [];
  const pages: { active: ActiveFeature; page: PageTab; key: string }[] = [];
  for (const active of inUse) {
    for (const tab of shellOf(active, SHELL_TABS)) {
      if (tab?.shows === 'folder') folders.push({ active, view: tab, key: `${active.feature.id}:${tab.id}` });
      else if (tab?.shows === 'page') pages.push({ active, page: tab, key: `${active.feature.id}:${tab.id}` });
    }
  }
  return { folders, pages };
}

/**
 * A loaded page half's theme editor (0212), in use or not (Settings › You, with a workspace open or none): one it
 * contributes as it is (not made from a context, as it may be in use nowhere), or its feature 4 member. Its manifest
 * is not asked, as none may have been said where no workspace is open.
 */
export function themeEditorOf(feature: ClientFeature): ThemeEditorPanel | null {
  const given = [...ownTo(feature, SHELL_PROVIDERS).filter((c) => c.point.version === SHELL_PROVIDERS.version && !c.opened), ...feature4Static(feature)];
  for (const c of given) {
    const editor = (c.contribution as ShellProviders | undefined)?.themeEditor;
    if (editor) return editor;
  }
  return null;
}
