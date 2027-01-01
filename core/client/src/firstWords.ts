// The words shown before the page's code runs and after it is gone (0982, 0412), in the language chosen (1155): the
// page's "Starting Kuraa…", kept in this browser for its first screen (apps/web/public/first-screen.js), and those of
// an app's own first and closing pages, handed to the app to keep. They are the page's to say, as it has the language's
// packs; in English, nothing is kept, and each page says its own.
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { chosenLanguage } from './language.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';

/** Each of those words, by what it is for. */
export type FirstWords = { [K in keyof typeof S.openings]: string };

/** Read by apps/web/public/first-screen.js. */
const KEY = 'kuraa:first-words';

/** Kept as the page starts: another language chosen loads the page again. */
export function keepFirstWords(shell: Pick<Shell, 'keepWords'>): void {
  const words: FirstWords | null = chosenLanguage() ? { ...S.openings } : null;
  const { local } = browserStorage();
  if (words) local.set(KEY, words.starting);
  else local.remove(KEY);
  shell.keepWords?.(words);
}
