// Your name as the author of the files you export (decision 0458): given in each file's own details (a PDF's, Word's,
// an HTML page's, an EPUB's), where the document names no author, unless you turned it off. One of your settings, kept
// in step among your computers (0205), and in this browser for a page whose host does not keep them. Shown and changed
// where you export (0484: the renders' service's `nameInFiles`), and read here, with the renders, not by the shell
// (0613 §4.8): the shell only carries it among your settings.
import { watch } from 'vue';
import type { NameInFiles } from '@kuraa-writer/page-kit';
import type { YourSettings } from './yourSettings.js';

/**
 * The setting, for the renders (featureHost's `coreHost.renders`): whether your name is put in, the name a render's file
 * gives as its author (yours, unless you turned it off), changed where you export: one of your settings (yourSettings.ts).
 */
export function useNameInFiles(o: { name: () => string; yours: Pick<YourSettings, 'value' | 'set'> }) {
  const on = o.yours.value.nameInFiles;
  const service: NameInFiles = {
    on: () => on.value,
    set: (now) => o.yours.set({ nameInFiles: now }),
    onChange: (fn) => watch(on, () => fn()),
  };
  return {
    service,
    author: (): string | null => (on.value ? o.name().trim() || null : null),
  };
}
