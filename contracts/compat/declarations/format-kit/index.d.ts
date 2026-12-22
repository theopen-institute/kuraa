import { D as DocumentType, F as FormatType } from './shared-index.d.js';
export { C as CleanedImage, a as CleanedType, b as DocumentHeader, c as DocumentHeaderBlock, d as DocumentHeaderFields, e as DocumentLines, f as DocumentSemantics, g as DocumentTitle, h as FileIcon, H as HeaderField, I as IMAGE_DETAILS, i as IMAGE_MIME, j as ImageDetail, k as ImageType, M as MAX_IMAGE_BYTES, l as MergeResult, m as MergeSide, N as NodeAttributes, O as ORIGINAL, P as ParsedDocument, R as Reference, S as ShownGlyph, n as ShownGlyphPage, o as ShownPage, p as ShownProperties, q as ShownText, r as ShownType, s as SourceMap, W as WORKSPACE_BIBLIOGRAPHY, t as diff3, u as hunksBy, v as matches, w as matchesBy, x as mergeWords, y as relativeTarget, z as sniffImage, A as sourceMapOf, B as wordTokens, E as workspacePath } from './shared-index.d.js';
import 'prosemirror-model';

/** The words in plain text. */
declare function countWords(text: string): number;

/** How many columns a character takes. */
declare function charWidth(ch: string): number;
/** How many columns text takes, as Pandoc counts them. */
declare function displayWidth(text: string): number;

/** What a document without a title is called until it has one (0270): when it was made, where its name says so. @since feature-kit 5.0 */
declare const untitledName: (path: string, now?: Date) => string | null;

/** The name a field Kuraa keeps for itself had before 0207 (`kuraa-document-id` → `document-id`); null for any other field. @since feature-kit 5.0 */
declare function formerFieldName(field: string): string | null;
/**
 * The bibliography files a header's fields name (`bibliography:` one file, or a list), as written: one of the fields
 * that mean the same everywhere (0207), read alike whatever the format keeps them in.
 */
declare function bibliographyPaths(fields: unknown): string[];

/** What a link to a document by its id begins with. @since feature-kit 5.0 */
declare const DOC_SCHEME = "doc:";
/** The document a link's address names, and the heading in it, if one (`doc:k7f3q2#the-harbour`); null for any other address. @since feature-kit 5.0 */
declare function documentLinkOf(href: unknown): {
    id: string;
    anchor: string | null;
} | null;
/** The id a link's address names (`doc:k7f3q2` → `k7f3q2`), or null for any other address. @since feature-kit 5.0 */
declare function documentIdOf(href: unknown): string | null;

/**
 * A block's text as drawings are kept and matched by it: its lines' ends as `\n`, without the blank lines and spaces
 * it ends with. The editor, the host and a render's pandoc each have a block's text slightly otherwise; this is what
 * they agree on.
 */
declare function drawingText(text: string): string;

/** The forms a type gives its documents' text in (0428 §4), by name: its `interchange`, or, from before it, `toPandoc`. */
declare function interchangeOf(type: Pick<DocumentType, 'interchange' | 'toPandoc'> | undefined): {
    readonly [form: string]: (text: string) => string;
};

/** The groups Settings › Acknowledgments shows, by what the projects in each do in Kuraa: in its order, most important first. */
declare const ACKNOWLEDGMENT_GROUPS: readonly ["editing", "together", "documents", "fonts", "platform", "programs"];
type AcknowledgmentGroup = (typeof ACKNOWLEDGMENT_GROUPS)[number];
interface Acknowledgment {
    /** The project's name: `Pandoc`. */
    name: string;
    /** Its licence, as its project states it (SPDX where it has one). */
    licence: string;
    /** Its page: a web address (http, https). */
    url: string;
    /** What it does in Kuraa, in a sentence. */
    about: string;
    /** Where Settings shows it: `programs` for one used where it is installed, not part of the app. */
    group: AcknowledgmentGroup;
}

/** The header field a document's icon is kept in. */
declare const ICON_FIELD = "icon";
/** A document's icon: an emoji (or any character) shown as text, or an icon by name. */
type DocumentIcon = {
    text: string;
} | {
    name: string;
};
/** A header's `icon` as an icon: a name, else its first character; null where it has none (or it is not text). */
declare function documentIcon(value: unknown): DocumentIcon | null;
/** The value written to the header for an icon. */
declare const iconValue: (icon: DocumentIcon) => string;

/** A point's version, as people and manifests write it: '4.15'. */
type PointVersion = `${number}.${number}`;
/** A point's version as numbers: '4.15' → { major: 4, minor: 15 }. */
declare function versionParts(version: PointVersion): {
    major: number;
    minor: number;
};

