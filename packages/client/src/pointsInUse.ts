// The contributions of the features in use to the page's points that the core reads (0417 §1, §6; step 4): the
// editor's, the views of shown files', the sidebar's views and file marks. Each consumer reads a point here, never a
// feature 4 member: a feature's own contributions (`contributes`), where its manifest names the point and in the
// point's major, and what its feature 4 members are as contributions (feature4Editor.ts), until the last page half is
// moved. A contribution refused is said in the console and in Settings › Components, as the shell's surfaces are.
import { KURAA_FILE_MARKS, pointKey, type ExtensionPoint, type FeaturePoints } from '@kuraa/feature-kit/client';
import { EDITOR_FOOTER, EDITOR_OVER_TITLE, EDITOR_PLUGINS, EDITOR_UNDER_TITLE, SHOWN_PLACES } from '@kuraa/editor/contract';
import { SIDEBAR_VIEWS } from '@kuraa/sidebar/contract';
import { namesPoint, type ActiveFeature } from './features.js';
import { feature4Contributions } from './feature4Editor.js';
import type { Refusal } from './surfaces.js';

/** A contribution in use: the feature in use whose it is, and what it gives. */
export interface InUse<T> {
  active: ActiveFeature;
  value: T;
}

/** The points read here, for what is refused of them. */
export const READ_POINTS: readonly ExtensionPoint[] = [EDITOR_PLUGINS, EDITOR_OVER_TITLE, EDITOR_UNDER_TITLE, EDITOR_FOOTER, SHOWN_PLACES, SIDEBAR_VIEWS, KURAA_FILE_MARKS];

/**
 * Why a feature's own contributions to a point are not used, in words, or null: its manifest does not name the point
 * (where the host has said its manifest), or they were written for another major.
 */
function refusal(active: ActiveFeature, point: ExtensionPoint): string | null {
  const own = (active.feature.contributes ?? []).filter((c) => c.point.id === point.id);
  if (!own.length) return null;
  const points: FeaturePoints | undefined = active.status.points;
  if (points && !namesPoint(points, point.id)) return `its contributions to ${point.id} are not used: its manifest does not name it ("uses": { "${point.id}": "${point.version}.0" })`;
  const other = own.find((c) => c.point.version !== point.version);
  if (other) return `a contribution written for ${pointKey(other.point)}, which this Kuraa does not offer (it offers ${pointKey(point)}): not used`;
  return null;
}

/** A feature's own contributions to a point that are used: none where they are refused. */
function ownTo<T>(active: ActiveFeature, point: ExtensionPoint<T>): T[] {
  if (refusal(active, point)) return [];
  return (active.feature.contributes ?? []).filter((c) => c.point.id === point.id && c.contribution !== undefined).map((c) => c.contribution as T);
}

/** What the features in use contribute to a point, in their order: each feature's own, then its feature 4 members'. */
export function contributedTo<T>(features: readonly ActiveFeature[], point: ExtensionPoint<T>): InUse<T>[] {
  return features.flatMap((active) => [...ownTo(active, point), ...feature4Contributions(active, point)].map((value) => ({ active, value })));
}

/** Whether a feature in use contributes to a point (its own, or a feature 4 member's). */
export const contributes = (active: ActiveFeature, point: ExtensionPoint): boolean => contributedTo([active], point).length > 0;

/** What is refused of the features' contributions to the points read here, in words. */
export function pointRefusals(features: readonly ActiveFeature[]): Refusal[] {
  return features.flatMap((active) => READ_POINTS.flatMap((point) => {
    const text = refusal(active, point);
    return text ? [{ feature: active.feature.id, text }] : [];
  }));
}
