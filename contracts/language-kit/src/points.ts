// The points language-kit describes (0403; its own table since 0434, moved from feature-kit's), each at its version,
// `major.minor`: the one place a version of them is written, and where it goes up. Each member added within a major
// is marked `@since kuraa.language 1.n`.
//
// Plain data, and nothing imported but the kernel's version of a point (built in): a translator depends on this kit alone,
// not on feature-kit (0434 §1).

// A point's version, and it as numbers: the kernel's, one for every kit (0792 R7).
import { versionParts, type PointVersion } from '@kuraa-writer/kernel/points';
export { versionParts, type PointVersion };

/** language-kit's points, by id. */
export const POINTS = Object.freeze({
  // A language pack's file of messages (0269).
  'kuraa.language': '1.0', // contribution point
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of language-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
export const SERVED = Object.freeze({} as const satisfies { readonly [id: string]: readonly PointVersion[] });
