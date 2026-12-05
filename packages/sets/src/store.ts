// What document sets' client half knows of the workspace (0142): which folders
// are sets, for their marks in the file tree and for which folders the list is
// offered. Asked as it comes into use, and again whenever its host half says
// something changed.
import { shallowRef } from 'vue';
import type { FeatureClientContext } from '@kuraa/feature-kit/client';
import { SETS } from './routes.js';

export const sets = shallowRef<ReadonlySet<string>>(new Set());

let asked = 0;
export async function load(ctx: FeatureClientContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(SETS);
    if (n !== asked) return;
    const next = new Set(r.sets);
    const same = next.size === sets.value.size && [...next].every((s) => sets.value.has(s));
    if (!same) {
      sets.value = next;
      ctx.marksChanged();
    }
  } catch {
    // Said where it matters: the list, when shown, asks for itself.
  }
}

/** A set just made or unmade here, at once (the host's word follows). */
export function setKnown(ctx: FeatureClientContext, folder: string, isSet: boolean): void {
  const next = new Set(sets.value);
  if (isSet) next.add(folder);
  else next.delete(folder);
  sets.value = next;
  ctx.marksChanged();
}

export function forget(): void {
  asked++;
  sets.value = new Set();
}
