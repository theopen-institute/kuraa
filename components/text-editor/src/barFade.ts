// The formatting bar over the text faded while you type (decision 0525), as each person wants it: on unless they turn
// it off. Kept in the editor's settings for them (`ctx.you`, as smart punctuation is: theirs on each of their devices),
// and turned on and off in the editor's own panel of them (Settings › Editor, 1009), the bar being
// the editor's. The bar itself fades and comes back (FormatBar.vue); this only says whether it does. And whether it is
// shown at all (0396), a setting beside it (1000 M5), turned on and off by the shell's command and the ⋯ menu's line.
import type { PageYou } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

/** Its key in the editor's settings for you: false where it is turned off; absent, on. */
const KEY = 'formatBarFades';

/** Whether the bar over the text fades while this person types: it does unless they turned it off. */
export function formatBarFades(you: PageYou): boolean {
  return you.get()[KEY] !== false;
}

/** Whether the bar over the text is shown to this person: it is unless they hid it. The shell writes it, by this name (its formatBar.ts). */
export function formatBarShown(you: PageYou): boolean {
  return you.get().formatBar !== false;
}

/** Turn it on or off, for this person, wherever they are. */
export function keepFormatBarFades(you: PageYou, on: boolean): void {
  const { [KEY]: _, ...rest } = you.get();
  const next = on ? rest : { ...rest, [KEY]: false };
  you.set(Object.keys(next).length ? next : null);
}

/** Its switch in the editor's panel of your settings (`shell.settings`, `you`), kept as it is changed. */
export function mountBarFadeSetting(you: PageYou, element: HTMLElement): () => void {
  const row = document.createElement('label');
  row.className = 'pref-check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.dataset.testid = 'format-bar-fades';
  box.checked = formatBarFades(you);
  box.addEventListener('change', () => keepFormatBarFades(you, box.checked));
  const hint = document.createElement('span');
  hint.className = 'pref-hint';
  hint.textContent = S.typing.barFadesAbout;
  row.append(box, ` ${S.typing.barFades}`, hint);
  element.append(row);
  const stop = you.onChanged(() => (box.checked = formatBarFades(you)));
  return () => {
    stop();
    row.remove();
  };
}
