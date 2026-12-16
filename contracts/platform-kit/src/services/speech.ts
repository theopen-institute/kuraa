// `platform.speech` (0254, 0369; 1.1 its player, 0695; 1.2 the player asks the host itself, 0811): the system's voices, and the app's own player. A file for each point since 0792 R7; the kit's entry gives them all.

/** One of the system's voices (0254). */
export interface SystemVoice {
  id: string;
  name: string;
  /** BCP 47: `en-US`. */
  language: string;
  quality: 'default' | 'enhanced' | 'premium';
}

/**
 * A passage said by a voice (0254), rendered: its audio, and its marks as ranges of the passage it was given
 * (UTF-16 units, as a string is indexed here), each at seconds from the audio's start.
 */
export interface SpokenPassage {
  sampleRate: number;
  /** 16-bit PCM, little-endian, one channel, as base64. */
  audio: string;
  marks: { from: number; to: number; at: number; kind: 'word' | 'sentence' }[];
}

/** The system's voices (0254: the desktop app's, on a Mac from macOS 14; the iPhone app's, from iOS 17). */
export interface SpeechService {
  voices(): Promise<SystemVoice[]>;
  speak(voice: string, text: string): Promise<SpokenPassage>;
  /**
   * The app's own player (0695), which goes on reading where the page cannot (in the background on a phone, in a
   * hidden window) and answers the lock screen and the media keys: absent where the app has none.
   * @since platform.speech 1.1
   */
  player?: SpeechPlayer;
}

/**
 * A reading handed to the app's player (0695): every passage's text at once, so that it can go on with none of the
 * page's help. @since platform.speech 1.1
 */
export interface SpeechReading {
  /** The page's id for it: each event names it, and each call. */
  id: string;
  /** The system's voice that says it, which the app renders itself; absent, the page gives each passage as it is wanted. */
  voice?: string;
  /** Each passage's text, in order. */
  passages: string[];
  /** Where it starts: a passage, and a place in its text (UTF-16 units). */
  passage: number;
  at: number;
  /** Its speed: 1 the voice's own. */
  rate: number;
  /** What the lock screen and Control Center call it: the document's title. */
  title: string;
  /**
   * Where the player asks for each passage itself (0811), a voice the app does not render: one of the page's feature's
   * own routes (a POST taking JSON), with a body for each passage, in order. So it reads on where the page cannot
   * answer `want` (suspended on a phone). The page goes on answering `want` too: an app before 1.2 asks it, and one
   * that cannot reach the host. @since platform.speech 1.2
   */
  ask?: SpeechAsk;
}

/** A feature's own route, and a body for each passage, which the app's player asks the host. @since platform.speech 1.2 */
export interface SpeechAsk {
  route: { method: string; path: string };
  bodies: unknown[];
}

/**
 * What the core gives the app of a reading's `ask` (0811): the route's address and headers, made for the feature whose
 * page asked, a body for each passage. Never a page's to give: the core drops one a page passes.
 */
export interface SpeechHostAsk {
  url: string;
  headers: { [name: string]: string };
  bodies: string[];
}

/**
 * What the player tells of a reading (0695): a passage begun, a word said (a range of the passage's text), a passage
 * it wants given (a voice the app does not render), paused or playing again by the person elsewhere (the lock screen,
 * a call, headphones taken out), its end, or why it stopped. @since platform.speech 1.1
 */
export type SpeechReadingEvent =
  | { reading: string; kind: 'passage'; passage: number }
  | { reading: string; kind: 'word'; passage: number; from: number; to: number }
  | { reading: string; kind: 'want'; passage: number }
  | { reading: string; kind: 'state'; state: 'playing' | 'paused' }
  | { reading: string; kind: 'end' }
  | { reading: string; kind: 'error'; message: string };

/** The app's own player (0695). One reading at a time: a reading started stops the one before. @since platform.speech 1.1 */
export interface SpeechPlayer {
  read(reading: SpeechReading): Promise<void>;
  /** A passage it wanted, rendered by the page (a voice of the host's), or why it could not be. */
  give(reading: string, passage: number, said: SpokenPassage | { failed: string }): void;
  pause(reading: string): void;
  resume(reading: string): void;
  stop(reading: string): void;
  setRate(reading: string, rate: number): void;
  /** Read from a place: a passage, and a place in its text. */
  seek(reading: string, passage: number, at: number): void;
  /** While the page is not seen: no word told (it goes on telling the passages). */
  quiet(reading: string, quiet: boolean): void;
  /** Told what it does, of every reading. Returns how to stop. */
  onReading(fn: (event: SpeechReadingEvent) => void): () => void;
}