/** format-kit's points, by id. */
declare const POINTS: Readonly<{
    readonly 'kuraa.format': "4.13";
    readonly 'kuraa.block': "1.2";
}>;
/**
 * The older majors of format-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
declare const SERVED: Readonly<{}>;

/** Every step of format-kit's translations. */
declare const TRANSLATIONS: readonly {
    readonly point: string;
    readonly from: number;
    readonly given?: (newer: never) => unknown;
    readonly contributed?: (older: never) => unknown;
}[];

/**
 * The block contract's version: major and minor, as every contract's (0196). A renderer written for 1.n
 * (its manifest's `requires` `kuraa.block`, 0403) is refused where the minor is older.
 */
declare const BLOCK_API_VERSION: number;
/** The block contract's minor version (BLOCK_API_VERSION is its major). 1.1: `acknowledges`. */
declare const BLOCK_API_MINOR: number;
/** What a renderer is told as it draws a block. */
interface BlockRenderOptions {
    /** The scheme it is drawn for: the person's in the editor, `light` for what the host keeps for renders. */
    scheme: 'light' | 'dark';
    /**
     * The theme's colours and fonts, by their names in a theme (`@kuraa-writer/theme-kit`'s THEME_COLOURS and
     * THEME_FONTS: `accent`: `#3b6ea8`, `font`: `system-ui, sans-serif`): for the editor, the person's theme in their
     * scheme; for what is kept, Kuraa's own light theme, the same for everyone.
     */
    tokens: {
        [name: string]: string;
    };
    /** The width it is shown in, in CSS pixels. */
    width: number;
    /**
     * An id for the drawing's root element, unique to this block's text and scheme: a renderer whose output names ids
     * (markers, gradients, its own styles' scope) starts each with it, so that two drawings in one page or export
     * never take each other's.
     */
    id: string;
    /**
     * Where each download it `needs` is served to the page (0475), by its id: a URL ending in `/`, its files below it
     * (`${downloads.dagitty}dagitty.js`), loaded from the page's own origin, as its policy allows (`<script src>`). Given
     * only once each is on this computer; a renderer that needs none is given none.
     * @since kuraa.block 1.2
     */
    downloads?: {
        [id: string]: string;
    };
}
/**
 * What a renderer is told as the person changes a block from its drawing (`BlockRenderer.edit`, 0475): what drawing
 * it is told, and how it changes the block.
 * @since kuraa.block 1.2
 */
interface BlockEditOptions extends BlockRenderOptions {
    /**
     * The block's text, changed: its whole text, as the renderer writes it, put in place of the block's, one step for
     * Undo. The renderer is not told of its own change again (`BlockEditing.update`).
     */
    change(text: string): void;
}
/**
 * A block being changed from its drawing (`BlockRenderer.edit`): told when the block's text changes otherwise (typed,
 * undone, someone else's), and closed when the person is done.
 * @since kuraa.block 1.2
 */
interface BlockEditing {
    /** The block's text, changed otherwise than by the renderer's `change`: shown as it now is. */
    update(text: string): void;
    /** The person is done, or the block is gone: what it put in the element, and listened to, taken away. */
    destroy(): void;
}
/**
 * What a renderer answers: SVG (one `<svg>` element, its styles scoped to its root's id: `#id .node { … }`), or what
 * is wrong with the block, shown where the drawing would be, as a chunk's error is.
 */
type BlockDrawing = {
    svg: string;
} | {
    error: string;
};
/**
 * A block renderer, as a component gives it from its client module (each `defineBlockRenderer(...)`, or a list). The
 * version of the contract it was written for is its manifest's (`requires` `kuraa.block`, 0403).
 */
