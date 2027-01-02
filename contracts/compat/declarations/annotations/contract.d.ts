import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { Json } from '../feature-kit/index.js';
import { FileArea } from '../format-kit/index.js';
import { EditorState } from 'prosemirror-state';
import { EditorView, Decoration } from 'prosemirror-view';
import { Node } from 'prosemirror-model';
import { PageContext, Json as Json$1 } from '../page-kit/index.js';
import { EditorDocument, ShownFile, MarginRoom, MarginItem, ShownParts } from '../editor/contract.js';
import { WorkspaceContext } from '../host-kit/index.js';
import { z } from 'zod';

/** The folder beside a document, and each person's file's extension. */
declare const SUFFIX = ".annotations";
declare const EXTENSION = ".jsonld";
declare const CONTEXT = "http://www.w3.org/ns/anno.jsonld";
/** One annotation, as JSON-LD: kept whole, whatever it holds. */
type Item = {
    [key: string]: Json;
};
interface TextQuote {
    type: 'TextQuoteSelector';
    exact: string;
    prefix?: string;
    suffix?: string;
}
interface TextPosition {
    type: 'TextPositionSelector';
    start: number;
    end: number;
}
/**
 * What an annotation is about: a passage (its quote, and its place in code points), an area of a picture (1152), the
 * document, or another annotation.
 */
type About = {
    kind: 'passage';
    exact: string;
    prefix: string;
    suffix: string;
    start: number | null;
    end: number | null;
} | {
    kind: 'area';
    area: FileArea;
} | {
    kind: 'document';
} | {
    kind: 'annotation';
    id: string;
};
/** The annotations in a file's text: what is not one is passed over; a file that is not JSON has none. */
declare function readPage(text: string | null): Item[];
/**
 * Whether a file's text is a page of annotations as it stands (or nothing at all). One that is
 * not (cut short, edited by hand, left with a conflict by another program) is not taken for an
 * empty one (0136): merged or written over so, every annotation in it would go, on every device.
 */
declare function isPage(text: string | null): boolean;
/** A person's file's text for these annotations, or null for none (no file). */
declare function writePage(items: Item[], person: string): string | null;
/** What an annotation sent back from an import carries (0415, step 3): the key of the workspace it was sent from. */
declare const SENT_FROM = "kuraa:sentFrom";
/**
 * A person's annotations on a document imported from another workspace, as they go back to the document there (0415,
 * step 3): their comments, replies and highlights, and what they resolved (codings stay: their codes are the workspace's
 * codebook's), each with its id, named as the document there, and marked as sent from `from`; those sent from it before
 * and gone from `mine` taken away; the rest of their file there as it was. Undefined: nothing to change, or a file that
 * is no page as it stands (0136), left as it is.
 */
declare function sentBack(o: {
    person: string;
    mine: string | null;
    there: string | null;
    from: string;
    document: string;
}): string | null | undefined;
/**
 * Merge two versions of a person's file made from the same base (their two
 * devices), by id: added on either side, kept; removed on one side and unchanged
 * on the other, removed; changed on both, the later `modified` (equal: the one
 * whose line sorts later); changed on one and removed on the other, kept as
 * changed. Never conflicts, and depends only on its arguments.
 */
declare function mergePages(base: string, a: string, b: string): string;
/** A JavaScript offset in a text as the model counts places: Unicode code points. */
declare function toCodePoints(text: string, offset: number): number;
/** A place counted in code points, as a JavaScript offset in a text. */
declare function fromCodePoints(text: string, points: number): number;
/** The selectors naming a passage of a text (JavaScript offsets): its quote with what is around it, and its place in code points. */
declare function selectorsFor(text: string, from: number, to: number): Json[];
/**
 * An area of a picture as an annotation names it (1152): a W3C media fragment, in hundredths of its width and height, so
 * that it is the same place in the picture at any size. A spot has no width and no height.
 * @since annotations.kinds 1.4
 */
declare function areaSelector(a: FileArea): {
    [key: string]: Json;
};
/** What an annotation is about, from its target (`doc`: the document's name as the file writes it, relative or not). */
declare function aboutOf(item: Item): About | null;
/**
 * Where a passage is in a text now (JavaScript offsets): at its place if its
 * quote is still there; else, of the places its quote is, the one whose text
 * around it agrees most with what was around it, then the nearest; null if its
 * quote is nowhere (it is no longer found).
 */
