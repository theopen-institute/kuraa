/** theme-kit's points, by id. */
declare const POINTS: Readonly<{
    readonly 'kuraa.theme': "1.13";
    readonly 'kuraa.style': "1.0";
    readonly 'kuraa.export-style': "1.0";
}>;
/**
 * The older majors of theme-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
declare const SERVED: Readonly<{}>;

/** Every step of theme-kit's translations. */
declare const TRANSLATIONS: readonly {
    readonly point: string;
    readonly from: number;
    readonly given?: (newer: never) => unknown;
    readonly contributed?: (older: never) => unknown;
}[];

/** The points this kit describes, each at its version (0403, 0434). */

/**
 * The theme contract's version (0196): a manifest's `"contracts": { "theme": "1.2" }`. 1.1 (0212, step 2): `sizes`, a
 * document's text size, line spacing and width. 1.2 (0212, step 3): `fontFiles`, fonts a theme brings for a document.
 * 1.3 (0196, step 13): sizes as factors. 1.4 (0274, step 2): `doc-measure`, a document's column in characters, in place
 * of `doc-width`, which is still read. 1.5 (0274, step 7): `marks`, a document's Markdown marks shown around what they
 * make in the rich view. 1.6 (0274, step 8): `fontFiles` TrueType or OpenType too (`.ttf`, `.otf`), as a browser loads
 them, not only WOFF2; and `fonts.title`, a document's title and headings, the text's (`serif`) where not given.
 * 1.7 (0407): a font file's `unicodeRange`, the characters it has, so that several files of one face (a font split
 * by script, as Fontsource gives them) are each used for their own. 1.8 (0439): a document's text colours and
 * backgrounds, `text-<colour>` and `bg-<colour>` for each of `TEXT_COLOURS`. 1.9 (0556): a font file whose family
 * none of `serif`, `title` and `mono` names is taken, kept with the theme and not loaded. 1.10 (0558): `doc-paragraph`,
 * the space between a document's paragraphs, in em of its text. 1.11 (0561): `axes`, the settings of a variable face's
 * axes for each font (a weight, Recursive's casual, cursive and monospace). 1.12 (0648): `doc-above` and `doc-below`,
 * the room above a document's text and below it, each a share of the window's height. 1.13 (0902): `doc-measure` up to
 * 120 characters, not 80, for a person who wants long lines on a wide window.
 */
declare const THEME_API_VERSION: number;
declare const THEME_API_MINOR: number;
/**
 * Whether a document's Markdown marks (`**`, `*`, `[…](…)`, `#`…) are shown around what they make in the rich view
 * (0274, step 7): drawn by the page's own CSS, dimmed, not text (they are not selected, copied or typed into); hidden,
 * Kuraa's own, where a theme says nothing.
 */
declare const THEME_MARKS: readonly ["hidden", "shown"];
type ThemeMarks = (typeof THEME_MARKS)[number];
/**
 * A document's nine colours (0439), Notion's: each a text colour (`text-red`, a span's `.red`) and a background
 * (`bg-red`, a span's `.red-background`).
 * @since kuraa.theme 1.8
 */
declare const TEXT_COLOURS: readonly ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];
/** The page's colours a theme may give, light and dark (the client's style.css, which a test keeps the same). */
declare const THEME_COLOURS: readonly ["bg", "panel", "surface", "text", "muted", "border", "accent", "accent-soft", "warn", "warn-soft", "code-bg", "selected", "tok-comment", "tok-keyword", "tok-string", "tok-number", "tok-atom", "tok-function", "tok-definition", "tok-builtin", "tok-property", "tok-type", "tok-operator", "tok-meta", "tok-inserted", "tok-deleted", "text-gray", "text-brown", "text-orange", "text-yellow", "text-green", "text-blue", "text-purple", "text-pink", "text-red", "bg-gray", "bg-brown", "bg-orange", "bg-yellow", "bg-green", "bg-blue", "bg-purple", "bg-pink", "bg-red"];
/**
 * The page's fonts a theme may give: its interface's, its serif (a document's text), its title (a document's title and
 * headings, 0274 step 8: the text's where not given) and its monospace (code).
 */
