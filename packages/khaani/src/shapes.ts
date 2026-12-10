// Kuraa Khaani's six kinds of writing as shapes (docs/decisions/0586-shapes.md): what a document of each must hold,
// checked by format-kit's checker. Each guards only its headings (the owner: "requiring just headings is fine for now,
// for the six types specifically"); what else does not fit is said, never refused. Links name whole documents for now.
// Written as the YAML of the files they will be when components ship shapes (0586 §9, step 2).
import { parse } from 'yaml';
import type { DocumentType } from '@kuraa-writer/format-kit';
import { readShape, starterBlocks, type Shape } from '@kuraa-writer/format-kit/shapes';
import { KIND, KINDS, type Kind } from './method.js';

/** A kind's shape's id. */
export const shapeId = (kind: Kind) => `khaani.${kind}`;

const SOURCES: Record<Kind, string> = {
  observation: `
id: khaani.observation
name: Observation
applies: { field: khaani-type, is: observation }
guard: headings
fields:
  khaani-date: { type: date, time: optional, under: true, label: Date }
  khaani-location: { type: text, under: true, label: Location }
body: any*
`,
  'field-memo': `
id: khaani.field-memo
name: Field memo
applies: { field: khaani-type, is: field-memo }
guard: headings
fields:
  from: { type: doclinks(khaani.observation), min: 1, under: true, label: Observation }
body: any*
`,
  'reading-response': `
id: khaani.reading-response
name: Reading response
applies: { field: khaani-type, is: reading-response }
guard: headings
fields:
  source: { type: text, required: true, under: true, label: What it reads }
body: any*
`,
  'literature-memo': `
id: khaani.literature-memo
name: Literature memo
applies: { field: khaani-type, is: literature-memo }
guard: headings
fields:
  from: { type: doclinks(khaani.reading-response), under: true, label: Reading responses }
body: any*
`,
  'concept-map': `
id: khaani.concept-map
name: Concept map
applies: { field: khaani-type, is: concept-map }
guard: headings
fields:
  code: { type: code, required: true, under: true, label: Code }
body: any* section(observations) any* section(arguments) any* section(next-steps) any*
parts:
  observations:
    heading: { words: [Observations], id: observations }
    content: (list(location*) | category | any)*
  category:
    heading: {}
    label: Category
    content: (list(location*) | any)*
  location:
    item: { starts: doclink(khaani.observation | khaani.field-memo | khaani.literature-memo) }
    label: Location
  arguments:
    heading: { words: [Arguments], id: arguments }
    content: (list(claim*) | claim-category | any)*
  claim-category:
    heading: {}
    label: Category
    content: (list(claim*) | any)*
  claim: { item: {}, label: Claim }
  next-steps:
    heading: { words: [Next steps, Next-steps], id: next-steps }
    content: (tasklist(plan*) | list(plan*) | plan-category | any)*
  plan-category:
    heading: {}
    label: Category
    content: (tasklist(plan*) | list(plan*) | any)*
  plan: { item: {}, label: Step }
`,
  'theory-memo': `
id: khaani.theory-memo
name: Theory memo
applies: { field: khaani-type, is: theory-memo }
guard: headings
fields:
  from: { type: doclinks(khaani.concept-map), under: true, label: Concept map }
  argument: { type: text, lines: many, under: true, label: Argument }
body: any*
`,
};

/** Khaani's shapes as written, each a YAML file's value: what it contributes to Shapes (`shapes.definitions`, 0586 §9). */
export const SHAPE_VALUES: readonly unknown[] = KINDS.map((k) => parse(SOURCES[k]));

/** Khaani's shapes, by kind: read once, each said wrong at once where it does not read (a test reads them all). */
export const SHAPES: Record<Kind, Shape> = Object.fromEntries(
  KINDS.map((k, i) => {
    const { shape, problems } = readShape(SHAPE_VALUES[i]);
    if (!shape || problems.length) throw new Error(`Khaani's ${KIND[k].one} shape: ${problems.join('; ')}`);
    return [k, shape];
  }),
) as Record<Kind, Shape>;

/** What a shape's id is called (a link to a document of the wrong kind said so). */
export const shapeName = (id: string): string | undefined => KINDS.find((k) => shapeId(k) === id) && KIND[KINDS.find((k) => shapeId(k) === id)!].one;

/** Whether a shape asks anything of a document's body (else its header alone is checked, and the body need not be read). */
export const readsBody = (shape: Shape) => !(shape.body.t === 'rep' && shape.body.min === 0 && shape.body.max === Infinity && shape.body.e.t === 'el' && shape.body.e.el.t === 'any');

/**
 * What a new document of a kind begins with that its shape requires (0586 §8), as its type writes it: a concept map's
 * three sections, each heading with its id. Nothing for a kind whose shape requires nothing of its body, or a type
 * that cannot make the blocks. `shape`: the workspace's in its place, where one is (step 4).
 */
export function starterBody(type: Pick<DocumentType, 'schema' | 'serialize' | 'semantics'>, kind: Kind, shape: Shape = SHAPES[kind]): string {
  const make = type.semantics?.make;
  const blocks = make ? starterBlocks(shape, make) : [];
  if (!blocks.length) return '';
  return `${type.serialize(type.schema.topNodeType.create(null, blocks)).trim()}\n`;
}
