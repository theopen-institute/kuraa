// The shell's surfaces (0417 §2, 0418 §5): what the features in use contribute to `shell.surfaces`, read once for
// each change in what is in use, each checked as its feature comes into use. A surface refused (its id not its
// feature's, or taken; its place not one there is; its command one of its feature's own) is said in the console and
// in Settings › Components, as keys refused are. Pure, but for the narrow forms' media queries.
import { SHELL_MENUS, SHELL_SURFACES, pointKey, surfaceIdOf, type FeaturePoints, type Surface, type SurfaceNarrow, type SurfacePlace } from '@kuraa/feature-kit/client';
import { namesPoint, providesPoint } from './features.js';
import { shellOf } from './shellPoints.js';
import { COMPACT_QUERY, ONE_PANE_QUERY } from './navColumn.js';
import type { ActiveFeature } from './features.js';

/** A surface in use: the feature in use whose it is, and the surface. */
export interface PlacedSurface {
  active: ActiveFeature;
  surface: Surface;
}

/** What is refused of a feature's, in words, for Settings › Components (and the console). */
export interface Refusal {
  feature: string;
  text: string;
}

const REGIONS = new Set(['navigation', 'side', 'beside', 'foot']);
const LAYERS = new Set(['dialog', 'over', 'over-editor']);
const NARROW = new Set(['drawer', 'sheet', 'full', 'hidden']);

/** Whether a place is one the shell has. */
export const isPlace = (p: unknown): p is SurfacePlace => {
  if (!p || typeof p !== 'object') return false;
  const { region, layer } = p as { region?: unknown; layer?: unknown };
  return (typeof region === 'string' && REGIONS.has(region) && layer === undefined) || (typeof layer === 'string' && LAYERS.has(layer) && region === undefined);
};

/** A place in words, for what is said of it: `the navigation region`, `the dialog layer`. */
export const placeName = (p: SurfacePlace): string => (p.region ? `the ${p.region} region` : `the ${p.layer} layer`);

/**
 * The surfaces of the features in use, in their order, and what is refused. A feature's are read only where its
 * manifest names `shell.surfaces` (0403), but where the host has not said its manifest yet (`assumed`: navigation drawn
 * as the page starts, before the host has said how features stand).
 */
export function readSurfaces(inUse: readonly ActiveFeature[], assumed = false): { surfaces: PlacedSurface[]; refused: Refusal[] } {
  const surfaces: PlacedSurface[] = [];
  const refused: Refusal[] = [];
  const taken = new Map<string, string>();
  for (const active of inUse) {
    const id = active.feature.id;
    const own = (active.feature.contributes ?? []).filter((c) => c.point.id === SHELL_SURFACES.id);
    if (!own.length) continue;
    const points: FeaturePoints | undefined = active.status.points;
    if (!(assumed && !points) && !namesPoint(points, SHELL_SURFACES.id)) {
      refused.push({ feature: id, text: `its surfaces are not used: its manifest does not name ${SHELL_SURFACES.id} ("uses": { "${SHELL_SURFACES.id}": "1.0" })` });
      continue;
    }
    for (const c of own) {
      if (c.point.version !== SHELL_SURFACES.version) {
        refused.push({ feature: id, text: `a surface written for ${pointKey(c.point)}, which this shell does not offer (it offers ${pointKey(SHELL_SURFACES)}): not used` });
        continue;
      }
      const s = c.contribution as Surface | undefined;
      const problem = surfaceProblem(id, s, active, taken);
      if (problem) {
        refused.push({ feature: id, text: problem });
        continue;
      }
      taken.set(s!.id, id);
      surfaces.push({ active, surface: s! });
    }
  }
  return { surfaces, refused };
}

/** What is wrong with a surface, in words, or null. */
function surfaceProblem(feature: string, s: Surface | undefined, active: ActiveFeature, taken: ReadonlyMap<string, string>): string | null {
  if (!s || typeof s !== 'object' || typeof s.id !== 'string' || typeof s.mount !== 'function') return 'it contributes a surface that is not one (an id, a label, a place and mount)';
  if (!surfaceIdOf(feature, s.id)) return `its surface "${s.id}" is not named by its own id (${feature}, or ${feature}.…): not used`;
  const by = taken.get(s.id);
  if (by) return `its surface "${s.id}" is ${by === feature ? 'given twice' : `the feature ${by}'s already`}: not used`;
  if (typeof s.label !== 'string' || !s.label.trim()) return `its surface "${s.id}" has no label: not used`;
  if (!isPlace(s.place)) return `its surface "${s.id}" is placed where the shell has no place (a region: navigation, side, beside, foot; or a layer: dialog, over, over-editor): not used`;
  if (s.narrow !== undefined && !NARROW.has(s.narrow)) return `its surface "${s.id}" has no narrow form "${String(s.narrow)}" (drawer, sheet, full or hidden): not used`;
  // The points it offers (0418 §5), each its feature's manifest's to provide (where the host has said the manifest).
  const unprovided = (s.offers ?? []).filter((p) => active.status.points && !providesPoint(active.status.points, p));
  if (unprovided.length) return `its surface "${s.id}" offers ${unprovided.map(pointKey).join(', ')}, which its manifest does not provide: not used`;
  const command = s.opens ? surfaceCommand(s) : null;
  if (command !== null && shellOf(active, SHELL_MENUS).some((m) => (m?.commands ?? []).some((c) => c.id === command))) return `its surface "${s.id}" opens by the command "${command}", which is one of its own commands already: not used`;
  return null;
}

/** The id of the command the shell makes for a surface that has `opens`, among its feature's: `open` for `quickopen.open`. */
export function surfaceCommand(s: Surface): string {
  if (s.opens?.command) return s.opens.command;
  const dot = s.id.indexOf('.');
  return dot < 0 ? s.id : s.id.slice(dot + 1);
}

/**
 * A surface's narrow form, where not said, by its place (0417 §2): a drawer in navigation, a sheet in the columns; in
 * the layer, none (as on a computer).
 */
export function narrowForm(s: Surface): SurfaceNarrow | null {
  if (s.narrow) return s.narrow;
  if (s.place.region === 'navigation') return 'drawer';
  if (s.place.region) return 'sheet';
  return null;
}

/** The media query a narrow form is used at (0294's widths): a sheet below 900px, the rest at a phone's 700px. */
export const narrowQuery = (form: SurfaceNarrow): string => (form === 'sheet' ? ONE_PANE_QUERY : COMPACT_QUERY);

/** Whether a surface's narrow form is in use now (the window as narrow as its form is for). */
export function isNarrow(s: Surface): boolean {
  const form = narrowForm(s);
  return !!form && typeof matchMedia === 'function' && matchMedia(narrowQuery(form)).matches;
}

/** The frame's role by its place (0417 §2: the shell's), or the surface's own. */
export function frameRole(s: Surface): string {
  if (s.role) return s.role;
  if (s.place.region === 'navigation') return 'navigation';
  if (s.place.region) return 'complementary';
  return s.place.layer === 'dialog' ? 'dialog' : 'region';
}
