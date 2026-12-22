// Shapes' contract (docs/decisions/0586-shapes.md §9): the point a component contributes the shapes it defines to, and
// what a document's shapes are, read the same way on the host and the page. A shape is data, as its author wrote it
// (a YAML file's value), read by `readShape` (./shape.ts): a component never runs code for it. A workspace writes
// shapes of its own too (`.kuraa/shapes/<id>.yml`, step 4), read here with the components'.
import { contributionPoint, servicePoint } from '@kuraa-writer/feature-kit';
import { appliesTo, readShape, type Shape } from './shape.js';

// The shapes' language, and its checker (1.2; format-kit's `/shapes` before 1000).
export * from './shape.js';

/** What a component defines (`shapes.definitions` 1.x): its shapes, each as its author wrote it. @since shapes.definitions 1.0 */
export interface ShapeDefinitions {
  shapes: readonly unknown[];
}

/** `shapes.definitions` 1.x, a contribution point: `contribute(SHAPE_DEFINITIONS, { shapes: [parse(yaml), …] })`. @since shapes.definitions 1.0 */
export const SHAPE_DEFINITIONS = contributionPoint<ShapeDefinitions>('shapes.definitions', 1);

/** The folder a workspace writes its shapes in, one file each (`<id>.yml`). @since shapes.definitions 1.1 */
export const WORKSPACE_SHAPES = '.kuraa/shapes';

/** A shape as given: by a component (`from`, its id), or written in the workspace (`from: 'workspace'`, and its `file`). */
export interface ShapeGiven {
  from: string;
  value: unknown;
  /** The workspace file it is written in (`.kuraa/shapes/<id>.yml`). @since shapes.definitions 1.1 */
  file?: string;
}

/** What will not do in a shape given: where it came from (and its file), the shape's id where it has one, and what. */
export interface ShapeProblem {
  from: string;
  shape: string | null;
  says: string;
  /** The workspace file it is written in. @since shapes.definitions 1.1 */
  file?: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A shape that `extends` another, as written, laid over its base as written (§3, step 4): what it says replaces the
 * base's (its body, guard, and what it applies to); its fields and parts are the base's with its own added, one of a
 * base's name in place of the base's, and one given as nothing (`notes: null`) taken away. Its id and version are its
 * own, and its name, where it gives one. @since shapes.definitions 1.1
 */
export function extendShape(base: Record<string, unknown>, own: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base, ...own };
  delete out.$schema;
  out.version = own.version ?? 1;
  out.name = own.name ?? base.name;
  for (const k of ['fields', 'parts'] as const) {
    if (!isObject(own[k])) continue;
    const merged: Record<string, unknown> = { ...(isObject(base[k]) ? base[k] : {}) };
    for (const [name, def] of Object.entries(own[k])) {
      if (def === null) delete merged[name];
      else merged[name] = def;
    }
    out[k] = merged;
  }
  for (const [k, v] of Object.entries(out)) if (v === undefined) delete out[k];
  return out;
}

/**
 * The shapes given, read: each by its id, and what will not do in each. The components' come first, the first given
 * for an id kept and any other said. One written in the workspace with a component's id is refused, never preferred
 * (§9): to change a component's shape for a project, the workspace's `extends` it under an id of its own. One that
 * `extends` another is read laid over it (`extendShape`); one whose base is not there, or that comes back to itself, is
 * left out and said. A shape whose id or body cannot be read is left out.
 */
