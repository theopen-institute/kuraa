---
status: done
area: components
---
# 0586 · Shapes: what a kind of document must hold, said over what its parts mean

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0594](0594-a-documents-kind-under-its-title.md).
<!-- /made -->

Adds a layer between the formats and the components: **a shape**, data that says what a kind of document must
hold (header fields of given types, parts in a given order, what each part may contain, fields in its body and parts
no one may change, so a questionnaire as well as an outline), checked against any format
that can say what its nodes mean. Builds on [0123](0123-what-a-document-is-its-type-says.md) (a type says what a
document is), [0428](0428-format-4-a-formats-meaning-the-editors-look.md) §3 (a type's semantics), [0182](0182-links-between-documents.md)
(links by a document's id), [0142](0142-document-sets.md) (a set's columns and their types),
[0375](0375-a-sets-fields-under-the-title.md) (the line under the title), [0211](0211-templates.md) (templates) and
[0426](0426-every-component-sealed.md) (sealed components). Its first user is [0570](0570-kuraa-khaani.md), Kuraa Khaani.

**Status: decided; all four steps built (the checker, Khaani's six kinds as shapes; the line under the title, the Shapes component and its point, documents made from their shape; the guard, cues and answers drawn in the text; shapes written in a workspace, `extends`, and the page of them), and, after them, a document's version of its shape recorded where its shape says so.**

> Asked by the owner (2026-12-09), of Khaani's six kinds of writing: *"The six writing formats are all fundamentally
> md documents. But, I would like to provide some mandatory structure to them. Field Memos, for example, have an
> obligatory link to an Observation. Concept Maps, obligatorily, have three sections. The Observation section is made
> up of links to observations/field memos/lit memos, possibly sorted into sections, with comments. How should I
> implement this? Are they document formats built on top of the pandoc md format? Something else?"*
>
> Of the answer (not formats: a structure per kind, checked, shown and guarded): *"Doesn't prosemirror already allow
> for something like this? I like the idea of "structures", sitting below "formats", but I want it to be robust and
> flexible. I'd like this to be a generalizable system for creating structured documents, with virtually any syntax
> arrangement desired."* And of the layers below: *"yes, write the decision record"*.
>
> Of the record: *"requiring just headings is fine for now, for the six types specifically, but other docs should be
> definiable with more structure. For now, we can just link to whole docs. Passages may come later. Continue with step
> 1."* And, asked for a name (written first as *structures*; *Kinds*, *Genres*, *Shapes* offered): **Shapes**.

**The name.** A document's *format* is how it is written (Pandoc's Markdown); its *shape* is what it must hold (a
concept map's three sections, a questionnaire's answers). *Structure* said that too, but is used everywhere for
headings and outlines in general; *kind* is Khaani's word for its six and is used loosely for components; *template*
is 0211's, the text a document starts from, which a shape makes but is not. SHACL, RDF's language for the same job,
calls them shapes.

## 1. Where shapes sit

| Layer | What it does | |
|---|---|---|
| **Format** | Text ⇄ tree: how Pandoc's Markdown (or R Markdown, later AsciiDoc or Typst) is read and written | as now |
| **Semantics** | What the tree's nodes mean: a heading and its id, a link to a document, a list, a div and its classes | grows (§4) |
| **Shape** | What a kind of document must hold, said over meaning, never over syntax | new |
| **Components** | What is done with it: Khaani's dashboard and next steps, a set's columns | as now |

The owner's *"below formats"* is this: a shape needs a format under it, and is not one. *Any syntax arrangement*
comes from the formats: Pandoc's Markdown already writes headings with ids, lists and task lists, fenced divs with any
classes (`::: {.observations}`), spans (`[…]{.claim}`), definition lists, tables and header fields, so a named
container or a named inline part can be had in any shape. A syntax no format reads is a format's to add (as R Markdown
adds chunks), with semantics for its nodes; shapes can use it from then on. A shape cannot invent syntax.

