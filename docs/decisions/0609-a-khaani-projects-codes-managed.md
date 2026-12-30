---
status: done
area: research
---
# 0609 · A Khaani project's codes managed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0843](0843-codes-arranged-safely-merges-asked-and-undone.md).
<!-- /made -->

> Asked by the owner (2026-12-10), of Kuraa Khaani (0570): *"I want a new subpage just for managing codes. At present,
> one code maps to one concept map. Renaming the code and renaming the concept map should go in tandem. On that basis,
> though, I need a way to identify codes as synonyms, or to split them. I need to see which codes have concept maps and
> which ones don't. I need to be able to see which codes have a lot of uses and which ones just have one. I need to be
> able to rename codes or put them into hierarchies. Look at how other software like NVivo, MAXQDA, and ATLAS.ti"* (do
> it). Asked then, the owner chose: two synonyms' concept maps **folded into one**; a split **as ATLAS.ti's** (new codes,
> then the passages sorted one by one); a parent's uses **both** its own and, folded, with those under it.

**Status: built.** It adds to 0570 step 2 (a project's codes, a branch of the one codebook) and to Coding's contract
(`coding.codebook` 1.2).

## How the others do it

- **MAXQDA's Code System**: a code dragged onto another's *Merge* is merged into it (its segments moved, the code
  deleted; its subcodes moved too; an audit line in the target's memo); the frequency beside each code, a collapsed one's
  with its subcodes'; sorted by frequency or name; hierarchy by dragging. No split: subcodes are made and segments
  dragged into them.
- **ATLAS.ti's Code Manager**: codes merged (comments joined, the merge said in the target's comment); **Split Code**,
  into independent codes or into subcodes (the original made a category), each quotation then assigned, or left;
  *groundedness* (its quotations) and *density* (its links to other codes) for each.
- **NVivo's Codes**: one cut and *Merge Into Selected Code* (its children, see-also links and relationships carried over);
  *Files* and *References* counted for each; a parent's references with its children's only where *Aggregate coding
  from child codes* is on.

What they share, and Kuraa takes: one list of codes, each with how much it is used; arranged by dragging; a merge that
keeps what was coded and says what was merged; a split as new codes with the passages sorted into them. What Khaani
adds is the concept map beside each code, which none of them has: the code's explanation, kept with it.

## What changes

- **A page of its own, *Codes*** (`khaani:codes`, a `shell.tabs` page like the lines' and kinds'), opened from *Manage
  codes* beside the Concepts page's *Codes* and from the dashboard's number of codes. Every code under the project's, as
  arranged in the codebook (▾ folds the codes under one), or *Most used*, or *By name*; a search (names, synonyms, maps'
  titles); *Show*: every code, no concept map, used once, not used, a map to put right.
- **Each code's row**: its colour and name; its **synonyms** (*= …*); its **uses**, its own (pressed: Retrieve), and,
  where it is folded (or the list is flat), with those under it, as MAXQDA's collapsed code; its **concept map** (opened
  at a click), or none (*Write one*: a map titled as the code, naming it), or *N maps* (one code has one map: each
  listed), or one named otherwise (*Name it as the code*, *Name the code as it*); and ⋯, its actions.
- **Renamed in tandem.** A code renamed (double-click its name, or *Rename…*) renames its concept map (where it has one
  only): its title, its filename where it followed the title (its slug, or the title itself as Notion's import names
  them), and its `code:` made the code's id where it named it by name (step 1). The other way: a map renamed anywhere,
  or a code renamed in Coding's Codes, is followed by the first Khaani view that sees it (the dashboard, a line's page,
  a kind's, Codes): the other renamed after it, once, where it still had the old name.
- **Arranged**: *Put under…* (a code of the project's, or its top), or a row dragged onto another (onto the column heads:
  the top). Coding refuses a code put under itself or one under it, as before.
- **Synonyms: *Merge into…*.** After a confirmation saying what will happen, Coding's merge (0082: the code kept, saying
  what replaces it; its codings, everyone's, counting as the other's; the codes under it moved under it). Then its
  concept map: **folded into the other's** where both have one (below), or, where only it has one, **made the other's**
  (named as it, naming it). The merged code's name is the other's **synonym**: shown on its row, and a name typed after #
  or a #tag (0584) or a link's code (0589) that is a synonym finds the code it was merged into, said beside it in the
  code box (*= Respect*), never made again as a new code.
