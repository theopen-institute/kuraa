// What a component's author writes, as JSON Schema files (0344): each file's name and text. Written by `pnpm schemas`
// (dev/scripts/json-schemas.ts) into the published test kit, where an author's editor or their own checks find them.
//
// - The manifest's is made from the zod schema the host checks a manifest with (manifest-schema.ts).
// - A theme's and a language pack's are made from the kit's own tables and patterns (its colours, fonts, sizes and
//   limits), which its checks (`themeProblem`, `languagePackProblem`) read too. Those checks stay the kit's and
//   stay by hand: they say more than a schema can (a theme's colours legible on its backgrounds, the fonts it brings
//   named by its fonts, a pack's locale in its usual form), and the kit takes no dependency that every component
//   would then carry (the second core review's §4). A file a schema passes may still be refused; one it refuses
//   always is.
// - A workspace's .kuraa/features.json: each feature's `on` and its settings, by its id, as the host reads it.
// - A shape (0586): what a kind of document must hold, as format-kit's `readShape` takes it, checked there by hand.
import { FEATURE_ID, SLOTS_KEY, WORKSPACE_SLOTS } from '@kuraa-writer/feature-kit';
import { FONT_FILE_LIMITS, LEGACY_SIZES, THEME_AXES, THEME_COLOURS, THEME_FONTS, THEME_MARKS, THEME_PATTERNS, THEME_SIZES } from '@kuraa-writer/theme-kit';
import { LANGUAGE_LIMITS, LANGUAGE_PATTERNS } from '@kuraa-writer/language-kit';
import { SHAPE_GUARDS, SHAPE_ID } from '@kuraa-writer/format-kit/shapes';
import { manifestJsonSchema } from './manifest-schema.js';

const DRAFT = 'https://json-schema.org/draft/2020-12/schema';
const SCHEMA_KEY = { type: 'string', description: 'This schema, for an editor: ignored by Kuraa.' };

/** What a document's sizes are, for a theme's author: the rest are factors of the app's own. */
const SIZE_ABOUT: Record<string, string> = {
  'doc-text': 'A document’s text, in px at the browser’s own text size',
  'doc-leading': 'A document’s line spacing, a multiple of its text’s size',
  'doc-measure': 'A document’s line length, in characters of its face',
  'doc-paragraph': 'The space between a document’s paragraphs, in em of its text',
  'doc-above': 'The room above a document’s text, in hundredths of the window’s height (12 Kuraa’s own)',
  'doc-below': 'The room below a document’s text, in hundredths of the window’s height (50 Kuraa’s own)',
};

/** A theme's JSON file (the "theme" a manifest names), as `themeProblem` takes it. */
export function themeJsonSchema(): Record<string, unknown> {
  const colours = {
    type: 'object',
    properties: Object.fromEntries(THEME_COLOURS.map((c) => [c, { $ref: '#/$defs/colour' }])),
    additionalProperties: false,
  };
  const size = (s: { unit: string; least: number; most: number }, description: string) => ({
    type: 'number', minimum: s.least, maximum: s.most, description: `${description}${s.unit ? ` (${s.unit})` : ''}, ${s.least} to ${s.most}.`,
  });
  return {
    $schema: DRAFT,
    title: 'A Kuraa theme: the page’s colours, fonts and sizes',
    type: 'object',
    properties: {
      $schema: SCHEMA_KEY,
      label: { type: 'string', minLength: 1, maxLength: 60, pattern: '\\S', description: 'Its name, up to 60 characters.' },
      description: { type: 'string', maxLength: 200, description: 'What it is like, in a phrase.' },
      light: { ...colours, description: 'Its colours in the light scheme; the app’s own for the rest. Text, warnings and the accent must stay legible on their backgrounds.' },
      dark: { ...colours, description: 'Its colours in the dark scheme; the app’s own for the rest.' },
      fonts: {
        type: 'object',
        description: 'Its fonts, each a list by name: the interface’s (font), a document’s text (serif), its title and headings (title) and code (mono).',
        properties: Object.fromEntries(THEME_FONTS.map((f) => [f, { type: 'string', pattern: THEME_PATTERNS.font.source }])),
        additionalProperties: false,
      },
      sizes: {
        type: 'object',
        description: 'Its sizes; the app’s own for the rest.',
        properties: {
          ...Object.fromEntries(Object.entries(THEME_SIZES).map(([k, s]) => [k, size(s, SIZE_ABOUT[k] ?? 'A factor, 1 the app’s own')])),
          ...Object.fromEntries(Object.entries(LEGACY_SIZES).map(([k, s]) => [k, { ...size(s, 'A document’s text’s width, which doc-measure replaced'), deprecated: true }])),
        },
        additionalProperties: false,
      },
      fontFiles: {
        type: 'array',
        description: `Fonts it brings as files beside it, for a document’s fonts alone (serif, title, mono), which must name each: up to ${FONT_FILE_LIMITS.files}, each up to ${FONT_FILE_LIMITS.bytes / 1e6} MB, ${FONT_FILE_LIMITS.total / 1e6} MB in all.`,
        maxItems: FONT_FILE_LIMITS.files,
        items: {
          type: 'object',
          properties: {
            family: { type: 'string', pattern: THEME_PATTERNS.family.source, description: 'The family its fonts name it by (not beginning “Kuraa ”).' },
            file: { type: 'string', pattern: THEME_PATTERNS.fontFile.source, description: 'Its .woff2, .ttf or .otf file, beside the theme: fonts/Literata.woff2.' },
            weight: { type: 'string', pattern: THEME_PATTERNS.weight.source, description: 'Its weight or range of weights: 400, or 100 900.' },
            style: { enum: ['normal', 'italic'] },
            unicodeRange: { type: 'string', pattern: THEME_PATTERNS.unicodeRange.source, description: 'The characters it is used for, as CSS’s unicode-range: U+0000-00FF, U+0131. All it has where not said; for a face split into several files, each with its own.' },
          },
          required: ['family', 'file'],
          additionalProperties: false,
        },
      },
      marks: { enum: [...THEME_MARKS], description: 'Whether a document’s Markdown marks are shown around what they make.' },
      axes: {
        type: 'object',
        description: 'The settings of a variable face’s axes, for each of its fonts: { "serif": { "CASL": 1, "wght": 380 } }.',
        properties: Object.fromEntries(THEME_FONTS.map((f) => [f, {
          type: 'object',
          maxProperties: THEME_AXES.most,
          properties: f === 'font' ? {} : { wght: { type: 'number', minimum: THEME_AXES.wght.least, maximum: THEME_AXES.wght.most, description: 'Its weight, bold staying bolder; not the interface’s, whose weights are its own.' } },
          patternProperties: { [THEME_AXES.own.tag.source]: { type: 'number', minimum: THEME_AXES.own.least, maximum: THEME_AXES.own.most, description: 'One of the face’s own axes, by its tag (CASL); ignored by a font without it.' } },
          additionalProperties: false,
        }])),
        additionalProperties: false,
      },
    },
    required: ['label'],
    additionalProperties: false,
    anyOf: ['light', 'dark', 'fonts', 'sizes', 'marks', 'axes'].map((k) => ({ required: [k] })),
    $defs: { colour: { type: 'string', pattern: THEME_PATTERNS.colour.source, description: '#rgb or #rrggbb.' } },
  };
}

