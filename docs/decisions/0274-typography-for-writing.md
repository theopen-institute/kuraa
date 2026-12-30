---
status: done
area: interface
---
# 0274 · Typography for writing

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0302](0302-light-or-dark-chosen-fonts-the-themes.md), [0420](0420-lines-broken-simply.md), [0450](0450-no-hyphenation-on-screen.md), [0558](0558-a-page-for-writing.md), [0902](0902-a-testers-fifth-round-third-quick-batch.md) and [0904](0904-a-testers-fifth-round-the-editor-group.md).
<!-- /made -->

Adds to [0212](0212-theming.md) (a theme's fonts and a document's sizes), [0120](0120-composition-mode.md)
(composition mode) and [0080](0080-tester-fixes.md) (no ligatures while writing).

**Status: going ahead; steps 1 to 8 built; the default face, sizes and headings revised by [0558](0558-a-page-for-writing.md)** (Literata the default, Plex Mono its code's and Kuraa Draft's) (the faces, IBM Plex Mono the default; the column in characters, sizes and headings; a document’s language and direction; smart punctuation; old-style figures and hanging punctuation; the Source view’s markup; the rich view’s marks, a theme’s choice; eight more faces for writing and reading, in Settings › You and the theme editor; one's own fonts as TTF or OTF, and as a document's font; a title font for titles and headings).

The owner: *"I want to devote significant resources into building worldclass typography for the editor."* With it, a
brief written for any writing app: iA Writer's fonts (Duo the default, Quattro, Mono), a column of about 64
characters, dimmed Markdown with its marks hung in the margin, smart punctuation, softened ink and paper, focus and
typewriter modes, right-to-left text, tested on a real document of 2,000 words or more.

Asked three questions, the owner answered:

1. The default face: *"options, but with iA Writer Duo as the default (for now). This is a writing app first and
   foremost."*
2. Markup shown while writing: *"Can we make visible markup be an option?"*
3. Curly quotes in the file: *"show curly characters as typed."*

Then, told what iA asks (below): *"Go with Iosevka Etoile."* Then, having written in it: *"What about the IBM
Plex family?"*: Plex Mono the default (section 1). Then: *"I would like to offer multiple fonts that can be chosen
in the theme picker. Can you please select a diverse set that are all known for excellent typography and clarity,
either for reading or writing?"*: offered eight, the owner took all eight, Plex Serif and Sans kept, chosen both in
Settings › You and in the theme editor (section 1, *More faces*). Asked *"Is it also possible to allow people to
upload their own font sets?"*: it was (a theme's fonts, 0212); offered two more steps, *"yes, do both"* (*Fonts of
one's own*). And: *"It should be possible to give document titles a different font than the bodies"*, its title and
headings, chosen in both places (*A title font*).

## Why not iA Writer's fonts

The fonts are under the SIL Open Font License, which would let Kuraa ship them. But the README of iA's font
repository asks that no other text editor bundle them or make them its default, minimalist editors named, and
suggests IBM Plex instead. Kuraa is a text editor, and Duo as its bundled default is what iA asks others not to do; the
brief itself says to honour iA's requests. So Kuraa does not ship them. Anyone who has installed them themselves, as
iA allows for personal use, can still write in them: a theme names a font the computer has (0212).

## What Kuraa already had

- **Themes (0212)**: colours, light and dark, checked for contrast; a document's text size, line spacing and width
  as tokens (`--doc-text`, `--doc-leading`, `--doc-width`); fonts a theme brings as WOFF2 files, for a document's
  text and code.
- **Composition mode (0120)**: the page alone, typewriter scrolling, other paragraphs faded, words and target at its
  foot. The brief's focus mode, typewriter scrolling and quiet interface.
- **The brief's library, history, export styles, goals and plain Markdown files** are Kuraa's design already, and
  outside this record.

## What is decided

### 1. Faces: IBM Plex, bundled

