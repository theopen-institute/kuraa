// A surface (0417 §2, 0418 §5): whatever the shell places, in a region of the window or in its layer. The shell keeps
// the frame: where it is, focus given as it opens and returned as it closes, one transient at a time in a layer and
// Escape closing it, the keys that open it checked against the one keyboard map, its narrow form on a small screen,
// and the frame's role and label. Everything inside the frame is the surface's own, drawn into the element `mount` is
// given, as every contribution is drawn.
//
// A surface is a contribution to the shell's point, `shell.surfaces` (`contribute(SHELL_SURFACES, { … })`), and the
// manifest of the feature contributing it requires the point (`"requires": { "shell.surfaces": "1.0" }`). It is opened by its
// keys (`opens`), or by any page half with `ctx.window.open(id, arg)`.
import type { EditorView } from 'prosemirror-view';
import { extensionPoint, type ExtensionPoint } from './extensions.js';
import type { Json } from './index.js';
import type { DocumentHeader, FeatureClientContext, FeatureState, LayoutContext } from './client.js';
import type { WindowClosing } from './window.js';

/**
 * A region of the window (0417 §2): `navigation`, the column at the left (the sidebar), one surface at a time;
 * `side`, the right-hand column (the inspector's); `beside`, next to the open document (today's side panels). A
 * surface in a region stays until it is closed. @since shell.surfaces 1.0
 */
export type SurfaceRegion = 'navigation' | 'side' | 'beside';

/**
 * A place in the window's layer, for what comes and goes (0417 §2): `dialog`, over the whole page, modal (quick open);
 * `over`, over the open document's top left (the Outline's); `over-editor`, over an editor's top right, each editor
 * its own (find's bar). One surface at a time in each: one opened closes the one before. @since shell.surfaces 1.0
 */
export type SurfaceLayer = 'dialog' | 'over' | 'over-editor';

/** Where the shell places a surface: in a region, or in the layer. @since shell.surfaces 1.0 */
export type SurfacePlace = { region: SurfaceRegion; layer?: never } | { layer: SurfaceLayer; region?: never };

/**
 * A surface's form on a small screen (0294's widths), which the shell uses where the window is that narrow:
 *
 * - `drawer`: drawn out from the window's left edge over the page, at a phone's width (700px and less);
 * - `sheet`: a sheet over the page's lower part, as wide as the page, below 900px;
 * - `full`: the whole window, at a phone's width;
 * - `hidden`: not shown at a phone's width (navigation's own menu stands in for one in `navigation`).
 *
 * Where not said: a drawer in `navigation`, a sheet in `side` and `beside`, and in the layer as on a computer.
 * @since shell.surfaces 1.0
 */
export type SurfaceNarrow = 'drawer' | 'sheet' | 'full' | 'hidden';

/** How a surface is opened by its keys: a command the shell makes for it. @since shell.surfaces 1.0 */
export interface SurfaceOpens {
  /**
   * The command's id among its feature's commands (a menu names it as `{ command }`): the surface's id after its
   * feature's where not said (`open`, for `quickopen.open`; the feature's id, for a surface named by it alone). Not one
   * of the feature's own `commands`.
   */
  command?: string;
  /**
   * Its keys, as key bindings write them ('Mod-p'): checked against the one keyboard map as the feature comes into
   * use, and refused where something else has them already (the app, a format's editor, another feature), which
   * Settings › Components says.
   */
  keys?: string;
  /** What the shortcuts sheet says its keys do: its label where not said; false: not listed. */
  help?: string | false;
  /** Whether its keys close it while it is open (true where not said). False: opened again (`onShown`). */
  toggle?: boolean;
}

/**
 * The frame the shell keeps around a surface, as the surface is given it. What a frame in a region or a layer has of
 * its own: the navigation region's, the core's navigation (`navigation`); the over-editor layer's, its editor
 * (`editor`). @since shell.surfaces 1.0
 */
export interface SurfaceFrame {
  /** The surface's id. */
  readonly id: string;
  /** What it was last opened with (`ctx.window.open(id, arg)`); undefined, opened by its keys, or in a region. */
  arg(): Json | undefined;
  /**
   * Be told when it is opened again while it is open (its keys where it does not toggle, `ctx.window.open`), with what
   * it was opened with; in the navigation region, when navigation is shown again after being put away. Returns how to
   * stop.
   */
  onShown(fn: (arg: Json | undefined) => void): () => void;
  /** Closed now, by the surface itself (its ×, a choice made): focus given back. In `navigation`: put away. */
  close(): void;
  /** Whether its narrow form is in use now (the window is as narrow as its form is for). */
  narrow(): boolean;
  /** The editor it is over, in the over-editor layer; null elsewhere. */
  readonly editor: EditorView | null;
  /**
   * The core's navigation, in the navigation region (the workspace, its connection, the core's menus, the views,
   * putting navigation away; what a layout was given beside its feature's context); null elsewhere.
   */
  readonly navigation: NavigationRegion | null;
  /**
   * The open document, for a surface beside it or over it (`side`, `beside`, `over`, `dialog`: what a panel was told of
   * it); null in navigation and over an editor, which have their own.
   */
  readonly document: SurfaceDocument | null;
}

