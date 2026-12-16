// The Source view's three-way merge (SourceEditor.fromDocument): the document's change, found against the source both
// started from, made on the source as it is now, with the user's edits the document has not read yet in it.
import { ChangeSet } from '@codemirror/state';
import { hunksBy } from '@kuraa-writer/format-kit';

/** The change that makes `from` read `to`: a part for each stretch changed, by the merge's own matching of characters. */
export function textChanges(from: string, to: string): ChangeSet {
  const parts = from === to ? [] : hunksBy(from.split(''), to.split('')).map((h) => ({ from: h.base[0], to: h.base[0] + h.base[1], insert: to.slice(h.other[0], h.other[0] + h.other[1]) }));
  return ChangeSet.of(parts, from.length);
}

/**
 * Their change to `base` (`theirs`, the document's text now) made on the source as it is (`ours`: `base` with edits not
 * yet in the document): found against `base` stretch by stretch, then mapped over ours, as @codemirror/collab rebases a
 * change over those not yet confirmed. Where both put text at one place, theirs goes first; what one side typed where
 * the other deleted is kept. Dispatched on `ours`, a selection is mapped stretch by stretch, so a cursor between two of
 * their changes stays where it is.
 */
export function rebaseOnto(base: string, ours: string, theirs: string): ChangeSet {
  const remote = textChanges(base, theirs);
  return ours === base ? remote : remote.map(textChanges(base, ours), true);
}