interface BlockRenderer {
    /** Marks it as a block renderer among what a client module gives. */
    kind: 'block-renderer';
    /** Its id: Kuraa's own a word (`mermaid`), one from elsewhere its publisher's (`acme.abc`), as any component's. */
    id: string;
    /** Its name for people: Settings › Components lists it so. */
    label: string;
    /**
     * Its version: what it draws is kept by it, and a drawing kept by an older version is still used until a page
     * with the newer one draws the block again.
     */
    version: string;
    /**
     * The languages it claims, by a fenced block's first class (```mermaid, ```{.mermaid}), lowercase. A block with a
     * chunk's header (```{r}) is an engine's, never a renderer's, unless no engine here runs its language: Quarto
     * writes some diagrams so (```{mermaid}), and those are drawn.
     */
    languages: string[];
    /** Draws a block's text. A drawing that fails says why (`{ error }`); one that throws is said as its message. */
    render(text: string, o: BlockRenderOptions): Promise<BlockDrawing>;
    /** The open-source projects it rests on, for Settings › Acknowledgments (0267). @since kuraa.block 1.1 */
    acknowledges?: Acknowledgment[];
    /**
     * What it needs on this computer before it draws (0475): downloads by their ids (`kuraa.host.downloads`, a host
     * half's, usually its own component's). Until each is there, a block is shown as its text, with what would be
     * downloaded and a button to download it; once there, `render` and `edit` are given where each is served
     * (`BlockRenderOptions.downloads`). Nothing is fetched without the person asking.
     * @since kuraa.block 1.2
     */
    needs?: string[];
    /**
     * The block changed from its drawing (0475): given an element in the page to draw into, which the person works in (a
     * diagram's nodes dragged, joined, named), the renderer writes the block's text anew with each change
     * (`o.change`). Called when the person clicks the drawing of a block they may change; the drawing shown otherwise is
     * `render`'s, checked. What it puts in the element is not checked as a drawing is: it is the renderer's own page
     * code, as a component's page part is. Without `edit`, a click on the drawing shows the block's text.
     * @since kuraa.block 1.2
     */
    edit?(el: HTMLElement, text: string, o: BlockEditOptions): BlockEditing;
}
/** A block renderer, marked as one: it stamps no version (0403), the manifest says it. */
declare function defineBlockRenderer(renderer: Omit<BlockRenderer, 'kind'>): BlockRenderer;
/** Whether something a component gives is a block renderer (made with defineBlockRenderer). */
declare function isBlockRenderer(v: unknown): v is BlockRenderer;
/** A language as a renderer claims it: lowercase letters, digits, and `-`, `_`, `+`, `.` within. */
declare const BLOCK_LANGUAGE: RegExp;
/**
 * A fenced block's language, from its info string as written after the fence: its first word (`mermaid`, `mermaid
 * title="x"`), or the first class of its attributes (`{.mermaid}`, `{#d1 .mermaid}`); and whether it is written as a
 * chunk (`{mermaid}`, `{mermaid echo=false}`: Quarto's and R Markdown's). Lowercase; null where it names none.
 */
declare function blockLanguage(info: string): {
    language: string;
    chunk: boolean;
} | null;

/** Dialogs, drawn by the client in its own style. */
interface EditorUi {
    /** Ask for a line of text. Null if cancelled. */
    askText(message: string, value?: string, ok?: string): Promise<string | null>;
    /** Ask a yes/no question. */
    askConfirm(message: string, ok?: string, danger?: boolean): Promise<boolean>;
    /** Say something in passing (an image that could not be added), as the client shows its notices. */
    notify?(text: string, kind?: 'info' | 'warn'): void;
    /**
     * Ask how to add images pasted or dropped into a document (0108): each shown
     * with how large it is as kept, the details it carries that are removed, a
     * smaller size to choose, and its description. Resolves to the images to add
     * as chosen (perhaps fewer, perhaps made smaller), or null if cancelled.
     * Absent: each is added as it is.
     */
    chooseImages?(images: ImageToAdd[]): Promise<ImageToAdd[] | null>;
    /**
     * Open a file of the workspace, by its path, where the app opens a file clicked in its list (0209: an image the
     * document shows, opened to be seen whole and zoomed). Absent where there is nowhere to open it.
     */
    openFile?(path: string): void;
    /**
     * The spell checker, where the page can ask it (the desktop app's): for a
     * menu of the format's own, which takes the place of the one with spelling
     * suggestions (a table's). Absent in a browser, which does not say.
     */
    spelling?: Spelling;
    /**
     * The text's right-click menu (0791), the editor's, opened at a point of the page (a right-click's, in CSS pixels)
     * for the selection as it now is, with the format's own items after the editor's (the spelling of the word there,
     * Cut, Copy and Paste, what components do with the selection): a table's rows and columns. Absent where the editor
     * has none: the format draws its own menu.
     * @since kuraa.format 4.10
     */
    textMenu?(at: {
        x: number;
        y: number;
    }, items: FormatMenuItem[]): void;
}
/**
 * An item of the format's in the text's right-click menu (0791: `EditorUi.textMenu`): its words, what it does (none:
 * shown, not to be chosen now), drawn as a warning, a line before it.
 * @since kuraa.format 4.10
 */