/** A language pack's JSON file (each of a manifest's "languages"), as `languagePackProblem` takes it. */
export function languagePackJsonSchema(): Record<string, unknown> {
  return {
    $schema: DRAFT,
    title: 'A Kuraa language pack: the app’s and its components’ words in a language',
    type: 'object',
    properties: {
      $schema: SCHEMA_KEY,
      locale: { type: 'string', minLength: 1, maxLength: 35, pattern: '^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$', description: 'The language, as a BCP 47 tag in its usual form: fr, pt-BR, sr-Latn.' },
      label: { type: 'string', minLength: 1, maxLength: LANGUAGE_LIMITS.label, pattern: '\\S', description: `The language’s name, in itself, up to ${LANGUAGE_LIMITS.label} characters.` },
      description: { type: 'string', maxLength: LANGUAGE_LIMITS.description, description: 'What it covers, or who made it, in a phrase.' },
      direction: { enum: ['ltr', 'rtl'], description: 'Which way its text runs; else as its script does.' },
      messages: {
        type: 'object',
        description: 'Messages by component (its id; core for the app’s own), each by key. A message is ICU MessageFormat, with the same values as the English.',
        propertyNames: { pattern: LANGUAGE_PATTERNS.component.source },
        additionalProperties: {
          type: 'object',
          propertyNames: { pattern: LANGUAGE_PATTERNS.key.source },
          additionalProperties: { type: 'string', maxLength: LANGUAGE_LIMITS.message },
        },
      },
    },
    required: ['locale', 'label', 'messages'],
  };
}

/**
 * A workspace's .kuraa/features.json: by feature id, whether it is on and its settings for the workspace; and what the
 * workspace chose for its slots (0417 §7, `$slots`).
 */
export function workspaceFeaturesJsonSchema(): Record<string, unknown> {
  return {
    $schema: DRAFT,
    title: 'A Kuraa workspace’s features (.kuraa/features.json)',
    description: 'By feature id: whether it is on in the workspace, and its settings there; and, under "$slots", the feature chosen for each of the workspace’s slots. An entry whose id is not a feature’s, or that is not an object, is passed over.',
    type: 'object',
    properties: {
      [SLOTS_KEY]: {
        type: 'object',
        description: 'By slot (one contribution at a time: which search, which compiles folders), the id of the feature chosen for it; Kuraa’s own where a slot is not named, or the one named is not in use.',
        propertyNames: { enum: [...WORKSPACE_SLOTS] },
        additionalProperties: { type: 'string', pattern: FEATURE_ID.source },
      },
    },
    patternProperties: {
      [FEATURE_ID.source]: {
        type: 'object',
        properties: { on: { type: 'boolean', description: 'Whether it is on in the workspace; as the feature says where not given.' } },
        additionalProperties: { description: 'One of its settings, as the feature declares it (its schema, where it has one).' },
      },
    },
    additionalProperties: false,
  };
}

/**
 * A shape (0586): what a kind of document must hold, as `readShape` (format-kit's shapes) takes it. Its content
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
    $schema: DRAFT,
    title: 'A Kuraa shape: what a kind of document must hold',
    type: 'object',
    properties: {
      $schema: SCHEMA_KEY,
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

export function jsonSchemas(): Record<string, string> {
  const text = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;
  return {
    'component-manifest.schema.json': text(manifestJsonSchema()),
    'theme.schema.json': text(themeJsonSchema()),
    'language-pack.schema.json': text(languagePackJsonSchema()),
    'workspace-features.schema.json': text(workspaceFeaturesJsonSchema()),
    'shape.schema.json': text(shapeJsonSchema()),
  };
}
