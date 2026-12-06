// Smart punctuation (decision 0274, step 4) as each person wants it: on unless they turn it off. Kept in the editor's
// settings for them (`ctx.you`, 0423 §4 and step 5: theirs on each of their devices, where it was this browser's), and
// turned on and off in the editor's own panel of them (Settings › Components, yours, under Editor: `settingsPanel`).
// Given to the formats' editors (EditorContext.typing), which make it (format-pandoc's, since 0298), asked at each
// character typed, so a change reaches the documents open at once.
import type { PageYou } from '@kuraa-writer/feature-kit/client';
import { S } from './strings.js';

/** Its key in the editor's settings for you: false where it is turned off; absent, on. */
const KEY = 'smartPunctuation';

/** Whether smart punctuation is on for this person: on unless they turned it off. */
export function smartPunctuationOn(you: PageYou): boolean {
  return you.get()[KEY] !== false;
}

/** Turn it on or off, for this person, wherever they are. */
export function keepSmartPunctuation(you: PageYou, on: boolean): void {
  const { [KEY]: _, ...rest } = you.get();
  const next = on ? rest : { ...rest, [KEY]: false };
  you.set(Object.keys(next).length ? next : null);
}

/** The editor's panel of your settings (`shell.settings`, `you`): its one switch, kept as it is changed. */
export function mountTypingSettings(you: PageYou, element: HTMLElement): () => void {
  const row = document.createElement('label');
  row.className = 'pref-check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.dataset.testid = 'smart-punctuation';
  box.checked = smartPunctuationOn(you);
  box.addEventListener('change', () => keepSmartPunctuation(you, box.checked));
  const hint = document.createElement('span');
  hint.className = 'pref-hint';
  hint.textContent = S.typing.about;
  row.append(box, ` ${S.typing.smart}`, hint);
  element.append(row);
  const stop = you.onChanged(() => (box.checked = smartPunctuationOn(you)));
  return () => {
    stop();
    row.remove();
  };
}
