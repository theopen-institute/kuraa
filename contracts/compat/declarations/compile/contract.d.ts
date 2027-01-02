declare const FORMATS: readonly ["docx", "pdf", "html", "epub"];
type CompileFormat = (typeof FORMATS)[number];
declare const NUMBERINGS: readonly ["chapters", "sections"];
type Numbering = (typeof NUMBERINGS)[number];
interface FolderCompile {
    /** The folder ('' the top level), without a trailing `/`. */
    folder: string;
    title: string | null;
    /** Whether its name is a heading where it is compiled inside another (false: no heading, nor a level, of its own). */
    heading: boolean;
    /** The book's target in words, when this folder is compiled (0094). */
    target: number | null;
    /** The day the target is to be reached by, `2027-06-30` (1159). */
    targetDate: string | null;
    format: CompileFormat | null;
    /** Names in the folder left out of any compile. */
    exclude: string[];
    /** Only documents with one of these statuses, when this folder is compiled (1134); none: whatever their status. */
    statuses: string[];
    /** Names of the documents in the folder that are front matter: between a book's title page and its contents (1115). */
    frontMatter: string[];
    /** Whether its documents' titles are headings (false: they run on, a separator between: 0106). */
    titles: boolean;
    /** The book's own, when this folder is compiled (0106). */
    subtitle: string | null;
    author: string | null;
    toc: boolean;
    /** Lists of the figures and the tables it numbers (0501). */
    lof: boolean;
    lot: boolean;
    numbering: Numbering | null;
    /** Its chapters' numbers in words (Chapter One), and on a line above the title, where it numbers them as chapters (1116). */
    chapterWords: boolean;
    chapterLine: boolean;
    /** Its figures, tables and equations numbered within each chapter (Figure 2.3), where its chapters are numbered (1115). */
    figuresByChapter: boolean;
    /** Its top folders as parts (Part I), what is in them its chapters (1116). */
    parts: boolean;
    separator: string | null;
    /** Its export style's id (0471), in place of the workspace's default. */
    style: string | null;
    /** Workspace paths: a Word template, an EPUB's cover. */
    referenceDoc: string | null;
    cover: string | null;
}
/** A folder Compile says nothing of. */
declare const emptyCompile: (folder: string) => FolderCompile;
/**
 * A folder's Compile file; null (none) where it says nothing.
 *
 * Given the file as it is (`was`), only what changed is changed in it (0136): the file is plain YAML that people
 * read and write, and written afresh at every change it lost the keys Compile does not know and every comment
 * written in it. A key whose reading is as it was is left as written; with no key left at all there is no file.
 * A file that is not a mapping is written afresh, as one that was not there.
 */
declare function writeCompile(c: FolderCompile, was?: string | null): string | null;

export { emptyCompile, writeCompile };
export type { FolderCompile };