interface FormatMenuItem {
    label: string;
    run?: () => void;
    danger?: boolean;
    divided?: boolean;
    testid?: string;
}
/** An image to add to the workspace: its file, the name to keep it under, and its description (alt text). */
interface ImageToAdd {
    file: Blob;
    name: string;
    alt: string;
}
/** A spell checker the page can ask. */
interface Spelling {
    /** A misspelled word's suggestions (perhaps none); null if it is spelled right. At once, or once the spell checker answers (the Tauri app's). */
    suggest(word: string): string[] | null | Promise<string[] | null>;
    /** Take a word as spelled right from now on (the computer's dictionary). */
    learn(word: string): void;
}
/**
 * The workspace's files, for what a document refers to: its bibliography, its
 * images. Paths are relative to the workspace, with `/` between folders.
 */
interface WorkspaceFiles {
    /** A file's text; null if there is none (or it cannot be read). */
    text(path: string): Promise<string | null>;
    /** An address an `<img>` can show a workspace image at (made for this page, not shared); null if there is none. */
    imageUrl(path: string): Promise<string | null>;
    /**
     * A workspace image's file as it is, its bytes (0543: an image copied, given to other apps as its picture and known
     * again by them when pasted); null if there is none, or it is not an image. Absent on a page of 4.2 or older.
     * @since kuraa.format 4.3
     */
    imageFile?(path: string): Promise<Blob | null>;
    /**
     * Keep an image in the workspace, in the `images/` folder next to the
     * document, under a safe name not yet taken. Resolves to its path relative to
     * the document (`images/plot.png`); rejects with a message to show.
     */
    uploadImage(file: Blob, name: string): Promise<string>;
    /**
     * Told as the workspace's files change, as the host's feed says (0204): what shows a file that was not there looks
     * again (0882: an image on its way from another device). What it returns stops the telling. Absent on a page before it.
     * @since kuraa.format 4.12
     */
    changed?(listener: () => void): () => void;
    /** Who made a commit and when (an ISO date), for labels; null if it is not known. */
    commit(hash: string): Promise<{
        author: string;
        date: string;
    } | null>;
}
/**
 * A language to highlight, as `@codemirror/language`'s StreamParser is written (its `token` reads from `stream` and
 * names what it read: 'keyword', 'string', 'comment', 'def', 'property', 'number', 'atom', 'operator', 'bracket', …,
 * or null). The client makes it a language with its own CodeMirror.
 */
interface HighlightLanguage<State = unknown> {
    /** Other names it is known by in a code block's info string (`bib`). */
    aliases?: string[];
    startState?(indentUnit: number): State;
    token(stream: HighlightStream, state: State): string | null;
    copyState?(state: State): State;
    blankLine?(state: State, indentUnit: number): void;
}
/** What `HighlightLanguage.token` reads from: a line, from where the last token ended (CodeMirror's StringStream). */
interface HighlightStream {
    pos: number;
    start: number;
    string: string;
    eol(): boolean;
    sol(): boolean;
    peek(): string | undefined;
    next(): string | void;
    eat(match: string | RegExp | ((ch: string) => boolean)): string | void;
    eatWhile(match: string | RegExp | ((ch: string) => boolean)): boolean;
    eatSpace(): boolean;
    skipToEnd(): void;
    skipTo(ch: string): boolean | void;
    backUp(n: number): void;
    match(pattern: string | RegExp, consume?: boolean, caseInsensitive?: boolean): boolean | RegExpMatchArray | null;
    current(): string;
}
/**
 * The open document's header (0428 §2), as whatever shows the document makes it from the type's `header.block`: in
 * ProseMirror's editor, each change one deliberate edit of the block's changed characters, so that someone else's edit
 * elsewhere in the header merges with it. Features' document menus are given its fields (page-kit's
 * `OpenDocumentFields`); a header form, its fields and its text.
 */
interface OpenDocumentHeader {
    /** A field, as the header reads it; undefined where it has none, or its fields cannot be read. */
    get(key: string): unknown;
    /** Fields set (undefined, null, '' or [] takes one away), the rest as it was; nothing where its fields cannot be read. */
    set(fields: Record<string, unknown>): void;
    /** The header's block as text (its fields as the format writes them: YAML, Pandoc's), whole; null for none. */
    text(): string | null;
    /** The block's text written whole (null takes the header away). */
    write(text: string | null): void;
}
/**
 * What the page gives a format's page half's members as they are used (`headerForm`'s context, `source`'s), as it gives
 * an editor module its `EditorContext`. @since 4.0 (0426 step 6, no release carrying 4.0)
 */
