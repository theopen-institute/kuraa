// The points feature-kit describes (0403), each at its version, `major.minor`: the one place a version of them is
// written. The constants the contracts have said their versions by (FEATURE_API_VERSION and _MINOR, THEME_API_…,
// STYLE_API_…, LANGUAGE_API_…, the platform's services' numbers) are read from here; what each minor added is said
// beside its constant. A point's version goes up here, and nowhere else.
//
// Plain data: no Node, no DOM, nothing imported, so that every module of the kit may read it.

/** A point's version, as people and manifests write it: '4.15'. */
export type PointVersion = `${number}.${number}`;

/** feature-kit's points, by id. */
export const POINTS = Object.freeze({
  // The feature contract: a feature's host half and its page half (feature 5.0 splits it by place).
  'kuraa.feature': '4.15',
  // A theme's file: the page's colours and fonts (0302).
  'kuraa.theme': '1.6',
  // A style's CSS (0212): folded into a theme's own CSS, unversioned, in a later step of 0403.
  'kuraa.style': '1.0',
  // A language pack's file of messages (0269).
  'kuraa.language': '1.0',
  // What the device offers (0369), each service a point of its own; their minors are 0403's step 5.
  'platform.spelling': '1.0',
  'platform.speech': '1.0',
  'platform.save': '1.0',
  'platform.share': '1.0',
  'platform.open': '1.0',
  'platform.menuBar': '1.0',
  'platform.pick': '1.0',
  'platform.popupMenus': '1.0',
  'platform.haptics': '1.0',
  'platform.device': '1.0',
  'platform.notify': '1.0',
  'platform.links': '1.0',
  'platform.searchIndex': '1.0',
  'platform.keyStore': '1.0',
  'platform.wake': '1.0',
} as const satisfies { readonly [id: string]: PointVersion });

/** A point's version as numbers: '4.15' → { major: 4, minor: 15 }. */
export function versionParts(version: PointVersion): { major: number; minor: number } {
  const at = /^(\d+)\.(\d+)$/.exec(version);
  if (!at) throw new Error(`"${version}" is not a point's version (major.minor)`);
  return { major: Number(at[1]), minor: Number(at[2]) };
}
