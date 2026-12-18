// Read aloud's contract (0427 §4): what other components may use of @kuraa-writer/read-aloud, imported by name and
// given by the host, one copy, read aloud's. Two points:
//
// - `read-aloud.voices` 1.0, its provider contract: a voice source (Kokoro on this computer, a cloud service with the
//   person's own key), contributed by a provider's person part (`contribute(VOICES, …)`), reached with the provider's
//   own credential and its own downloads, which read aloud never holds;
// - `read-aloud.speech` 1.0, its service, offered by its person part: the voice sources as they stand, saying a passage
//   with one, fetching what one needs, and what the person said yes to for each workspace (a source that sends the text
//   away), for read aloud's own workspace part, whose routes the player asks.
//
// The system's voices (a Mac's, the browser's) are the page's (`platform.speech`), not a provider's: the player reads
// with them beside these, as it did. Plain types and two constants: no framework, no state. Members added within 1.x
// say `@since read-aloud.voices 1.n` or `@since read-aloud.speech 1.n`.
import { contributionPoint, servicePoint } from '@kuraa-writer/feature-kit';
import { type GivenDownload } from '@kuraa-writer/host-kit';

/** One of a voice source's voices. */
export interface VoiceInfo {
  /** Its id in its source: 'af_heart'. */
  id: string;
  /** What people call it: 'Heart'. */
  name: string;
  /** What it speaks, BCP 47: 'en-US'. */
  language: string;
  /** How good it sounds, beside the system's voices: 'premium' the best. */
  quality: 'default' | 'enhanced' | 'premium';
  /** The other languages it speaks as well (a multilingual voice's), BCP 47 or ISO 639-1. */
  languages?: string[];
  /**
   * What it needs before it can say anything, where the account it comes with lacks that now, in words for people:
   * 'a paid plan'. Listed with it, so the person sees why, but never chosen for them.
   */
  needs?: string;
}

/**
 * A passage said: its audio, 16-bit mono PCM, and when its words (and, where the voice says, its sentences) are said:
 * each mark a range of the passage as given (UTF-16 units), at seconds from the audio's start, in order. A word the
 * voice says that is not in the passage as written (a number or an address spelled out) is marked as the passage's
 * stretch it was said for.
 */
export interface SaidPassage {
  sampleRate: number;
  pcm: Int16Array;
  marks: { from: number; to: number; at: number; kind: 'word' | 'sentence' }[];
}

/**
 * A voice source (0254), as a provider's person part contributes it to read aloud (`read-aloud.voices` 1.0): voices
 * that say text on this computer (Kokoro, its model fetched when first wanted) or by a service the text is sent to,
 * with the provider's own credential (`ctx.credential(name)`, declared on its `defineHost`) and its own downloads
 * (declared there too, fetched by the core): read aloud never holds the secret. Each part hears memory short on its
 * own (`ctx.onMemoryLow`), and lets go of what it can load again.
 */
export interface VoiceSource {
  /** Its id ('kokoro'): lowercase words, digits and dashes. What it said is kept by it. */
  id: string;
  /** What people call it: 'Kokoro'. */
  label: string;
  /** A sentence on what it is (the player). */
  description: string;
  /**
   * What it says with now, as a short id (its model and version), so that a passage kept from another is not reused:
   * read aloud keeps what was said, on this computer, by source, this, voice and text.
   */
  version: string;
  /**
   * Where the text goes to be said, named ('ElevenLabs'): absent, nowhere; it is said on this computer. One that
   * sends it is used for a workspace only once the person has said yes there (read aloud asks, keeps the answer).
   */
  sendsTo?: string;
  /** What the service says it does with what it is sent (kept, learned from), in a sentence or two: said as it asks. */
  privacy?: string;
  /**
   * Whose account its credential reaches ('Creator plan: 12,000 of 100,000 characters used'), for a source that needs
   * one: null without one entered (or none kept on this host), and then its voices are not offered. Absent: it needs
   * none.
   */
  account?(): Promise<{ name: string } | null>;
  /**
   * What it fetches before it can speak (a model), each one of its own downloads as its part has it
   * (`ctx.download(id)`): read aloud reads how each stands and starts them; the core fetches them, once per computer.
   */
  downloads?: GivenDownload[];
  /**
   * A choice it offers for this device (1.1: Kokoro's model, 8-bit or 16-bit, 0881), shown with its voices in read
   * aloud's settings. What the option chosen needs is among its `downloads` from then on (read aloud fetches it as it
   * is chosen), and its `version` names it, so passages kept from the other are not reused. Absent: none.
   */
  choice?: SourceChoice;
  /** Why it cannot speak on this computer at all (no runtime built for it), in words; null where it can, once fetched. */
  unusable?(): Promise<string | null>;
  /** Its voices, whether or not what they need is fetched yet; one with a credential lists those its account has. */
  voices(): VoiceInfo[] | Promise<VoiceInfo[]>;
  /**
   * Say a passage with one of its voices: the passage, or why it could not be said, in words for people (not fetched,
   * no key, the service's refusal), as `saying` makes it. A contribution is guarded (a function that throws is taken
   * as saying nothing, its error in the log), so a failure thrown would reach the person as nothing.
   * `around`: the text before and after it (a sentence or so each), for a voice that keeps its tone across passages.
   */
  say(voice: string, text: string, o?: { signal?: AbortSignal; around?: { before: string; after: string } }): Promise<SaidPassage | NotSaid>;
}

