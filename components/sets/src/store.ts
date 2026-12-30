// What document sets' client half knows of the workspace (0142): which folders
// are sets, for their marks in the file tree and for which folders the list is
// offered. Asked as it comes into use, and again whenever its host half says
// something changed.
import { shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { RouteAnswer } from '@kuraa-writer/feature-kit';
import { SETS, type SET } from './routes.js';

export const sets = shallowRef<ReadonlySet<string>>(new Set());

let asked = 0;
export async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(SETS);
    if (n !== asked) return;
    const next = new Set(r.sets);
    const same = next.size === sets.value.size && [...next].every((s) => sets.value.has(s));
    if (!same) {
      sets.value = next;
      ctx.files.marksChanged();
    }
  } catch {
    // Said where it matters: the list, when shown, asks for itself.
  }
}

/** A set just made or unmade here, at once (the host's word follows). */
export function setKnown(ctx: PageContext, folder: string, isSet: boolean): void {
  const next = new Set(sets.value);
  if (isSet) next.add(folder);
  else next.delete(folder);
  sets.value = next;
  ctx.files.marksChanged();
}

/**
 * Sets made here and not yet shown as their list: the first showing of one opens its columns, to choose them (0437).
 * Only then, not each time a set with no columns yet is opened again.
 */
const justMade = new Set<string>();
export function madeHere(folder: string): void {
  justMade.add(folder);
}
/** Whether the set was just made here, said once. */
export function takeJustMade(folder: string): boolean {
  return justMade.delete(folder);
}

/**
 * Each set as its list last showed it (1036), by folder: drawn at once as it is opened again, and the host's answer over
 * it as it comes, which for some hundred documents takes a phone a second or two.
 */
export const lastShown = new Map<string, RouteAnswer<typeof SET>>();

/** Where each set's calendar was left (1117), by folder: its month, and the day in it, there again as a document opened from it is left. */
export const calendarAt = new Map<string, { month: string; day: string }>();

export function forget(): void {
  asked++;
  lastShown.clear();
  calendarAt.clear();
  sets.value = new Set();
  justMade.clear();
}

/** Titles typed for documents that could not be made after all, their set no longer shown (1016), by folder: in its field again as it is. */
export const unmade = new Map<string, string>();