declare const THEME_FONTS: readonly ["font", "serif", "title", "mono"];
type ThemeColour = (typeof THEME_COLOURS)[number];
type ThemeFont = (typeof THEME_FONTS)[number];
type Colours = Record<ThemeColour, string>;
type Fonts = Record<ThemeFont, string>;
/** The app's own colours (style.css). */
declare const DEFAULT_COLOURS: {
    light: Colours;
    dark: Colours;
};
/** The kinds of face Kuraa bundles: monospaced, for writing and code; serif and sans serif, for reading. */
type FaceKind = 'mono' | 'serif' | 'sans';
/**
 * An axis of a variable face Kuraa bundles (0561) that a theme may set: its weight (`wght`), or one of the face's own,
 * whose tags are capitals (`CASL`). Not its slant or italic, which are a document's italics, nor its optical size or
 * width, which the page sets as it draws.
 * @since kuraa.theme 1.11
 */
interface FaceAxis {
    /** Its tag in the font: `wght`, `CASL`. */
    tag: string;
    /** The values it takes. */
    least: number;
    most: number;
    /** Its value where a theme says nothing. */
    default: number;
    step: number;
}
/** A face Kuraa bundles (0274): its name for people, the family the page loads it as, and its list of fonts. */
interface BundledFace {
    /** Its id among the theme editor's choices. */
    id: string;
    /** Its own name: `IBM Plex Mono`. */
    label: string;
    /** The family the page loads it as: `Kuraa Face Plex Mono`. */
    family: string;
    kind: FaceKind;
    /** The page's font list for it: the face, then the system's of its kind for what it lacks. */
    stack: string;
    /** The axes a theme may set where it is chosen, a variable face's (0561). @since kuraa.theme 1.11 */
    axes?: readonly FaceAxis[];
    /**
     * What its axes are set to where it is chosen under this name (0561): Recursive Mono is Recursive with `MONO` at 1, one
     * family offered twice, among the monospaced faces and the sans serifs. @since kuraa.theme 1.11
     */
    preset?: Readonly<Record<string, number>>;
}
/** What each kind falls back to: the system's own, for the letters a face lacks. */
declare const FACE_FALLBACKS: Record<FaceKind, string>;
/**
 * The faces Kuraa bundles (0274): Literata, a document's default (0558); IBM Plex Mono, its code's; faces for writing and reading
 * known for their clarity, chosen by the owner (step 8); DM Mono, Drafting Mono and Recursive, the axes of the last two set
 * by a theme (0561). Each under a name of the app's own, `Kuraa Face …`: a font a
 * theme brings is loaded as `Kuraa <its family>`, so a theme that brings its own Literata (`Kuraa Literata`) is
 * never taken for Kuraa's and stays as it was; one whose family is `Face Literata` is refused (themeProblem). A theme
 * may name them, as any font. Written into the page by dev/scripts/fonts.mjs, which has the same families.
 */
declare const BUNDLED_FACES: readonly BundledFace[];
/** The families of the faces Kuraa bundles, each once: a font a theme brings may not be loaded under one of them. */
declare const BUNDLED_FONTS: readonly string[];
/**
 * The app's own fonts (style.css), Kuraa Default's (0567, the owner's "Demo"): the interface in Inter; a document's text
 * in Recursive, a little monospaced (its settings DEFAULT_AXES'); its title and headings in Literata, a serif made for
 * long reading on screens (0558); its code in IBM Plex Mono. A theme that names a face for a document's text and none
 * for its title has its title in the text's (`var(--serif)`, which the page writes and no theme may: themeFonts).
 */
