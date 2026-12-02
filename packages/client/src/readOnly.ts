// A document the person may not change (0066), as one rule: nothing done on this page changes it. Not
// typing alone, which the view's `editable` stops, but whatever else would dispatch a change to it: a
// feature setting its header (the Words panel's target), the click under an empty document's header,
// find's replacing, a plugin tidying after a remote change. Peers refuse such a change (0072), but
// the person's own host would commit it. The room's own transactions pass: others' edits, which
// arrive live, and the room's text drawn as it opens.
import { Plugin, type Transaction } from 'prosemirror-state';

/**
 * The plugin: while `readOnly()`, a transaction that changes the document is dropped, unless
 * `fromRoom` says it came from the room (y-prosemirror's, the document's text as the room has it).
 */
export function readOnlyGuard(readOnly: () => boolean, fromRoom: (tr: Transaction) => boolean): Plugin {
  return new Plugin({ filterTransaction: (tr) => !tr.docChanged || !readOnly() || fromRoom(tr) });
}