First built with Iosevka (below); then, the owner, having written in it: *"I don't think I like that font. What about
the IBM Plex family?"*, and asked which: **Plex Mono the default, Iosevka's faces replaced.** Plex is what iA's font
README suggests to other editors, and iA Writer's Duo, the owner's first choice, is made from Plex Mono.

- **IBM Plex Mono is a document's default face**, and its code's: a writing app's typewriter, as iA Writer's. The
  same on every platform, where the stack it replaced (`'Iowan Old Style', 'Palatino Linotype', Georgia`) was Iowan
  on Apple's and something else elsewhere.
- **A short list, beside it**, one superfamily and one licence:
  - **IBM Plex Serif**, for those who write in a serif;
  - **IBM Plex Sans**, for those who write in a sans;
  - **the system's serif**, the old stack, for those who want the page as it was.

  Chosen in Settings › You as **Document font**, whose first value is *As the theme has it*, each shown in itself.
  Kept in this browser, as a theme is. A person's choice wins over their theme's `serif`, except while a theme is
  being edited, which shows its own; a document's code stays in the theme's `mono`. A theme still names any font, as
  0212 has it, the bundled ones among them. A choice of an Iosevka face kept from before is no longer one, and the
  theme's is shown. (A short list at first; then the owner asked for more, below.)
- **Four styles of each**: regular, italic, bold, bold italic; all true italics.
- **IBM's own files, unchanged.** Plex's licence, the SIL Open Font License 1.1, reserves the name "Plex": a version
  changed (cut down, say) could not be called Plex. So nothing is cut here: IBM publishes each style in parts by
  writing system (Latin1, Latin2, Latin3, Greek, Cyrillic, Pi: punctuation, arrows, fractions, box drawing), as WOFF2
  with `unicode-range` rules, and Kuraa uses those parts as they are. A browser fetches only the parts the text uses:
  a Latin document loads about 20 KB a style. Plex Mono has no Greek part.
- **Their features**: old-style and lining figures, each one width either way (600 units: tables line up without
  `tnum`), fractions, super- and subscripts, the slashed zero. No `calt`: letters stay as typed. Plex Serif's and
  Sans's `liga` (fi, fl) is off while writing, as 0080 has it.
- **Fetched by a script, kept in the repository**: `scripts/fonts.mjs` fetches IBM's packages from npm
  (`@ibm/plex-mono` 2.5.0, `@ibm/plex-serif` and `@ibm/plex-sans` 2.0.0), each checked against its checksum, copies
  the four styles' parts and the licence (checked too) into `packages/client/src/fonts/`, and writes `faces.css`
  from IBM's own rules; committed there, so a build needs no network. A new release of Plex is new values in the
  script, a run of it, and a commit.
