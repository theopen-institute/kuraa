// What a device offers to do (0368): the work it can do, and for whom, as its hello says to the devices it is paired
// with, and as each device remembers what the others last said (hints.ts). Not a right: what a device may do is the
// policy's (Policy.can); what it offers changes as its programs come and go, and nobody signs it. Read here from what
// another device says, so bounded and checked: what a device says of itself is only ever shown and chosen by.

/** For whom a device does a kind of work (0368): nobody else, its own person's other devices, or anyone in the workspace. */
export type OfferedFor = 'nobody' | 'own' | 'members';

/** A kind of work a device can do (0368). */
export type Offer =
  /**
   * Rendering documents of these file types (`.md`, lower case, with the dot) to these formats (`html`, `pdf`…).
   * `code`: through an engine, where code runs (R Markdown, a PDF with LaTeX), not sealed as pandoc.wasm and Typst are.
   */
  | { work: 'render'; extensions: string[]; formats: string[]; code: boolean; for: OfferedFor }
  /**
   * Running code chunks: the languages its engines handle (`r`), in this environment (sandboxed, or it is not offered).
   * `label`s as people see them: the engine's ("R"), the environment's ("in a Podman container").
   */
  | { work: 'run'; engines: { id: string; label: string; handles: string[] }[]; environment: { id: string; label: string }; for: OfferedFor }
  /**
   * Keeping the workspace's whole history (0756; 0073 step 6, full history): every past version of what it reads, and,
   * sealed, the logs of what it does not. Not work sent to it: said for the owner's Health, which counts whole copies.
   */
  | { work: 'keep' }
  /**
   * Having let past versions of large files go (0771), relying on a whole copy for them. Not work either: said for the
   * owner's Health, which warns of no whole copy only where a device relies on one.
   */
  | { work: 'letGo' };

/** What a device last said it offers, and when (ms since 1970): remembered between runs (hints.ts). */
export interface OffersHeard {
  offers: Offer[];
  at: number;
}

const MOST_OFFERS = 16;
const MOST_ITEMS = 32;
const word = (v: unknown, most = 64): v is string => typeof v === 'string' && v.length > 0 && v.length <= most;
const words = (v: unknown, most = 64): string[] => (Array.isArray(v) ? v.filter((w) => word(w, most)).slice(0, MOST_ITEMS) : []);
const forWhom = (v: unknown): OfferedFor => (v === 'own' || v === 'members' ? v : 'nobody');

/**
 * What another device says it offers, as this one takes it: each offer of a kind known here, its words bounded; any
 * other left out. Never thrown on: a device that says something odd offers less.
 */
export function readOffers(v: unknown): Offer[] {
  if (!Array.isArray(v)) return [];
  const out: Offer[] = [];
  for (const o of v.slice(0, MOST_OFFERS)) {
    if (!o || typeof o !== 'object') continue;
    const x = o as Record<string, unknown>;
    if (x.work === 'render') {
      const extensions = words(x.extensions, 16).map((e) => e.toLowerCase()).filter((e) => e.startsWith('.'));
      const formats = words(x.formats, 32);
      if (extensions.length && formats.length) out.push({ work: 'render', extensions, formats, code: x.code === true, for: forWhom(x.for) });
    } else if (x.work === 'run') {
      const env = x.environment as Record<string, unknown> | undefined;
      if (!env || !word(env.id) || !word(env.label, 128)) continue;
      const engines = (Array.isArray(x.engines) ? x.engines : []).slice(0, MOST_ITEMS).flatMap((e) => {
        const g = e as Record<string, unknown> | null;
        return g && word(g.id) && word(g.label, 128) ? [{ id: g.id, label: g.label, handles: words(g.handles).map((h) => h.toLowerCase()) }] : [];
      }).filter((e) => e.handles.length);
      if (engines.length) out.push({ work: 'run', engines, environment: { id: env.id, label: env.label }, for: forWhom(x.for) });
    } else if (x.work === 'keep') out.push({ work: 'keep' });
    else if (x.work === 'letGo') out.push({ work: 'letGo' });
  }
  return out;
}

/** Whether two lists of offers say the same. */
export const sameOffers = (a: Offer[], b: Offer[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Whether `offers` render a file of this extension (`.md`) to `format`. */
export const rendersTo = (offers: Offer[], extension: string, format: string): boolean =>
  offers.some((o) => o.work === 'render' && o.extensions.includes(extension.toLowerCase()) && o.formats.includes(format));

/** Whether `offers` run chunks of `language` (`r`). */
export const runs = (offers: Offer[], language: string): boolean =>
  offers.some((o) => o.work === 'run' && o.engines.some((e) => e.handles.includes(language.toLowerCase())));
