// Your name as the author of the files you export (decision 0458): given in each file's own details (a PDF's, Word's,
// an HTML page's, an EPUB's), where the document names no author, unless you turned it off. One of your settings, kept
// in step among your computers (0205), and in this browser for a page whose host does not keep them. Shown and changed
// where you export (0484: the renders' service's `nameInFiles`), and read here, with the renders, not by the shell
// (0613 §4.8): the shell only carries it among your settings.
import { ref, watch } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { NameInFiles } from '@kuraa-writer/page-kit';

const KEY = 'kuraa:name-in-files';

/** Your name put in the files you export: yes unless you said not. */
function loadNameInFiles(): boolean {
  return browserStorage().local.get(KEY) !== 'off';
}

function saveNameInFiles(on: boolean): void {
  browserStorage().local.set(KEY, on ? 'on' : 'off');
}

/**
 * The setting, for the renders (featureHost's `coreHost.renders`): whether your name is put in, the name a render's file
 * gives as its author (yours, unless you turned it off), changed where you export and sent among your settings
 * (`changed`), and taken as set on another of your devices (`apply`).
 */
export function useNameInFiles(o: { name: () => string; changed: (on: boolean) => void }) {
  const on = ref(loadNameInFiles());
  const set = (now: boolean) => {
    on.value = now;
    saveNameInFiles(now);
    o.changed(now);
  };
  const service: NameInFiles = {
    on: () => on.value,
    set,
    onChange: (fn) => watch(on, () => fn()),
  };
  return {
    service,
    on: () => on.value,
    author: (): string | null => (on.value ? o.name().trim() || null : null),
    /** As set elsewhere (your settings, 0205): kept here, not sent again. */
    apply(now: boolean) {
      if (now === on.value) return;
      on.value = now;
      saveNameInFiles(now);
    },
  };
}
