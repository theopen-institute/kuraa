// The file tree's contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of @kuraa-writer/files. Plain data and pure functions,
// no framework and no state: what its drags carry, and its rows' point. The order the
// tree shows the folders and files in (0093) is the workspace's, not the tree's: the
// core's, in @kuraa-writer/feature-kit/workspace (0426, H2). A component imports
// another only through its /contract.
import { contributionPoint } from '@kuraa-writer/feature-kit';
import { FILE_DRAG } from '@kuraa-writer/page-kit';

/**
 * What a drag of the tree carries (the page's drags, `ctx.drag`, 0426 H4: kept in the page, never in the drag's data):
 * `{ kind: DRAGGED, path }`, the contract's FILE_DRAG. The sidebar's header takes it too (to the top level), and the
 * main area's panes (0178).
 */
export const DRAGGED = FILE_DRAG;

/**
 * What the tree does with a row dropped onto a document's row (0146, 0147):
 * the tree itself moves what is dropped onto a folder, and places what is
 * dropped between rows; onto a document, it does nothing of its own. A
 * contribution may take such drops (`files.rows`): the first whose `canDrop`
 * says yes shows the row as a place to drop, and the first whose `drop` takes
 * it has it.
 */
export interface RowExtension {
  /** Whether `dragged` (a file or folder) may be dropped onto `onto` (a document's path). */
  canDrop?(dragged: string, onto: string): boolean;
  /** `dragged` dropped onto `onto`: done (true), or not this contribution's to take (false). */
  drop?(dragged: string, onto: string): Promise<boolean>;
}

/** `files.rows` 1.x, a contribution point: the tree's rows (0146): `contribute(ROWS, { canDrop, drop })`. */
export const ROWS = contributionPoint<RowExtension>('files.rows', 1);