declare function findPassage(text: string, p: Extract<About, {
    kind: 'passage';
}>): {
    from: number;
    to: number;
} | null;
/**
 * A document split (1159): a person's annotations (`mine`) that go with the text taken from it. Those on a passage found
 * in the new document (`there`, its text) better than in the one split (`here`); and a reply, or what is said of a
 * comment's thread, with the annotation it is of, whoever's (`others`: everyone else's on the one split; `gone`: those
 * on the new document already). Where a passage is as well in both, its annotation stays.
 */
declare function takenWith(o: {
    mine: readonly Item[];
    others: readonly Item[];
    gone: readonly Item[];
    here: string;
    there: string;
}): string[];
/** Whether a passage's annotation moved to a split's new document (`there`) has its text in the one split again (`here`), as well as there: put back. */
declare function putBack(item: Item, here: string, there: string): boolean;
/**
 * A point in a text, not a passage (`exact` empty: a TextPositionSelector with
 * its start at its end, which the W3C model allows, though it says nothing of
 * it): a code put between two characters (#, typed at the caret).
 */
declare const isPoint: (about: About | null) => boolean;
/** An annotation's kind, from its motivation: a comment, a reply, a coding, a highlight (0181: kept from a device), or one this version does not show. */
declare function kindOf(item: Item): 'comment' | 'reply' | 'coding' | 'highlight' | 'other';
/**
 * An annotation's drawing (0181, step 3: ink kept from a device): a body that is an SVG image held in the annotation
 * itself, as a `data:` address, to show as an image (which runs nothing); null where it has none.
 */
declare function imageOf(item: Item): string | null;
/**
 * What an annotation says, as shown: its text; for one with none made on a device (0181: a highlight kept, or ink:
 * made with a pen, not written), where it was made.
 */
declare function shownText(item: Item): string;
/**
 * The class an inline comment's target carries (docs/decisions/0133-inline-comments.md): a comment whose
 * thread is shown in the text, after its passage's block, rather than from a bubble in the margin. A comment
 * still (`commenting`): the W3C model's `styleClass`, which says how its target is to be shown, marks it,
 * so other tools, and versions that do not know it, read it as the comment it is, replies and all.
 */
declare const INLINE_CLASS = "inline-comment";
/** Whether a comment is an inline one: its thread shown in the text. */
declare function isInline(item: Item): boolean;
/**
 * What an annotation says of a comment's thread: resolved (folded away for everyone, and kept), or reopened; null where
 * it says neither. It is its maker's own, on the comment as a reply is, so whoever may comment may say it, in their own
 * file. `moderating` is the W3C model's motivation, its text which of the two.
 * @since annotations.kinds 1.2
 */
declare function resolvingOf(item: Item): {
    id: string;
    resolved: boolean;
} | null;
/**
 * The comments (their ids) whose threads are resolved, from everyone's annotations: those whose last word is that they
 * are, so a reply made since opens one again, and two people resolving one at once is one resolved.
 * @since annotations.kinds 1.2
 */
declare function resolvedIn(items: Iterable<Item>): Set<string>;
/** The code a coding names (its body's source, purpose classifying); null if it names none. */
declare function codeOf(item: Item): string | null;
/** What an annotation says: its textual body's text. */
declare function textOf(item: Item): string;
/**
 * The name an annotation gives its maker (`creator.name`): what the writer's app filled in, freely, so no proof of
 * who made it. Shown only as authorOf says (0136).
 */
declare function creatorOf(item: Item): string;
/**
 * Who made an annotation, as shown (0136): the person whose own file it is in (`owner`, from the file's name,
 * `@<identity ID>`, which only they may change: every device's gate refuses anyone else's change to it), by the name
 * the workspace knows them by (`known`). The name written inside proves nothing (Bo may write, in his own file, a
 * comment that names Ada): it is shown only where nobody by the owner's ID is known (a workspace copied by hand from
 * someone else's, a person since taken out of it), as the best there is, and is '' where it names nobody either.
 * `named`: the name inside, where it is another than the one shown (to say so, quietly); else null.
 */
declare function authorOf(item: Item, owner: string | null, known: (person: string) => string | null | undefined): {
    name: string;
    named: string | null;
};
/**
 * An annotation as this app writes it into a person's own file (0136): its creator that person, by their identity,
 * whatever the room was given (a room's map is changed only from its person's devices, so this changes nothing but
 * what another program put there). A creator that is no person of Kuraa's (another tool's, or none) is left as it
 * was, as everything this version does not know is kept; the name and colour stay as the writer's app gave them.
 */
