// The voices in the list (0721): which of the voices there are the player lists, and so which may be chosen for the
// person. Two rules, each on unless turned off (only voices in your languages; only a provider's better voices of a
// language, where it has any), then the person's own choices, voice by voice. Kept in read aloud's settings for them
// (`ctx.you`), which may be set otherwise on this device (0669).
import type { FeatureSettings, PageYou } from '@kuraa-writer/page-kit';
import type { Voice } from './voices.js';

export interface VoiceListing {
  /** Only voices that speak one of your languages. */
  yourLanguages: boolean;
  /** Within a provider, a language's plain voices left out where it has better ones of it. */
  better: boolean;
  /** Voices listed though the rules leave them out, by id. */
  shown: string[];
  /** Voices left out though the rules list them, by id. */
  hidden: string[];
}

/** The list as the rules make it, nothing chosen. */
export const RULES: VoiceListing = { yourLanguages: true, better: true, shown: [], hidden: [] };

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** The setting as kept in read aloud's settings for you: what differs from the rules alone. */
export function readListing(settings: FeatureSettings | null | undefined): VoiceListing {
  const s = settings ?? {};
  return { yourLanguages: s.languagesOnly !== false, better: s.betterOnly !== false, shown: ids(s.shownVoices), hidden: ids(s.hiddenVoices) };
}

/** Keep it, in place of what was kept: only what differs from the rules, the rest of the settings as they are. */
export function keepListing(you: PageYou, listing: VoiceListing): void {
  const { languagesOnly: _l, betterOnly: _b, shownVoices: _s, hiddenVoices: _h, ...rest } = you.get();
  const next: FeatureSettings = {
    ...rest,
    ...(listing.yourLanguages ? {} : { languagesOnly: false }),
    ...(listing.better ? {} : { betterOnly: false }),
    ...(listing.shown.length ? { shownVoices: [...new Set(listing.shown)] } : {}),
    ...(listing.hidden.length ? { hiddenVoices: [...new Set(listing.hidden)] } : {}),
  };
  you.set(Object.keys(next).length ? next : null);
}

/** A voice listed, or left out, by the person: their choice for it, the other undone. */
export function choose(listing: VoiceListing, voices: string[], listed: boolean): VoiceListing {
  const these = new Set(voices);
  const shown = listing.shown.filter((id) => !these.has(id));
  const hidden = listing.hidden.filter((id) => !these.has(id));
  return { ...listing, shown: listed ? [...shown, ...voices] : shown, hidden: listed ? hidden : [...hidden, ...voices] };
}

export const base = (language: string): string => language.toLowerCase().split('-')[0]!;

/**
 * Your languages, by their first part ('en'): those the browser asks for, those a voice was chosen for, and the
 * document's, where one is read.
 */
export function yourLanguages(o: { browser?: readonly string[]; chosen?: Record<string, string>; document?: string | null }): Set<string> {
  const out = new Set<string>();
  for (const l of o.browser ?? []) if (l) out.add(base(l));
  for (const l of Object.keys(o.chosen ?? {})) out.add(base(l));
  if (o.document) out.add(base(o.document));
  return out;
}

/** Whether a voice speaks one of these languages: as its own, or as one of the others it speaks. */
export const speaksAny = (v: Voice, languages: Set<string>): boolean => languages.has(base(v.language)) || !!v.languages?.some((l) => languages.has(base(l)));

/** Whose a voice is, for the rule of better voices: its provider, else its prefix ('system', 'browser'). */
const providerOf = (v: Voice): string => v.from ?? v.id.slice(0, v.id.indexOf(':'));

/** Whether the rules list a voice, among the others. */
function ruled(voices: Voice[], listing: VoiceListing, languages: Set<string>): Set<string> {
  let out = listing.yourLanguages ? voices.filter((v) => speaksAny(v, languages)) : voices;
  if (listing.better) {
    const better = new Set(voices.filter((v) => v.quality !== 'default').map((v) => `${providerOf(v)}\n${base(v.language)}`));
    out = out.filter((v) => v.quality !== 'default' || !better.has(`${providerOf(v)}\n${base(v.language)}`));
  }
  return new Set(out.map((v) => v.id));
}

/**
 * The voices listed, in the order given: those the rules list and those the person chose, less those they left out;
 * and `always` (the voice being read with) whatever they chose, and `chosen` (a language's voice chosen before)
 * unless they left it out since.
 */
export function listedVoices(voices: Voice[], listing: VoiceListing, languages: Set<string>, keep: { always?: string | null; chosen?: string[] } = {}): Voice[] {
  const rules = ruled(voices, listing, languages);
  const shown = new Set([...listing.shown, ...(keep.chosen ?? [])]);
  const hidden = new Set(listing.hidden);
  return voices.filter((v) => v.id === keep.always || (!hidden.has(v.id) && (shown.has(v.id) || rules.has(v.id))));
}
