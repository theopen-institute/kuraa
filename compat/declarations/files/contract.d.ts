import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';

/**
 * What a drag of the tree carries (the page's drags, `ctx.drag`, 0426 H4: kept in the page, never in the drag's data):
 * `{ kind: DRAGGED, path }`, the contract's FILE_DRAG. The sidebar's header takes it too (to the top level), and the
 * main area's panes (0178).
 */
declare const DRAGGED = "kuraa-path";
/**
 * What the tree does with a row dropped onto a document's row (0146, 0147):
 * the tree itself moves what is dropped onto a folder, and places what is
 * dropped between rows; onto a document, it does nothing of its own. A
 * contribution may take such drops (`files.rows`): the first whose `canDrop`
 * says yes shows the row as a place to drop, and the first whose `drop` takes
 * it has it.
 */
interface RowExtension {
    /** Whether `dragged` (a file or folder) may be dropped onto `onto` (a document's path). */
    canDrop?(dragged: string, onto: string): boolean;
    /** `dragged` dropped onto `onto`: done (true), or not this contribution's to take (false). */
    drop?(dragged: string, onto: string): Promise<boolean>;
}
/** `files.rows` 1.x, a contribution point: the tree's rows (0146): `contribute(ROWS, { canDrop, drop })`. */
declare const ROWS: _kuraa_writer_feature_kit.ContributionPoint<RowExtension>;

export { DRAGGED, ROWS };
export type { RowExtension };
