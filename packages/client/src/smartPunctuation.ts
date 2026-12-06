// Smart punctuation (decision 0274, step 4) as each person wants it: on unless they turn it off (Settings › You), kept
// in this browser. Given to the formats' editors (EditorContext.typing), which make it (format-pandoc's, since 0298).
import { browserStorage } from '@kuraa-writer/feature-kit/storage';

const KEY = 'kuraa:smart-punctuation';

/** Whether smart punctuation is on for this person in this browser: on unless they turned it off. */
export function smartPunctuationOn(): boolean {
  return browserStorage().local.get(KEY) !== 'off';
}

/** Turn it on or off, for this person in this browser; editors open take it at the next character typed. */
export function keepSmartPunctuation(on: boolean): void {
  if (on) browserStorage().local.remove(KEY);
  else browserStorage().local.set(KEY, 'off');
}