- **Under names of Kuraa's own**, `Kuraa Face …` (`Kuraa Face Plex Mono`…), and without IBM's `local()` sources,
  so a Plex installed on the computer, perhaps another version, is never mixed with ours. A theme may name them
  (`BUNDLED_FONTS`), though no other font beginning "Kuraa". `Face` keeps them apart from the fonts a theme brings,
  which 0212 loads as `Kuraa <family>`: a theme that brings its own Literata is loaded as `Kuraa Literata`, as before,
  never as Kuraa's; only a family named `Face Literata` is refused. (First `Kuraa Mono`, `Kuraa Serif` and `Kuraa
  Sans`, which would have refused a theme's font called Mono, Serif or Sans; renamed with step 8, before a merge.)
- **Credited** in Settings › Acknowledgments (0267), with its licence; the OFL's text shipped beside the files.
- **Scripts the faces lack** (Hebrew, Arabic, the Indic scripts, CJK) **fall back to the system's fonts**, by the
  stack after each face: every script written, the best face where there is one. IBM's Plex Sans Arabic, Hebrew,
  Devanagari, Thai and its CJK families would cover them in Plex's own hand: a later step, if wanted.

**More faces (step 8)**, for writing and for reading, each known for its clarity, all under the SIL Open Font
License 1.1. The owner was offered eight and took all eight:

| Kind | Face | Why it | From |
|---|---|---|---|
| For writing, monospaced | IBM Plex Mono | the default (above) | IBM's parts |
| | Atkinson Hyperlegible Mono | the Braille Institute's, each letter made hard to take for another (l, 1, I; 0, O) | Fontsource's parts |
| | Courier Prime | Courier redrawn with care for screenplays and manuscripts: the typewriter, properly made | Fontsource's parts |
| For reading, serif | IBM Plex Serif | Plex's | IBM's parts |
| | Literata | TypeTogether's for Google Play Books, made for long reading on screens; optical sizes | Fontsource's, variable |
| | Source Serif 4 | Adobe's text face; optical sizes, so small and large text are each drawn for their size | Adobe's own, variable |
| | Charis SIL | SIL's, after Bitstream Charter, known for its clarity at screen resolutions; wide Latin and Cyrillic | Fontsource's parts |
| | Newsreader | Production Type's, for reading on screens; optical sizes | Fontsource's, variable |
| | the system's serif | the page as it was | the computer's |
| For reading, sans serif | IBM Plex Sans | Plex's | IBM's parts |
| | Atkinson Hyperlegible Next | the Braille Institute's legible sans, for low vision | Fontsource's parts |
| | Inter | Rasmus Andersson's, the most widely used interface sans, very clear on screens; optical sizes | Fontsource's, variable |

- **Where each comes from, by its licence**: a face whose licence reserves its name may not be changed and keep it,
  so it is taken as its makers made it: Plex from IBM's packages, Source Serif from Adobe's (`source-serif` on npm,
  its licence reserving "Source"), its two variable files, every weight and optical size. The others reserve none,
  and come from Fontsource (`@fontsource/…`, `@fontsource-variable/…`), which packages what Google Fonts serves: each
  in parts by writing system (Latin, Latin Extended, Cyrillic, Greek, Vietnamese, as the face has them) with
  `unicode-range` rules; four styles each, or variable with every weight and optical size where the face has them
  (Literata, Newsreader, Inter), so a heading is drawn in its display cut. `scripts/fonts.mjs` takes all three kinds,
  each package checked against its checksum, and refuses one from Fontsource whose licence reserves a name.
- **Some 4.5 MB in the app**, of which a browser fetches only the parts of the face shown whose letters the page
  has: a Latin document in Literata, two files.
- **Chosen in Settings › You › Document font**, grouped: for writing, then for reading, serif and sans serif, each
  shown in itself. **And in the theme editor**: beside each font a list of Kuraa's, which puts the face's list in the
  field (after the fonts the theme brings for it, which stay first) and shows the page in it at once: any face for a
  document's text, the monospaced for its code, the sans serifs for the app's own words. A list typed by hand is
  still a list: the field is the theme's, the list only fills it.
- **Credited** in Settings › Acknowledgments, each face and Fontsource; each licence beside the files
  (`LICENSE-<face>.txt`).
- **The column holds** about 64 characters in each (section 2's test runs through all twelve), as the measure takes
  each face's own width.

**Fonts of one's own** were already a theme's (0212, step 3): WOFF2 files added in the theme editor, kept in the
browser, saved with the theme as a .zip. Two more:

- **TrueType and OpenType too (theme 1.6)**: a theme's `fontFiles` may be `.ttf` or `.otf`, loaded as they are,
  as a browser loads them, checked by their bytes (`fontFormat`: `wOF2`; `00 01 00 00` or `true`; `OTTO`), not their
  names, as an `.otf` may hold TrueType outlines; a collection (`.ttc`) is refused, one font at a time. Not made into
  WOFF2 as they are added: Google's encoder runs as WebAssembly, which the page's content security policy does not
  allow (`script-src 'self'`; PDF.js is run without it too), and a font loads as well from its own format. The same
  limits (2 MB a file), which a TTF reaches sooner. A host reads and serves them as it does WOFF2 (`font/ttf`,
  `font/otf`). Contract 1.6: an older Kuraa refuses a theme that brings one.
- **Your fonts, as a document's font**: Settings › You › Document font lists, under *Your fonts, from your themes*,
  each family one's own themes bring, once (from the first theme that brings it), with the theme it is from; chosen,
  its files are loaded from this browser whatever theme is shown, and the list loads them while it is open, so each
  is shown in itself. Its fallback is the system's serif, or monospace where its theme names it for code alone. Its
  theme removed, the font is no longer offered and the theme's is shown. A host's themes' fonts are not listed: they
  are the theme's, chosen with it.

**A title font**: a document's title and its headings (`h1` to `h6`) in a font of their own, the text's where none
is named. A theme's `fonts.title` (theme 1.6; the page's own `--title: var(--serif)`, which follows the text
whatever it is, a theme's or a person's; a theme may not write the `var()` itself); in the theme editor beside the
others (*Its title and headings*, first *As a document's text*), any of Kuraa's faces or one it brings; and in
Settings › You as **Title font**, the same list as Document font, over the theme's. Section 2's *headings in the
text's face* stands as the default.

**First built with Iosevka**, the owner's choice once iA's request was known (*"Go with Iosevka Etoile"*): Etoile, a
quasi-proportional slab, the default; Aile and Iosevka beside it; cut from its release with fontTools into parts by
script, its alternates and `calt` left out (Iosevka's licence reserves no name). Replaced by Plex before it was
merged; what the steps after built on it (the measure, the figures, the hanging) holds for any face.

### 2. The column, sizes and headings

- **A measure in characters**: the column holds about 64 characters of the face it is drawn in, centred, its
  margins growing with the pane; not 46 rem, which held some 88 characters of Iowan at 17 px.
- **Characters as the face has them, measured.** CSS's `ch`, the width of a "0", misjudges a line in most faces: 64ch
  holds some 72 characters of Iosevka Etoile (its "0" 0.600 em, its letters 0.534 em on average) and 90 of Georgia;
  only a monospaced face's "0" is its average, as Plex Mono's is (every letter 0.6 em). So the page measures the face it shows
  (`docMeasure.ts`): a paragraph of ordinary English prose drawn on one unseen line in the document's face at its
  size, its average letter as a share of the text's size, set as `--doc-char`; again whenever that line's width
  changes (the theme or the person's font, the text's size, a font loaded). At its size, not at one of its own: a face
  with optical sizes (step 8) draws small text wider than large, and measured at 100 px on a canvas, as first built,
  Source Serif set 52 characters to a line at 13 px. `--doc-column` is the measure times that times the text's size, and the editor's column (content,
  its padding outside it) and One Text's follow it. Until the first measure, Plex Mono's share. Any font a theme names is
  measured the same way.
- **`doc-measure`, theme 1.4**: a theme gives the column in characters (50 to 80, Kuraa's 64), and a theme editor
  offers it as *Line length*. 1.1's `doc-width` in rem is no longer offered or Kuraa's own, but a theme that gives it
  still has its text that wide (`LEGACY_SIZES`).
- **The text's size follows the reader's**: a theme's `doc-text` stays a number of px, now as so many px at the
  browser's own text size (`calc(17rem / 16)`), so a larger default text in the browser, or a webview's text zoom,
  makes a document's text larger too. iOS's Dynamic Type, which a webview gives only through its own fonts, waits for
  the phone app's steps (0221).
- **A size by kind of device** (`--doc-scale`), as a tablet is held further than a phone and a large screen sits
  across a desk: 1 on a phone and a laptop; 1.06 on a tablet (a coarse pointer, 700 px or wider); 1.1 in a window
  1,800 px or wider with a fine pointer. A first judgement from what CSS can tell, to be tried by eye.
- **Headings in the face of the text**, bold, a few modest steps above it (1.5, 1.3 and 1.12 times the text, a
  fourth level its size; the title 1.75), each scaled as before by a theme's `doc-headings`; set apart more by weight
  and space than by size. The interface's sans is no longer a document's.
- **A space where a line breaks hangs at its end** (`white-space: pre-wrap` on a document's text), as set text has
  it. ProseMirror's own `break-spaces` carried it to the next line's start wherever a line filled the column exactly,
  which a monospaced face does often: Plex Mono showed lines beginning with a space. The column test fails on one.
  The spaces just before the cursor are drawn as ProseMirror's, so one typed at a full line's end is seen
  ([0652](0652-a-space-typed-at-a-lines-end-is-seen.md)).
- **Ink and paper softened**: the ink was already (`#1d1c1a` on light, `#e8e6e1` on dark), the dark paper too; the
  light paper, the page under a document, pure white until now, is `#fefdfa`. The contrast check (0212) passes, light
  and dark.

