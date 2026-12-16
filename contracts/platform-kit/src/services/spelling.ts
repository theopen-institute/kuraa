// `platform.spelling` (0369): the system's spell checker. A file for each point since 0792 R7; the kit's entry gives them all.

/** The system's spell checker (the desktop app's on a Mac: NSSpellChecker), for menus the page draws itself. */
export interface SpellingService {
  /** A misspelled word's suggestions (perhaps none); null if it is spelled right, or the spell checker did not answer. */
  suggest(word: string): Promise<string[] | null>;
  /** Take a word as spelled right from now on, in the system's own dictionary. */
  learn(word: string): void;
}
