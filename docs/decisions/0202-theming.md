# 0202 · Theming: themes made in the app, and more of the page themed

**Status: going ahead; steps 1 and 2 built.** A person changes how Kuraa looks without writing a file by
hand. [0196](0196-components-from-elsewhere.md) (step 4) made a theme data: checked values for the
page's 26 colours, light and dark, and its 3 fonts by name, added by a host's owner as a package or
by a person from a JSON file. This record goes on from there in four steps:

1. **A theme editor**, a component of its own (`@kuraa/theme-editor`, on by default): a theme made or
   changed in Settings › You, the page shown in it as it is made, legibility checked as it goes, kept
   as one of yours and saved as a file to give to others.
2. **More of the page a theme sets**: a document's text size, line spacing and width, as checked
   numbers.
3. **Fonts a theme brings** as files, rather than only fonts the computer has.
4. **Styles**: CSS of one's own, a kind of component with full access, added by a host's owner alone.

The owner: *"Begin work on a theming component that will allow users to customize the visuals of
kuraa"*; asked which of these, all four; asked whether the editor is a component of its own or the
core's, a component of its own. Then, on the two questions left open: *"Move ahead, with host-level
css and wait on spacing settings"*.

## What is decided

### What stays as 0196 has it

- **A theme is data**, checked by `themeProblem` wherever it comes from, before it is shown or kept:
  nothing in it runs, fetches or points anywhere, and it is legible (text and muted text 4.5:1 on what
  they sit on, warnings 4.5:1, the accent 3:1, as 0044 has the app's own). Steps 2 and 3 add to what
  a theme may say, each addition checked the same way; the theme contract's minor goes up with each
  (`theme` 1.1, 1.2), a theme written for a newer minor refused by an older core.
- **A theme is yours**: chosen in Settings › You, kept in this browser (0173), never in a workspace.
  When You is kept in step across a person's hosts ([0201](0201-settings-the-hosts-the-workspaces-and-yours.md),
  step 3), their own themes and their choice go with it.
- **Arbitrary CSS is not a theme.** A stylesheet can send a document's text out (selectors and
  `url()`, as the page loads images from any address) and hide or disguise the app's warnings, so
  0196 put it in the full-access tier. Step 4 keeps it there.

### 1. The theme editor, a component of its own

**Why a component.** It is a part of the app nobody needs to write, so it is one a person may hide,
and it is the first component whose part is in You alone: what it does changes nothing anyone else
sees. Being one tests that a component can have such a part.

**Its place: Settings › You › Theme**, under the theme chooser, as **New theme…** and, for the theme
chosen, **Edit…** (one of yours) or **Edit a copy…** (Kuraa's own or a host's, which are not yours to
change). The editor then takes the theme's place in Settings, under a way back (**‹ You**), as You's
subpanels do.

**Shown where the host has it and you have not hidden it, with a workspace open or none.** A feature
is on where the host has it, the workspace has it on, and you have not hidden it (0082). A
workspace's choice means nothing for a part of You, so it is not asked: the editor's part of Settings
is offered wherever its client half is loaded and the person has not hidden it in Components (its row
there, while a workspace is open; 0201's step 1b, when built, lists it under You alone).

**The contract: a part of the theme chooser** (`ClientFeature.themeEditor`, feature contract 2.2): a
label and a `mount(element, ctx)`, given a context of its own (`ThemeEditorContext`), not a
workspace's. The core keeps the themes; the component only edits one:

| `ThemeEditorContext` | |
| --- | --- |
| `start` | the theme to start from (a copy of one, or nothing for a new one) and, if it is one of yours, its id |
| `preview(theme, scheme)` | the page shown in a theme, in a scheme, while editing; null shows the chosen one again |
| `save(theme)` | kept as one of yours, checked again by the core (replacing the one edited, if it was yours), and chosen |
| `done()` | the editor closed, the page back in the theme chosen |

**What it edits**: the theme's name and description; each colour, light and dark, grouped as people
think of them (the page, text, the accent, warnings, code and its syntax), each with a colour picker,
its value written out, and a way back to Kuraa's own; the three fonts by name, each shown in itself. A
scheme left as Kuraa's is not written into the theme, so a theme made for light alone stays one.

**Shown as it is made.** The page is drawn in the theme while it is edited, in the scheme being
edited (Light or Dark, whatever the system is in), and back in the chosen theme when the editor is
left. The legibility check is shown as a list, each pair with its contrast; one that fails is named
in the warning colour, and the theme cannot be kept until it passes, saying which pair to change.

**Given to others as a file**: **Save as file…** writes the theme's JSON, what Settings › You's
**Add from file…** takes, and what a host's owner puts in a package's `theme` (0196).

### 2. A document's text: its size, line spacing and width

A theme 1.1 may give **sizes**, each a number between bounds the page can be read in, checked as
colours are, the same in light and dark; the app's own for what it does not give:

| Size | What | The app's | Bounds |
| --- | --- | --- | --- |
| `doc-text` | a document's text, in px | 17 | 13–28 |
| `doc-leading` | a document's line spacing | 1.65 | 1.2–2.2 |
| `doc-width` | a document's text width, in rem | 46 | 30–80 |

The stylesheet's values for these are tokens (`--doc-text`, `--doc-leading`, `--doc-width`), as its
colours are, a test keeping the contract's list the same as the stylesheet's.

**Waiting, with spacing** (the owner: *"wait on spacing settings"*): the interface's text size, the
corners' radius and density. Each is written as a number in its own place, not as a token: the
interface's text sizes in some 300 places across every component (`font-size: 12px` alone 143
times), its corners in some 140. A token for any of them first needs those written from one (in
`rem`, or from a `--radius`), a sweep through every component's styles, so they wait for that sweep
and are themed together then. A person who wants larger text throughout meanwhile has the
platform's zoom (⌘+), which the app follows.

