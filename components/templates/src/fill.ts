// The three words a template fills in (0211): `{{date}}`, `{{name}}` and `{{folder}}`, once, as a document is made from
// it: the day it is made, who makes it, and the folder it goes in. The template keeps the words; any other word in
// braces is left as typed, and so is one whose value is not known. Written so, a word is plain text to Pandoc's
// Markdown, and is none of Quarto's shortcodes (`{{< … >}}`).
import type { DocumentType } from '@kuraa-writer/feature-kit';

/** What the words are filled in with; '' where it is not known. */
export interface Fills {
  /** YYYY-MM-DD. */
  date: string;
  name: string;
  folder: string;
}

/** A line of text with its words filled in. */
export const fillIn = (text: string, fills: Fills): string => text.replace(/\{\{(date|name|folder)\}\}/g, (word, is: keyof Fills) => fills[is] || word);

/** A header's value, its words filled in all through it. */
function fillValue(value: unknown, fills: Fills): unknown {
  if (typeof value === 'string') return fillIn(value, fills);
  if (Array.isArray(value)) return value.map((v) => fillValue(v, fills));
  if (!value || typeof value !== 'object') return value;
  // `date: {{date}}`, written by hand with no quotation marks, is a map in a map to YAML: read as the word it is.
  const keys = Object.keys(value);
  const word = keys.length === 1 ? keys[0]!.replace(/^\{ (\w+) \}$/, '{{$1}}') : '';
  const filled = fillIn(word, fills);
  return filled !== word ? filled : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillValue(v, fills)]));
}

interface JsonNode { type: string; text?: string; marks?: { type: string }[]; content?: JsonNode[] }

/**
 * A document's text with its words filled in, in its header and in what it says, each value written as the type writes
 * text (escaped, quoted). Not in code, where double braces are the language's own (`{{ name }}` in R, a site's
 * templates); the rest is as it was.
 */
export function fillDocument(type: Pick<DocumentType, 'header' | 'schema' | 'parse' | 'serialize'>, text: string, fills: Fills): string {
  if (fillIn(text, fills) === text) return text;
  const { header, schema } = type;
  const fields = Object.entries(header?.read(text) ?? {}).map(([k, v]) => [k, v, fillValue(v, fills)] as const).filter(([, was, now]) => JSON.stringify(was) !== JSON.stringify(now));
  const headed = fields.length ? header!.write(text, Object.fromEntries(fields.map(([k, , now]) => [k, now]))) : text;
  const body = header ? header.body(headed) : headed;
  if (fillIn(body, fills) === body) return headed;
  const said = (node: JsonNode): JsonNode => {
    if (schema.nodes[node.type]?.spec.code || node.marks?.some((m) => schema.marks[m.type]?.spec.code)) return node;
    return { ...node, ...(node.text ? { text: fillIn(node.text, fills) } : {}), ...(node.content ? { content: node.content.map(said) } : {}) };
  };
  const parsed = type.parse(body);
  const filled = type.serialize(schema.nodeFromJSON(said(parsed.doc.toJSON() as JsonNode)), parsed);
  return header ? header.withBody(headed, filled) : filled;
}

/** Today, where this runs: 2026-12-30. */
export function today(): string {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
