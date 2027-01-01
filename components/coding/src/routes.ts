// Coding's routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./client/coding.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** A codebook as ./codebook.ts reads it (Codebook): its codes, and whatever else its file holds, kept. */
const Codebook = z.object({
  scheme: z.string(),
  label: z.string(),
  codes: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      extra: z.record(z.string(), z.json()).optional(),
      definition: z.string().optional(),
      broader: z.string().optional(),
      color: z.string().optional(),
      modified: z.string().optional(),
      replacedBy: z.string().optional(),
      deleted: z.boolean().optional(),
      from: z.string().optional(),
    }),
  ),
  other: z.array(z.json()).optional(),
  context: z.record(z.string(), z.json()).optional(),
});

/** The codebook, and where it is. */
export const CODEBOOK_NOW = defineRoute({ method: 'GET', path: 'codebook', reply: z.object({ path: z.string(), book: Codebook }) });

/** A change to the codebook, as the page gives it. */
const CodebookChange = z.object({
  op: z.enum(['add', 'change', 'merge', 'delete', 'keep', 'name', 'separate', 'restore'], 'Not a change to the codebook'),
  id: z.string().optional(),
  into: z.string().optional(),
  label: z.string().optional(),
  definition: z.string().nullable().optional(),
  color: z.string().optional(),
  broader: z.string().nullable().optional(),
});
export type CodebookChange = z.input<typeof CodebookChange>;

/**
 * A change to the codebook: add a code (`label`, and maybe `broader`, `definition`, `color`), change one (`id`, and what
 * changes), merge one into another (`id`, `into`), delete one (`id`); keep one brought from another workspace (`id`: its
 * mark taken off, 0798); name a code codings use that the codebook does not hold (`id`, and `label` for a new code of
 * that id, or `into` for one merged into a code here, 0798); separate one merged into another again, or restore one
 * deleted (`id`, and `broader` for where it goes: where not said, under what it was under, where that is still a code;
 * 0843). The code it made or changed, and the codebook.
 */
export const CHANGE_CODEBOOK = defineRoute({
  method: 'POST',
  path: 'codebook',
  body: CodebookChange,
  reply: z.object({ id: z.string().nullable(), book: Codebook }),
});

/** How many passages each code has (merged codes' counting as what replaces them), everyone's, this device holds. */
export const COUNTS = defineRoute({ method: 'GET', path: 'counts', reply: z.record(z.string(), z.number()) });

/**
 * Every document this device holds that is coded, with everyone's codings of it: each one's code (a merged code's as what
 * replaces it), where its passage is in the document's text (null: a point, or not found), and whether it codes the
 * document as a whole. In the order of their paths (0572: the code graph).
 */
export const CODED = defineRoute({
  method: 'GET',
  path: 'coded',
  reply: z.array(
    z.object({
      path: z.string(),
      codings: z.array(z.object({ code: z.string(), at: z.object({ from: z.number(), to: z.number() }).nullable(), whole: z.boolean() })),
    }),
  ),
});

/**
 * Every passage coded with a code (and the codes under it, `below`), across the documents this device holds; and every
 * document coded with it as a whole (`whole`, first in its document).
 */
export const RETRIEVE = defineRoute({
  method: 'GET',
  path: 'retrieve',
  query: z.object({ code: z.string(), below: z.enum(['0', '1']).optional() }),
  reply: z.array(
    z.object({
      path: z.string(),
      person: z.string(),
      id: z.string(),
      code: z.string(),
      by: z.string(),
      created: z.string(),
      quote: z.string().nullable(),
      at: z.object({ from: z.number(), to: z.number() }).nullable(),
      /** A place in a picture (1157). */
      area: z.literal(true).optional(),
      whole: z.boolean(),
      /** Yours (this host's person's): one you may give another code (0609, RECODE). */
      mine: z.boolean().optional(),
    }),
  ),
});

/**
 * Codings of yours given another code (0609: a code split): each by its document and id. Only yours, in your own file
 * beside each document; a document open here is left (its codings are kept in its room as it is edited): recode it
 * there. How many were given it, and the documents left open.
 */
export const RECODE = defineRoute({
  method: 'POST',
  path: 'recode',
  body: z.object({ into: z.string('into: a code’s id'), items: z.array(z.object({ path: z.string(), id: z.string() })).max(10000) }),
  reply: z.object({ recoded: z.number(), open: z.array(z.string()) }),
});

/**
 * Codes the codings here name that the codebook does not hold at all (0798: moved in from another workspace, say), each
 * with how many codings name it, everyone's, this device holds; and, where the codebook of another of the person's
 * workspaces on this device holds it, its name and colour there and that workspace's name.
 */
export const MISSING = defineRoute({
  method: 'GET',
  path: 'missing',
  reply: z.array(
    z.object({
      id: z.string(),
      count: z.number(),
      found: z.object({ label: z.string(), color: z.string().optional(), workspace: z.string() }).nullable(),
      // One of your own codings names it (1124): unsaid by a host from before it.
      yours: z.boolean().optional(),
    }),
  ),
});

/**
 * Codes the codings here name that the codebook does not hold, brought from where another workspace's codebook holds
 * them (0798): those of `ids`, or all; each with the codes it is under, marked as brought, to keep, merge or delete. How
 * many were added, and the codebook.
 */
export const BRING = defineRoute({
  method: 'POST',
  path: 'bring',
  body: z.object({ ids: z.array(z.string()).max(10000).optional() }),
  // `said`: what was brought and from where, in words (1124); unsaid by a host from before it.
  reply: z.object({ brought: z.number(), said: z.string().optional(), book: Codebook }),
});