declare function ownedBy(item: Item, person: string): Item;
/** Its maker's colour as it was when they made it (their cursor's, 0129), as #rrggbb; null where none was kept. */
declare function creatorColourOf(item: Item): string | null;
/** What one change to a person's file did, in a few words: "2 comments added, 1 reply removed". */
declare function describePages(before: string | null, after: string | null): string | null;

/** An annotation as shown: whose, where it is in the document now (if it is about a passage that is found). */
/** An annotation in a room: the annotation, and while its passage is found, anchors at its ends. */
interface RoomAnnotation {
    item: Item;
    from?: Json;
    to?: Json;
    lost?: boolean;
}
interface Shown {
    id: string;
    person: string;
    mine: boolean;
    item: Item;
    kind: 'comment' | 'reply' | 'coding' | 'highlight' | 'other';
    about: About | null;
    from: number | null;
    to: number | null;
    /** About a passage no longer found. */
    lost: boolean;
    /**
     * A comment whose thread is resolved (`resolvedIn`), by everyone's annotations, whoever's are shown.
     * @since annotations.kinds 1.2
     */
    resolved: boolean;
}
/** Whose annotations are shown: the reader's choice (0082), kept in this browser. */
type Whose = 'everyone' | 'mine';
/**
 * The base's context for one open document: its page part's context (0417 §3), and the document as the editor gives
 * it (`editor.plugins`), whose room (`state`) is the base's: where annotations are written.
 */
type AnnotatedDocument = PageContext & EditorDocument;
/**
 * The base's context for a file shown as it is (0202: a PDF), which has no room: its page part's context, whose `route`
 * reaches the base's `shown` route (the only writer of the files there), and the file as its view gives it
 * (`shown.places`).
 */
type AnnotatedFile = PageContext & ShownFile;
/** A passage of the document as it is now; a point, where its ends are one. */
interface Passage {
    from: number;
    to: number;
}
/**
 * Whether two passages have any text in common, or one is a point in (or at an end of) the other.
 * @since annotations.kinds 1.3
 */
declare const overlaps: (a: Passage, b: Passage) => boolean;
/** What the base gives a type for one open document. */
interface Store {
    /** The base's context for the document: its room (`state`) is where annotations are written. */
    ctx: AnnotatedDocument;
    view: EditorView | null;
    /** What is typed, by composer, so drawing again keeps it. */
    drafts: Map<string, string>;
    /** Told whenever what is shown may have changed: the room, the files, whose are shown, a type's own `tell`. */
    listeners: Set<() => void>;
    /** Everyone's annotations in the document, as shown: found once for a document and a state of the room (0136). Not to be changed. */
    collect(doc: Node): readonly Shown[];
    /** Tell the listeners. */
    tell(): void;
    /** What was found is no longer so: found again when next asked for (`files`: the files' passages too). */
    stale(files?: boolean): void;
    /** Whose are shown, and change it (everyone's here is told). */
    whose(): Whose;
    setWhose(w: Whose): void;
    /**
     * What the other types have at a passage (KindEditor.beside), in the order components are listed: for a card one type
     * opens there to show under its own, so that one tap shows all that is on the passage.
     * @since annotations.kinds 1.3
     */
    beside(passage: Passage): HTMLElement[];
    /** Close what is open at the text, whichever type opened it: a box, a card, a menu. */
    closeOpen(): void;
    /** Draw the editor's decorations again, now. */
    redrawNow(): void;
    /** Draw them again soon (once for many asking at once), and what each type draws apart from them. */
    redrawSoon(): void;
    /** Where something a type draws fails: nothing drawn, said once (0136). */
    safely<T>(what: string, otherwise: T, fn: () => T): T;
}
/** A type's section under the title, and its action there (begin one on the document as a whole). */
interface TopPart {
    /** Where its section goes among the others: lower first. */
    order: number;
    /** Its action and its section, made once for the document. */
    make(): {
        action: HTMLElement;
        section: HTMLElement;
    };
    /** Whether it has anything to show there, and whether one can be begun there now. */
    wants(doc: Node): {
        has: boolean;
        canBegin: boolean;
    };
    /** Draw its section again where it changed. */
    draw(view: EditorView, doc: Node): void;
}
/** What a type does in one open document. */
interface KindEditor {
    /** What it draws in the text. */
    decorations?(doc: Node): Decoration[];
    /** After each time the text's decorations are drawn, the band under the title with them. */
    drawn?(): void;
    /** Its marks in the margin; given the room there (annotations.kinds 1.1, as the editor gives it from editor.plugins 1.3). */
    margin?(view: EditorView, room?: MarginRoom): MarginItem[];
    /** Its part of the band under the title. */
    top?: TopPart;
    /** Text typed: true if it took it. */
    handleTextInput?(view: EditorView, from: number, to: number, text: string): boolean;
    mousemove?(view: EditorView, e: MouseEvent): void;
    mouseleave?(): void;
    /**
     * What it has at a passage, drawn to be read in a card another type opened there (1150); null where nothing, and while
     * its own card is the one open.
     * @since annotations.kinds 1.3
     */
    beside?(view: EditorView, passage: Passage): HTMLElement | null;
    /** Close what it has open at the text. */
    close?(): void;
    /** What it draws apart from the editor's decorations, drawn again where what it shows changed (each time the base redraws). */
    redrawn?(): void;
    /** The editor's view: shown, changed, gone. */
    mounted?(view: EditorView): void;
    update?(view: EditorView, prev: EditorState): void;
    unmounted?(): void;
    /** The document closed, or the type no longer in use: let go of everything. */
    destroy?(): void;
}
/** A type of annotation, on the page. */
interface ClientKind {
    /** What it does in an open document: given the base's store, made while the type is in use. */
    editor(store: Store): KindEditor;
    /**
     * A file shown as it is (0202: a PDF), which has no room: given the base's context, whose `route` reaches the base's
     * `shown` route (the only writer of the files there). Returns how to stop, or what it shows.
     */
    shown?(ctx: AnnotatedFile): ShownParts | (() => void) | void;
}
/** `annotations.kinds` 1.x, a contribution point: the base's point, on the page. */
declare const KINDS: _kuraa_writer_feature_kit.ContributionPoint<ClientKind>;