- **Folded**: the merged code's map's Observations, Arguments and Next steps each added at the end of the same section of
  the kept map (made where it has none); its locations outside any category put under a category named as it, so they
  are not taken for the kept map's last, and its claims and plans so too where the kept map's Arguments or Next steps
  have categories ([0607](0607-items-and-categories-in-place.md)), else joined to the kept map's list; anything else it says, under *From “…”* at the end. Links to it by its id
  (`[…](doc:…)`, `<doc:…>`), in the project's documents and the kept map, pointed at the kept map, so 0589's links still
  stand for the code. Then it is deleted, as the file tree deletes (Undo brings it back). Links to it by its path are
  left, and said.
- **Split…**: names for the new codes (two, *＋ Another*), made **under it** (it becomes their category, as ATLAS.ti's
  *into subcodes*) or **beside it**; then **its passages, sorted**: each passage coded with it itself, with its document,
  and a button for each new code; pressed, a passage of yours is given that code and says where it went. *Sort its
  passages…* opens the same list later, with the codes under it.
- **Maps naming no code**, at the page's foot: *Make its code* (a code named as the map, under the project's), or one
  chosen.

## How

- **Coding: `coding.codebook` 1.2.** `CodebookCode.synonyms` (the names of codes merged into it, all through:
  `synonymsOf`, nothing new in the codebook's file); `change(id, { label, broader })`; `merge(id, into)`; `passages(id)`
  (Retrieve's rows for the code itself, each saying whether it is yours: `RETRIEVE` rows gain `mine`); `recode(items,
  into)`, a new route, `RECODE`: your codings named given another code (the classifying body's `source`), in your own
  file beside each document, a commit each, through `ctx.edit`. The code box finds a code by a synonym as by its name.
- **Only yours, and only where no room holds them.** Codings are their makers' own (0082: nobody's rewritten), so only
  yours move; others' are listed, by whom. A document open here keeps its annotations in its room as it is edited
  (seeded from the files when it opens), so a file written under it would be overwritten or not seen: such a document is
  left, and said (*Open, so left as they are: …*), to be closed and sorted again, or recoded there.
- **Khaani**: `codes.ts` (pure, tested) for the rows (own and total uses, maps by id or by name), the filters, a path
  retitled, a map folded, links pointed; routes `map-name` (title, filename following, `code:`; `ctx.rename` with its
  title) and `fold-map` (the kept map edited through its room where it is open, links found from the workspace's index,
  `kuraa.workspace-index` 1.0, each document edited, the other removed); the project view's `renameCode`, `moveCode`,
  `mergeCode`, `splitCode`, `recode`, and the tandem watch. Each view remembers each code's and map's name as **it**
  last saw them, and follows only a change it sees itself: its replies come in order, so a name never goes back in
  it. (A first build remembered them for every view at once: a view still holding an older reply took the map's old
  title for a new rename and renamed the code back, the other view followed the code, and the two flipped the names
  thousands of times until the host stopped answering; its browser test found it.) A rename a view makes itself is
  awaited in its replies: until its own data shows the new name, what it sees of that code or map (a reply asked
  before) is no rename to follow. And a code followed more than twice in
  ten seconds is followed no more until then, so no two views or devices can ever do that again.

## Not done

- **Density** (ATLAS.ti's links between codes): Kuraa's codes have no relations to each other but their tree yet.
- **A merge's line in the kept code's memo** (MAXQDA's and ATLAS.ti's audit trail): the commit says it, and the
  synonym stays on its row; a code's definition is not written to. *Decided against: the commit says it, and the synonym stays on its row.*
- **Renamed in tandem only where a Khaani view sees it.** A map renamed with no Khaani view open (on another device, or
  with every view closed) is not followed by its code: the Codes page then says the map is named otherwise, with both
  ways to put it right. Doing it in the host would have Khaani write Coding's codebook, which only Coding writes.
  *Known limit.*
- **Others' codings moved**, and **codings in a document open here, or open on another device** (its room led there):
  the room would need a way to be given changed annotations from outside it.
- **A split's passages proposed** (by words they share with the new codes' names, say): each is the person's choice. *Decided against: each passage is the person's choice.*
