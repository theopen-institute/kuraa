// What devices send each other is checked for shape by zod schemas (0163): the pieces they share.
// Signatures cover bodies built from the fields (records.ts, kel.ts, policy.ts), never the JSON as
// sent, so a schema says only what is taken; what it does not know of is left out.
import * as z from 'zod';

const HEX_KEY = /^[0-9a-f]{64}$/;
const SIGNATURE = /^[0-9a-f]{128}$/;

/** A public key, or a hash: 64 hex digits. */
export const hexKey = z.string().regex(HEX_KEY);
/** A signature: 128 hex digits. */
export const signature = z.string().regex(SIGNATURE);
/** Whether a value is a public key, or a hash, as `hexKey` takes one: where a value is checked alone, not in a message's shape. */
export const isHexKey = (v: unknown): v is string => typeof v === 'string' && HEX_KEY.test(v);
/** Whether a value is a signature, as `signature` takes one. */
export const isSignature = (v: unknown): v is string => typeof v === 'string' && SIGNATURE.test(v);
/** A git commit: SHA-1 or SHA-256. */
export const commit = z.string().regex(/^[0-9a-f]{40,64}$/);

const ascending = (list: string[]) => list.every((x, i) => i === 0 || list[i - 1]! < x);

/** A list of at most a thousand, sorted, each once (as signed: so every device reads it alike). */
export const sortedUnique = (item: z.ZodString, o: { min?: number } = {}) => z.array(item).min(o.min ?? 0).max(1000).refine(ascending);

/** A field a record or operation of this kind does not carry: where it does, the whole is refused. */
export const absent = z.never().optional();

/** What a schema makes of a value, or null if it is not of its shape. */
export function parsed<T>(schema: z.ZodType<T>, v: unknown): T | null {
  const r = schema.safeParse(v);
  return r.success ? r.data : null;
}
