// The points format-kit describes (0403), each at its version, `major.minor`: the one place a version of them is
// written. FORMAT_API_VERSION and _MINOR and BLOCK_API_VERSION and _MINOR are read from here; what each minor added
// is said beside its constant; each member added within a major is marked `@since`, bare (`@since 3.2`) for
// kuraa.format, `@since kuraa.block 1.1` for a block renderer's (kuraa-component check reads them, 0403 step 6). Plain
// data, nothing imported but the kernel's version of a point.
//
// Beside each version, the point's kind (0468): a contribution point or a service point. A contribution point whose
// owner passes what it gathers on to other components, through a service point or a frame of its own, is a provider
// contract, and says what passes it on ("passed on by …").

// A point's version, and it as numbers: the kernel's, one for every kit (0792 R7).
import { versionParts, type PointVersion } from '@kuraa-writer/kernel/points';
export { versionParts, type PointVersion };

/** format-kit's points, by id. */
export const POINTS = Object.freeze({
  // A format: a document type's editor module, or a shown type's view.
  // kuraa.format 4.1 (0468): a service asked for by its point's token (`FormatPageContext.service`), and offered as
  // offers (`FormatPage.services`).
  // kuraa.format 4.2 (0511): a passage marked as coded (`PassageMark.kind` 'coding').
  // kuraa.format 4.3 (0543): an image's own bytes from the workspace (`WorkspaceFiles.imageFile`), for an image copied.
  // kuraa.format 4.4 (0586): what shapes read of a document's nodes (`DocumentSemantics`' paragraph, list, item, quote,
  // table, div, span and an empty span; made: a heading with its id, a span, a div), and the shapes themselves
  // (`@kuraa-writer/shapes/contract`'s since 1000 M5).
  // kuraa.format 4.5 (0607): an item and a list made (`make.item`, `make.list`), for a shape's items added in place;
  // a shape's part says what it is called (`label`), and what a part takes is read from its expression (`partTakes`).
  // kuraa.format 4.6 (0630): a shown type's files cleaned before they are kept (`ShownType.clean`: an image's details
  // removed, by the image format, no longer by the kernel), with what it is given and answers (`sniffImage`,
  // `IMAGE_DETAILS`, `CleanedImage`, `ImageDetail`, `ImageType`).
  // kuraa.format 4.7 (0683): a shown type's files made fixed as they are added (`ShownType.kept`: an Office file's system
  // colours made the colours they stand for).
  // kuraa.format 4.8 (0693): places in a file edited as it is shown (`FilePlaces.live`: an Office document's, read aloud).
  // kuraa.format 4.9 (0766): a shown type's fields kept in its files (`ShownType.properties`, `ShownProperties`: a Word or
  // OpenDocument file's custom properties).
  // kuraa.format 4.10 (0791): the text's right-click menu, the editor's, with the format's own items (`EditorUi.textMenu`,
  // `FormatMenuItem`: a table's rows and columns).
  // kuraa.format 4.11 (0794): a shown file's right-click menu (`FilePlaces.onMenu`, `FilePlaces.menuItems`,
  // `FileMenuItem`), and the page a passage selected is on (`FileSelection.page`).
  // kuraa.format 4.13 (1000 M5): the forms a type gives its documents' text in, by name (`DocumentType.interchange`), in
  // place of `toPandoc`, read as its `pandoc`.
  // kuraa.format 4.14 (1008): what Document settings says of a format's header, in its words (`DocumentHeader.words`):
  // the form is the core's for every format, and `FormatPage.headerForm` is no longer drawn.
  // kuraa.format 4.15 (1109): a format's service has its component's options (`FormatServiceContext.options`).
  // kuraa.format 4.16 (1111): a file of any kind kept with a document (`WorkspaceFiles.uploadFile`).
  // kuraa.format 4.17 (1087): a type's merge told when each side last changed the file (`DocumentType.mergeByTime`,
  // `MergeSide.changed`).
  // kuraa.format 4.18 (1147): a TIFF picture cleaned by a shown type (`CleanedType`).
  // kuraa.format 4.19 (1149): a file a document's header names among its references (`Reference.kind` 'header').
  // kuraa.format 4.20 (1152): the areas of a picture (`FilePlaces.areas`), which comments are made on.
  // kuraa.format 4.21 (1156): whether work from other devices is still coming in (`WorkspaceFiles.arriving`).
  // kuraa.format 4.22 (1157): what someone rendering a document themselves gives its program (`DocumentHeader.byHand`), and what a header was
  // read as before, given back (`recall`).
  // kuraa.format 4.23 (1158): a reference whose target's text takes its place as the document is rendered (`Reference.included`).
  // kuraa.format 4.24 (1160): a past version of a file shown as it is (`FormatViewContext.version`, `FormatServiceContext.readAt`).
  'kuraa.format': '4.24', // contribution point, passed on by kuraa.formats, kuraa.document-types and shown.view
  // A block renderer: a drawing made of a code block's text (Mermaid's).
  // kuraa.block 1.2 (0475): what it needs fetched first (`needs`, given as `downloads`), and the block changed from its
  // drawing (`edit`).
  'kuraa.block': '1.2', // contribution point, passed on by kuraa.blocks
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of format-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
export const SERVED = Object.freeze({} as const satisfies { readonly [id: string]: readonly PointVersion[] });
