// Shapes' contract (docs/decisions/0586-shapes.md §9): the point a component contributes the shapes it defines to, and
// what a document's shapes are, read the same way on the host and the page. A shape is data, as its author wrote it
// (a YAML file's value), read by format-kit's `readShape`: a component never runs code for it.
import { contributionPoint } from '@kuraa-writer/feature-kit';
import { appliesTo, readShape, type Shape } from '@kuraa-writer/format-kit/shapes';

/** What a component defines (`shapes.definitions` 1.x): its shapes, each as its author wrote it. @since shapes.definitions 1.0 */
export interface ShapeDefinitions {
  shapes: readonly unknown[];
}

/** `shapes.definitions` 1.x, a contribution point: `contribute(SHAPE_DEFINITIONS, { shapes: [parse(yaml), …] })`. @since shapes.definitions 1.0 */
export const SHAPE_DEFINITIONS = contributionPoint<ShapeDefinitions>('shapes.definitions', 1);

/** A shape as contributed, and the component it came from. */
export interface ShapeGiven {
  from: string;
  value: unknown;
}

/** What will not do in a shape contributed: the component it came from, the shape's id where it has one, and what. */
export interface ShapeProblem {
  from: string;
  shape: string | null;
  says: string;
}

/**
 * The shapes contributed, read: each by its id, the first given for an id kept and any other said, and what will not
 * do in each. A shape whose id or body cannot be read is left out.
 */
export function readShapes(given: readonly ShapeGiven[]): { shapes: Map<string, Shape>; problems: ShapeProblem[] } {
  const shapes = new Map<string, Shape>();
  const problems: ShapeProblem[] = [];
  for (const g of given) {
    const { shape, problems: said } = readShape(g.value);
    for (const says of said) problems.push({ from: g.from, shape: shape?.id ?? null, says });
    if (!shape) continue;
    if (shapes.has(shape.id)) {
      problems.push({ from: g.from, shape: shape.id, says: `Another component defines ${shape.id} already: this one is passed over` });
      continue;
    }
    shapes.set(shape.id, shape);
  }
  return { shapes, problems };
}

/** The shapes, by id, that apply to a document (its path, its header's fields, its type's id), in the order given. */
export function shapesOf(shapes: ReadonlyMap<string, Shape>, doc: { path: string; fields: Record<string, unknown>; type?: string }): Shape[] {
  return [...shapes.values()].filter((s) => appliesTo(s, doc));
}
