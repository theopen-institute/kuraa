// The Sites feature's routes (0417 §8), defined once: its person part (./person-part.ts) and its workspace part
// (./index.ts) serve them, and its settings panel asks them, each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

// ——— Its person part's ———

const Site = z.object({
  id: z.string(),
  label: z.string(),
  feature: z.string(),
  /** Whose site the person's credential reaches, and where; null where they gave none. */
  account: z.object({ name: z.string(), address: z.string() }).nullable(),
});

/** Each kind of site, and whose site of it the person's credential reaches. */
export const SITES = defineRoute({ method: 'GET', path: 'sites', reply: z.object({ sites: z.array(Site) }) });

// ——— Its workspace part's ———

const SiteLink = z.object({
  path: z.string(),
  kind: z.object({ id: z.string(), label: z.string() }),
  site: z.string(),
  name: z.string(),
  by: z.object({ name: z.string(), you: z.boolean() }).nullable(),
  state: z.enum(['waiting', 'filling', 'in-step', 'elsewhere', 'problem']),
  why: z.array(z.string()),
  at: z.string().nullable(),
  documents: z.number(),
  waiting: z.number(),
  /** The site's drafts come here too (1108). */
  drafts: z.boolean(),
});

/** The places of this workspace linked to a site, as they stand; and whether it is empty, so that all of it may be linked (1085). */
export const LINKS = defineRoute({ method: 'GET', path: 'links', reply: z.object({ links: z.array(SiteLink), empty: z.boolean() }) });

const NOT_A_PLACE = 'A site can’t be linked there.';
/** The person's site of a kind linked to a folder of the workspace (`''`: the whole workspace), kept in step from a round a moment after. */
export const LINK = defineRoute({
  method: 'POST',
  path: 'link',
  body: z.object({ kind: z.string(NOT_A_PLACE).min(1, NOT_A_PLACE).max(100, NOT_A_PLACE), path: z.string(NOT_A_PLACE).max(1000, NOT_A_PLACE) }),
  reply: z.object({ path: z.string() }),
});

/** A place's link undone: its documents the workspace's own from then; or, asked to (`documents: 'delete'`, 1086), deleted with it. */
export const UNLINK = defineRoute({ method: 'POST', path: 'unlink', body: z.object({ path: z.string(NOT_A_PLACE).max(1000, NOT_A_PLACE), documents: z.enum(['keep', 'delete']).optional() }), reply: z.object({ ok: z.literal(true) }) });

/** Whether the site's drafts come to a place linked here too (1108): those there already stay either way. */
export const DRAFTS = defineRoute({ method: 'POST', path: 'drafts', body: z.object({ path: z.string(NOT_A_PLACE).max(1000, NOT_A_PLACE), drafts: z.boolean() }), reply: z.object({ ok: z.literal(true) }) });

/** Every place linked here kept in step now, by this Kuraa where it is the linker's: how they stand after. */
export const KEEP = defineRoute({ method: 'POST', path: 'keep', reply: z.object({ links: z.array(SiteLink) }) });