### 3. A document's language

- **The document's language, on the editor as `lang`**: its header's `lang` where it declares one (made canonical
  by `Intl`: `en-gb` is `en-GB`); else the language its words are in, told by franc as search tells it (0154), from
  the text after its header, when it opens and two seconds after its words change; else unknown, `lang=""`, so
  nothing is hyphenated by the rules of the app's own language, which the page's `lang` is (0269). A tag franc gives
  in three letters is made BCP 47's (`deu` is `de`, `cmn` is `zh`). The client has franc of its own, loaded only when a
  document declares no language. A past version and a note edited in place (0177) are told theirs once, as they open.
- **What the engine does with it**: hyphenation (`hyphens: auto`, a word broken only with six letters or more, three
  each side, never in headings or code); spell checking in it, where the engine's checker takes a page's language
  (the desktop app's own checker tells a word's language itself); Japanese broken between phrases
  (`word-break: auto-phrase`); and, in step 4, its quotation marks.
- **Its direction**: the editor's `dir`, right to left for a language written so (Arabic, Hebrew, Persian, Urdu and
  the like, by `Intl.Locale`'s text info where the engine has it, else a list), `auto` where the language is unknown.
  Each paragraph, heading, list item, term and table cell is `dir="auto"`, and the title too, so a paragraph in Hebrew
  runs right to left beside one in English, either way round; code blocks are `ltr`, as code is.
