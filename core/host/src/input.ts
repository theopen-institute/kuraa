// What a request sends, checked (0162): each route says what its body and its
// query are as a zod schema, and what does not fit is refused (400) with the
// schema's own words for the first thing wrong. Where a field was always taken
// leniently (a default for anything else), its schema says so with `.catch`.
import { z } from 'zod';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { HttpError } from './base/errors.js';
import { oneLine } from './messages.js';

/** A value checked against a schema: what it parses to, or refused (HttpError 400) with the message of its first problem. */
export function checked<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  throw new HttpError(400, r.error.issues[0]?.message ?? 'Bad request');
}

/** A request's query, checked: each parameter as a string (the first, where one is given twice). */
export function query<S extends z.ZodType>(schema: S, q: URLSearchParams): z.output<S> {
  const o: Record<string, string> = {};
  for (const [k, v] of q) if (!(k in o)) o[k] = v;
  return checked(schema, o);
}

/** A body's fields: what is not one of them is dropped; a body that is no object is refused. */
export const body = <T extends z.core.$ZodLooseShape>(shape: T) => z.object(shape, { error: 'The request’s body is a JSON object' });

/**
 * A body handed whole to what checks its fields itself (a hub's settings, a component's source: 1000 R2): any object,
 * its fields as sent; anything else (null, a list, a number) refused as a body that is no object.
 */
export const anyObject = z.custom<object>((v) => typeof v === 'object' && v !== null && !Array.isArray(v), { error: 'The request’s body is a JSON object' });

/** A field taken as it is, if there: checked where it is used, or passed on. */
export const opaque = z.unknown().optional();

/** A string that is there and not empty, else `Missing <name>`. */
export const given = (name: string) => z.string({ error: `Missing ${name}` }).min(1, { error: `Missing ${name}` });

/** A list whose items that do not fit are passed over (not refused); anything but a list, none. */
export const passOver = <T extends z.ZodType>(item: T) =>
  z.array(item.nullable().catch(null)).catch([]).transform((xs) => xs.filter((x): x is NonNullable<typeof x> => x !== null) as z.output<T>[]);

/** A name, an email or a colour as said: on one line (0136: a name is said in the messages of commits made for them). */
const line = z.string().transform(oneLine);

/** Who asked, as the client says: each field it got right, the rest as when not said. */
const Person = z.object({
  name: line.optional().catch(undefined),
  email: line.catch(''),
  color: line.catch('#888888'),
}).catch({ name: undefined, email: '', color: '#888888' });

/** Who asked, as the client says: a name, an email (for credit) and a colour. Null without a name, unless `anonymous` stands in. */
export function personOf(v: unknown, anonymous?: string): PresenceUser | null {
  const by = Person.parse(v ?? {});
  const name = by.name ?? anonymous;
  return name === undefined ? null : { name, email: by.email, color: by.color };
}