/**
 * A choice a source offers for this device (`VoiceSource.choice`, 1.1): its options by name, which is chosen, and
 * choosing one. Kept by the source, for the device alone.
 */
export interface SourceChoice {
  /** What is chosen, in a word or two: 'Model'. */
  label: string;
  /** Its options in order, each with a line on what it means ('Fuller; 163 MB more, slower'). */
  options: { id: string; label: string; about: string }[];
  /** The option chosen now. */
  chosen(): Promise<string>;
  /** Choose an option; refused (throws) for one it has not. */
  choose(id: string): Promise<void>;
}

/** A passage not said, in words for people; `status` as HTTP says it (409: no key; 429: too much for now; 502: not reached). */
export interface NotSaid {
  failed: string;
  status?: number;
}

/** A provider's `say`: what `fn` says, or what it threw (its message, and its `status` where it has one), not said. */
export async function saying(fn: () => Promise<SaidPassage>): Promise<SaidPassage | NotSaid> {
  try {
    return await fn();
  } catch (e) {
    const status = (e as { status?: unknown } | null)?.status;
    return { failed: e instanceof Error ? e.message : String(e), ...(typeof status === 'number' ? { status } : {}) };
  }
}

/** What a `say` gave: the passage, or its failure thrown (an Error carrying its `status`). */
export function passageOf(r: SaidPassage | NotSaid): SaidPassage {
  if ('failed' in r) throw Object.assign(new Error(r.failed), r.status !== undefined ? { status: r.status } : {});
  return r;
}

/** `read-aloud.voices` 1.x, a contribution point and provider contract, passed on by the service point `read-aloud.speech`: read aloud's sources of voices; a provider's manifest requires it, so it is off while read aloud is. */
export const VOICES = contributionPoint<VoiceSource>('read-aloud.voices', 1);

/** `read-aloud.speech` 1.x, a service point: read aloud's speech, every source's voices: `ctx.service(SPEECH)`. */
export const SPEECH = servicePoint<Speech>('read-aloud.speech', 1);

/** A voice source as the player shows it: whether it can speak, and what it would fetch first. */
export interface VoiceSourceState {
  id: string;
  label: string;
  description: string;
  sendsTo?: string;
  /** What the service says it does with what it is sent. */
  privacy?: string;
  /** For one that sends the text away: whether the person has said yes to that for the workspace asked about. */
  consented?: boolean;
  /** For one that needs a credential: whose account it reaches, or null where none is entered. */
  account?: { name: string } | null;
  /** The languages its voices speak (BCP 47), whether or not they can be said yet: what it would be offered for. */
  languages: string[];
  /** Whether its voices can be said now. */
  ready: boolean;
  /** Why it cannot be used here at all, in words: null where it can. */
  unusable: string | null;
  /** What it fetches before it can speak, as it stands; null where it fetches nothing. */
  download: { bytes: number; state: 'absent' | 'downloading' | 'ready' | 'removing'; progress?: string; error?: string } | null;
  /** A choice it offers for this device (1.1), as it stands; absent where it offers none. */
  choice?: { label: string; options: { id: string; label: string; about: string }[]; chosen: string };
}

/**
 * The person's voices (`read-aloud.speech` 1.0), from read aloud's person part: on a host that runs it for them,
 * whichever workspaces are open; null elsewhere (a server reads aloud for nobody it serves). A workspace is named by
 * its first commit (`kuraa.rendered`'s `workspace()`), the same in every copy of it: what the person said yes to there
 * holds in each. Ask again as it is used rather than keep it.
 */
export interface Speech {
  /** The voice sources, as they stand, with what the person said yes to for `workspace` (null: for none). */
  sources(workspace: string | null): Promise<VoiceSourceState[]>;
  /** The voices that can be said now, each with its source's id. */
  voices(): Promise<(VoiceInfo & { source: string })[]>;
  /**
   * Say a passage (each time: what was said is kept by whoever asks). Refused (403) with a voice that sends the text
   * away, until the person has said yes for `workspace`; refused (409) for one whose credential is not entered.
   */
  say(workspace: string | null, source: string, voice: string, text: string, o?: { signal?: AbortSignal; around?: { before: string; after: string } }): Promise<SaidPassage>;
  /** A source's version (`VoiceSource.version`): what it says is said anew once it changes. Throws (404) where there is none. */
  version(source: string): string;
  /** Fetch what a source needs before it can speak (joining a fetch under way); `sources()` says how far it has come. */
  fetch(source: string): void;
  /** Say yes (or no again) to a source's sending `workspace`'s text away. */
  consent(workspace: string, source: string, yes: boolean): Promise<void>;
  /** Choose a source's option (`VoiceSource.choice`, 1.1), and fetch what it needs. Throws (404) where there is no such choice or option. */
  choose(source: string, option: string): Promise<void>;
}
