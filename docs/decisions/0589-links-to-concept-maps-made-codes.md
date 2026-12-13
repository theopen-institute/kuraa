---
status: done
area: research
---
# 0589 · A link to a concept map made a code, when its # is clicked

> Asked by the owner (2026-12-10), of their Kuraa Khaani project (0570), after [0584](0584-tags-in-the-text-made-codes.md):
> *"many documents will represent codes as links to concept maps. Can we also add a helper that will recognize these
> links and offer to convert them to codes on a code-by-code basis (just like with #code structures)"*

**Status: built.** It adds to 0584 (a tag in the text made a code) and to 0570 step 2 (a project's codes; Coding's
contract).

## Why

In the owner's project (its Notion import), a passage is coded by a link to the concept map that explains the code:
`[dignity](doc:odkidese)`. Of its 131 documents that are not concept maps, 78 have such links, 445 in all, to 47 maps:

- **359 on a line of their own** (one link, or several), under the paragraph they code, as a line of #tags is;
- **59 at a paragraph's end**, after its last sentence (`… labelled sathi. [friend networks](doc:zwmcg3if)`);
- **27 inside a paragraph's text**, after the sentence they code (`… [newfound freedom](doc:631152s3) He shared …`).

To Kuraa they were links: in no codebook, unknown to Retrieve, the graph and the dashboard's Concepts, and the maps
they named mostly said no `code:`.

## What changes

- **Recognised, never changed unasked.** With Coding and Khaani on, in a document of a Khaani project, a link to one of
  the same project's concept maps (by its id: `[words](doc:…)` or `<doc:…>`; not a heading in it) is followed by a small
  quiet **#**. The link stays a link: a click in it puts the cursor there, with its Open and Edit (0250), as before.
  Nothing is said at the document's level (as 0584's owner asked of tags).
- **The # clicked opens the code box**, with the code the map explains (its `code:`, by its name now), or, where it
  names none, the map's title: the code of that name first, or made (among the project's codes), as for a tag.
- **Where it is given is chosen in the box**, as for a tag: **The document** as a whole, or the passage the link codes:
  **The paragraph above** for a line of nothing but links (as a tag's line), **The paragraph** for a link in a
  paragraph's text, without the link. The place last chosen is offered first next time.
- **Then the link is taken out of the text,** in one step Undo puts back: a line of one link whole; one of several, the
  link and what separates it from the next; a link in a paragraph's text with the spaces before it, so the sentences
  around it read as if it had never been there. Where the document may not be changed, the code is given and the link
  stays.
- **The map is told the code.** A concept map that names no code is made to name the one given (`code:`, as the
  dashboard's *Choose its code* does), so the code and its map are linked on the dashboard. A map that names a code
  keeps its own, whatever code is given.

## How

- **Coding's contract gains a point, `coding.links` 1.0** (`CODE_LINKS`): a component says what a link in a document
  stands for (`linked(path, href)`: a code's name, the code it is already, and `given(code)`, told once one is given),
  and when that may have changed (`onChange`). Coding knows nothing of concept maps; any component can make links of
  its own into codes the same way.
- **Khaani contributes it,** from a new route, `maps`: every project's concept maps from their headers alone (project,
  path, id, title, code as written), read when first asked and again after any change.
- In Coding, `links.ts` reads a document's links that stand for codes and what goes when one is taken out; the tag's
  code box (0584) is now one function for both, given the name, the passage and what to take out.

## Not done

- **No action for all of a document's links at once,** for the reason 0584 gives: each is its own decision. *Decided against: each link is its own decision, as 0584 has it for tags.*
- **No passage smaller than a paragraph.** A link inside a paragraph's text most often follows the sentence it codes,
  but where that sentence begins cannot be told; a selection and # codes it, as before. *Decided against: where the sentence begins cannot be told; a selection and # codes it.*
- **Links to concept maps of another project, or of none,** are links only: their code would be outside the document's
  project's codes (0570 step 2). *Decided against: their code would be outside the document's project's codes.*
