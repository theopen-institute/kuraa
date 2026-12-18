import { F as FileIcon } from './shared-index.d.js';
import { ComputedRef, MaybeRefOrGetter } from 'vue';

/**
 * The classes a component may use besides its own, each as COMMON_STYLES styles it:
 *
 *   - `muted`: quieter text. `pad`: the usual padding. `empty`: a quiet line where there is nothing (centred in a
 *     column). `dot`: a small round light. `sr-only`: text only screen readers read. `file-icon` (`file-icon-dot`
 *     inside it): a file's icon, as feature-ui draws it. (@since feature-ui 0.1, which said a component may rely on
 *     them.)
 *   - `banner` with `warn` or `info`: a line across a pane saying something; its buttons beside the words.
 *     `error-details`: the details of an error, folded. `field`: a label above an input or select. (@since feature-ui
 *     0.1.)
 *   - `primary` on a button: the one to press; with `danger`, one that deletes or undoes. `danger` on a button in
 *     `menu-actions`: in the warning colour. (@since feature-ui 0.2.)
 *   - `error-line`: a line saying what went wrong, in the warning colour, its `error-details` beneath. (@since
 *     feature-ui 0.2.)
 *   - `modal-actions`: a dialog's buttons, at its foot, to the right. `menu-actions`: a row of buttons in a menu or a
 *     settings part, wrapping. `menu-facts` (`warn`): a note in one. (@since feature-ui 0.2.)
 *   - Settings' parts: `pref-group`, a group with its `legend` (and `h4` headings); `pref-check`, a checkbox with its
 *     words, and a `pref-hint` (`warn`, `flag`) under them; `pref-note`, a note; `pref-row`, a field with its buttons
 *     beside it. (@since feature-ui 0.2.)
 *   - `pref-card`: a settings part in a card of its own, as Settings draws its parts, so where one ends and the next
 *     begins is plain; a `pref-group` first in it, or straight after its heading, draws no line above. (@since
 *     feature-ui 0.6.)
 *
 * @since feature-ui 0.2
 */
declare const COMMON_CLASSES: readonly string[];
/**
 * The rules of COMMON_CLASSES, as the client's stylesheet had them (0426, H1: moved, not restyled), in its order. On the
 * page once, first: the client's stylesheet and every component's `styles` come after, and win where they say more.
 *
 * @since feature-ui 0.2
 */
