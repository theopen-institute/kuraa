// A point's version (0403), as every kit writes its table of points (`POINTS`, each kit's points.ts) and reads it: one
// definition, which each kit gives as its own where its surface gives it (feature-kit's, format-kit's, run-kit's), built
// into it as the kernel is (0434 §1: a kit that depends on no other kit still depends on none). Each kit had its own
// copy until 0792 R7.
//
// Plain data: no Node, no DOM, nothing imported, so that every module of every kit may read it.

/** A point's version, as people and manifests write it: '4.15'. */
export type PointVersion = `${number}.${number}`;

/** A point's version as numbers: '4.15' → { major: 4, minor: 15 }. */
export function versionParts(version: PointVersion): { major: number; minor: number } {
  const at = /^(\d+)\.(\d+)$/.exec(version);
  if (!at) throw new Error(`"${version}" is not a point's version (major.minor)`);
  return { major: Number(at[1]), minor: Number(at[2]) };
}
