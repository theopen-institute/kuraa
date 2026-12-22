// A shape's JSON Schema (0344, 0586), for its author's editor: written by `pnpm schemas` (dev/scripts/json-schemas.ts) into
// the published test kit as shape.schema.json, beside those the host makes. Read by neither half: a build's alone.
import { SHAPE_GUARDS, SHAPE_ID } from './contract.js';

/**
 * A shape (0586): what a kind of document must hold, as `readShape` (./shape.ts) takes it. Its content
 * expressions are strings the checker reads; a schema can say only that they are strings.
 */
export function shapeJsonSchema(): Record<string, unknown> {
  const expr = { type: 'string', description: 'A content expression: parts and any, paragraph, quote, table, section, item, div, code(lang), list(…), tasklist(…), with ? * + {n,m} | and brackets.' };
  const level = { type: 'integer', minimum: 1, maximum: 6 };
  const field = {
    type: 'object',
    properties: {
      type: { type: 'string', pattern: '^(text|number|date|checkbox|select|tags|code|doclinks?(\\s*\\([^)]*\\))?)$', description: 'text, number, date, checkbox, select, tags, code, doclink(shape | …) or doclinks(shape | …).' },
      required: { type: 'boolean' },
      label: { type: 'string', description: 'What it is called, for people.' },
      under: { type: 'boolean', description: 'Shown on the line under the title.' },
      lines: { enum: ['one', 'many'], description: 'Text: one line, or many.' },
      length: { type: 'object', properties: { min: { type: 'integer', minimum: 0 }, max: { type: 'integer', minimum: 0 } }, additionalProperties: false, description: 'Text: how many characters, at least and at most.' },
      min: { type: 'number', description: 'A number’s least value; how many links or tags at least.' },
      max: { type: 'number', description: 'A number’s most value; how many links or tags at most.' },
      step: { type: 'number', exclusiveMinimum: 0, description: 'A number’s steps.' },
      values: { type: 'array', items: { type: ['string', 'number'] }, minItems: 1, description: 'A select’s values.' },
      time: { enum: ['optional', true, false], description: 'A date: a time of day may follow it (2026-12-09 14:30).' },
      id: { type: 'string', description: 'A field in the body: its id, as its span or div has it (`[42]{#age .field}`).' },
    },
    required: ['type'],
    additionalProperties: false,
  };
  const part = {
    type: 'object',
    description: 'A part: a section (heading), an item, a div, a fixed paragraph, or a field.',
    properties: {
      heading: { oneOf: [level, { type: 'string' }, { type: 'object', properties: { level, id: { type: 'string' }, words: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] } }, additionalProperties: false }] },
      item: { type: 'object', properties: { starts: { type: 'string', pattern: '^doclink\\s*\\(' } }, additionalProperties: false },
      div: { oneOf: [{ type: 'string' }, { type: 'object', properties: { id: { type: 'string' }, class: { type: 'string' } }, additionalProperties: false }] },
      content: expr,
      fixed: { const: true },
      text: { type: 'string', minLength: 1, description: 'A fixed part’s words.' },
      field: field,
      'fixed-label': { type: 'string', description: 'The fixed words before a field.' },
      label: { type: 'string', minLength: 1, description: 'A section or an item: what it is called, for people (what a control adding one says: ＋ Claim).' },
    },
    additionalProperties: false,
  };
  const applies = {
    oneOf: [
      { type: 'object', properties: { field: { type: 'string' }, is: { type: ['string', 'number', 'boolean'] } }, required: ['field', 'is'], additionalProperties: false },
      { type: 'object', properties: { folder: { type: 'string' } }, required: ['folder'], additionalProperties: false },
      { type: 'object', properties: { type: { type: 'string' } }, required: ['type'], additionalProperties: false },
    ],
  };
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'A Kuraa shape: what a kind of document must hold',
    type: 'object',
    properties: {
      $schema: { type: 'string', description: 'This schema, for an editor: ignored by Kuraa.' },
      id: { type: 'string', pattern: SHAPE_ID.source, description: 'Its id: lower case letters, digits, dots and dashes.' },
      version: { type: 'integer', minimum: 1 },
      name: { type: 'string', description: 'What people call a document of it.' },
      applies: { oneOf: [applies, { type: 'array', items: applies }], description: 'Which documents have it: a header field’s value, a folder, or a type.' },
      guard: { enum: [...SHAPE_GUARDS], description: 'How firmly the editor keeps it.' },
      extends: { type: 'string', description: 'The shape it starts from.' },
      'record-version': { type: 'boolean', description: 'Whether its new documents record its version in their header (shape-version). Off unless said.' },
      fields: { type: 'object', additionalProperties: { oneOf: [{ type: 'string' }, field, { type: 'null' }] }, description: 'Its header’s fields, by name (in a shape that extends another, null takes one of its away).' },
      body: expr,
      parts: { type: 'object', additionalProperties: { oneOf: [part, { type: 'null' }] }, description: 'Its named parts (in a shape that extends another, null takes one of its away).' },
    },
    required: ['id'],
    additionalProperties: false,
  };
}