declare const COMMON_STYLES = "\nbutton.primary { background: var(--accent); border-color: var(--accent); color: var(--bg); }\n.muted { color: var(--muted); }\n.pad { padding: var(--sp-8) var(--sp-12); }\n\n.banner { padding: var(--sp-7) var(--sp-12); border-bottom: 1px solid var(--border); }\n.banner.warn { background: var(--warn-soft); color: var(--warn); }\n.banner.info { background: var(--accent-soft); }\n.banner button { margin-left: 8px; }\n.banner.warn button { color: var(--warn); border-color: currentColor; }\n.error-details { display: inline-block; margin-left: 8px; font-size: var(--fs-12); }\n.error-details summary { cursor: pointer; }\n.error-details pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 12em; overflow: auto; margin: 4px 0 0; font-size: var(--fs-11_5); color: var(--text); }\n.error-line { color: var(--warn); font-size: var(--fs-13); overflow-wrap: anywhere; }\n.error-line .error-details { display: block; margin: 2px 0 0; }\n\n/* File icons: small, thin and quiet, in the muted colour (3:1 and more, as icons need). */\n.file-icon {\n  width: 14px; height: 14px; flex: none; align-self: center; margin-left: -1px;\n  fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round;\n  color: var(--muted);\n}\n.file-icon-dot { fill: currentColor; stroke: none; }\n\n.empty { margin: auto; color: var(--muted); }\n\n.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }\n.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }\n\n.menu-actions { display: flex; flex-wrap: wrap; gap: var(--sp-6); }\n.menu-actions button { font-size: var(--fs-13); }\n.menu-facts { margin: 0; font-size: var(--fs-13); color: var(--muted); overflow-wrap: anywhere; }\n.menu-facts.warn { color: var(--warn); margin-top: 4px; }\n\n/* One column no wider than the form: a select is as wide as its longest choice, and an auto column took that width,\n   drawing the field (and those beside it) past the form's edge on a phone. */\n.field { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); font-size: var(--fs-12); color: var(--muted); }\n.field select, .field input { min-width: 0; max-width: 100%; }\n.field input { font: 14px var(--font); color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-6); padding: var(--sp-6) var(--sp-8); }\n.field select { font: 14px var(--font); color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-6); padding: var(--sp-5) var(--sp-6); }\n.field input[type='color'] { padding: var(--sp-2); height: 32px; width: 64px; }\nbutton.primary.danger { background: var(--warn); border-color: var(--warn); }\n/* Pointed at, it keeps the warning's colour: the page's own button:hover, as specific and now after it, would grey it. */\nbutton.primary.danger:hover:not(:disabled) { background: var(--warn); }\n.modal-actions { display: flex; justify-content: flex-end; gap: var(--sp-8); margin-top: 4px; }\n.menu-actions button.danger { color: var(--warn); }\n\n.pref-group { border: 0; margin: 0; padding: var(--sp-10) 0 0; border-top: 1px solid var(--border); display: grid; gap: var(--sp-6); min-width: 0; }\n.pref-group legend { font-weight: 600; padding: 0; margin-bottom: 4px; float: left; width: 100%; }\n/* A hint straight under a group (a flag's, beneath a row), not beside a checkbox: under, in the one column, not a second one. */\n.pref-group > .pref-hint { grid-column: auto; }\n.pref-check { display: grid; grid-template-columns: auto 1fr; gap: var(--sp-2) var(--sp-8); align-items: start; }\n.pref-check > input { margin: 3px 0 0; }\n/* The box and its words, one label: a finger's height on a touch screen (0318). */\n@media (pointer: coarse) { .pref-check { min-height: 44px; } }\n/* Rows of them, and the button after them, apart where nothing else spaces them (a panel's own block, not a group's\n   grid): each hint ran into the next row's box (System notifications' kinds, Settings \u203A Host). */\n:not(.pref-group, .pref-card) > .pref-check + .pref-check { margin-top: var(--sp-10); }\n:not(.pref-group, .pref-card) > .pref-check + :is(button, .pref-row) { margin-top: var(--sp-12); }\n.pref-hint { color: var(--muted); grid-column: 2; font-size: var(--fs-12_5); }\n.pref-hint.flag, .pref-hint.warn { color: var(--warn); }\n.pref-note { color: var(--muted); font-size: var(--fs-12_5); margin: 0; }\n.pref-group h4 { margin: 6px 0 0; font-size: var(--fs-12_5); font-weight: 600; color: var(--muted); }\n.pref-row { display: flex; gap: var(--sp-6); align-items: center; }\n.pref-row input { flex: 1; min-width: 0; }\n/* A settings part as a card (0560), as Settings' own are: its first group, or the one under its heading, without the line. */\n.pref-card { margin: 0; padding: var(--sp-16) var(--sp-18); background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-10); display: grid; gap: var(--sp-10); min-width: 0; }\n.pref-card > .pref-group:first-child, .pref-card > :is(h2, h3, h4) + .pref-group { border-top: 0; padding-top: 0; }\n";

/**
 * What a box is put by: an element, a point of the page (in CSS pixels from its top left), or a line of text (`left` at
 * its start, below its `bottom`, else above its `top`).
 * @since feature-ui 0.4
 */
type PlaceAt = Element | {
    x: number;
    y: number;
} | {
    left: number;
    top: number;
    bottom: number;
};
/**
 * How a box is put (`placeBy`).
 * @since feature-ui 0.4
 */
interface PlaceOptions {
    /** Between it and what it is by, in pixels: 4 where not said. */
    gap?: number;
    /** Kept this far inside the window's edges, in pixels: 8 where not said. */
    margin?: number;
    /** Placed again as things move (true where not said); false: placed once (a menu that closes as the page scrolls). */
    follow?: boolean;
}
/**
 * A box placed: placed again now (`move`: what it is by moved, and nothing it hears says so), and no longer followed
 * (`stop`, as it closes).
 * @since feature-ui 0.4
 */
interface Placed {
    move(): void;
    stop(): void;
}
/**
 * Put `box` (fixed on the page, `position: fixed`) by `at`: under its left edge, above it where there is no room below,
 * shifted to stay inside the window, and no taller than the room there is where its own style sets no `max-height`
 * (`--kuraa-room` says that room, for a style of its own to read). `at` a function: asked each time it is placed (what
 * it is by may move; null leaves it by what it was by). Placed again, but for `follow: false`, as the page scrolls
 * (anywhere) or is resized, as the box grows, and as the element it is by moves or changes size, until `stop`.
 * @since feature-ui 0.4
 */
declare function placeBy(box: HTMLElement, at: PlaceAt | (() => PlaceAt | null), o?: PlaceOptions): Placed;

/**
 * How a part reads (`useForHost`, `useForHostPages`).
 * @since feature-ui 0.5
 */
