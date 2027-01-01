// The points prosemirror-kit describes (0434 §6), each at its version, `major.minor`: the one place a version of them
// is written, and where it goes up. Each member added within a major is marked `@since kuraa.prosemirror 1.n`.
//
// Plain data, and nothing imported but a point's version: so that every module of the kit may read it.

// A point's version: the kernel's, one for every kit (0792 R7), as format-kit gives it.
import type { PointVersion } from '@kuraa-writer/format-kit';
export type { PointVersion };

/** prosemirror-kit's points, by id. */
export const POINTS = Object.freeze({
  // A format's editor module on ProseMirror (format-kit's `/prosemirror` until 0434): its plugins, node views, the
  // looks of its nodes, commands, the formatting bar, help, and the context it is made with. 1.1: a bar button's glyph
  // may be one of Lucide's icons. 1.2 (0434 §6, with `kuraa.page`'s split): the ProseMirror shapes the page gives, here
  // rather than in page-kit (`EditorView`, a room's binding `ProseMirrorRoom`), and the page's members that carry them
  // (the window's view over an editor, a room's `prosemirror`, the formats' `editor`; with `shell.tabs`' split the open
  // document's `view()`, and with `shell.surfaces` 2 and `shell.menus` 2 a surface's frame's `editor`, the open document's
  // view beside it and the ⋯ menu's), each marked `@since kuraa.prosemirror 1.2`, so that a ProseMirror major is this
  // point's alone. 1.3 (0495): a look may be typeset (`typeset: 'tex'`, a chip's `displayAttr`), and an editor module
  // may give the TeX a document defines outside its math (`texDefinitions`). 1.4 (0501): a header's field may say what
  // it is for while empty (`placeholder`). 1.5 (0510): an editor module may say what block runs a language (`chunkFor`).
  // 1.6 (0537): an edit may be an undo step of its own (`UNDO_STEP`).
  // 1.8 (0906): the contributions to the format's own points, handed on by the editor (`EditorContext.contributions`).
  // 1.9 (1000 M3): an editor module's commands as the app's menus list them (`menu`), the core naming none.
  // 1.10 (1109): what is undone with an edit, outside the text (`UNDO_WITH`).
  // 1.11 (1134): what a block of code can be here, for the kinds offered as a fence is typed (`EditorContext.codeKinds`).
  // 1.12 (1149): the files a page put in the document, told in the room's presence (`FILES_TOLD`).
  // 1.13 (1150): the workspace file an element of the text is of, dragged out of the page as that file (`DRAGGED_FILE`).
  'kuraa.prosemirror': '1.13', // contribution and service point
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of prosemirror-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
export const SERVED = Object.freeze({} as const satisfies { readonly [id: string]: readonly PointVersion[] });
