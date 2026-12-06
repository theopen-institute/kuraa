// The points prosemirror-kit describes (0434 §6), each at its version, `major.minor`: the one place a version of them
// is written, and where it goes up. Each member added within a major is marked `@since kuraa.prosemirror 1.n`.
//
// Plain data, and nothing imported: so that every module of the kit may read it.

/** A point's version, as people and manifests write it: '1.0'. */
export type PointVersion = `${number}.${number}`;

/** prosemirror-kit's points, by id. */
export const POINTS = Object.freeze({
  // A format's editor module on ProseMirror (format-kit's `/prosemirror` until 0434): its plugins, node views, the
  // looks of its nodes, commands, the formatting bar, help, and the context it is made with.
  'kuraa.prosemirror': '1.0',
} as const satisfies { readonly [id: string]: PointVersion });