declare const DEFAULT_FONTS: Fonts;
/**
 * The page's sizes a theme may give (0212, step 2; theme 1.1), the same in light and dark: a document's text, in px
 * at the browser's own text size (16 px), so it grows with a reader's setting; its line spacing, a multiple of the
 * text's size. Each between bounds it can be read in.
 *
 * And (0274, step 2; theme 1.4) its column, in characters of the face it is drawn in: how many of its letters, on
 * average, a line holds (`doc-measure`). It takes the place of 1.1's width in rem (`doc-width`, LEGACY_SIZES). Up to
 * 120 since 1.13 (0902): a person who wants long lines on a wide window has them; a window narrower than that has its
 * text as wide as it is, less its sides' room, as before.
 *
 * And (0196, step 13; theme 1.3), each a factor, 1 the app's own: how much larger than its text a document's headings
 * are (0 the text's size); the interface's text; its corners' roundness (0 square); its inner spacing. Each scales
 * the page's own scale of sizes (`--fs-…`, `--r-…`, `--sp-…`), within bounds where nothing is hidden or unreadable.
 *
 * And (0558; theme 1.10) the space between a document's paragraphs, in em of its text (`doc-paragraph`).
 *
 * And (0648; theme 1.12) the room around a document's text, each in hundredths of the window's height: above it
 * (`doc-above`, 12 Kuraa's own, kept between 48 and 140 px at that, in proportion at others), which brings its first
 * lines down towards the window's middle; and below it (`doc-below`, 50 Kuraa's own), so far its last line can be
 * scrolled up.
 *
 * `offered`: the narrower bounds a theme editor offers a document's sizes in (0558), where a page of writing still
 * reads well, so that nothing chosen there makes a bad page. A theme may still give any value within `least` and
 * `most`, as before.
 */
declare const THEME_SIZES: {
    readonly 'doc-text': {
        readonly unit: "px";
        readonly least: 13;
        readonly most: 28;
        readonly step: 0.5;
        readonly offered: readonly [15, 24];
    };
    readonly 'doc-leading': {
        readonly unit: "";
        readonly least: 1.2;
        readonly most: 2.2;
        readonly step: 0.05;
        readonly offered: readonly [1.4, 1.8];
    };
    readonly 'doc-measure': {
        readonly unit: "";
        readonly least: 50;
        readonly most: 120;
        readonly step: 1;
    };
    readonly 'doc-paragraph': {
        readonly unit: "em";
        readonly least: 0.5;
        readonly most: 1;
        readonly step: 0.05;
    };
    readonly 'doc-above': {
        readonly unit: "";
        readonly least: 0;
        readonly most: 40;
        readonly step: 1;
    };
    readonly 'doc-below': {
        readonly unit: "";
        readonly least: 25;
        readonly most: 90;
        readonly step: 5;
    };
    readonly 'doc-headings': {
        readonly unit: "";
        readonly least: 0;
        readonly most: 1.6;
        readonly step: 0.05;
    };
    readonly 'ui-text': {
        readonly unit: "";
        readonly least: 0.85;
        readonly most: 1.4;
        readonly step: 0.05;
    };
    readonly radius: {
        readonly unit: "";
        readonly least: 0;
        readonly most: 2;
        readonly step: 0.1;
    };
    readonly density: {
        readonly unit: "";
        readonly least: 0.75;
        readonly most: 1.4;
        readonly step: 0.05;
    };
};
type ThemeSize = keyof typeof THEME_SIZES;
type Sizes = Record<ThemeSize, number>;
/**
 * A font's axes a theme may set (0561; theme 1.11), each by its tag: a face's own, whose tags are four capitals or
 * digits beginning with a capital (`CASL`, `MONO`), set as the page draws the font (`font-variation-settings`) and
 * ignored by a font without them; and its weight (`wght`), set as the text's weight, so that bold stays bolder: a
 * document's text's (`serif`), its headings' (`title`) and its code blocks' (`mono`); not the interface's, whose
 * weights are its own. Not slant or italic, which are a document's italics; not width or optical size, which the page
 * sets. A face takes what it has of them.
 * @since kuraa.theme 1.11
 */
declare const THEME_AXES: {
    readonly own: {
        readonly tag: RegExp;
        readonly least: -1000;
        readonly most: 1000;
    };
    readonly wght: {
        readonly least: 1;
        readonly most: 1000;
    };
    /** At most so many axes for each font. */
    readonly most: 8;
};
/**
 * A font's weight where a theme sets none: a document's text and code regular, its headings bold (0558).
 * @since kuraa.theme 1.11
 */
