import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { Shape } from '../format-kit/shapes.js';

/** What a component defines (`shapes.definitions` 1.x): its shapes, each as its author wrote it. @since shapes.definitions 1.0 */
interface ShapeDefinitions {
    shapes: readonly unknown[];
}
/** `shapes.definitions` 1.x, a contribution point: `contribute(SHAPE_DEFINITIONS, { shapes: [parse(yaml), …] })`. @since shapes.definitions 1.0 */
declare const SHAPE_DEFINITIONS: _kuraa_writer_feature_kit.ContributionPoint<ShapeDefinitions>;
/** The folder a workspace writes its shapes in, one file each (`<id>.yml`). @since shapes.definitions 1.1 */
declare const WORKSPACE_SHAPES = ".kuraa/shapes";
/** A shape as given: by a component (`from`, its id), or written in the workspace (`from: 'workspace'`, and its `file`). */
interface ShapeGiven {
    from: string;
    value: unknown;
    /** The workspace file it is written in (`.kuraa/shapes/<id>.yml`). @since shapes.definitions 1.1 */
    file?: string;
}
/** What will not do in a shape given: where it came from (and its file), the shape's id where it has one, and what. */
interface ShapeProblem {
    from: string;
    shape: string | null;
    says: string;
    /** The workspace file it is written in. @since shapes.definitions 1.1 */
    file?: string;
}
/**
 * A shape that `extends` another, as written, laid over its base as written (§3, step 4): what it says replaces the
 * base's (its body, guard, and what it applies to); its fields and parts are the base's with its own added, one of a
 * base's name in place of the base's, and one given as nothing (`notes: null`) taken away. Its id and version are its
 * own, and its name, where it gives one. @since shapes.definitions 1.1
 */
declare function extendShape(base: Record<string, unknown>, own: Record<string, unknown>): Record<string, unknown>;
/**
 * The shapes given, read: each by its id, and what will not do in each. The components' come first, the first given
 * for an id kept and any other said. One written in the workspace with a component's id is refused, never preferred
 * (§9): to change a component's shape for a project, the workspace's `extends` it under an id of its own. One that
 * `extends` another is read laid over it (`extendShape`); one whose base is not there, or that comes back to itself, is
 * left out and said. A shape whose id or body cannot be read is left out.
 */
declare function readShapes(given: readonly ShapeGiven[]): {
    shapes: Map<string, Shape>;
    problems: ShapeProblem[];
};
/** The shapes a shape extends, nearest first. @since shapes.definitions 1.1 */
declare function basesOf(shapes: ReadonlyMap<string, Shape>, id: string): string[];
/**
 * The shapes, by id, that apply to a document (its path, its header's fields, its type's id), in the order given. One
 * extended by another that applies to it too is left out: the extension takes its place there (§9).
 */
declare function shapesOf(shapes: ReadonlyMap<string, Shape>, doc: {
    path: string;
    fields: Record<string, unknown>;
    type?: string;
}): Shape[];
/**
 * `shapes.workspace` 1.x, a service the Shapes component's host part offers: the shapes in effect in the workspace, the
 * components' and its own, read and laid over what they extend (`readShapes`), so that a component reading its own
 * kinds (Khaani's concept maps) reads them as the workspace changed them. @since shapes.workspace 1.0
 */
interface ShapesService {
    /** The shapes, by id, as they are now. */
    shapes(): Promise<ReadonlyMap<string, Shape>>;
    /**
     * The folders whose documents are set aside (0591 §3: templates folders), as the components in use give them to
     * `shapes.set-aside`: not documents of their shapes anywhere else (`inFolders`). @since shapes.workspace 1.1
     */
    setAside?(): Promise<readonly string[]>;
    /**
     * The shapes a document may be begun from by name (0591 §2): those written in the workspace that apply to documents
     * by a field's value, each its id and name. @since shapes.workspace 1.1
     */
    startable?(): Promise<readonly {
        id: string;
        name: string;
    }[]>;
    /**
     * The text a new document at `path` begins with (0591 §1): of the shape named, with the field it applies by in its
     * header; or, none named, of the first shape applying to it by its folder or type that requires anything. Its
     * required fields and parts, as its type writes them, no title; null for nothing. @since shapes.workspace 1.1
     */
    starter?(path: string, shape?: string): Promise<string | null>;
}
/** `shapes.workspace` 1.x, a service point: `ctx.service(SHAPES_SERVICE)`, on the host. @since shapes.workspace 1.0 */
declare const SHAPES_SERVICE: _kuraa_writer_feature_kit.ServicePoint<ShapesService>;
/**
 * What a component sets aside (`shapes.set-aside` 1.x, 0591 §3): folders whose documents are not documents of their
 * shapes elsewhere (a templates folder's), though still checked where they are open. @since shapes.set-aside 1.0
 */
interface ShapesSetAside {
    folders(): Promise<readonly string[]> | readonly string[];
}
/** `shapes.set-aside` 1.x, a contribution point: `contribute(SET_ASIDE, { folders })`. @since shapes.set-aside 1.0 */
declare const SET_ASIDE: _kuraa_writer_feature_kit.ContributionPoint<ShapesSetAside>;
/** Whether a path is in one of the folders (and not the folder itself). @since shapes.set-aside 1.0 */
declare const inFolders: (path: string, folders: readonly string[]) => boolean;
/**
 * The shape a document has in a component's place: the one applying to it that is `id` or extends it (a workspace's
 * concept map, for Khaani's), or null where none applies. @since shapes.workspace 1.0
 */
declare function shapeInPlaceOf(shapes: ReadonlyMap<string, Shape>, id: string, doc: {
    path: string;
    fields: Record<string, unknown>;
    type?: string;
}): Shape | null;

export { SET_ASIDE, SHAPES_SERVICE, SHAPE_DEFINITIONS, WORKSPACE_SHAPES, basesOf, extendShape, inFolders, readShapes, shapeInPlaceOf, shapesOf };
export type { ShapeDefinitions, ShapeGiven, ShapeProblem, ShapesService, ShapesSetAside };