## 2. Not formats, and not a ProseMirror schema

**Not a format per kind.** A file's type is chosen by its name (`match(path)`); a document's kind by its header
(`khaani: field-memo`, or a Notion import's `type:` copied, 0570). Kinds as formats would need a name each
(`.fieldmemo.md`), a change of kind a rename, and a type of its own each with its rooms, versions and merge, for files
that are the same Pandoc Markdown as before. Pandoc, Quarto, Obsidian and git read them today; they still would.

**Not a ProseMirror schema per kind.** ProseMirror's content expressions (`doc: "title section{3}"`) are the usual way
to make a structured editor, and the editor will use ProseMirror to guard a shape (§7). They are not where a
shape is said:

- **A schema is a format's, not a document's.** Every Pandoc document shares one, and the rooms are built on it. It
  cannot follow a header field that changes while the document is open.
- **A schema repairs what does not fit, and repairing loses text.** A file changed in another editor, imported, or
  merged by git that did not fit would have content dropped or moved as it opened. The file is the truth here: no
  shape ever changes a document's text by itself.
- **A content expression sees node types only.** It can say *a heading, then a list*, not *a heading reading
  Observations*, *a link to a document that is an Observation*, or *a header field `from`*.

**Not code from each component.** A shape is data. A component that wants one ships a file, not editor plugins: a
sealed component (0426), or someone else's, never runs code in the editor for it, and one checker means every
shape is checked the same way.

**Not a JSON Schema over Pandoc's JSON.** Pandoc's tree is format-neutral, but JSON Schema is poor at sequences ("a
heading, then any number of items, then…"), cannot say what another document is, and would mean converting the open
document through Pandoc at each check, its positions lost for the editor.

## 3. A shape

A YAML file, checked by the kit as a theme is (by hand, `readShape`, so that the kit takes no dependency every component
would carry), its JSON Schema published beside the other files authors write
([0344](0344-published-json-schemas.md): `shape.schema.json`). Khaani's concept map, as built (step 1), lenient in what
its sections hold, as the owner asked for the six:

```yaml
id: khaani.concept-map
name: Concept map
applies: { field: khaani, is: concept-map }
guard: headings
fields:
  code: { type: code, required: true, under: true, label: Code }
body: any* section(observations) any* section(arguments) any* section(next-steps) any*
parts:
  observations:
    heading: { words: [Observations], id: observations }
    content: (list(location*) | category | any)*
  category:
    heading: {}
    content: (list(location*) | any)*
  location:
    item: { starts: doclink(khaani.observation | khaani.field-memo | khaani.literature-memo) }
  arguments:
    heading: { words: [Arguments], id: arguments }
    content: (list(claim*) | any)*
  claim: { item: {} }
  next-steps:
    heading: { words: [Next steps, Next-steps], id: next-steps }
    content: (list(plan*) | any)*
  plan: { item: {} }
```

A stricter one says what each section must be, nothing else: `content: list(claim+)` for one list of at least one
claim, `content: tasklist(plan*)` for a task list. A section's items are a list's (`list(location*)`), not the section's
own blocks: a section holds blocks, a list holds items. `any` and `section` never take a section that a part of the
same expression names, so an Observations out of its place is said as that, not passed over as *anything*.

and a field memo:

```yaml
id: khaani.field-memo
version: 1
name: Field memo
applies: { field: khaani, is: field-memo }
fields:
  from: { type: doclinks(khaani.observation), min: 1, under: true }
body: any*
```

- **`applies`** says which documents have it: a header field's value (as above), a folder, being in a set, a type. A
  document may have several; each is checked.
- **`fields`** are header fields and their types: a set's column types (`checkbox`, `text`, `number`, `date`,
  `select`, `tags`, 0142) and three more, `doclink(…)` and `doclinks(…)` (links by id, 0182, to documents a shape
  applies to: *an Observation* is *a document `khaani.observation` applies to*) and `code` (a code of the codebook).
  `required`, `min`, `max`, and `under: true` to show it on the line under the title (§6); a `date` with `time:
  optional` takes a time of day after the day (`2026-12-09 14:30`, [0598](0598-an-observations-date-and-location.md)). Sets and shapes then
  share one vocabulary of fields.
- **`version`** (from 1) is the shape's own, said in a finding about it; **`record-version: true`** has its new documents
  say in their header which version they were written to (`shape-version: 1`, §9). Off unless said.
- **`body`** and each part's **`content`** are content expressions: names of parts and of what semantics says
  (§4), with `?`, `*`, `+`, `{n,m}`, `|` and brackets, as ProseMirror's are, matched over a part's blocks in order.
  `any` is any block; `any*` says more may follow. A part matches as written: nothing extra between or after unless
  the expression says so.
- **`parts`** are named, so a part is said once and used in several places, and so what each matched can be read by
  name (§5). A part is a `heading` (by its level, its `id` first, else its `words`, case and trailing `:` ignored, in
  any of the languages given), a section (a heading and what follows it up to the next heading of its level or
  higher), an `item` (and what it `starts` with), a `div` or `span` (by class or id), a `list`, a `tasklist`, a
  `code` block (by language), a `quote`, a `table`, or a `doclink`.
- **`extends`** names another shape, whose fields and parts it starts from: a project's concept map can be
  Khaani's with one more section. DITA's specialization is the model: kinds of topics made by constraining one base.

### Fields in the body, and fixed parts: a questionnaire

> The owner, as this was written: *"With this framework, would it be possible to define a structure that is (for
> example) a questionaire with "fields", with some parts editable, some parts not, some fields mandatory, some not,
> some fields numbers, some text, some long, some just one character?"*