declare const DEFAULT_WEIGHTS: Readonly<Record<Exclude<ThemeFont, 'font'>, number>>;
/** The axes set for each of the page's fonts, by tag. @since kuraa.theme 1.11 */
type Axes = Partial<Record<ThemeFont, Record<string, number>>>;
/**
 * Kuraa Default's settings of its faces' axes (0567, style.css): its text's Recursive at weight 360, a quarter
 * monospaced, not casual, cursive in italics alone. A theme that names another face for its text and sets none is drawn
 * in that face's own (axesTokens), at DEFAULT_WEIGHTS'.
 */
declare const DEFAULT_AXES: Readonly<Axes>;
/**
 * The bounds a theme editor offers a size in (0558): its `offered`, where it has them, else all it may be.
 * @since kuraa.theme 1.10
 */
declare function offeredRange(size: ThemeSize): readonly [number, number];
/** The app's own sizes (style.css). */
declare const DEFAULT_SIZES: Sizes;
/**
 * Sizes a theme may still give, though no editor offers them: 1.1's width of a document's text, in rem (0212), which
 * `doc-measure` replaced (0274). A theme that gives it has its text that wide, whatever its measure.
 */
declare const LEGACY_SIZES: {
    readonly 'doc-width': {
        readonly unit: "rem";
        readonly least: 30;
        readonly most: 80;
        readonly step: 1;
    };
};
type LegacySize = keyof typeof LEGACY_SIZES;
/**
 * A theme: its name for people, and the values it gives (the app's own for the rest).
 * @contributed what a theme's author writes (0434 §7: a new member a theme must give is optional, or a major)
 */
interface Theme {
    label: string;
    /** What it is like, in a phrase. */
    description?: string;
    light?: Partial<Colours>;
    dark?: Partial<Colours>;
    fonts?: Partial<Fonts>;
    /** @since kuraa.theme 1.1 (`doc-headings`, `ui-text`, `radius`, `density` since 1.3; `doc-paragraph` since 1.10; `doc-above`, `doc-below` since 1.12) */
    sizes?: Partial<Sizes> & Partial<Record<LegacySize, number>>;
    /** @since kuraa.theme 1.2 */
    fontFiles?: FontFile[];
    /** @since kuraa.theme 1.5 */
    marks?: ThemeMarks;
    /**
     * The settings of a variable face's axes, for each of its fonts (0561): `{ "serif": { "CASL": 1, "wght": 380 } }`.
     * @since kuraa.theme 1.11
     */
    axes?: Axes;
}
/**
 * A font a theme brings as a file (0212, step 3), for a document's fonts alone (`serif`, `mono`), which name its
 * family: WOFF2, beside the theme (in its package, or with it in a .zip). Loaded by the page from its bytes, under a
 * name of the app's own (`fontFileFamily`), so the interface's font, in which the app's own words and warnings are
 * drawn, is never one a theme brings: a font draws any letter as any shape.
 */
interface FontFile {
    /** The family the theme's fonts name it by: `Literata`. */
    family: string;
    /** Its file, beside the theme: `fonts/Literata-Regular.woff2`. */
    file: string;
    /** Its weight or range of weights, as CSS has them: `400`, `100 900`; normal if not said. */
    weight?: string;
    style?: 'normal' | 'italic';
    /**
     * The characters it is used for, as CSS's `unicode-range` has them (`U+0000-00FF, U+0131`): all it has where not
     * said. For a face split into several files, each with its own characters. @since kuraa.theme 1.7
     */
    unicodeRange?: string;
}
/** How many font files a theme may bring, and how large: each, and all together, in bytes. */
declare const FONT_FILE_LIMITS: {
    readonly files: 12;
    readonly bytes: 2000000;
    readonly total: 8000000;
};
/** Whether bytes are a WOFF2 font: its signature, `wOF2`. */
declare const isWoff2: (b: Uint8Array) => boolean;
/**
 * The format of a font's bytes, by its signature (0274, step 8; theme 1.6): WOFF2; TrueType (`00 01 00 00`, or Apple's
 * `true`); OpenType (`OTTO`, its outlines CFF). An `.otf` may hold TrueType outlines and a `.ttf` OpenType's: the bytes
 * say which, not the name. Null for anything else, a collection of fonts (`.ttc`) among them, which a page loads only
 * the first of.
 */
