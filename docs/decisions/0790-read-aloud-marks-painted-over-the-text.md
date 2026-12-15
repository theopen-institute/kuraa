---
status: done
area: research
changes: [0254]
---
# 0790 · Read aloud's marks painted over the text

**Status: done.**

In the editor, read aloud marked the sentence and the word being said with decorations (0254): the text wrapped in
spans, `.read-aloud-sentence` and `.read-aloud-word`, a new span each time the word moved on. A span splits the text's
runs, and a run is shaped apart from its neighbours: WebKit (the desktop app on macOS, the iPhone's) kerns no pair across
the split, and a ligature or contextual form across it is lost. A word was a fraction of a pixel wider or narrower, and a
line that was nearly full broke elsewhere as the reading moved along it: the paragraph's lines jumped while it was read.

Reading aloud changes nothing of the text's shape: not its size, spacing, shaping or line breaks.

- **The marks are painted over the text**, as CSS highlights (`::highlight(read-aloud-sentence)`,
  `::highlight(read-aloud-word)`): ranges of the page the editor's document is shown in, set again from the marks'
  places after every update of the editor (it may have drawn the text anew), which leave the text, its elements and
  its shaping as they are. The places are the plugin's state, moved with every edit as the decorations were.
- **Only colours.** A highlight takes only colours, so the word's rounded corners go; the span fallback keeps only its
  background too, so nothing of a mark can reach layout.
- **Where a page cannot paint highlights** (an engine without the CSS Custom Highlight API: older WebKitGTK), the marks
  are spans, as before, with the line breaks they may move. Every engine the app ships on paints them.
- A file shown as it is (a PDF, a book, an Office document's reading view) was marked over the page already (its layer
  `read-aloud`), and is unchanged.

The browser specs read the marks from the highlights the page sets (`CSS.highlights`), and from the spans where there
are none.