interface FormatPageContext {
    /**
     * A service by name, as a feature's part asks one: another format's page half's (`FormatPage.services`, under that
     * format's component's id: format-pandoc's `format-pandoc.page`), one the format's manifest names in `uses`; null
     * where no format here offers it. Asked each time it is wanted.
     *
     * Asked by its point's token (0468): `ctx.service(PANDOC_PAGE)`, which gives the service's type. By name, as before
     * 0468, until format-kit's next planned major (0434 §2).
     * @since kuraa.format 4.1
     */
    service<T extends object>(point: ServiceToken<T>): T | null;
    /** @deprecated Since 0468: by its point's token. */
    service<T = unknown>(name: string): T | null;
}
/**
 * A service point's token (0468), by its shape: feature-kit's `ServicePoint`, made with `servicePoint<T>(id, major)`.
 * format-kit names no other kit, so it takes the token as it is shaped.
 * @since kuraa.format 4.1
 */
interface ServiceToken<T extends object = object> {
    readonly id: string;
    readonly version: number;
    readonly kind: 'service';
    /** Never set: it carries the service's type. */
    readonly service?: T;
}
/**
 * A service point's token for a format's contract (0468), as feature-kit's `servicePoint` makes one, for a format
 * package, which names no kit but format-kit: `serviceToken<PandocPage>('format-pandoc.page', 1)`.
 * @since kuraa.format 4.1
 */
declare function serviceToken<T extends object>(id: string, version: number): ServiceToken<T>;
/** A service offered at a service point (0468), by its shape: feature-kit's `Offer`, made with `offer(POINT, service)`. @since kuraa.format 4.1 */
interface ServiceOffer<T extends object = object> {
    readonly point: ServiceToken<T>;
    readonly service: T;
}
/** What a header form is given (`Format.headerForm`): the page's context, and the open document's header. */
interface HeaderFormContext extends FormatPageContext {
    /** The document's path in the workspace. */
    path: string;
    /**
     * The open document's header, asked each time: none for a moment while the editor opens it again (a feature turned
     * on, its format's editing changed); the form stays as it is meanwhile, and what was changed in it is not lost.
     */
    header(): OpenDocumentHeader | null;
    /** Be told whenever the document changes, or it is opened again. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /** Fields components keep for themselves (0182: `kuraa-document-id`): not listed, and left as they are. */
    hidden: string[];
    ui: EditorUi;
}
/** A header form, as drawn (`Format.headerForm`). */
interface HeaderForm {
    /** Write what was changed, as the window closes: true to let it close, false to keep it open on what needs fixing. */
    commit(): Promise<boolean>;
    /** Escape: out of what it leaves (adding a field), if it was in it (true). */
    escape(): boolean;
    destroy(): void;
}
/**
 * What a shown type does in the client (0198): draws a file shown as it is (a
 * PDF), never edited. The format's view module (`@kuraa-writer/format-pdf/view`)
 * implements it, given in its page half (`Format.view`). Framework-free: the client
 * gives an element, the view draws into it, and what `mount` returns takes it down.
 */
interface FormatView {
    mount(element: HTMLElement, ctx: FormatViewContext): () => void;
}
interface FormatViewContext {
    /** The file's path in the workspace (`sources/smith-2020.pdf`). */
    path: string;
    /** What to call it: its file name. */
    name: string;
    /** The file's bytes, from the host. Rejects, with words to show, where they cannot be had. Stopped by `signal`. */
    file(o?: {
        signal?: AbortSignal;
    }): Promise<Blob>;
    /**
     * For a shown type whose format has a service in the host (`Format.service`, 0219: office documents, edited by
     * LibreOffice there): a request to the service's routes, /api/formats/<type>/<path>, as the person looking (what it
     * commits is credited to them). Resolves with the host's answer whatever its status, for the view to say what went
     * wrong; rejects only where the host cannot be reached, or `signal` stopped it.
     */
    request(method: 'GET' | 'POST', path: string, o?: {
        query?: Record<string, string | number>;
        body?: unknown;
        signal?: AbortSignal;
    }): Promise<Response>;
    /**
     * The view offers the places in the file (0202), once it can name them (a PDF: once its text is read), for
     * features to mark (annotations: highlights, comments). Called at most once.
     */
    offer(places: FilePlaces): void;
    /**
     * Where the view was when it was last left (0214: a PDF's page and zoom), as it said with `keep`: to put it back
     * there, in this tab, as a document's tab is put back where it was (0192). Absent the first time, or where its tab
     * keeps none. JSON, the view's own shape: one it does not know is passed over.
     */
    place?: unknown;
    /** Say where it is now, as JSON (as it is scrolled, zoomed), to be given back as `place`. Kept with its tab, in this browser. */
    keep?(place: unknown): void;
    /**
     * A layer of whoever showed the file over each of its pages (0426 H9, `shown.view` 1.1: a device's ink over a PDF's
     * pages), where the view lays the file out in pages: called as each page is drawn, and again each time it is drawn
     * anew (zoomed), what it returned called as the page is drawn again, let go, or the file closed. A view that has no
     * pages calls it never.
     */
    layer?(page: PageLayer): (() => void) | void;
    /**
     * Open in… (0527): the file handed to another app on this device, as it is (a list of this computer's apps, a
     * phone's Open In… sheet). Present only where the device can and the file is the workspace's, shown in its own tab:
     * the view offers it then, with the words *Open in…*, where it has a bar of its own.
     * Since 1.3 the core no longer gives it: a file in its own tab has the ⋯ menu, as a document has, and Open in… is
     * there (0764). Kept for a view written against 1.2, which then offers none of its own.
     * @since shown.view 1.2
     */
    openIn?(): void;
    /**
     * The pane's top band (0764), where a document's formatting bar is (0396): the view puts its own bar there (its zoom,
     * its find, an office document's bold and italic), on the line of the pane's Back, Forward and ⋯, clear of them,
     * instead of a bar of its own over its top. The band says how far in from each side its bar begins and ends
     * (`--format-bar-start`, `--format-bar-end`) and how tall a row is (`--row-h`); it fades while the page is alone. Present
     * only for the workspace's file in its own tab; elsewhere (a file shown in a component's page) the view draws its bar
     * itself, as before.
     * @since shown.view 1.3
     */
    top?(): HTMLElement | null;
}
/**
 * A page of a file shown, as a layer over it is given it (`FormatViewContext.layer`, 0426 H9): an element of its own
 * over the page, as large as the page is drawn, above its text and taking no pointer itself (what is drawn in it takes
 * the pointer where it says so: `pointer-events`), and how the view lays the page out.
 */
