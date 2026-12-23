// The points platform-kit describes (0403 step 5; its own table since 0434, moved from feature-kit's), each at its
// version, `major.minor`: the one place a version of them is written, and where it goes up. Each member added within
// a major is marked `@since platform.<name> 1.n`.
//
// Plain data: no Node, no DOM, nothing imported but a type, so that every module of the kit may read it.
import type { PointVersion } from '@kuraa-writer/feature-kit';

/** platform-kit's points, by id. */
export const POINTS = Object.freeze({
  // What the device offers (0369), each service a point of its own; their minors are 0403's step 5.
  'platform.spelling': '1.0', // service point
  'platform.speech': '1.2', // service point (1.1: its player, 0695; 1.2: it asks the host itself, 0811)
  'platform.save': '1.0', // service point
  'platform.share': '1.0', // service point
  'platform.open': '1.0', // service point
  'platform.menuBar': '1.1', // service point
  'platform.pick': '1.0', // service point
  'platform.popupMenus': '1.4', // service point (1.4: headings and notes, 1017)
  'platform.haptics': '1.0', // service point
  'platform.device': '1.0', // service point
  'platform.notify': '1.3', // service point
  'platform.links': '1.0', // service point
  'platform.searchIndex': '1.1', // service point
  'platform.keyStore': '1.3', // service point
  'platform.wake': '1.0', // service point
  'platform.dragOut': '1.0', // service point
  'platform.trash': '1.0', // service point
  'platform.bookmarks': '1.0', // service point
  'platform.onnx': '1.0', // service point (0812)
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of platform-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
export const SERVED = Object.freeze({} as const satisfies { readonly [id: string]: readonly PointVersion[] });