Yes, with two more things a part can be, so that a shape can be a form as well as an outline:

- **A field in the body**: a part that is an answer, typed as a header field is (`text`, `number`, `date`,
  `checkbox`, `select`, `tags`, `doclink`, `code`), with `required`, and for text `lines: one | many` and
  `length: { min, max }` (`max: 1`: one character), for a number `min`, `max` and `step`, for a select its `values`.
  Written in the file as Pandoc writes a named part: a short answer a span, `[42]{#age .field}`; a long one a div,
  `::: {#story .field}` … `:::`. Pandoc, Quarto and other Markdown show the answer as its words, the file still a
  readable document.
- **A fixed part**: `fixed: true`, its words the shape's (`text:`), written into the file when the document is
  made, so it reads whole anywhere. The editor does not let it be changed (§7); the checker says where the file's
  words differ from the shape's and offers them back.

```yaml
id: survey.visit
version: 1
name: Visit questionnaire
applies: { folder: Visits }
body: intro q-age q-sex q-story q-consent any*
parts:
  intro:     { fixed: true, text: "Answer every question marked *. Leave the others blank if they do not apply." }
  q-age:     { fixed-label: "How old are you? *",       field: { id: age, type: number, min: 0, max: 120, required: true } }
  q-sex:     { fixed-label: "Sex (one letter, or blank)", field: { id: sex, type: text, length: { max: 1 } } }
  q-story:   { fixed-label: "Tell us about the visit *",  field: { id: story, type: text, lines: many, required: true } }
  q-consent: { fixed-label: "I agree to be quoted",      field: { id: consent, type: checkbox } }
```

written as

```markdown
How old are you? \* [42]{#age .field}

Sex (one letter, or blank) [F]{#sex .field}

Tell us about the visit \*

::: {#story .field}
We arrived at dawn…
:::

I agree to be quoted [x]{#consent .field}
```

`fixed-label` is a fixed part with a field after it, the commonest shape in a form. A field's id is its name: what a
document's answers are, by id, is a match like any other (§5), so a set could list a folder of questionnaires as rows,
one column per answer.

## 4. Semantics, grown

