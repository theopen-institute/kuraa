---
status: done
area: interface
---
# 0407 · Fonts added several at once, from folders, as they say they are

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0556](0556-a-font-chosen-for-nothing-kept.md).
<!-- /made -->

> Adds to [0212](0212-theming.md) step 3 (fonts a theme brings) and [0274](0274-typography-for-writing.md)
> step 8 (fonts of one's own, TTF and OTF); moves 0297's dropped-folder walk into the feature kit.

**Status: built.** The owner: *"For the Add a font button in themes, is it possible to make it accept multiple files
and even folders? … build it with drag and drop too"*, and then, shown the editor with eight files of one font: *"Font
display is crowded and confusing."*

## What changed

**Fonts are added from files, a folder, or dropped**, in one place under the fonts, *Fonts it brings*, not beside each
of a document's fonts: *Add fonts…* (several files at once, as the picker always allowed), *Add a folder…* (where the
device chooses folders, `pick.folderFiles`: computers, not an iPhone), or files and folders dropped there. Of what is
given, only `.woff2`, `.ttf` and `.otf` files are looked at; the rest (a licence, a read-me) left out, unsaid, unless
there is no font at all among them.

**A font is read for what it says of itself**, not guessed from its file's name: its family (its typographic family,
name 16, else its family, name 1, with a weight its maker put at its end taken off), its weight (OS/2's class, or a
variable font's weight axis as a range), whether it is italic, monospaced, and its characters. Fonts named as a font
service names its pieces (Fontsource's `ia-writer-mono-latin-400-italic.woff2`) were all "ia · 400" before. Read by
fontkit (pdf-lib's, the version the reMarkable component has), WOFF2 too (its Brotli in JavaScript, as the page's CSP
allows no WebAssembly), loaded only when fonts are added: about 700 KB, not in the editor's own bundle. Where it cannot
read one, the name is read as before.

**A variable font's static weights are left out**: in a folder with variable fonts, a font in a `static` folder (Google
Fonts' downloads: each weight again, by optical size too, more files than a theme brings), and anywhere a static font
of a family and style a variable font chosen with it has. Said once, with how many.

**A font in several formats is taken once** (added after the owner's trial, whose Fontsource folders hold each face as
`.woff2`, `.woff` and `.ttf` side by side: twice the files, past a theme's twelve): files of one name in one folder,
or picked on their own, differing only in their extension, are one font; its WOFF2 is taken, else its OpenType, else
its TrueType, and the rest left out, said once.

**A face in pieces is drawn whole**: files of one family, weight and style (a font split by script) each say the
characters they have, as a font file's `unicodeRange` (theme contract 1.7), loaded so (`FontFace`'s `unicodeRange`).
Before, only one of them was drawn, the others' characters falling to the next font in the list. Said only where it is
needed (where two files share a face), up to 200 ranges, so a theme's file stays readable.

**What it brings is shown by family**, each once, with its styles as people name them (*Regular, Italic, Bold*; a
variable font's *100–900*), how many files where more than one per style, and one *Remove* for the family, which takes
its files and its name from every list. A family new to the theme is chosen at once: for code if it is monospaced, else
for a document's text, first in its list (what it began with kept after it), and said so; a second new family for the
same in one go is left to be chosen. A family in no list is marked *not chosen above*, as the theme check refuses it.

**The lists of fonts are written only when wanted.** Each of the theme's fonts is chosen from one menu: the families it
brings (for a document's fonts), Kuraa's own faces, or *Another, by name…*, which shows the list to write, as it is
shown wherever the list is none of these. The list is no longer always under each menu. The app's own words, given
no font by the theme, are *The system's* there (Kuraa's own, none of its faces), not *Another*.

**What was refused is said once per reason**, naming the files (the first three, and how many more), not only the
last one.

## The feature kit

The file list's walk of dropped folders (`dropped.ts`, 0297) is the kit's now, `droppedItems` and `droppedFiles` in
`@kuraa/feature-kit/client` (feature contract 4.16), for any component that takes files from the computer; the file
list and the theme editor use it.
