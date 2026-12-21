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

/**
 * A component's id, as a pattern to put inside another (a route's path, a room's map's name): one of Kuraa's own is a
 * lower-case word ('annotations'); one from elsewhere is its publisher's word, a dot, and its own (0196:
 * 'acme.wordcloud'). The one way it is written (1000 K10): feature-kit gives it as `FEATURE_ID`, and the kits, the
 * host and the page read it from here; the session, which imports no package of Kuraa's (0627), writes it again, held
 * to it by its test.
 */
export const FEATURE_ID_PATTERN = '[a-z][a-z0-9-]{0,40}(?:\\.[a-z][a-z0-9-]{0,40})?';

/** A component's id (FEATURE_ID_PATTERN), whole. */
export const FEATURE_ID = new RegExp(`^${FEATURE_ID_PATTERN}$`);

/**
 * A point's id: the offering component's id (FEATURE_ID: 'files', or one from elsewhere, 'acme.wordcloud'), a dot,
 * and a name of letters, digits and dashes: 'files.rows', 'acme.wordcloud.shapes', 'platform.menuBar'. Its
 * component's is all before the last dot. The one way it is written (1000 K10): a token's, a manifest's, a format's.
 */
export const POINT_ID = new RegExp(`^(${FEATURE_ID_PATTERN})\\.([a-z][a-zA-Z0-9-]{0,40})$`);
