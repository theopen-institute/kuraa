// What the page knows of shapes (0586): those the components in use define, read here as on the host, and the
// documents a link may name, each with its shapes: asked of the host, and again whenever it says something changed.
import { shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { Shape } from '@kuraa-writer/format-kit/shapes';
import { readShapes } from './contract.js';
import { SHAPES } from './routes.js';

/** A document a link may name, as the host lists it. */
export interface ShapedDocument {
  path: string;
  id: string | null;
  title: string | null;
  shapes: string[];
}

export interface ShapesKnown {
  shapes: ReadonlyMap<string, Shape>;
  documents: readonly ShapedDocument[];
  byId: ReadonlyMap<string, ShapedDocument>;
  byPath: ReadonlyMap<string, ShapedDocument>;
}

const NONE: ShapesKnown = { shapes: new Map(), documents: [], byId: new Map(), byPath: new Map() };

/** What is known, as last asked. */
export const known = shallowRef<ShapesKnown>(NONE);

let asked = 0;
/** Ask the host again; what it says replaces what was known, unless asked again since. */
export async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(SHAPES, {});
    if (n !== asked) return;
    const { shapes } = readShapes(r.shapes);
    const byId = new Map<string, ShapedDocument>();
    for (const d of r.documents) if (d.id && !byId.has(d.id)) byId.set(d.id, d);
    known.value = { shapes, documents: r.documents, byId, byPath: new Map(r.documents.map((d) => [d.path, d])) };
  } catch {
    if (n === asked) known.value = NONE;
  }
}

export function forget(): void {
  asked++;
  known.value = NONE;
}
