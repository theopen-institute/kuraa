// What Templates' client half knows of the workspace (0200): which folders are
// templates folders, for their marks and for the menus, and whether there are
// templates to offer. Asked as it comes into use, and again whenever its host
// half says something changed. Where the dialog makes its document: `into`.
import { ref, shallowRef } from 'vue';
import type { FeatureClientContext } from '@kuraa/feature-kit/client';

export const folders = shallowRef<readonly string[]>([]);
export const count = ref(0);
/** The folder New from template makes its document in ('' the top level), as its menu said. */
export const into = ref('');

let asked = 0;
export async function load(ctx: FeatureClientContext): Promise<void> {
  const n = ++asked;
  try {
    const r = (await ctx.request('GET', 'templates')) as { folders: string[]; templates: unknown[] };
    if (n !== asked) return;
    const same = r.folders.length === folders.value.length && r.folders.every((f, i) => f === folders.value[i]);
    count.value = r.templates.length;
    if (!same) {
      folders.value = r.folders;
      ctx.marksChanged();
    }
  } catch {
    // Said where it matters: the dialog asks for itself.
  }
}

export function forget(): void {
  asked++;
  folders.value = [];
  count.value = 0;
}