declare function fontFormat(b: Uint8Array): 'woff2' | 'ttf' | 'otf' | null;
/** Whether bytes are a font a theme may bring: WOFF2, TrueType or OpenType. */
declare const isFontFile: (b: Uint8Array) => boolean;
/** The content type a theme's font is served as, by its file's name. */
declare const fontType: (file: string) => string;
/** The family a font a theme brings is loaded as: a name of the app's own, which no theme may name itself. */
declare const fontFileFamily: (family: string) => string;
/** The fonts a list names, without their quotes: `Literata, 'Iowan Old Style', serif` is three. */
declare const fontNames: (list: string) => string[];
/**
 * A size as the page has it: its number and its unit (`1.65`, `46rem`); a document's text in rem, as so many px at the
 * browser's own text size (`calc(17rem / 16)`), so a reader's larger text makes it larger too.
 */
declare const sizeValue: (size: ThemeSize | LegacySize, n: number) => string;
/** A theme, and the id it is known by: its component's (`acme.sepia`), or one a person gave it on this browser. */
interface NamedTheme {
    id: string;
    theme: Theme;
}
/** Characters as CSS's `unicode-range` has them: up to UNICODE_RANGES code points or ranges of them, by commas. */
declare const UNICODE_RANGES = 200;
/** The patterns a theme's values are checked by, for the JSON Schema published for its authors (0344). */
declare const THEME_PATTERNS: {
    readonly colour: RegExp;
    readonly font: RegExp;
    readonly family: RegExp;
    readonly fontFile: RegExp;
    readonly weight: RegExp;
    readonly unicodeRange: RegExp;
};
/** The contrast between two colours (WCAG 2): from 1 (the same) to 21 (black on white). */
declare function contrast(a: string, b: string): number;
/** A scheme's colours as a theme makes them: its own, the app's for the rest. */
declare const coloursOf: (theme: Theme, scheme: "light" | "dark") => Colours;
/** One pair the legibility check compares: a colour on a background, their contrast, and the least it may be. */
interface LegibilityCheck {
    fore: ThemeColour;
    back: ThemeColour;
    ratio: number;
    least: number;
    ok: boolean;
}
/**
 * Every pair the legibility check compares in a scheme, as a theme makes its colours (the app's own for the rest):
 * for an editor to show as it goes (0212). `themeProblem` refuses a theme where one is not ok.
 */
declare function legibility(theme: Theme, scheme: 'light' | 'dark'): LegibilityCheck[];
/**
 * The colours a theme of one's own waits on (0559): a scheme's colours as last changed, kept beside the theme while
 * they cannot be read, the last readable ones in use meanwhile. Each scheme given is its whole set, as the theme's.
 */
interface ThemeDraft {
    light?: Partial<Colours>;
    dark?: Partial<Colours>;
}
/** What is wrong with a draft, as a draft (only colours, each a colour; not whether they can be read), or null. */
declare function themeDraftProblem(v: unknown): string | null;
/**
 * The theme one of one's own was based on (0566): Kuraa's, a host's or another of one's own, by where it is from and its
 * id, and its name then (to say so where it is gone). Kept beside the theme, never in it: a theme saved as a file says
 * nothing of it. The theme editor shows what the theme changes from it, and puts a value back to its. None: Kuraa's own.
 */
interface ThemeBase {
    from: 'kuraa' | 'host' | 'own';
    id: string;
    label: string;
}
/** What is wrong with a base (0566), or null. */
declare function themeBaseProblem(v: unknown): string | null;
/** A theme with the colours of its draft (0559) in place of its own, as it was last changed: for its editor. */
declare function withDraft(theme: Theme, draft: ThemeDraft | null | undefined): Theme;
/**
 * A theme as it is to be kept (0559): as it is, where the theme check takes it; else, where only its colours cannot be
 * read, each such scheme's colours held back as a draft, the theme kept with those it had (`kept`, the version kept
 * last; or the app's own), which can be. Null where more than its colours is wrong.
 */
