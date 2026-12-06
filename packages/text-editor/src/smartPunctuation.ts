// Smart punctuation (decision 0274, step 4) as each person wants it: on unless they turn it off (Settings › You, the
// core's, which keeps the choice in this browser under this key). Given to the formats' editors (EditorContext.typing),
// which make it (format-pandoc's, since 0298). Read here as the core writes it until the choice is the person's
// settings that `ctx.you` gives (0423 step 2's list of what the editor still reaches: step 5).
import { browserStorage } from '@kuraa-writer/feature-kit/storage';

const KEY = 'kuraa:smart-punctuation';

/** Whether smart punctuation is on for this person in this browser: on unless they turned it off. */
export function smartPunctuationOn(): boolean {
  return browserStorage().local.get(KEY) !== 'off';
}