interface PageLayer {
    /** The page, from 1. */
    page: number;
    /** The element over it, empty, its own to fill: as large as the page is drawn, whatever the zoom. */
    element: HTMLElement;
    /** The page's size in its own units (a PDF's points), unzoomed. */
    size: {
        width: number;
        height: number;
    };
    /** How many of the screen's pixels a unit of `size` is drawn at now. */
    scale(): number;
    /**
     * This page's share of what is selected in the view now: its words, and a rectangle for each piece of them, in the
     * page's units from its top left; null where nothing on this page is selected.
     */
    selection(): {
        text: string;
        rects: {
            x: number;
            y: number;
            w: number;
            h: number;
        }[];
    } | null;
}
/**
 * Places in a file shown as it is (0202), as its view names them: offsets in its text (a PDF's: its pages' text,
 * one after another), so that what marks a passage of it names that passage as W3C selectors do (a quote with what
 * is around it, and a position), as it would in a document's text. What it draws, and when, is the view's.
 */
interface FilePlaces {
    /** The file's text as the view reads it: what places are offsets in. */
    text: string;
    /**
     * A W3C FragmentSelector's say of where a place is in the file, where its kind of file has one: a PDF's page,
     * `{ conformsTo: 'http://tools.ietf.org/rfc/rfc3778', value: 'page=3' }`. Null where it has none.
     */
    fragment(offset: number): {
        conformsTo: string;
        value: string;
    } | null;
    /** The passage selected now, and where it is on the screen; null for none. */
    selection(): FileSelection | null;
    /** Be told when the passage selected changes (null: none now). Returns how to stop. */
    onSelection(fn: (selection: FileSelection | null) => void): () => void;
    /** No passage selected. */
    clearSelection(): void;
    /**
     * Mark passages over the file: all of one layer's at once (a feature's id), in place of what it marked before.
     * Each layer's marks are drawn together, the layers in the order they were first marked.
     */
    mark(layer: string, marks: PassageMark[]): void;
    /** Be told when a mark is clicked: its layer and id, and where it is on the screen. Returns how to stop. */
    onMarkClick(fn: (layer: string, id: string, rect: DOMRect) => void): () => void;
    /** Bring a place into view: done once it is drawn there, where the view says so (a promise). */
    reveal(offset: number): void | Promise<void>;
    /** Where a mark is on the screen, while it is drawn (0214: a comment opened from a list, its card put beside it); else null. */
    markRect?(layer: string, id: string): DOMRect | null;
    /**
     * How the page a place is on is numbered in the file, where it says (a PDF's page labels: 'xii', '12'), for a
     * citation's locator (0215); null where it says nothing, and the page's place in the file is all there is.
     */
    pageLabel?(offset: number): string | null;
    /**
     * What of the file is read aloud (0254), where its view can say: its prose as text to say (a PDF's less its
     * running heads, footnotes, captions, equations and references; each block ending in a line break), and where
     * each stretch of it is in the file's text: speech [s, s + n) from [from, to), copied text where `to - from === n`.
     */
    speech?(): Promise<{
        text: string;
        runs: {
            s: number;
            n: number;
            from: number;
            to: number;
        }[];
    }>;
    /** Be told of a click on the file's text that selected nothing, with where in the text it was (0254). Returns how to stop. */
    onPoint?(fn: (offset: number) => void): () => void;
    /**
     * The file is edited as it is shown (0693: an Office document, by LibreOffice), so its text is as it is now: `text`
     * read again each time, made anew by `speech()`, places in it good only for a while. What keeps a passage of it
     * (an annotation) does not open on it; what reads it as it is (read aloud) does.
     * @since kuraa.format 4.8
     */
    live?: boolean;
    /**
     * Be told of a right-click on the file (0794), at a point of the page (CSS pixels), the passage selected now as the
     * right-click left it (`selection()`): the shell opens the file's menu there, `menuItems()` first, then what features
     * do with the passage. While one listens, the view takes the right-click (the browser's own menu not shown); with ⇧
     * held, not. Returns how to stop.
     * @since kuraa.format 4.11
     */
    onMenu?(fn: (at: {
        x: number;
        y: number;
    }) => void): () => void;
    /**
     * What the view itself does in that menu (0794): Copy the passage selected; Cut and Paste where the file is edited
     * (an office document).
     * @since kuraa.format 4.11
     */
    menuItems?(): FileMenuItem[];
}
/**
 * An item of a shown file's own in its right-click menu (0794: `FilePlaces.menuItems`): its words and what it does,
 * its keys shown beside it, whether it can be now, and, for Cut, Copy or Paste that the system can do on the page as it
 * is (a PDF's text selected), which: the system's menu draws its own item then, and does it (`run` not called).
 * @since kuraa.format 4.11
 */
