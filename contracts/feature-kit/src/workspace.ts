// The workspace's conventions (0426, H2; 0418 §1): what two devices, or two components, have to do alike, or one
// workspace breaks. How a title becomes a path and a link is written, the header's field names, a document's id and
// the link scheme, imports and linkers, the order of files, how words are counted, how a quoted passage is found, how
// text is merged, and which images a workspace keeps.
//
// The core's code, given here by name: each member is the kernel's (which stays the core's to change, unpublished),
// and this module says which of it components rely on. Each is documented where it is written, with the version of
// this kit that first gave it (`@since feature-kit 5.0`), which is what the published declarations carry. Shared by the
// host and the page (shared-modules.json), so a component's halves use the app's own copy, never one of their own that
// could disagree. Pure functions over data: none reaches the host, so a test runs them as they are.
//
// A format's needs (parsing, merging by words, widths) are format-kit's (0423 Q9), not these. The types a merge's
// result is told in (MergeResult, MergeSide) are the main entry's, as they were.

// Names and paths: a title's filename, a document's own files, a path written in a document (0109, 0270).
export { COPIED_LINK, filesFolderOf, folderName, isOwnFileName, pathForTitle, relativeTarget, rewriteReferences, slugify, untitledName, workspacePath } from '@kuraa-writer/kernel';

// The workspace's bibliography (0195), whose path `/host` and `/client` give (`WORKSPACE_BIBLIOGRAPHY`): what it held
// before it was one (a library chosen, 0177) read as no bibliography yet, by the core's renders and the Library alike.
export { isFormerLibraryChoice } from '@kuraa-writer/kernel';

// The header's fields: those Kuraa keeps for itself, by their names now and before 0207.
export { fieldIn, fieldNames, formerFieldName, KURAA_FIELD_PREFIX, kuraaField, writingFields } from '@kuraa-writer/kernel';

// A document's id and the link scheme (0182), and the header field the id is kept in, read and made alike by the core's
// index, imports and Links (from Links' contract, 0426 H3).
export { DOC_SCHEME, DOCUMENT_ID, DOCUMENT_ID_FIELD, documentHref, documentIdFields, documentIdIn, documentIdOf, documentLinkOf, newDocumentId } from '@kuraa-writer/kernel';

// Imports from other workspaces (0415), and who links a document (0191).
export { byView, linkerFields, linkerOf, UNLINKED, whose, type Linker } from '@kuraa-writer/kernel/linked';
export { importOf, IMPORTED_FROM, isImportPath, type Imported } from '@kuraa-writer/kernel/imported';

// The order of files (0093, 0270, 0273, 0306): folders and files as every view of them shows them; and those chosen
// together (0150, 1117), as every view of them chooses them.
export {
  arranged, buildTree, byShownName, chooseRows, chosenIn, draftNames, inOrder, nudgeName, placeName, shownName,
  type Child, type ChooseMode, type Folder, type FolderTexts, type OrderedFile, type Orders,
} from '@kuraa-writer/kernel';

// The app's own files (0613 2G): the workspace's folder, files about their folder, git's placeholder, which no view shows
// as the workspace's.
export { APP_FOLDER, inAppFolder, isAppName, isAppPath, KEEP_FILE } from '@kuraa-writer/kernel';

// Documents included in another (1157), put into its text where it leaves the workspace as one.
export { notIncludedText, withIncludes, type NotIncluded } from '@kuraa-writer/kernel';

// The forms a document's type gives its text in (0428 §4), by name: `pandoc`, as a book is joined.
export { interchangeOf } from '@kuraa-writer/kernel';

// Words (0094): counted alike in the open document, in a file on the host, in a folder's book.
export { liveWords, proseWords, targetOf, wordChange } from '@kuraa-writer/kernel';

// A quoted passage found (0251): a device's highlight in a source, a comment's words in a render.
export { findQuote, readable, readableOf, readableQuote, type FoundQuote } from '@kuraa-writer/kernel/readable';

// Text merged, as git merges it, and the conflicts it keeps.
export { countMarkers, diff3, hunksBy, mergeLines, type MergeChunk, type MergeHunk, type MergeKey } from '@kuraa-writer/kernel';

// Images (0108): which a workspace keeps, known by their bytes.
export { IMAGE_MIME, MAX_IMAGE_BYTES, mediaKind, sniffImage, type ImageType } from '@kuraa-writer/kernel/images';