The format contract's semantics (`DocumentSemantics`, `kuraa.format`) says what a heading, a link, a document link
and a code block are. It gains what shapes read: a **paragraph**; a **list** (ordered or not, a task list); an
**item** (and, in a task list, whether it is done); a **quote**; a **table**; a **div** and a **span** (id, classes,
attributes); a **section** is the checker's, made from headings. A minor version (`kuraa.format` 4.4); Pandoc's
Markdown and R Markdown answer it. A format that answers less can still have shapes that ask only what it
answers; one whose answers a shape needs and lacks is said not to fit it, not failed.

## 5. Checked: one checker, never changing text

A pure checker in a shared module of the core (host, page and sealed components use the same one):
`check(shape, tree, semantics, fields, lookup)`, `lookup` saying which shapes another document has (for
`doclink`). It gives:

- **What each part matched**, by name: a concept map's categories and locations, its claims, its plans and whether
  each is done. Components read documents through it: Khaani's `readConceptMap` becomes reading its shape's
  matches.
- **Findings**: a field missing or of the wrong type, a part missing, a block where none was expected, a link to a
  document of another kind. Each with where it is, in words a writer reads (*Arguments is missing*, *This links to a
  reading response; Observations takes observations, field memos and literature memos*), and a repair where one is
  plain (*Add Arguments*, *Choose an Observation*).

Matching aligns as a forgiving parser does, not stopping at the first misfit: what fits is matched, and the findings are
the fewest that explain the rest, so one extra paragraph is one finding, not every part after it.

