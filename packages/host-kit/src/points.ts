// The points host-kit describes (0403; its own table since 0434, moved from feature-kit's), each at its version,
// `major.minor`: the one place a version of them is written, and where it goes up.
//
// Each member added within a major is marked `@since` with its point, which kuraa-component check reads (0403, step 6):
// `@since host 5.1`, `@since kuraa.runs 1.1`. A point's .0 members carry none.
//
// Plain data: no Node, no DOM, nothing imported but a type, so that every module of the kit may read it.
import type { PointVersion } from '@kuraa-writer/feature-kit';

/** host-kit's points, by id. */
export const POINTS = Object.freeze({
  // A feature's host part (0417 §4): its data and its parts, for a workspace and for its person (defineHost). Its
  // members are marked `@since host 5.1` from its first minor on.
  'kuraa.host': '5.0',
  // The core's services to host halves (0403, step 3), each a point of its own, which a host half asks for
  // (`ctx.service`): documents linked, the workspace's index, runs, what the core renders as a feature sends it on and
  // the workspace as a PDF's origin names it (0427 §5), and a document type by its id (0426 H6; apart from the page's
  // `kuraa.formats` since 0434 §5).
  'kuraa.linked-documents': '1.0',
  'kuraa.workspace-index': '1.0',
  'kuraa.runs': '1.0',
  'kuraa.rendered': '1.0',
  'kuraa.document-types': '1.0',
  // The core's own points on the host (0417 §5): what the core asks of the features in use, contributed to as any point is.
  'kuraa.compile-folder': '1.0',
  'kuraa.new-document': '1.0',
  'kuraa.send-back': '1.0',
  'kuraa.draft-text': '1.0',
  'kuraa.render-links': '1.0',
  'kuraa.outside-links': '1.0',
  'kuraa.folder-text': '1.0',
  'kuraa.commit-line': '1.0',
  // Personal backups (0422): the kinds a feature contributes (where the core copies a workspace's history, and what it
  // signs in there with); `kuraa.backups` until 0434 §5, which left that id to the page's service of them (page-kit's).
  'kuraa.backup-kinds': '1.0',
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of host-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
export const SERVED = Object.freeze({} as const satisfies { readonly [id: string]: readonly PointVersion[] });