### 3. Fonts a theme brings (designed, not built)

A theme 1.2 may name **font files** for its fonts: `"fontFiles": [{ "family": "Literata", "file":
"fonts/Literata.woff2", "weight": "400", "style": "normal" }]`.

- **From a host's package**: the files beside its `theme.json`, WOFF2 only, each checked to be one
  (its signature) and no larger than 2 MB, 8 MB for a theme. The host serves them.
- **A person's own**: a theme added from a folder or a .zip with its fonts, kept in this browser's
  storage with the theme.
- **Loaded from their bytes** (`new FontFace(family, bytes)`), not from an address, so the page's
  `font-src` stays as it is and nothing is fetched from elsewhere. A family a theme brings is used
  only where its fonts name it.

### 4. Styles: CSS of one's own, full access (designed, not built)

A **style** is a component whose manifest names a `style` (a CSS file). It is full access, as code is
(0091, 0196): only the host's owner adds one (`--component`, or the desktop app's Components folder),
and Settings › Host says plainly what that means: a style can change anything on the page, hide the
app's warnings and send what is shown elsewhere. It is not offered for a person to add for
themselves (the owner: *"host-level css"*): shown only to them, a stylesheet of their own would risk
only what they can see, but "paste this into your settings" is how such things are abused.

- **Each person chooses** to show a host's style, in Settings › You beside the theme (off unless
  chosen): a style the owner added does not change everyone's page unasked.
- **Drawn after the page's own stylesheet and the theme**, so it may use the tokens (`var(--accent)`).
- **What a style may rely on**: the tokens alone are a contract. The page's class names are not, and
  a style that uses them may break with any release; Settings says so beside it.

## Steps

1. **The theme editor** (built, below).
2. **Sizes**: a document's, as tokens; theme 1.1; the editor edits them (built, below).
3. **Font files**: theme 1.2; the host serves a package's; a person's own from a folder or .zip; the
   editor adds them.
4. **Styles**: the `style` kind in the manifest; Settings › Host and You; the full-access warning.

## Built

**Step 1: the theme editor** (`@kuraa/theme-editor`; the feature contract 2.2's `themeEditor`; the
client's `theme.ts` and `ThemeChooser.vue`).

- **Its parts**: `index.ts`, its host half, only so that the host lists it among the components (on by
  default, hidden in Components' You column); `client.ts`, its part of the theme chooser;
  `ThemeEditor.vue`, the editor.
- **The core's part**: `previewTheme` (a theme shown in a scheme, every token set, as nothing else
  must show through) and `saveOwnTheme` (kept, replacing the one edited) in `theme.ts`; `legibility`
  (each pair's contrast, for the editor to show) beside `themeProblem` in the theme contract, which
  now uses it. The chooser lists every loaded component's `themeEditor` but those hidden.
- **Not yet**: a person's theme imported from another app's format; a theme's colours suggested from
  one or two (the accent's soft colour from the accent); the editor's place in Components under You
  alone (0201, step 1b).

**Step 2: a document's sizes** (theme 1.1: `THEME_SIZES`, `DEFAULT_SIZES`, `sizeValue`; the client's
`style.css` and One text's view; the editor's **A document's text**).

- **Checked as colours are**: a number, within its bounds, of a size the page has; anything else
  refused, saying which and why. A package written for theme 1.1 is taken; one for 1.2 is refused by
  this core, needing a newer Kuraa.
- **Where they reach**: every document's text (`.prose`), its column (`.editor-mount`, the margin's
  tags beside it) and One text's folders, which keep its width.
- **In the editor**: a slider for each, its value beside it, and a way back to Kuraa's own; the page
  shown at that size as it is moved.
