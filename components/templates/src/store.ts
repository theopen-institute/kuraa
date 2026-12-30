// What Templates' page part knows of the workspace (0211): which folders are
// templates folders, for their marks and for the menus, and whether there are
// templates to offer. Asked as it comes into use, and again whenever its host
// half says something changed. Where the dialog makes its document: `into`.
import { ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { TEMPLATES } from './routes.js';

export const folders = shallowRef<readonly string[]>([]);
export const count = ref(0);
/** The template each folder's new documents begin with ('' the top level), by folder. */
export const defaults = shallowRef<Readonly<Record<string, string>>>({});
/** The folder the dialog is for ('' the top level), as its menu said, and what it is for: a new document, or the folder's template for new ones. */
export const into = ref('');
export const mode = ref<'new' | 'default'>('new');

let asked = 0;
export async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(TEMPLATES, { query: {} });
    if (n !== asked) return;
    const same = r.folders.length === folders.value.length && r.folders.every((f, i) => f === folders.value[i]);
    // Templates, and the shapes offered beside them (0591 §2): the dialog is offered where there is either.
    count.value = r.templates.length + r.shapes.length;
    defaults.value = r.defaults;
    if (!same) {
      folders.value = r.folders;
      ctx.files.marksChanged();
    }
  } catch {
    // Said where it matters: the dialog asks for itself.
  }
}

export function forget(): void {
  asked++;
  folders.value = [];
  count.value = 0;
  defaults.value = {};
}
