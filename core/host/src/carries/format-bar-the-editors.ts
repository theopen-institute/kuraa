// TRANSITION(1000, until 0.39): whether you have the formatting bar shown (`formatBar` of your settings, 0396) moved into the text editor's own settings for you
//
// Before 1000 M5, it was a fixed key of the core's among your settings. Since, it is the text editor's, whose bar it is,
// among its settings for you (`feature:editor:formatBar`, as whether it fades is). What you chose is said there, dated
// as you chose it, unless the editor's own says later: the later of the two is yours, whichever computer of yours
// carries it, and two that do say the same. The old key is left as it is: no one reads it.
import { featureSetting, readEntries, type Kept } from '../you.js';
import { carry, type SettingsContext } from './carry.js';

const OLD = 'formatBar';
const EDITOR = 'editor';
const NEW = featureSetting(EDITOR, 'formatBar');

/** What is to be said under the new key, of your settings as in `text`: null where nothing, or it says so already, or later. */
function moved(text: string): Kept | null {
  const e = readEntries(text);
  const was = e[OLD];
  if (typeof was?.value !== 'boolean') return null;
  // Dated after the editor's settings kept whole (before 0379), which would else be read as taking it away.
  const at = Math.max(was.at, (e[featureSetting(EDITOR)]?.at ?? 0) + 1);
  return (e[NEW]?.at ?? 0) >= at ? null : { value: was.value, at };
}

/** The same, as this computer takes your settings: judged only where the file has something to move. */
async function waiting(ctx: SettingsContext): Promise<Kept | null> {
  return ctx.store && moved(await ctx.store.file()) ? moved(await ctx.store.taken()) : null;
}

export default carry({
  id: 'format-bar-the-editors',
  record: '1000',
  version: '0.37.0',
  until: '0.39',
  scope: 'settings',
  what: 'whether the formatting bar is shown, as you chose it, kept with the text editor’s settings',
  needed: async (ctx) => (await waiting(ctx)) !== null,
  carry: async (ctx) => {
    const k = await waiting(ctx);
    if (k) await ctx.store!.set({ [NEW]: k }, 'Keep the formatting bar with the text editor’s settings');
  },
});
