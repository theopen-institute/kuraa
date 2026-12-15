import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';

/** A colour group given: what it finds, as a group's query in Graph settings is written (`[khaani-type:observation]`). */
interface GivenGroup {
    /** A search, as Groups takes it: words in a name, `path:`, `[field:value]` for a document's header. */
    query: string;
    /** Its colour, `#rrggbb`. */
    color: string;
    /** What it is called where Groups lists it ("Observations"). */
    label: string;
}
/** `graph.groups` 1.x: a component's colour groups. @since graph.groups 1.0 */
interface GraphGroups {
    /** What they are called together where Groups lists them, with a switch ("Kuraa Khaani's kinds"). */
    label: string;
    /** The groups, in order: the first finding a node colours it. */
    groups: readonly GivenGroup[];
}
/** `graph.groups` 1.x, a contribution point: `contribute(GRAPH_GROUPS, { label, groups })`. */
declare const GRAPH_GROUPS: _kuraa_writer_feature_kit.ContributionPoint<GraphGroups>;

export { GRAPH_GROUPS };
export type { GivenGroup, GraphGroups };
