// Your name as the author of the files you export (decision 0457): given in each file's own details (a PDF's, Word's,
// an HTML page's, an EPUB's), where the document names no author, unless you turned it off. One of your settings, kept
// in step among your computers (0205), and in this browser for a page whose host does not keep them.
import type { InjectionKey, Ref } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';

const KEY = 'kuraa:name-in-files';

/** Your name put in the files you export: yes unless you said not. */
export function loadNameInFiles(): boolean {
  return browserStorage().local.get(KEY) !== 'off';
}

export function saveNameInFiles(on: boolean): void {
  browserStorage().local.set(KEY, on ? 'on' : 'off');
}

/** The setting, for Settings › You to show and change. */
export interface NameInFilesState {
  on: Readonly<Ref<boolean>>;
  set(on: boolean): void;
}

export const NAME_IN_FILES: InjectionKey<NameInFilesState> = Symbol('name-in-files');
