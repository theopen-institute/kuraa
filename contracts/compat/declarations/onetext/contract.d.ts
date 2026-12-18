import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';

/** Something to do at the seam between two documents one after the other in the Text view (0192). */
interface SeamAction {
    label: string;
    /** What it says when pointed at. */
    title?: string;
    testid?: string;
    run(): void;
}
/**
 * The seams between documents (0192): where one document ends and the next begins in the Text view, a component may
 * offer what to do there (`onetext.seams`: Documents in documents' Join, the two made one). Shown at the seam as it is
 * pointed at, or has the focus in it.
 */
interface SeamExtension {
    /** What may be done at the seam between `before` and `after` (documents' paths), in the order shown. */
    actions(before: string, after: string): SeamAction[];
}
/** `onetext.seams` 1.x, a contribution point: the Text view's seams (0192): `contribute(SEAMS, { actions })`. */
declare const SEAMS: _kuraa_writer_feature_kit.ContributionPoint<SeamExtension>;

export { SEAMS };
export type { SeamAction, SeamExtension };