export function readShapes(given: readonly ShapeGiven[]): { shapes: Map<string, Shape>; problems: ShapeProblem[] } {
  const problems: ShapeProblem[] = [];
  const say = (g: ShapeGiven, shape: string | null, says: string) => problems.push({ from: g.from, shape, says, ...(g.file ? { file: g.file } : {}) });
  // Each id's value as written, the components' before the workspace's.
  const written = new Map<string, ShapeGiven>();
  const unnamed: ShapeGiven[] = [];
  for (const g of [...given.filter((x) => !x.file), ...given.filter((x) => x.file)]) {
    const id = isObject(g.value) && typeof g.value.id === 'string' ? g.value.id : null;
    const had = id === null ? undefined : written.get(id);
    if (id === null) unnamed.push(g);
    else if (!had) written.set(id, g);
    else if (!g.file) say(g, id, `Another component defines ${id} already: this one is passed over`);
    else if (!had.file) say(g, id, `${id} is the component ${had.from}’s: a shape of the workspace changes it under an id of its own (extends: ${id})`);
    else say(g, id, `${had.file} defines ${id} already: this one is passed over`);
  }
  // Each value laid over what it extends, its base first.
  const laid = new Map<string, Record<string, unknown> | null>();
  const lay = (id: string, under: readonly string[]): Record<string, unknown> | null => {
    if (laid.has(id)) return laid.get(id)!;
    const g = written.get(id)!;
    const value = g.value as Record<string, unknown>;
    const base = typeof value.extends === 'string' ? value.extends : null;
    let out: Record<string, unknown> | null = value;
    if (base !== null) {
      if (base === id || under.includes(base)) out = (say(g, id, `It extends ${base}, which extends it: it is passed over`), null);
      else if (!written.has(base)) out = (say(g, id, `It extends ${base}, which no component in use or file here defines: it is passed over`), null);
      else {
        const below = lay(base, [...under, id]);
        out = below ? extendShape(below, value) : (say(g, id, `It extends ${base}, which could not be read: it is passed over`), null);
      }
    }
    laid.set(id, out);
    return out;
  };
  for (const g of unnamed) for (const says of readShape(g.value).problems) say(g, null, says);
  const shapes = new Map<string, Shape>();
  for (const [id, g] of written) {
    const value = lay(id, []);
    if (!value) continue;
    const { shape, problems: said } = readShape(value);
    for (const says of said) say(g, id, says);
    if (shape) shapes.set(shape.id, shape);
  }
  return { shapes, problems };
}

/** The shapes a shape extends, nearest first. @since shapes.definitions 1.1 */
export function basesOf(shapes: ReadonlyMap<string, Shape>, id: string): string[] {
  const out: string[] = [];
  for (let at = shapes.get(id)?.extends ?? null; at !== null && at !== id && !out.includes(at); at = shapes.get(at)?.extends ?? null) out.push(at);
  return out;
}

/**
 * The shapes, by id, that apply to a document (its path, its header's fields, its type's id), in the order given. One
 * extended by another that applies to it too is left out: the extension takes its place there (§9).
 */
export function shapesOf(shapes: ReadonlyMap<string, Shape>, doc: { path: string; fields: Record<string, unknown>; type?: string }): Shape[] {
  const applying = [...shapes.values()].filter((s) => appliesTo(s, doc));
  const replaced = new Set(applying.flatMap((s) => basesOf(shapes, s.id)));
  return applying.filter((s) => !replaced.has(s.id));
}

/**
 * `shapes.workspace` 1.x, a service the Shapes component's host part offers: the shapes in effect in the workspace, the
 * components' and its own, read and laid over what they extend (`readShapes`), so that a component reading its own
 * kinds (Khaani's concept maps) reads them as the workspace changed them. @since shapes.workspace 1.0
 */
export interface ShapesService {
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
  startable?(): Promise<readonly { id: string; name: string }[]>;
  /**
   * The text a new document at `path` begins with (0591 §1): of the shape named, with the field it applies by in its
   * header; or, none named, of the first shape applying to it by its folder or type that requires anything. Its
   * required fields and parts, as its type writes them, no title; null for nothing. @since shapes.workspace 1.1
   */
  starter?(path: string, shape?: string): Promise<string | null>;
}

/** `shapes.workspace` 1.x, a service point: `ctx.service(SHAPES_SERVICE)`, on the host. @since shapes.workspace 1.0 */
export const SHAPES_SERVICE = servicePoint<ShapesService>('shapes.workspace', 1);

/**
 * What a component sets aside (`shapes.set-aside` 1.x, 0591 §3): folders whose documents are not documents of their
 * shapes elsewhere (a templates folder's), though still checked where they are open. @since shapes.set-aside 1.0
 */
export interface ShapesSetAside {
  folders(): Promise<readonly string[]> | readonly string[];
}

/** `shapes.set-aside` 1.x, a contribution point: `contribute(SET_ASIDE, { folders })`. @since shapes.set-aside 1.0 */
export const SET_ASIDE = contributionPoint<ShapesSetAside>('shapes.set-aside', 1);

/** Whether a path is in one of the folders (and not the folder itself). @since shapes.set-aside 1.0 */
export const inFolders = (path: string, folders: readonly string[]): boolean => folders.some((f) => !!f && path.startsWith(`${f}/`));

/**
 * The shape a document has in a component's place: the one applying to it that is `id` or extends it (a workspace's
 * concept map, for Khaani's), or null where none applies. @since shapes.workspace 1.0
 */
export function shapeInPlaceOf(shapes: ReadonlyMap<string, Shape>, id: string, doc: { path: string; fields: Record<string, unknown>; type?: string }): Shape | null {
  return shapesOf(shapes, doc).find((s) => s.id === id || basesOf(shapes, s.id).includes(id)) ?? null;
}
