---
status: done
area: interface
---
# 0212 · Theming: themes made in the app, and more of the page themed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0405](0405-a-theme-saved-as-it-changes.md), [0555](0555-the-theme-editor-in-three-sections.md), [0556](0556-a-font-chosen-for-nothing-kept.md), [0566](0566-a-theme-based-on-another.md) and [1008](1008-the-main-panels-drawn-by-the-core.md).
<!-- /made -->

**Status: built (steps 1 to 4).** A person changes how Kuraa looks without writing a file by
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

**The contract: a part of the theme chooser** (`ClientFeature.themeEditor`, feature contract 2.7): a
label and a `mount(element, ctx)`, given a context of its own (`ThemeEditorContext`), not a
workspace's. The core keeps the themes; the component only edits one:

| `ThemeEditorContext` | |
| --- | --- |
| `start` | the theme to start from (a copy of one, or nothing for a new one); if it is one of yours, its id; `fonts()`, the bytes of the fonts it brings (step 3) |
| `preview(theme, scheme, fonts)` | the page shown in a theme, in a scheme, with the fonts given, while editing; null shows the chosen one again |
| `save(theme, fonts)` | kept as one of yours with its fonts, checked again by the core (replacing the one edited, if it was yours), and chosen; a promise, as fonts are kept apart |
| `done()` | the editor closed, the page back in the theme chosen |

**What it edits**: the theme's name and description; each colour, light and dark, grouped as people
think of them (the page, text, the accent, warnings, code and its syntax), each with a colour picker,
its value written out, and a way back to Kuraa's own; the three fonts by name, each shown in itself. A
scheme left as Kuraa's is not written into the theme, so a theme made for light alone stays one.
(Since [0555](0555-the-theme-editor-in-three-sections.md) in three sections under the name: fonts, then sizes and
spacing, then colours.)

**Shown as it is made.** The page is drawn in the theme while it is edited, in the scheme being
edited (Light or Dark, whatever the system is in), and back in the chosen theme when the editor is
left. The legibility check is shown as a list, each pair with its contrast; one that fails is named
in the warning colour, and the theme cannot be kept until it passes, saying which pair to change.
(Since [0405](0405-a-theme-saved-as-it-changes.md) it is kept as it changes, with Undo, Redo and Revert in
the editor, not by a Save: left however it is left, the changes are kept.)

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

*Since [0196](0196-components-from-elsewhere.md), step 13:* the hold is lifted (the owner: *"Do the sweep now"*):
the interface's text, corners and inner spacing are written from the page's scale, and a theme 1.3 sets them by
factors (`ui-text`, `radius`, `density`), with a document's headings (`doc-headings`).

### 3. Fonts a theme brings

A theme 1.2 may name **font files** for its fonts: `"fontFiles": [{ "family": "Literata", "file":
"fonts/Literata.woff2", "weight": "400", "style": "normal" }]`.

- **For a document's text and its code alone.** A font draws any letter as any shape, so a font a
  theme brings could make the app's own words say something else: a warning drawn blank, *Delete*
  drawn as *Cancel*. The legibility check cannot see that. So a font file serves only the fonts a
  document is drawn in (`serif`, `mono`), which must name its family; the app's own font (`font`), in
  which its words, buttons and warnings are drawn, stays fonts by name, and may not name one a theme
  brings. A theme with fonts stays safe to add, as 0196 has every theme: the most it can do is draw
  the person's own document in a font they chose.
- **Under a name of the app's own.** Each is loaded as `Kuraa <family>`, and a document's fonts are
  rewritten to name it so; no theme may name a font beginning `Kuraa` itself. So no other list of
  fonts reaches a file a theme brings, whatever it is called.
- **WOFF2, checked**: its signature, at most 2 MB each, 8 MB together, 12 files; a file beside the
  theme (`fonts/…`, nothing above it). Checked by the host for a package's, by the page for a
  person's, and again by the page as it loads any.
- **From a host's package**: the files beside its `theme.json`, read and checked as the host starts
  (one that fails stops it, saying why, as any component does), served by their place in the list
  (`GET /api/themes/<id>/fonts/<n>`); `/api/themes` lists the themes without them.
- **A person's own**: added from a .zip (`theme.json` at its top or in one folder, the fonts beside
  it), or in the theme editor. Kept in this browser (IndexedDB, by the name `browserStorage()` gives
  the person, so forgotten as they sign out; on a shared computer not kept at all), forgotten with
  the theme. A theme's JSON alone that names fonts is refused, saying to add it as a .zip.
- **Loaded from their bytes** (`new FontFace(name, bytes)`), not from an address, so the page's
  `font-src` stays as it is and nothing is fetched from elsewhere. Until one has loaded, the next in
  its list is drawn.
- **In the editor**: **Add a font file…** beside a document's text and its code; its family, weight
  and style read from its name (`Literata-SemiBoldItalic.woff2`), put first in that list; each listed
  with a way to remove it. **Save as file…** writes a .zip where the theme brings fonts. A theme
  copied from a host's brings the host's fonts with it.

### 4. Styles: CSS of one's own, full access

A **style** is a component whose manifest names a `style` (a CSS file). It is full access, as code is
(0091, 0196): only the host's owner adds one (`--component`, or the desktop app's Components folder),
and Settings › Host says plainly what that means: a style can change anything on the page, hide the
app's warnings and send what is shown elsewhere. It is not offered for a person to add for
themselves (the owner: *"host-level css"*): shown only to them, a stylesheet of their own would risk
only what they can see, but "paste this into your settings" is how such things are abused.

- **The manifest**: `"style": "./style.css"`, with a `"label"` (its name for people, else its package's name, as 0196 §7 has it) and
  the package's `description`; the `style` contract (1.0) is the page's tokens. UTF-8 text, at most
  512 KB, read as the host starts; a style that cannot be read stops it, saying why, as any component
  does. Not otherwise checked: nothing in CSS can be made safe, which is why it is the owner's alone.
- **Each person chooses** to show a host's style, in Settings › You under the theme (None unless
  chosen): a style the owner added does not change everyone's page unasked. Chosen, it is said
  beside it, in the warning colour, that it can change anything on the page.
- **Said plainly in Settings › Host**, to the owner and to everyone else, under **Styles**: what each
  can do, and that none is shown unless chosen.
- **Drawn after the page's own stylesheet**, as a `<style>` of its own (the page's `style-src`
  allows that; a host elsewhere is not `'self'`, so a `<link>` would not load), so it may use and set
  the tokens (`var(--accent)`). A theme's values, set on the page itself, still win over a style's.
- **Kept in this browser** with its CSS as it was, so the page opens in it at once; brought up to
  date once the host has said what it offers, and let go where it no longer does.
- **What a style may rely on**: the tokens alone are a contract. The page's class names are not, and
  a style that uses them may break with any release; Settings says so beside it.

## Steps

1. **The theme editor** (built, below).
2. **Sizes**: a document's, as tokens; theme 1.1; the editor edits them (built, below).
3. **Font files**: theme 1.2; the host serves a package's; a person's own from a .zip or the editor
   (built; what is decided above says how).
4. **Styles**: the `style` kind in the manifest; Settings › Host and You; the full-access warning
   (built; what is decided above says how).

Each of 2 to 4 adds to a contract with a new minor (theme 1.1, 1.2; style 1.0), so a component written
for one is refused by a Kuraa from before it, saying it needs a newer one.

## Built

**Step 1: the theme editor** (`@kuraa/theme-editor`; the feature contract 2.7's `themeEditor`; the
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
