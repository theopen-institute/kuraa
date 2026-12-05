// Voices (run.voices, 0326): what reads a passage aloud (decision 0254).
// Its version is `RUN_KINDS.voices`: what is added here is marked `@since run.voices 1.n`.
import type { CredentialDeclaration } from './base.js';
import type { RendererDownload } from './code.js';

// ---------------------------------------------------------------------------
// Voices (decision 0254): what reads a passage aloud, and when each of its words is said, so that the page marks the
// word being said as it plays. A voice source says one passage at a time (a sentence or a few); the reader in the
// page asks for the next while one plays.

/** One of a voice source's voices. @since 2.2 */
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
}

/**
 * A passage said: its audio, 16-bit mono PCM, and when its words (and, where the voice says, its sentences) are said:
 * each mark a range of the passage as given (UTF-16 units), at seconds from the audio's start, in order. A word the
 * voice says that is not in the passage as written (a number or an address spelled out) is marked as the passage's
 * stretch it was said for. @since 2.2
 */
export interface SaidPassage {
  sampleRate: number;
  pcm: Int16Array;
  marks: { from: number; to: number; at: number; kind: 'word' | 'sentence' }[];
}

/**
 * Voices that say text (0254), in the host: on this computer (Kokoro, its model fetched when first wanted), or by a
 * service the text is sent to. @since 2.2
 */
export interface VoiceSource {
  /** Its id ('kokoro'), as RUN_ID. */
  id: string;
  /** What people call it: 'Kokoro'. */
  label: string;
  /** A sentence on what it is (the Components panel, the player). */
  description: string;
  /**
   * What it says with now, as a short id (its model and version), so that a passage kept from another is not reused:
   * the host keeps what was said, on this computer, by source, this, voice and text.
   */
  version: string;
  /**
   * Where the text goes to be said, named ('ElevenLabs'): absent, nowhere; it is said on this computer. One that
   * sends it is used for a workspace only once the person has said yes there (the host asks, keeps the answer).
   */
  sendsTo?: string;
  /** What the service says it does with what it is sent (kept, learned from), in a sentence or two: said as it asks. */
  privacy?: string;
  /**
   * What the person enters to use it (their own API key, 0298), checked to say whose account it is and what it allows,
   * in words ('Creator plan: 12,000 of 100,000 characters used'). Absent: it needs none.
   */
  credential?: CredentialDeclaration;
  /** What it fetches before it can speak (a model), kept once per computer: listed with the tools. */
  downloads?: RendererDownload[];
  /** Why it cannot speak on this computer at all (no runtime built for it), in words; null where it can, once fetched. */
  unusable?(): Promise<string | null>;
  /** Its voices, whether or not what they need is fetched yet; one with a credential lists those its account has. */
  voices(o?: { credential?: string | null }): VoiceInfo[] | Promise<VoiceInfo[]>;
  /**
   * Say a passage with one of its voices. Rejects, in words for people, where it cannot (not fetched, no key).
   * `around`: the text before and after it (a sentence or so each), for a voice that keeps its tone across passages.
   */
  say(voice: string, text: string, o?: { signal?: AbortSignal; credential?: string | null; around?: { before: string; after: string } }): Promise<SaidPassage>;
  /**
   * Memory short on the device (0401): what it holds that it can load again (a model) let go of now, if it is not
   * speaking. @since run.voices 1.1
   */
  letGo?(): void;
}

/**
 * The core's `voices` service (0254): the host's voices, for the reader (a feature that `uses` it), only on a host
 * that is its person's own (null elsewhere: a server says nothing aloud for those it serves). @since 2.2
 */
export const VOICES_SERVICE = 'voices';

/** A voice source as the reader shows it: whether it can speak, and what it would fetch first. @since 2.2 */
export interface VoiceSourceState {
  id: string;
  label: string;
  description: string;
  sendsTo?: string;
  /** The languages its voices speak (BCP 47), whether or not they can be said yet: what it would be offered for. */
  languages: string[];
  /** Whether its voices can be said now. */
  ready: boolean;
  /** Why it cannot be used here at all, in words: null where it can. */
  unusable: string | null;
  /** What it fetches before it can speak, as it stands; null where it fetches nothing. */
  download: { bytes: number; state: 'absent' | 'downloading' | 'ready' | 'removing'; progress?: string; error?: string } | null;
  /** What the service says it does with what it is sent. */
  privacy?: string;
  /** What is entered to use it, where it needs something; and whose it is, once entered (null: not yet). */
  credential?: { label: string; placeholder?: string; help?: string };
  account?: { name: string } | null;
  /** For one that sends the text away: whether the person has said yes to that for this workspace. */
  consented?: boolean;
}

/** @since 2.2 */
export interface VoicesService {
  /** The voice sources, as they stand. */
  sources(): Promise<VoiceSourceState[]>;
  /** The voices that can be said now, each with its source's id. */
  voices(): Promise<(VoiceInfo & { source: string })[]>;
  /**
   * Say a passage (each time: what was said is kept by whoever asks, 0298). Refused (403) with a voice that sends the
   * text away, until the person has said yes for this workspace.
   */
  say(source: string, voice: string, text: string, o?: { signal?: AbortSignal; around?: { before: string; after: string } }): Promise<SaidPassage>;
  /** A source's version (`VoiceSource.version`): what it says is said anew once it changes. 404 where there is none. */
  version(source: string): string;
  /** Fetch what a source needs before it can speak (joining a fetch under way); `sources()` says how far it has come. */
  fetch(source: string): void;
  /** Say yes (or no again) to a source's sending this workspace's text away. */
  consent(source: string, yes: boolean): Promise<void>;
}
