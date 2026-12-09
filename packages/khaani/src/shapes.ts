// Kuraa Khaani's six kinds of writing as shapes (docs/decisions/0584-shapes.md): what a document of each must hold,
// checked by format-kit's checker. Each guards only its headings (the owner: "requiring just headings is fine for now,
// for the six types specifically"); what else does not fit is said, never refused. Links name whole documents for now.
// Written as the YAML of the files they will be when components ship shapes (0584 §9, step 2).
import { parse } from 'yaml';
import { readShape, type Shape } from '@kuraa-writer/format-kit/shapes';
import { KIND, KINDS, type Kind } from './method.js';

/** A kind's shape's id. */
export const shapeId = (kind: Kind) => `khaani.${kind}`;

const SOURCES: Record<Kind, string> = {
  observation: `
id: khaani.observation
name: Observation
applies: { field: khaani, is: observation }
guard: headings
body: any*
`,
  'field-memo': `
id: khaani.field-memo
name: Field memo
applies: { field: khaani, is: field-memo }
guard: headings
fields:
  from: { type: doclinks(khaani.observation), min: 1, under: true, label: Observation }
body: any*
`,
  'reading-response': `
id: khaani.reading-response
name: Reading response
applies: { field: khaani, is: reading-response }
guard: headings
fields:
  source: { type: text, required: true, under: true, label: What it reads }
body: any*
`,
  'literature-memo': `
id: khaani.literature-memo
name: Literature memo
applies: { field: khaani, is: literature-memo }
guard: headings
fields:
  from: { type: doclinks(khaani.reading-response), under: true, label: Reading responses }
body: any*
`,
  'concept-map': `
id: khaani.concept-map
name: Concept map
applies: { field: khaani, is: concept-map }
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
    content: (list(location*) | any)*
  location:
    item: { starts: doclink(khaani.observation | khaani.field-memo | khaani.literature-memo) }
  arguments:
    heading: { words: [Arguments], id: arguments }
    content: (list(claim*) | any)*
  claim: { item: {} }
  next-steps:
    heading: { words: [Next steps, Next-steps], id: next-steps }
    content: (list(plan*) | any)*
  plan: { item: {} }
`,
  'theory-memo': `
id: khaani.theory-memo
name: Theory memo
applies: { field: khaani, is: theory-memo }
guard: headings
fields:
  from: { type: doclinks(khaani.concept-map), under: true, label: Concept map }
  argument: { type: text, lines: many, under: true, label: Argument }
body: any*
`,
};

/** Khaani's shapes, by kind: read once, each said wrong at once where it does not read (a test reads them all). */
export const SHAPES: Record<Kind, Shape> = Object.fromEntries(
  KINDS.map((k) => {
    const { shape, problems } = readShape(parse(SOURCES[k]));
    if (!shape || problems.length) throw new Error(`Khaani's ${KIND[k].one} shape: ${problems.join('; ')}`);
    return [k, shape];
  }),
) as Record<Kind, Shape>;

/** What a shape's id is called (a link to a document of the wrong kind said so). */
export const shapeName = (id: string): string | undefined => KINDS.find((k) => shapeId(k) === id) && KIND[KINDS.find((k) => shapeId(k) === id)!].one;

/** Whether a shape asks anything of a document's body (else its header alone is checked, and the body need not be read). */
export const readsBody = (shape: Shape) => !(shape.body.t === 'rep' && shape.body.min === 0 && shape.body.max === Infinity && shape.body.e.t === 'el' && shape.body.e.el.t === 'any');