interface FileMenuItem {
    label: string;
    run(): void;
    keys?: string;
    disabled?: boolean;
    edit?: 'cut' | 'copy' | 'paste';
    testid?: string;
}
/** A passage selected in a file shown as it is, by its offsets in its text, and where it is on the screen. */
interface FileSelection {
    from: number;
    to: number;
    rect: DOMRect;
    /**
     * The page it ends on, on the screen (a PDF's page, a book's column): what goes beside the passage is put by it (0794:
     * a comment's ＋ in its margin). Absent where the view does not say.
     * @since kuraa.format 4.11
     */
    page?: DOMRect;
}
/** A passage marked over a file shown as it is: its id (its layer's to give), offsets, and how it looks. */
interface PassageMark {
    id: string;
    from: number;
    to: number;
    /** #rrggbb. */
    color: string;
    /**
     * A highlight, a comment's passage (underlined too, something to open), or a coded passage (0511: lighter, underlined
     * in its code's colour, something to open; `coding` new in 4.2, drawn as a highlight by a view of 4.1). The member
     * is 4.0's, untagged: a component writing `highlight` or `comment` needs no 4.2.
     */
    kind?: 'highlight' | 'comment' | 'coding';
    /** Said when the pointer rests on it. */
    title?: string;
}
/**
 * The format contract's version (0196): major and minor, as the feature contract's. A format written for 4.n (its
 * manifest's `requires` `kuraa.format`, 0403) is refused where the minor is older, and one written for another major
 * always. 2 since 0245: the type of lines (`createTextType`) is no longer given here, but by @kuraa-writer/text-type. 3
 * since 0331: the drawing checker is the core's. 4 since 0428: a format's meaning apart from the editor's look (the
 * type's `semantics`, one `header`, `lines`, `toPandoc`; `markdown`, `outline`, `links`, the type's `title` and `editor`,
 * the hints and `HeaderSpec` gone; the editor module in `/prosemirror`, a shown type's service in `/host`; the kit
 * renamed from editor-kit). What is added now says `@since 4.n`.
 */
declare const FORMAT_API_VERSION: number;
/**
 * The format contract's minor version (FORMAT_API_VERSION is its major). 4.0 (0428 step 3): every member, no `@since`
 * tag of an older major left.
 */
declare const FORMAT_API_MINOR: number;
/**
 * What a format's page half gives every surface showing its files, whatever its engine (0428 §1): neither its meaning
 * (the type) nor ProseMirror's editor module.
 */
