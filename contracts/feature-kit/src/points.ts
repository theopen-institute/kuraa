// How a point's version is read and served (0403). Each kit keeps the table of its own points (`POINTS`, its
// points.ts: host-kit's, page-kit's, theme-kit's, language-kit's, platform-kit's, format-kit's, run-kit's,
// prosemirror-kit's, 0434): the one place a version of them is written, and where it goes up. This kit describes no
// point of its own.
//
// Each member added within a major is marked `@since` with its point, which kuraa-component check reads (0403, step 6):
// `@since page 5.1`, `@since platform.notify 1.1`, `@since kuraa.theme 1.7`. A point's .0 members carry none.
//
// Plain data: no Node, no DOM, nothing imported but the kernel's version of a point, so that every module of every kit
// may read it.

// A point's version, and it as numbers: the kernel's, one for every kit (0792 R7).
import { versionParts, type PointVersion } from '@kuraa-writer/kernel/points';
export { versionParts, type PointVersion };

/**
 * Whether an offer of a point serves one asked for (0403): the same major, a minor no older. One asked for that is not
 * a version (`major.minor`) is served by none.
 */
export function serves(offered: PointVersion, asked: string): boolean {
  const at = /^(\d+)\.(\d+)$/.exec(asked);
  if (!at) return false;
  const o = versionParts(offered);
  return Number(at[1]) === o.major && Number(at[2]) <= o.minor;
}