/**
 * The open document as a surface beside it is told of it (0417 §2: what a panel was given): its path, its live view
 * and header, its feature's state in it, and being told when it changes. @since shell.surfaces 1.0
 */
export interface SurfaceDocument {
  /** The open document's path, if one is open (it changes: `onDocument` says when). */
  path(): string | null;
  /** Its live view, while it is open and ready. */
  view(): EditorView | null;
  /** Its header (its front matter, 0094), where its format has one and it is ready; changing it is an edit as any. */
  header(): DocumentHeader | null;
  /** The surface's feature's state in it (its room's), while it is open. */
  state(): FeatureState | null;
  /**
   * It as the page follows it, while one is open (0089): when it was last written to its file, and how many edits
   * made here have not reached the host yet.
   */
  written(): { path: string; writtenAt: string | null; unsynced: number } | null;
  /** Be told when it changes: another is opened, it is edited, its state changes. Returns how to stop. */
  onDocument(fn: () => void): () => void;
}

/** What the core gives a surface in the navigation region: a layout's context without its feature's own. @since shell.surfaces 1.0 */
export type NavigationRegion = Omit<LayoutContext, keyof FeatureClientContext>;

/**
 * What a surface draws, into the element of its frame, and how to stop: told how it closed (`escape`, `away`: the
 * shell closed it, its editor gone, another opened in the layer as `replaced`; `done`: its own `close`), once it is off
 * the page and focus is back where the shell gives it. A transient surface is drawn each time it opens; one in a
 * region, while it is in place. @since shell.surfaces 1.0
 */
export type SurfaceMount = (element: HTMLElement, surface: SurfaceFrame, ctx: FeatureClientContext) => ((how: WindowClosing) => void) | void;

/** A surface (0417 §2): a contribution to `shell.surfaces`. @since shell.surfaces 1.0 */
export interface Surface {
  /**
   * Its id, as `ctx.window.open` names it: its feature's id (`quickopen`, `sidebar`), or that, a dot, and a name of its
   * own (`find.bar`). One id is one surface: a second by the same id is refused.
   */
  id: string;
  /** What it is called: the frame's label for a screen reader, its command's name, the shortcuts sheet's line. */
  label: string;
  place: SurfacePlace;
  /** Its keys, and the command that opens it. Without: opened by `ctx.window.open` alone (or in place, in a region). */
  opens?: SurfaceOpens;
  /** Its form on a small screen. */
  narrow?: SurfaceNarrow;
  /**
   * The frame's role where its place's is not what it is ('search', for find's bar). Its place's: `navigation` in the
   * navigation region, `complementary` in `side` and `beside`, `dialog` in the dialog layer, `region` over the document
   * or an editor.
   */
  role?: string;
  /**
   * What it is about: the open document (`document`), shown only while one is open and its command done only then, as
   * a document's panel was; or the workspace (`workspace`, where not said), shown with or without one.
   */
  about?: 'workspace' | 'document';
  /**
   * The points it offers (0418 §5), declared in its feature's `/contract`, which other components contribute to: each
   * provided by its feature's manifest.
   */
  offers?: readonly ExtensionPoint[];
  /**
   * Drawn into its frame's element, given the frame and its feature's own context (`ctx`, while page halves are
   * `defineClientFeature`'s, whose contributions are made before any context; feature 5.0's step 4 gives it from
   * `definePage`'s closure instead).
   */
  mount: SurfaceMount;
}

/** The shell's surfaces (0417 §2), version 1: a feature contributes one with `contribute(SHELL_SURFACES, …)`. @since shell.surfaces 1.0 */
export const SHELL_SURFACES = extensionPoint<Surface>('shell.surfaces', 1);

/** Whether an id is one a feature may give a surface: its own, or its own, a dot, and a name. */
export const surfaceIdOf = (feature: string, id: string): boolean =>
  id === feature || (id.startsWith(`${feature}.`) && /^[a-z][a-z0-9-]{0,40}$/.test(id.slice(feature.length + 1)));