interface FormatPage {
    /**
     * The form Document settings shows for the open document's header (0064), drawn into `element`, against the open
     * document's header (`ctx.header()`), not a ProseMirror view, so it works for a document shown by any engine's
     * surface. What it returns writes what was changed as the window closes (`commit`: false keeps the window open),
     * steps out of what Escape leaves (`escape`: true where it did), and takes the form down. Without it, Document
     * settings draws the fields the type's header offers (`header.fields`).
     */
    headerForm?(element: HTMLElement, ctx: HeaderFormContext): HeaderForm;
    /**
     * Languages the client highlights code in, by name (`bibtex`), beside its own: for files of this format, for code
     * blocks of every format naming them, and for anything else shown highlighted. Each is written as CodeMirror's stream
     * parsers are (`HighlightLanguage`), so it needs no CodeMirror of its own; a name the client already has is not
     * taken. Given whether or not the format's editing is on.
     */
    languages?: Record<string, HighlightLanguage>;
    /**
     * How its text looks as text, in the Source view or any code view of it (and a past version's source): its language
     * and look, as CodeMirror 6 extensions (an `Extension`), made with the page's CodeMirror, which the page shares with
     * components as it shares ProseMirror (`@codemirror/state`, `view`, `language`; `@lezer/common`, `lr`, `highlight`).
     * Tokens are coloured by the client's highlighter, as everywhere. Without it, the source is plain text. Given the
     * page's context (`ctx.service`). Or a promise of them (0997): the page loads CodeMirror only as a code view is first
     * shown, so a page half that imports it at the start has it read before the files show; one that imports it here, as
     * it is asked, does not.
     */
    source?(ctx: FormatPageContext): unknown;
    /**
     * Services it offers other formats' page halves (0426 step 6: format-pandoc's `format-pandoc.page`, which draws R
     * Markdown's header form and gives its Source view's look), each by a name under its component's id that its manifest
     * provides, its type published from its contract. Another format has one with its context's `service(name)`, naming
     * it in its manifest's `uses`. Given as offers since 4.1 (0468), `[offer(PANDOC_PAGE, page)]`; a map of names is taken
     * until format-kit's next planned major (0434 §2). @since 4.0 (no release carrying 4.0)
     */
    services?: readonly ServiceOffer[] | {
        readonly [name: string]: object;
    };
    /**
     * Its look (0428 §5, 0426 H5): one stylesheet for everything it draws, its editor module's node views, its plugins'
     * decorations, its schema's `toDOM` and its shown view alike, put on the page while the format is in use and taken
     * away when it is not. Its classes are its own, prefixed by its id (`format-pandoc-citation`), each selector under one
     * of them (0426 §3).
     */
    styles?: string;
}
/**
 * A format, as a component gives it. The version of the contract it was written for is its manifest's (`requires`
 * `kuraa.format`, 0403). The host half gives the type (and a shown type's `service`, `/host`'s `defineFormat`); the page
 * half the type, what every surface may use (`FormatPage`) and its `editor` (prosemirror-kit's `defineFormat`) or `view`.
 */
interface Format extends FormatPage {
    /** Its type: a document type (parsed, edited, merged) or a shown type (shown as it is). */
    type: FormatType;
    /** ProseMirror's editor module, for a document type, given in the page's half: prosemirror-kit's `FormatEditor`. */
    editor?: object;
    /** How it is shown, for a shown type: given in the page's half. */
    view?: FormatView;
    /** The host's service for a shown type (0428 §6), given in the host's half: `/host`'s `FormatService`. */
    service?: object;
}
/** A format, its type checked: it stamps nothing (0403), the manifest says its version. */
declare function defineFormat<F extends Format>(format: F): F;
/** Whether something a component gives is a format (defineFormat): a type with an id, and no id of its own (a feature's). */
declare function isFormat(v: unknown): v is Format;

export { BLOCK_API_MINOR, BLOCK_API_VERSION, BLOCK_LANGUAGE, DOC_SCHEME, DocumentType, FORMAT_API_MINOR, FORMAT_API_VERSION, FormatType, ICON_FIELD, POINTS, SERVED, TRANSLATIONS, bibliographyPaths, blockLanguage, charWidth, countWords, defineBlockRenderer, defineFormat, displayWidth, documentIcon, documentIdOf, documentLinkOf, drawingText, formerFieldName, iconValue, interchangeOf, isBlockRenderer, isFormat, serviceToken, untitledName, versionParts };
export type { Acknowledgment, AcknowledgmentGroup, BlockDrawing, BlockEditOptions, BlockEditing, BlockRenderOptions, BlockRenderer, DocumentIcon, EditorUi, FileMenuItem, FilePlaces, FileSelection, Format, FormatMenuItem, FormatPage, FormatPageContext, FormatView, FormatViewContext, HeaderForm, HeaderFormContext, HighlightLanguage, HighlightStream, ImageToAdd, OpenDocumentHeader, PageLayer, PassageMark, PointVersion, ServiceOffer, ServiceToken, Spelling, WorkspaceFiles };