/** A type of annotation, on the host. */
interface HostKind {
    /**
     * An annotation put on a file shown as it is (0202: a PDF): undefined where it is not of this type; null where it
     * takes it; else why not, in words.
     */
    takes?(item: Item): string | null | undefined;
}
/** `annotations.kinds` 1.x, a contribution point: the base's point, on the host. */
declare const HOST_KINDS: _kuraa_writer_feature_kit.ContributionPoint<HostKind>;
/** The document a file of the base's is beside (one person's annotations), or null: for a type reading them on the host. */
declare function annotationsDocOf(ctx: Pick<WorkspaceContext, 'belongsTo'>, path: string): string | null;
/**
 * The text a file's passages are found in (0511): a document's, its file's text; a file shown as it is (0202: a PDF), the
 * text its format reads of it (`shownText`, 0213), in which the view counts its places, so that a passage found there
 * opens at it. Null where it has none. Read the first time asked for a file shown as it is, which may take a while.
 */
declare function textForFinding(ctx: Pick<WorkspaceContext, 'read' | 'shownText'>, path: string): Promise<string | null>;
/** Everyone's annotations on the documents asked for, this device holds: each person's file's items, by document. */
declare function annotationsOf(ctx: Pick<WorkspaceContext, 'belongsTo' | 'list' | 'read'>, paths: Iterable<string>): Promise<Map<string, Item[][]>>;

/**
 * Your annotations on a file shown as it is (0202: a PDF), which has no room: one added or changed (`put`, by its id),
 * or taken away (`remove`, an id), in your own file beside it, committed. What your file holds then.
 */
declare const SHOWN: _kuraa_writer_feature_kit.RouteDef<"POST", "shown", undefined, z.ZodObject<{
    path: z.ZodString;
    put: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodJSONSchema>>;
    remove: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    file: z.ZodString;
    items: z.ZodArray<z.ZodRecord<z.ZodString, z.ZodJSONSchema>>;
}, z.core.$strip>>;

/** The open document, as much as a link needs of it: as a surface's frame has it (`frame.document`). */
interface ViewLinkDocument {
    path(): string | null;
    onChange(fn: () => void): () => void;
}
/**
 * Where on screen, as a range's or an element's box. A box drawn by it is placed by feature-ui's `placeBy` (0497), as
 * the window's popovers are: this module is the host's too, and draws nothing.
 */
