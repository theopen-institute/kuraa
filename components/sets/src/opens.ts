// Where a set's documents open, as the page offers it (0679, 1016): the core's ways to open one, in the set's own words.
// The page half's: set.ts, which both halves read, knows only the words.
import type { WayToOpen } from '@kuraa-writer/page-kit';
import { OPEN_AS, type OpenAs } from './set.js';

const isOpenAs = <T extends string>(v: T): v is T & OpenAs => (OPEN_AS as readonly string[]).includes(v);

/** A choice of where a document opens, by its name, and the others it stands for here (they open alike). */
export interface OpenChoice {
  as: OpenAs;
  name: string;
  also: readonly OpenAs[];
}
/**
 * The choices Open in offers (0679): the ways the core says a document can be opened in the window as it is (1016), those
 * a set's file has a word for. A set's choice is the workspace's, for every window: one not offered here is shown as the
 * one it opens like, and kept until another is chosen. A way with no word of its own (a phone's one peek) is kept as the
 * first it stands for.
 */
export function openChoices(ways: readonly WayToOpen[]): OpenChoice[] {
  return ways.flatMap((w) => {
    const also: OpenAs[] = w.also.filter(isOpenAs);
    const as: OpenAs | undefined = w.in === 'here' ? 'page' : isOpenAs(w.in) ? w.in : also.shift();
    return as ? [{ as, name: w.name, also }] : [];
  });
}
/** The choice offered here that a set's choice is shown as. */
export const openChoiceOf = (choices: readonly OpenChoice[], open: OpenAs): OpenChoice | undefined =>
  choices.find((c) => c.as === open || c.also.includes(open));
