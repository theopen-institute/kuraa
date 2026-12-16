// The graph's contract (0572 §1d): what other components may rely on. A point, `graph.groups`, where a component gives
// colour groups of its own (Kuraa Khaani its six kinds of writing): each graph draws them after the person's own groups,
// so a group of the person's finding the same document wins, and Graph settings › Groups lists them, each component's
// switched off there by whoever does not want them. No framework and no state of the graph's.
import { contributionPoint } from '@kuraa-writer/feature-kit';

/** A colour group given: what it finds, as a group's query in Graph settings is written (`[khaani-type:observation]`). */
export interface GivenGroup {
  /** A search, as Groups takes it: words in a name, `path:`, `[field:value]` for a document's header. */
  query: string;
  /** Its colour, `#rrggbb`. */
  color: string;
  /** What it is called where Groups lists it ("Observations"). */
  label: string;
}

/** `graph.groups` 1.x: a component's colour groups. @since graph.groups 1.0 */
export interface GraphGroups {
  /** What they are called together where Groups lists them, with a switch ("Kuraa Khaani's kinds"). */
  label: string;
  /** The groups, in order: the first finding a node colours it. */
  groups: readonly GivenGroup[];
}

/** `graph.groups` 1.x, a contribution point: `contribute(GRAPH_GROUPS, { label, groups })`. */
export const GRAPH_GROUPS = contributionPoint<GraphGroups>('graph.groups', 1);
