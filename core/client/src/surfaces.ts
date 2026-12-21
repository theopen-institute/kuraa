// The shell's surfaces (0417 §2, 0418 §5): what the features in use contribute to `shell.surfaces`, read once for
// each change in what is in use, each checked as its feature comes into use. A surface refused (its id not its
// feature's, or taken; its place not one there is; its command one of its feature's own) is said in the console and
// in Settings › Components, as keys refused are. Pure, but for the narrow forms' media queries.
import { SHELL_MENUS_2, SHELL_SURFACES_2, pointKey, surfaceIdOf, type OpenDocumentFields, type DocumentVersion, type FeatureState, type OpenDocument, type Surface, type SurfaceNarrow, type SurfacePlace } from '@kuraa-writer/page-kit';
import type { FileIcon } from '@kuraa-writer/kernel';
import type { EditorView } from 'prosemirror-view';
import { providesPoint } from './features.js';
import { ownTo, refusal } from './pointsInUse.js';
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
 * The surfaces of the features in use, in their order, and what is refused. A feature's are read as every point's are
 * (pointsInUse.ts): only where its manifest names `shell.surfaces` (0403), where the host has said its manifest (before,
 * as navigation is drawn as the page starts, they are taken), and of its major.
 */
export function readSurfaces(inUse: readonly ActiveFeature[]): { surfaces: PlacedSurface[]; refused: Refusal[] } {
  const surfaces: PlacedSurface[] = [];
  const refused: Refusal[] = [];
  const taken = new Map<string, string>();
  for (const active of inUse) {
    const id = active.feature.id;
    const own = active.feature.contributes.filter((c) => c.point.id === SHELL_SURFACES_2.id);
    if (!own.length) continue;
    const why = refusal(active, SHELL_SURFACES_2);
    if (why) {
      refused.push({ feature: id, text: why });
      continue;
    }
    for (const c of own) {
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
  const command = s.opens ? surfaceCommand(s, feature) : null;
  if (command !== null && ownTo(active, SHELL_MENUS_2).some((m) => (m.commands ?? []).some((c) => c.id === command))) return `its surface "${s.id}" opens by the command "${command}", which is one of its own commands already: not used`;
  return null;
}

/**
 * The id of the command the shell makes for a surface that has `opens`, among its feature's: `open` for `quickopen.open`,
 * `panel` for `acme.words.panel` (the feature's id whole, its publisher's with it); its feature's id, for one named by it alone.
 */
export function surfaceCommand(s: Surface, feature: string): string {
  if (s.opens?.command) return s.opens.command;
  return s.id === feature ? s.id : s.id.slice(feature.length + 1);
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

/**
 * Where a surface is drawn by the panel machinery (FeaturePanel.vue, 0417 step 4d): `side` beside the document (the
 * region `beside`), `inspector` the right-hand column (`side`), `over` over the document's top left, `dialog` over the
 * whole page, modal, and `foot` a strip at the page's foot.
 */
export type PanelPlace = 'side' | 'over' | 'dialog' | 'foot' | 'inspector';

/**
 * A surface placed as a panel (`surface:<id>` among its feature's): what the panel machinery draws, made once for the
 * surface. Its frame (SurfaceFrame) is made from what the panel is given (PanelFrame).
 */
export interface SurfacePanel {
  /** `surface:<id>`. */
  id: string;
  label: string;
  /** About the open document (closed while none is open), or the workspace. */
  about: 'document' | 'workspace';
  /** Open beside a file shown as it is too (a PDF). */
  shown?: boolean;
  /** Open while a version of the document is shown in its place. */
  versions?: boolean;
  place: PanelPlace;
  /** A workspace's with one is offered as a button where navigation is. */
  icon?: FileIcon;
  mount(element: HTMLElement, panel: PanelFrame): () => void;
}

/** What the panel machinery gives a panel of where it is drawn: the open document, being asked again, held open, closed. */
export interface PanelFrame {
  /** The open document's path, if one is open (it changes: onDocument says when). */
  path(): string | null;
  /** The open document's live view, while it is open and ready. */
  view(): EditorView | null;
  /** The open document's state for the feature, while it is open. */
  state(): FeatureState | null;
  /** The open document as its surface gave it (0423 §3), while it is open and no version is shown in its place. */
  open(): OpenDocument | null;
  /** Be told when the open document changes: another is opened, it is edited, its state changes. Returns how to stop. */
  onDocument(fn: () => void): () => void;
  /** When the open document was last written, and how many edits made here have not reached the host yet (0089). */
  document(): { path: string; writtenAt: string | null; unsynced: number } | null;
  /** Be told each time it is asked for: once as it opens, and again while open. Returns how to stop. */
  onAsk(fn: () => void): () => void;
  /** The open document's header (0094), where its format has one and it is open and ready. */
  header(): OpenDocumentFields | null;
  close(): void;
  /** A dialog's (0092): while held, Escape and a click outside do not close it. */
  holdOpen(hold: boolean): void;
  /** Show a version of the open document in its place (0317); null, the document again. */
  showVersion(version: DocumentVersion | null): void;
  /** The version of the open document shown in its place (its id), if one is. */
  shownVersion(): string | null;
}
