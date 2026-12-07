// `kuraa.page` 5 → 6 (0434 §4, §5): what a page part whose manifest names `kuraa.page` 5 is given, the newest's context
// speaking 6. 6 is 5 without the members that left it for points of their own, each given only to a part whose manifest
// names that point; a part naming 5 never names them, so this step says them (`names`), and the page gives it those
// members as though its manifest named them (feature-kit's `namedAs`, read wherever the page asks whether a manifest
// names a point). The context itself is the same object: its shape did not change, only who is given what.
//
// Amended by each split made before a release carries 6.0 (0434 §5: `kuraa.drag` first, then `kuraa.page.files` and
// `kuraa.page.window`): each adds its points to `MOVED`, gates their members on the page as `drag`, `files` and `window`
// are gated (packages/client/src/features.ts, `ofPoint`), and changes `given` only where 6's shape is no longer 5's (a
// member renamed or reshaped, not just moved to a point of its own).
import { translation } from '@kuraa-writer/feature-kit';
import type { PageContext, PageContext5 } from '../page.js';

/** The points `kuraa.page` 6 left 5's members to, at the version they started at: a part naming 5 is given them. */
export const MOVED = Object.freeze({
  // `ctx.drag` and its types (0426 H4): Pragmatic drag and drop's shapes, the likeliest to break.
  'kuraa.drag': '1.0',
  // `ctx.files` and its types: the tree, files opened and changed, file drags within the page, what was dropped.
  'kuraa.page.files': '1.0',
  // `ctx.window` and its types: menus, popovers, dialogs, questions, surfaces opened, what the main area shows.
  'kuraa.page.window': '1.0',
  // The window's ProseMirror view (`overEditor`, `open`'s `editor`, 0434 §6): ProseMirror's shape.
  'kuraa.prosemirror': '1.2',
} as const);

/** The step: the same context, and the points it named in 5 without saying so. */
export const KURAA_PAGE_5 = translation<PageContext, PageContext5>('kuraa.page', 5, {
  given: (ctx) => ctx,
  names: MOVED,
});