It changes nothing: no file is rewritten for a shape, and a document that does not fit opens, edits, saves, syncs and
exports as any other. **Nothing stands between a document and its saving** (the owner: *"if a document doesn't match
a shape, it should never be prevented from saving"*): the host saves a document without asking any component, and
tells them only after (Shapes' own checks run on that word); what the editor holds is saved as it is, fitting or not. Checking runs in the page on the open document as it changes (after a pause), and in the host
where documents are read (a dashboard's, a set's), kept per commit as other readings are.

## 6. Shown

- **The line under the title** (0375): a shape's fields with `under: true`, edited there with a picker for their
  type (`doclinks(khaani.observation)`: the workspace's Observations, searched by title), a required one empty said
  so; and a quiet count of findings, opening to the list, each with its repair. No new place: `underTitle` is there for
  components.
- **Where a component lists documents**: Khaani's next steps are its findings (and its own nudges); a set could show
  a column of them.

## 7. Guarded in the editor

The core's editor reads the shapes a document has and guards them with its own ProseMirror plugins, so no
component's code runs there:

- **An edit is refused only when it would break what holds**: a part matched before and not after (a required
  heading deleted, a required field emptied), the person's own edits only. What arrives from others, from a merge, or
  by Undo and Redo is let through, and a document that came in not fitting stays editable: only what holds is
  guarded. A refusal says why, once, where it happened (*Arguments belongs to every concept map*). It refuses a keystroke,
  never a save: what the document holds is saved as it is, and a check that fails (a fault in it) lets the edit
  through, so a shape can never cost an edit or keep one from being saved.
- **Cues and repairs in place**: a missing part shown as a faint line where it belongs, with its repair; a block a part
  does not take, marked at its side.
- **Pickers inside parts**: a new item in a part whose items start with a `doclink` opens the `[[` picker, its list
  the documents of the kinds named.
- **Fixed parts kept, fields drawn as inputs**: a fixed part's words cannot be changed or deleted (the cursor passes
  over them), under any `guard` but `none`. A field in the body is drawn as what its type is: a box as wide as its
  `length` (one character, one character wide), a number refusing what is not one, a box of its own for `lines:
  many`, a checkbox, a select's list; marked where `required` and empty. What is typed is written into the field's
  span or div, nothing else.
- **A shape says how firmly**, from least to most: `guard: none` (checked and shown only), `guard: headings` (its
  required headings kept), `guard: parts` (the default: every required part and field kept), `guard: content` (also
  refuses blocks a part does not take, as a form would). A source view is never guarded; the checker still says what
  does not fit. **Khaani's six are `guard: headings`** (the owner: *"requiring just headings is fine for now, for the
  six types specifically"*): a concept map keeps its three headings; a field memo's Observation is checked and shown
  under the title, not guarded. Other shapes may say more.

This needs one thing the editor does not have: the open document's shapes, given to the format's editor by the
core (`kuraa.prosemirror`, a minor version), with the guard, cues and pickers as the editor's own plugins.

## 8. Made

A new document of a shape begins with what it requires, in order: its headings with their ids
(`## Observations {#observations}`, so renaming or translating its words does not lose it), its required fields in its
header, an empty task list where one is required, its fixed parts' words and its fields empty. Khaani's hand-written skeletons (`bodyFor`) go. A template (0211)
may name the shape it is of, so New from template… still checks what it makes. (As built by
[0591](0591-templates-and-shapes-joined.md): a template names no shape of its own, carrying what makes its shape apply,
and is checked by it; it is set aside from the documents of its shape; and a draft begins with its shape where its
folder names no template.)

## 9. Where shapes come from

- **Shipped by components** (step 2): a contribution point, `shapes.definitions` 1.0, provided by the Shapes
  component (`@kuraa-writer/shapes/contract`, `SHAPE_DEFINITIONS`), which a component gives its shapes to as data
  (`contribute(SHAPE_DEFINITIONS, { shapes })`, its manifest using `shapes.definitions`). Data only: a sealed component
  can ship them. Two components giving one `id`: the first is kept, the other passed over and said so.
- **Written in a workspace** (step 4): `.kuraa/shapes/<id>.yml`, versioned and synced with the workspace, edited as
  text, a page listing them and what each applies to. One `extends` a component's to change it for a project; a
  workspace's with a component's `id` is refused, not silently preferred. As built: the Shapes component reads the
  folder's `.yml` and `.yaml` files (YAML; one that is not is said, as its file's problem), after the components'
  shapes (`shapes.definitions` 1.1: `ShapeGiven.file`, `WORKSPACE_SHAPES`). An extension is laid over its base as
  written (`extendShape`): its body, guard and `applies` replace the base's where it says them; its fields and parts are
  the base's with its own added or put in place by name, and one given as `null` taken away (`shape.schema.json` allows
  it); its id, version and name its own. A base missing, or one coming back to the shape, leaves it out, said. Where an
  extension applies, its base does not (`shapesOf`): it takes its place there, inheriting `applies` unless it narrows
  them (a folder); and a document of it counts as of its base for a link (`documentsOf` lists the bases with its
  shapes), so a field memo's Observation may still name a project's observation. Two files with one id: the first, by
  path, kept.
  - **The page of them** is a page of the main area (`shell.tabs` 2), shown from the Shapes component's own line in
    Settings › Components (**Show the shapes…**, Settings giving way to the page as it is shown: the shell closes it
    when a component shows a page): the components' shapes, then the workspace's, each with what it applies to, how
    many documents have it as their own, its guard, what it changes, and what will not do in it. A file is opened to be
    edited as text (**Edit**; format-text's YAML); **Change for this workspace** on a component's writes a file
    extending it (`MAKE_SHAPE`; its id the base's last part, `concept-map`, made free) and opens it; **New shape**
    begins one of the workspace's own, applying to documents whose header says `shape:` its id.
  - **What a component may write** grew for it: `files` (host-kit) may name the files of a folder by a pattern,
    `*` any characters but `/` (`.kuraa/shapes/*.yml`), as `names` already did by name; the core's own `.kuraa` files
    stay refused whatever is declared.
  - **A component reading its own kinds as changed** (built after step 4): the Shapes component's host part offers the
    shapes in effect, `shapes.workspace` 1.0 (`SHAPES_SERVICE`; `shapeInPlaceOf`, the shape applying to a document that
    is a component's or extends it). Khaani uses it where Shapes is on: each document of a kind is checked against the
    shape in its kind's place (a link to it answering to that shape and those it extends), its concept maps read from
    it (the sections its shape asks for, `ConceptMap.asked`: a section taken away is not asked for among the next
    steps), and a new one begun from it; without Shapes, its own six.

**A shape's `version`** is said in a finding about it, and **a document may record the one it was written to**,
optionally (the owner: *"record the version in a header field, but only optionally"*; built after step 4):

- **Only where its shape says so.** A shape with `record-version: true` begins its new documents with
  `shape-version: <its version>` in their header (format-kit's `starterFields`: Khaani's ＋, from the shape in its
  kind's place). Khaani's six do not, so their documents' headers stay as they were; a workspace's shape extending one
  may (`record-version` is laid over as any other key).
- **Never asked for.** A document without the field is checked against the shape as it is now, with nothing said of
  it; the field is never a finding by its absence, and a document is never given one unasked.
- **Said where it differs.** A document written to an older version (or a newer one, a shape gone back, or one from
  elsewhere) is still checked against the shape as it is now, and one more finding says so (*Written to version 1 of
  Concept map, which is at version 3 now*; `shape-version`, `ShapeResult.written`), beside what no longer fits with
  its repairs, never applied unasked. Its own repair, **Mark it as written to version 3**, brings the number up, once
  the person has seen to the rest. A value that is not a whole number is said, with the same repair.
- **One number, or one per shape.** `shape-version: 2` speaks for each shape the document has, as nearly every
  document has one; a document of several writes them by id (`shape-version: { khaani.concept-map: 2, survey: 1 }`,
  `versionWritten`), and the repair writes that form where the document has more than one shape.
- **Never guarded**: the number may be changed or taken away whatever the shape's `guard`.

## 10. Steps

1. **The checker and the shape language.** *Built.* Semantics grown (§4, `kuraa.format` 4.4: `paragraph`, `list`,
   `item`, `quote`, `table`, `div`, `span`, and `NodeAttributes`; Pandoc's Markdown answering, and R Markdown through
   it); `@kuraa-writer/format-kit/shapes` (format-kit 5.5, a shared module of the host and the page): `readShape`
   (checked by hand), `appliesTo`, `checkShape` (its matches, each field's value and its findings, by the alignment
   with fewest findings over an automaton made from each expression) and `matchesOf`; `shape.schema.json`
   published; tests over Pandoc's trees (a concept map, a field memo, a questionnaire). Khaani's six kinds written as
   shapes (`packages/khaani/src/shapes.ts`, YAML read once, each guarding its headings); Khaani reads concept maps
   from their shape's matches (`conceptMapFrom`, in place of reading the text line by line), checks every document
   of a kind against its shape (the body read only where the shape asks of it), and gives the dashboard each
   document's findings, those its own steps do not already say (a section missing, a map's code, a reading
   response's source) among its next steps: a field memo with no Observation, a location that links to no
   observation or memo, a link to a document of another kind.
2. **Shown and made.** *Built.* A component of its own, **Shapes** (`packages/shapes`, on by default, host and
   page), not the core's: it provides `shapes.definitions` (§9; feature-kit's `kuraa.shapes` as first planned would
   have put a point in the core that only it reads), lists on the host the shapes given and the workspace's documents
   that have one or an id (the workspace index, told again on each save, rename and merge), and gives the line under
   the title (0375, `editor.underTitle`) where a document has a shape: its `under` fields, a `doclink` shown as the
   document's title, opened by a click, removed by ×, chosen from the documents of the kinds it names (one with no id
   given one as it is chosen), other types edited as their type says; and the count of its findings, opening to the
   list, each with its repair (a section added with its id where it belongs, fixed words put back, a field's picker
   opened). The page checks the open document as it is edited, so a repair has the place it applies to. Khaani gives
   its six to the point. A new document begins with what its shape requires (`starterBlocks` in
   `@kuraa-writer/format-kit/shapes`, written by its format: semantics' `make.heading` gains an `id`), so Khaani's
   hand-written skeletons go (`bodyFor` keeps only a theory memo's argument, which is what was typed, not the shape);
   Khaani's ＋ for a field memo asks for its Observation first. Left to step 3: fields in the body and empty lists in a
   new document, as nothing draws them yet.
3. **Guarded.** *Built*, as §7 says, with what building it showed:
   - **The Shapes component's plugin, not the core's** (`packages/shapes/src/editor.ts`, an `editor.plugins`
     contribution). §7 put the guard in the core's editor so that no component's code would run there; the point of
     that was that a component ships shapes as data, which still holds: the code is Kuraa's own Shapes component, and
     the shapes it keeps are anyone's. What it needed of the core is one thing: whether a transaction is the person's
     own, `EditorDocument.isRemote` (`editor.plugins` 1.1, the room's own test, so another person's edit, a merge, the
     disk and Undo and Redo all come through).
   - **The guard** checks an edit before and after (`guardRefuses` in `@kuraa-writer/format-kit/shapes`: a finding the
     guard keeps that the document before did not have as many of), so a document that came in not fitting stays
     editable. Words typed or taken away inside a paragraph no part keeps are let through unchecked, so typing costs
     nothing; anything else (Enter, a paste, a heading's words, a part's words, a field) is checked. A refusal is said
     once, under where it happened (*Arguments belongs to every concept map*). A heading kept by its id keeps it with
     no words; its words are the person's to change.
   - **Cues**: a missing section a faint line where it belongs, with **Add …**; a block no part takes, an item that
     does not start with the link its part asks for, or a link to the wrong kind, marked at its side.
   - **Answers drawn as inputs**: a short answer's span is shown as an input of its type (a box as wide as its
     `length`, a number with its `min`, `max` and `step`, a date, a checkbox, a select of its `values`), what is typed
     written into the span at once (an answer emptied is Pandoc's empty span, `[]{#age .field}`, which semantics now
     read, `emptySpan`, and make, `make.span`); a long answer is its div, edited as text, drawn as a box. A required
     one empty is marked. A long answer's `fixed-label` is a paragraph before its div, read as a fixed part of its own
     (`<name>:label`), as §3's example writes it. New documents now begin with their fields too (`make.div`).
   - **Fixed words** shown quiet, and kept under every guard but `none`. The cursor still moves through them: they
     are refused, not skipped.
   - **The picker inside a part** is the shapes' own chooser, as under the title, not Links' `[[`: Enter in an item
     of a part whose items start with a link (a concept map's location) offers the documents it may name in the new
     item, and writes the link and `: ` there. Asked before Enter: an empty item is read more cheaply as `any`.
4. **Shapes written in a workspace.** *Built.* `.kuraa/shapes/`, `extends`, the page of them, as §9 says.

After the four steps: **a document's version of its shape**, recorded where its shape says `record-version: true`, and
said where it differs (§9; format-kit's `versionWritten`, `starterFields`, the finding `shape-version` and the repair
`set-version`); and nothing standing between a document and its saving, the guard letting an edit through where its
check fails (§5, §7).

## Not decided

- **Links to less than a document.** For now a `doclink` names a whole document (the owner: *"For now, we can just
  link to whole docs. Passages may come later"*); a link to a heading in one (`doc:k7f3q2#the-harbour`, 0182) is read
  as a link to the document. A coded passage, as a code's *locations* suggest, has no address of its own yet.
- **Several shapes disagreeing** on one document (two that each want the body their own way): checked each, both
  findings shown, for now; whether one may say it excludes others is left until a second component ships shapes.
  *Answered in the item itself, until a second component has shapes.*
- **Fields in a table's cells** (a grid of questions, a rating scale): a table is a part (§3), its cells not yet;
  left until a shape needs them. *Known limit.*
- **Formats other than Pandoc's.** Text, PDFs and images have no semantics to check; a shape applying to one is
  said not to fit it. *Decided against: text, PDFs and images have no semantics to check.*