declare function holdUnreadable(theme: Theme, kept: Theme | null): {
    theme: Theme;
    draft: ThemeDraft | null;
} | null;
/** What is wrong with a theme, in words for the person adding it, or null. */
declare function themeProblem(v: unknown): string | null;
/**
 * A font's axes as the page sets them (0561): its own as `font-variation-settings` (`"CASL" 1, "MONO" 0`, or `normal`),
 * and its weight, where set.
 * @since kuraa.theme 1.11
 */
declare function axesValue(set: Record<string, number> | undefined): {
    settings: string;
    weight: number | null;
};
/**
 * The page's tokens for a theme's axes (0561): `--serif-axes`, `--serif-weight`… for those it sets. A face it names and
 * sets no axes for is drawn as that face is, at DEFAULT_WEIGHTS': not in Kuraa Default's settings of its own face (0567,
 * DEFAULT_AXES). A title it names a face for and sets no axes for is drawn as that face is; a title that follows the
 * text's face (it names one for the text and none for the title) takes the text's axes too.
 * @since kuraa.theme 1.11
 */
declare function axesTokens(theme: Theme): Record<string, string>;
/**
 * A theme's fonts as the page draws them (0567): each it names, Kuraa Default's for the rest; its title the text's
 * (`var(--serif)`) where it names a face for its text and none for its title, as a theme's title followed its text's
 * before Kuraa Default's title had a face of its own.
 */
declare function themeFonts(theme: Theme): Fonts;
/** The page's tokens a theme sets in a scheme, by their names in CSS (`--bg`): its colours there, its fonts, its sizes and its axes. */
declare function themeTokens(theme: Theme, scheme: 'light' | 'dark'): Record<string, string>;
/** A document's list of fonts, those a theme brings as files named as the page loads them (`"Kuraa Literata"`), the rest as written. */
declare function withFontFiles(list: string, files: FontFile[] | undefined): string;
/** The style contract's version: a manifest's `"contracts": { "style": "1.0" }`. What a style may rely on is the page's tokens alone (`var(--accent)`). */
declare const STYLE_API_VERSION: number;
declare const STYLE_API_MINOR: number;
/** The largest style a host takes, in bytes. */
declare const STYLE_LIMIT = 512000;
/** A style the host offers: its component's id, and its name and description for people. */
interface NamedStyle {
    id: string;
    label: string;
    description?: string;
}

export { BUNDLED_FACES, BUNDLED_FONTS, DEFAULT_AXES, DEFAULT_COLOURS, DEFAULT_FONTS, DEFAULT_SIZES, DEFAULT_WEIGHTS, FACE_FALLBACKS, FONT_FILE_LIMITS, LEGACY_SIZES, POINTS, SERVED, STYLE_API_MINOR, STYLE_API_VERSION, STYLE_LIMIT, TEXT_COLOURS, THEME_API_MINOR, THEME_API_VERSION, THEME_AXES, THEME_COLOURS, THEME_FONTS, THEME_MARKS, THEME_PATTERNS, THEME_SIZES, TRANSLATIONS, UNICODE_RANGES, axesTokens, axesValue, coloursOf, contrast, fontFileFamily, fontFormat, fontNames, fontType, holdUnreadable, isFontFile, isWoff2, legibility, offeredRange, sizeValue, themeBaseProblem, themeDraftProblem, themeFonts, themeProblem, themeTokens, withDraft, withFontFiles };
export type { Axes, BundledFace, Colours, FaceAxis, FaceKind, FontFile, Fonts, LegacySize, LegibilityCheck, NamedStyle, NamedTheme, Sizes, Theme, ThemeBase, ThemeColour, ThemeDraft, ThemeFont, ThemeMarks, ThemeSize };