interface ForHostOptions<T> {
    /**
     * Asked again that often (ms) while something shows it and the page is not hidden; or, from its last answer, how
     * often (false: not again, a copy still being made one moment, made the next).
     */
    pollMs?: number | ((answer: T | undefined) => number | false);
    /** Asked only while this says so; its last answer kept meanwhile. */
    enabled?: MaybeRefOrGetter<boolean>;
    /** Its answer is good this long (ms): not asked again before, as a part is drawn again, and `stale` says so after. 0 where not said. */
    freshMs?: number;
    /** Asked again as the page is shown again (the window back from behind others, the app from the background). */
    whenShown?: boolean;
    /** While what is asked changes (`what`), the answer to what was asked before is shown until the new one comes. */
    keep?: boolean;
    /** Shown until the first answer comes, where there is none yet (what a part drawn again showed last). */
    placeholder?: () => T | undefined;
}
/**
 * What a part reads (`useForHost`).
 * @since feature-ui 0.5
 */
interface ForHost<T> {
    /** The answer (or the placeholder, or the answer kept); undefined until there is one. */
    value: ComputedRef<T | undefined>;
    /** Why the last asking failed, until one does not (null). */
    error: ComputedRef<Error | null>;
    /** Being asked now. */
    asking: ComputedRef<boolean>;
    /** What `value` shows is not this one's answer: the placeholder, or the answer to what was asked before (`keep`). */
    placeholder: ComputedRef<boolean>;
    /** Older than `freshMs`. */
    stale: ComputedRef<boolean>;
    /** When the answer shown came (ms since 1970; 0: none yet): it changes with each answer, the same or not. */
    answeredAt: ComputedRef<number>;
    /** Ask again: at once, or, while it is being asked, once more after that. */
    load(): Promise<void>;
    /** Put an answer in place, as a change made here returned it, for every part showing it (no need to ask again). */
    set(answer: T): void;
}
/**
 * What `ask` answers of the host the page shows, kept as `what` (its key: your component's id first, or, where parts of
 * several components ask the same of one service, its owner's; then what makes it this one, a folder, an item). `ask`
 * reads through the part's `ctx` (its routes, a service), and never answers undefined (null for nothing). Called in a
 * component's `setup`, in whatever Vue app it is drawn in.
 * @since feature-ui 0.5
 */
declare function useForHost<T>(what: MaybeRefOrGetter<readonly unknown[]>, ask: () => Promise<T>, o?: ForHostOptions<T>): ForHost<T>;
/**
 * How a part reads a list a page at a time (`useForHostPages`).
 * @since feature-ui 0.5
 */
interface ForHostPagesOptions<A, P> extends Omit<ForHostOptions<A>, 'pollMs' | 'placeholder'> {
    /** Where the first page starts (`ask`'s argument for it). */
    first: P;
    /** Where the page after `last` starts, from the pages so far; undefined: there is none. */
    next: (last: A, all: readonly A[]) => P | undefined;
    /** Shown as its first page until the first answer comes, where there is none yet. */
    placeholder?: () => A | undefined;
}
/**
 * What a part reads a page at a time (`useForHostPages`).
 * @since feature-ui 0.5
 */
interface ForHostPages<A> {
    /** The pages so far, in order; undefined until the first has come. */
    pages: ComputedRef<readonly A[] | undefined>;
    error: ComputedRef<Error | null>;
    /** Being asked now (the first page, all of them again, or the next). */
    asking: ComputedRef<boolean>;
    /** The next page being asked for. */
    askingMore: ComputedRef<boolean>;
    /** There is a page after those so far. */
    hasMore: ComputedRef<boolean>;
    /** What `pages` shows is not this one's: the placeholder, or the pages of what was asked before (`keep`). */
    placeholder: ComputedRef<boolean>;
    /** When the pages shown came (0: none yet). */
    answeredAt: ComputedRef<number>;
    /** The next page, where there is one and nothing is being asked (else nothing more). */
    more(): Promise<void>;
    /** Every page so far asked again, one after another: at once, or once more after what is being asked. */
    load(): Promise<void>;
}
/**
 * A list read a page at a time, `ask` given where each starts (`first`, then what `next` says): kept, keyed and asked as
 * `useForHost`'s answers are; asked again (`load`), every page so far is, as one answer.
 * @since feature-ui 0.5
 */
declare function useForHostPages<A, P>(what: MaybeRefOrGetter<readonly unknown[]>, ask: (at: P) => Promise<A>, o: ForHostPagesOptions<A, P>): ForHostPages<A>;

/** A file's icon as an element: thin strokes in the text's colour, no fill; without one, a small dot. */
declare function fileIconElement(icon?: FileIcon, doc?: Document): SVGSVGElement;

export { COMMON_CLASSES, COMMON_STYLES, FileIcon, fileIconElement, placeBy, useForHost, useForHostPages };
export type { ForHost, ForHostOptions, ForHostPages, ForHostPagesOptions, PlaceAt, PlaceOptions, Placed };