- **Lines evened** (*withdrawn by [0420](0420-lines-broken-simply.md): words moved back up while one typed; lines are
  broken one at a time*): `text-wrap: pretty` for paragraphs and list items, `balance` for headings; and a space's width
  between Chinese or Japanese and Latin letters or digits (`text-autospace`), drawn, not typed. Each where the
  engine has it, the text as before where it has not.

### 4. Smart punctuation, as typed

- **Typed, then stored as typed**: “curly” quotes by the document's language („…“, « … », 「…」), apostrophes, en
  and em dashes, the ellipsis, written into the file as those characters (the owner's answer 3). The Source view
  shows them as they are. Undo just after one gives back what was typed.
- **A person's setting, on by default**, in Settings › You.

As built (`packages/client/src/smartPunctuation.ts`, in the document editor and the text editor of 0177, after the
format's own typing rules):

- **Quotation marks by language**, the language step 3 gives the editor: Unicode CLDR's marks (its `delimiters`), a
  region's where it differs (`de-CH` and `fr-CH` « », `pt-PT` « », `zh-TW` and `zh-Hant` 「」), Arabic and Persian
  « » as they are written rather than CLDR's ” “; English's where the language is unknown. French sets a narrow
  no-break space inside its guillemets. A mark opens at a paragraph's start and after a space, a bracket, a dash or
  an opening mark, and closes after anything else; after Chinese, Japanese or Korean, which set no space before a
  quotation, it opens unless one is open. A single mark after a letter is an apostrophe (’), unless it closes an
  inner quotation the language closes with another mark (German's ‚…‘).
- **Dashes and the ellipsis**: `--` an en dash, a third hyphen an em dash, `...` an ellipsis. Never where a
  paragraph starts, where `---` is Markdown's line across the page, nor after `|`, `:` or `+` (a table's rule).
- **Never in code** (a code block, inline code), **nor in Markdown still being typed** in the text before it is made
  what it is: inline code or math not yet closed, an attribute (`{width="50%"}`), a tag, a link's address, a web
  address. A price (`$5`) is not math.
- **Undo (or Backspace) straight after one** gives back what was typed, through ProseMirror's undoing of a typing
  rule; any other Undo is the editor's as before.
- **Kept in this browser** (`kuraa:smart-punctuation`), as the document's font is; each editor asks at each
  character typed, so turning it off applies at once.

Pandoc's `smart` extension reads the straight forms typed with this off (`--`, `"…"`) as the same characters, so a
document's PDF or web page shows them alike either way; the file holds what was typed.

### 5. Fine detail

- **Hanging punctuation** (`hanging-punctuation`), where the engine has it: WebKit, which is the desktop app on macOS;
  elsewhere the text as it is.
- **Old-style figures** in running text (`onum`), lining in headings and tables. Plex's digits are one width
  already, so tables line up without `tnum`.
- **No small caps**: Plex has none, and none are faked.
- **Ligatures and contextual alternates stay off while writing** (0080). The cursor is drawn wrongly inside them.

As built (`style.css`, the `.prose` rules after a document's language):

- **Figures**: `oldstyle-nums` on the document's text; `lining-nums` in headings (the title too), code and tables,
  tables also `tabular-nums`. Plex Mono, Serif and Sans have `onum` and `lnum` (as Iosevka's cut faces did), and each
  of their figures, lining or old-style, is 600 units wide, so their columns line up either way; the system's serif's
  may not, hence `tabular-nums`. A face without old-style figures shows its own.
- **Hanging punctuation**: `hanging-punctuation: first allow-end last` on the text: an opening quote or bracket
  before a paragraph's first line, a closing one after its last, a stop or comma past a line's end. Not in code, nor
  in a table's cells, where it would cross the cell's rule; nor before a heading's first line, where a bracket hung at
  its size read as the heading set too far left (0904), though a stop still hangs at a heading's end. Only WebKit has it; elsewhere the text is as before.
- **Small caps**: `font-synthesis-small-caps: none`. Nothing in a document asks for them now (Pandoc's
  `[…]{.smallcaps}` is a span with a class); a theme's style that did would get none faked.
- **Contextual alternates** are cut out of Kuraa's faces (step 1), not turned off by CSS: the system's fonts for
  Arabic or Indic scripts may need theirs to join letters rightly. Ligatures stay off as 0080 has them.

`typography.spec.ts` checks the figures each element is set with, and that an opening quote hangs before the column's
edge where the engine has hanging punctuation and sits at it where it has not.

### 6. Markup, shown when wanted

- **The Source view**: Markdown's syntax dimmed, never hidden or uneditable; `#` and list markers hung in the left
  margin, so the text's edge stays straight; the face and column of the rich view.
As built (`packages/client/src/sourceMarkup.ts`, the Source view's CodeMirror):

- **The face, size, spacing and column of the rich view**: the document's face at `--doc-size` and `--doc-leading`,
  the text `--doc-column` wide and centred, its line numbers at the pane's edge in the interface's face, small and
  muted. Code (inline and fenced) in the code face. Old-style figures as in the rich view, lining in headings.
- **The header read as YAML** (`yamlFrontmatter`), not as Markdown, which took its closing `---` for a heading's
  underline and showed the line above it as a heading.
- **Markdown's own characters dimmed** (`#`, `*`, `` ` ``, brackets, `>`, list markers, a code block's language, a
  link's label, a rule) and a link's address: the muted colour, never hidden, every one editable as text.
- **Line markers hung**: a heading's `#`s, a list's `-` or `1.`, a quotation's `>`, each with its space, when it begins
  its line: taken out of the line where it would have begun (`position: absolute`) and moved left by its own width,
  so its text starts at the column's edge. The cursor passes through them as through any text, and one that no
  longer begins a line (typed before) is no longer hung.
- **Each line's direction its own** (`perLineTextDirection`), and the document's language on the editor, for spell
  checking.

- **The rich view, an option to show its marks** (the owner's answer 2): emphasis, links and headings with their
  Markdown around them, dimmed and editable, while the text stays laid out as text. Its design is its own step, as
  it is the largest of these.

As built: a theme's choice, drawn by the page's CSS, as the owner asked, not a mode of the editor.

- **Theme 1.5's `marks`**: `"shown"` or `"hidden"` (the default). A theme still gives values only; `theme.ts` puts
  `data-doc-marks="shown"` on the page's root while the theme chosen, or the one being edited, says so, and the
  theme editor has it as a box, *Show Markdown's marks*. A host that knows theme 1.4 refuses a 1.5 theme, as ever.
- **Drawn, not typed**: `style.css` draws each mark as the content of a `::before` and `::after` around the element
  it makes: `**` around bold, `*` around italic, `` ` `` around inline code, `~~`, `~` and `^` around struck,
  subscript and superscript text, `[` and `](address)` around a link (its `href`, so the address is the one in the
  file), `<` and `>` around a bare address (the link's `data-auto`, now in its DOM). Muted, in the text's weight and
  slant, never selected, copied or typed into, nor read by a screen reader where the engine takes alt text (`/ ''`): ProseMirror's
  document and the file are what they were, and formatting changes as ever (⌘B, or the marks typed again). Each
  mark's characters a custom property (`--mark-strong` and the rest), which a style sheet may change.
- **Inline, so a mark never leaves its word**: a box of its own (`inline-block`) kept a link's underline and a struck
  text's line off its marks, but let a line break before `]` or a closing `~~`. So a struck text's marks are struck
  with it, and a link is not underlined while its brackets show it. A link's address breaks anywhere where it would
  not fit.
- **Line markers hung**, as in the Source view: a heading's `#`s and a quotation's `>` in the margin (its rule given
  up while they show it), a bullet list's items marked `-`, a numbered list's numbers muted. Not the document's title,
  which is the header's, nor code blocks, notes, citations, images or tasks, drawn as they are.

### 7. Checks

- **A real document of 2,000 words or more** as a fixture, with headings, lists, links, quotes and code.
- **A test that the column holds 60 to 70 characters** at the smallest and largest text sizes, in each face.
- **A page in the development build** (`/faces.html` under `pnpm dev`, not built into the app) showing every face in
  every style with text from each of its parts, and which files loaded, so a missing file shows at once. A test asks
  the built app for each face in each style, and one keeps the folder whole: every file a rule names there, a WOFF2,
  none left over.
- **WebKit for questions of layout** (the desktop app on macOS).

## Steps, one merge each

1. **Faces**: the script, IBM's files with their licence, Plex Mono the default, Document font in Settings › You,
   Acknowledgments, the page of faces.
2. **The column, sizes and headings** (theme 1.4's `doc-measure`).
3. **A document's language**: `lang`, `dir`, hyphenation, wrapping.
4. **Smart punctuation.**
5. **Fine detail.**
6. **The Source view's markup.**
7. **The rich view's marks, shown**, designed first.
8. **More faces**, for writing and reading, in Settings › You and the theme editor; fonts of one's own (TTF and OTF,
   Your fonts); a title font.

The long document came with step 2 (`tests/e2e/fixtures/long-document.md`: decisions 0269 and 0254 as written, some
7,400 words with their lists, links and code, each paragraph one line in its file as a writer types it, where the
records are wrapped by hand and Kuraa keeps a file's line breaks). It is used by every step after.

`typography.spec.ts` opens it, checks its headings are in the text's face, and counts the characters on each line of
its paragraphs, in each of the four faces at a theme's smallest and largest text (13 and 28 px): its fuller lines (the
90th percentile) hold 58 to 70, none over 75 (the brief's upper bound). The measure is what a full line could hold:
set lines hold a few fewer, as a line breaks where the next word would not fit. A fully proportional face fits more
of a text's narrow letters than the prose it was measured on: the system's serif sets 69 on its fuller lines and 73
on its fullest at 13 px, where the quasi-proportional faces stay nearer 64.

## Not decided here

A PDF's or a Word file's faces. Exports keep their own styles (Typst's fonts, 0113), and whether Plex becomes one
of them is a question of export styles, not of the editor. *Done in [0471](0471-export-styles.md).*