interface ScreenBox {
    left: number;
    top: number;
    bottom: number;
}
declare const el: <K extends keyof HTMLElementTagNameMap>(tag: K, o?: {
    cls?: string;
    text?: string;
    testid?: string;
    title?: string;
}, ...kids: (globalThis.Node | string | null)[]) => HTMLElementTagNameMap[K];
declare const button: (label: string, run: () => void, testid?: string, cls?: string) => HTMLButtonElement;
declare const when: (iso: string) => string;
/**
 * A link at the top of a panel to its companion: the document's Comments and
 * Recent comments (in every document), Codes and Retrieve coded passages; one
 * in place of the other, as a tab is (the ⋯ menu offers Comments and Codes). `open` opens the companion (its surface,
 * by `ctx.window.open`); given the open document (`needsDocument`: the surface's frame's), shown only while one is open.
 */
declare function viewLink(text: string, testid: string, open: () => void, needsDocument?: ViewLinkDocument | null): HTMLElement;

interface Names {
    known: Map<string, string>;
    /** Changed each time what is known changes: what is drawn from it is drawn again. */
    version: number;
    listeners: Set<() => void>;
    /** Ask the core again, unless it was asked a moment ago. */
    ask(): void;
}
/**
 * What people's names are asked with: a page's context (a page part's, or a feature 4 half's, which has the same
 * members), its routes the workspace's (what is kept is kept by them).
 */
type PeopleContext = Pick<PageContext, 'route' | 'people' | 'status' | 'person'>;
/** The names of the workspace's people for a feature context, loaded once and asked again where one is missing. */
declare function namesOf(ctx: PeopleContext): Names;
/**
 * Who made an annotation, as shown (0136): the person whose own file it is in (`owner`), by the name the workspace knows
 * them by; you, where it has not said (a workspace not synced, where every file of yours is yours by your ID), by your
 * name here. The name written inside only where nobody by that ID is known (authorOf).
 */
declare function authorIn(ctx: PeopleContext, item: Item, owner: string | null): {
    name: string;
    named: string | null;
};
/** Who made an annotation, in words ('Someone' where nothing names them), and a quiet note where it names another (0136). */
declare function whoMade(ctx: PeopleContext, a: {
    item: Item;
    person: string | null;
}): {
    name: string;
    title: string | undefined;
};
/** This person, as their annotations name them: their identity, name and cursor colour (0129) as they are now. */
declare function creator(ctx: PeopleContext, me: string): Json$1;

/** Show a passage selected, and bring it into view. */
declare function select(view: EditorView, s: Pick<Shown, 'from' | 'to'>): void;
/**
 * A touch screen: its pointer coarse, as the editor tells one (0318), so that nothing is pointed at before it is tapped.
 * @since annotations.kinds 1.3
 */
declare const touchScreen: () => boolean;
/** Where a passage is on screen now, for a box or card to open just below its end; null where it cannot be said. */
declare function screenAt(view: EditorView, from: number | null, to: number | null): ScreenBox | null;
/**
 * An icon, a line drawing in the text's colour (paths in a 16×16 box, never an emoji), with this class for its size:
 * the base's `annotations-icon` gives it its thin strokes.
 */
declare function lineIcon(path: string, cls: string): SVGElement;
/** An action under the title: its icon (a line drawing, paths in a 16×16 box), and its label, said in full to a screen reader and as its tooltip. */
declare function topAction(icon: string, label: string, full: string, testid: string, run: () => void): HTMLElement;

export { CONTEXT, EXTENSION, HOST_KINDS, INLINE_CLASS, KINDS, SENT_FROM, SHOWN, SUFFIX, aboutOf, annotationsDocOf, annotationsOf, areaSelector, authorIn, authorOf, button, codeOf, creator, creatorColourOf, creatorOf, describePages, el, findPassage, fromCodePoints, imageOf, isInline, isPage, isPoint, kindOf, lineIcon, mergePages, namesOf, overlaps, ownedBy, putBack, readPage, resolvedIn, resolvingOf, screenAt, select, selectorsFor, sentBack, shownText, takenWith, textForFinding, textOf, toCodePoints, topAction, touchScreen, viewLink, when, whoMade, writePage };
export type { About, AnnotatedDocument, AnnotatedFile, ClientKind, HostKind, Item, KindEditor, Names, Passage, PeopleContext, RoomAnnotation, ScreenBox, Shown, Store, TextPosition, TextQuote, TopPart, ViewLinkDocument, Whose };
