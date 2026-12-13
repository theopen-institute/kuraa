---
status: done
area: components
---
# 0468 · Points of two kinds: contribution points and service points

> Asked by the owner (2026-12-07), after an explanation of points in the words of 0418 §9: *"is it worth splitting the
> idea of "points" into provider contracts and services, either technically or in terms of our descriptive language and
> documentation?"*, then *"yes, write the decision record"*.

**Status: decided by the owner (2026-12-07), every recommendation taken (*"take all your recommendations"*): the
parallel names contribution point and service point (the owner's choice), provider contract kept for the interchangeable
ones, `extensionPoint` renamed `contributionPoint`, the string form kept until each kit's next planned major,
`services: [offer(…)]`, the words first. Amended the same day: a provider contract defined by what its owner does with
what it gathers, not by whether its contributors stand in for each other ("The amendment", at the end). Steps 1, 2 and
3 built ("as built", at the end), before the kits' first publish.** It applies
[0418](0418-the-core-the-shell-and-surfaces.md) §9's words (provider, broker, consumer, provider contract, service) to
every point, not only to the run components' old kinds, and gives a service point the typed, versioned token a point that is
contributed to already has. It keeps [0434](0434-feature-kit-split-by-part-old-majors-served.md)'s machinery (versions,
`requires` and `uses`, old majors served, translations, the release check) as it is, for both kinds.

## Why

A **point** is a named, versioned contract between a component and whoever owns the point (the core, or a component such
as References). Everything that makes compatibility work treats every point alike: its version in a kit's `POINTS`, the
manifest naming it in `requires` or `uses`, the host turning a component off where a point it requires is missing,
old majors served with translations (0434 §4), `pnpm compat`. That is right, and this record does not change it.

But a point runs one of two ways, and nothing in the words or the code says which:

- **Contributed to.** Components give it something, and its owner gathers what they give: `contribute(REFERENCE_SOURCES,
  source)`, `contribute(SHELL_MENUS_2, { commands })`, a format's `kuraa.format`.
- **Called.** Its owner offers it, and components ask for it: `ctx.service(REFERENCE_LIBRARIES)`, `ctx.service('kuraa.rooms')`,
  `ctx.page.files` (a member of the context, `kuraa.page.files`).

Which way a point runs is the first thing an author needs to know of it. The wiki's *Making components* says "point"
about fifty times and "service" about thirty, and never says how they relate: its table is headed *Contributions to
points*, and services are explained apart, as if they were not points.

The code is not even-handed either. A point contributed to has a **typed token** that carries its shape and its major:

```ts
export const REFERENCE_SOURCES = extensionPoint<ReferenceSource>('references.sources', 1);
contribute(REFERENCE_SOURCES, source);           // source checked against ReferenceSource
```

A service has **a bare string**, and the consumer chooses the type itself:

```ts
export const REFERENCE_LIBRARIES = 'references.libraries';
ctx.service<ReferenceLibraries>(REFERENCE_LIBRARIES);   // nothing checks ReferenceLibraries is the service's shape
services: { [REFERENCE_LIBRARIES]: service }             // nor that what is offered is
```

Only the page's core services are typed, by a table (`CoreHost`) and four overloads of `PageContext.service`. Every
broker's service is untyped on both sides: `references.libraries`, `read-aloud.speech`, `devices.connections`,
`devices.pdf-links`, `library.citing`, `format-pandoc.page` and the rest, some twenty-five names, asked for at 93 places
in 50 files of Kuraa's own components and offered at about 9. A broker's providers are checked; its consumers are not. Nor does
the name carry the major, so a consumer built against `references.libraries` 2.0 whose manifest still says 1.0 is not
caught until it misbehaves.

## The proposal

### 1. The words: a point is a contribution point or a service point

**Point** stays the word for both: what is versioned, required, served and checked. Each point is one of two kinds:

| Kind | Which way | Who is on each side | Examples |
|---|---|---|---|
| **Contribution point** | contributed to | components contribute; the owner gathers | `shell.menus`, `shell.surfaces`, `kuraa.format`, `references.sources`, `read-aloud.voices`, `kuraa.backup-kinds` |
| **Service point** | called | the owner offers; consumers call | `kuraa.rooms`, `kuraa.page.files`, `kuraa.host.credentials`, `references.libraries`, `read-aloud.speech` |

The two names are parallel on purpose, each naming the point after what fills it: a **contribution** is what is given at
a contribution point (`contribute(POINT, value)`), a **service** what is offered at a service point (`offer(POINT,
value)`, below). The point is the versioned contract; the contribution or the service is the value. So "a service" stays
the word for what a consumer is given (`ctx.service(…)` returns one), as "a contribution" is for what `contribute(…)`
gives, and "service point" for the contract it keeps to.

A **provider contract** is, as amended ("The amendment", below), a contribution point whose owner **passes what it
gathers on** to other components, through a service point (or a frame member) of its own, so that they use it without
knowing which contributor gave it (`references.sources` through `references.libraries`, `read-aloud.voices` through
`read-aloud.speech`, `kuraa.backup-kinds` through `kuraa.backups`, `shell.menus` through `kuraa.page.window`'s
`commandList()`). A **provider** is what contributes to one. A contribution point whose owner keeps what it gathers to
itself (`shell.settings`, whose panels the shell draws; `files.rows`, whose badges the file tree draws) is not one. *As
first written: a contribution point whose contributions do one job interchangeably, tested by asking whether, with one
contributor gone, another would do its job.*

So a broker is **a component that owns a provider contract and a service point**, and the core is a broker wherever it owns
both (`kuraa.backup-kinds` in, `kuraa.backups` out). The roles stay relations, as 0418 §9 says.

**The contexts** (`kuraa.page`, `kuraa.host`) are service points whose services the core gives every part unasked:
described so, not made a third kind. **Events** (a file changed, a room gone, a drag) stay members of a service or a
context, not a kind of point.

Where the words go:

- **The wiki's *Making components***: its section *Contributions to points* becomes *Points*, opening with the two kinds
  and the broker's shape (provider contract in, service point out); its table gains a *Kind* column and lists the
  core's service points beside its contribution points.
- **Each contract's and kit's doc comment** on a point says its kind in its first line ("`references.libraries` 1.0, a
  service point: …"), as References' and read aloud's contracts already nearly do.
- **The records** say "contribution point" where they now say "extension point" or "a point contributed to"; old records
  are left as written.

### 2. The code: a service point gets a token, as a contribution point has

feature-kit gains `servicePoint`, and `extensionPoint` becomes `contributionPoint`, so the code says the docs' words:

```ts
export const REFERENCE_LIBRARIES = servicePoint<ReferenceLibraries>('references.libraries', 1);

ctx.service(REFERENCE_LIBRARIES);                       // ReferenceLibraries | null, from the token
services: [offer(REFERENCE_LIBRARIES, service)],        // service checked against ReferenceLibraries
```

- **Asking**: `PageContext.service`, the host's `service`, and format-kit's and prosemirror-kit's contexts' `service`
  each gain an overload taking a token, which returns the token's type. The string form stays beside it, so no
  component built today breaks: it is marked for removal at each kit's next planned major (0434 §2), not removed now
  (question 3).
- **Offering**: a part's `services` takes `offer(TOKEN, value)` entries, as `contributes` takes `contribute(POINT,
  value)` ones; the map of names is still taken until the same planned majors (question 4).
- **The core's page service points** (`kuraa.renders`, `.documents`, `.code`, `.tools`, `.publications`, `.backups`, `.rooms`,
  `.formats`, `.blocks`, `.sync-state`) and the host's (`kuraa.runs`, `.rendered`, `.linked-documents`,
  `.workspace-index`, `.document-types`) become tokens exported from page-kit and host-kit. The `CoreHost` table and
  the four overloads go when the string form does.
- **The major in the token** is checked as a contribution's is: `kuraa-component check` (component-test's
  `sources.ts`, which already reads the services a component asks for by name) compares each token's major with the one
  the manifest names, and the host refuses an offer whose major is not the point's, as `refusal` does a contribution.
- **Kuraa's own components** move to tokens in the same work: 93 places asking and 9 offering, mechanical, the
  typechecker covering it. A lint rule then refuses the string form in Kuraa's own packages, so nothing new is written
  with it.
- **`extensionPoint` renamed `contributionPoint`** (and its type `ExtensionPoint<T>`, `ContributionPoint<T>`), in every
  contract and kit: about 50 points, mechanical, the typechecker covering it. feature-kit 6.0 is released (in 0.24.0),
  so the old names stay as aliases, marked for removal at its next planned major (0434 §2), and the lint refuses them in
  Kuraa's own packages (question 2).
- **What a token is at run time**: `{ id, version }`, frozen, as `extensionPoint`'s; `ctx.service` reads its `id`, so the
  host, the served majors and the translations (`givenAs`) are unchanged.

### 3. Not done

- **No second machinery.** Versions, `POINTS`, `SERVED`, translations, `requires` and `uses`, `pnpm compat`: one of each,
  for both kinds. *Decided against: one of each, for both kinds.*
- **No kind in the `POINTS` tables or the manifest.** A point's kind is its token's (which function made it), so the
  tools read it there; a manifest names points, not kinds. *Decided against: a point's kind is its token's.*

## Steps

1. **The words**: *Making components* rewritten as §1 says; the contracts' and kits' doc comments. One merge, docs only.
2. **The tokens**: `servicePoint`, `offer`, `contributionPoint` (with the old name as an alias), the overloads, the
   core's service points as tokens, the check and the host's refusal. One merge; minors of the points whose contexts gain an overload (below).
3. **Kuraa's own components moved**, and the lint rule. One merge, or a few by package.

Steps 2 and 3 are best done **before the kits' first publish to npm**: after it, every outside component written with the
string form is one more to carry to the next major.

## What it costs, and which versions move

- **Points**: an overload is an addition, so a minor of the point the member belongs to. `kuraa.page` 6.0 and
  `kuraa.host` 6.0 are in no release yet (v0.24.1 carries 5.0 of each), so they take it without a minor of their own;
  `kuraa.prosemirror` 1.2 likewise (v0.24.1 carries 1.1). `kuraa.format` 4.0 is released (in 0.24.0), so format-kit's
  `FormatPageContext.service` overload makes it 4.1.
- **Brokers' contracts**: each service's string constant becomes a token of the same name, a change of its export's
  type; their packages are not yet published, so no outside component holds the old.
- **Size**: about 25 service names, 93 places asking and about 9 offering, the check and the lint: three merges.

## Risks

- **Two ways to ask until the planned majors.** An author may keep writing strings; the check's warning and the wiki's
  examples say the token, and Kuraa's own code shows only it.
- **A service whose shape differs by major in one token.** A token names one major; a component built against 1.x is
  given 1.x by translation (0434 §4), as today, so the served side is unchanged.

## Questions for the owner

1. *(Amended: see "The amendment".)* **"Contribution point" and "service point" for the two kinds, "provider contract" kept for the interchangeable
   contribution points**, or every point contributed to called a provider contract. The owner chose "contribution
   point", and parallel names for the two kinds (7 December). *Recommended: the first. 0418 §9 kept "provider" for doing one job
   interchangeably, and a feature adding a command to `shell.menus` is not one of several doing the same job; calling it
   a provider would empty the word the broker model rests on.* *Settled by [0468](0468-points-of-two-kinds-contributed-to-and-called.md).*
2. **`extensionPoint` renamed `contributionPoint`**, beside `servicePoint`, the old name an alias until feature-kit's
   next planned major; or kept. *Recommended: renamed (the owner asked for parallel terms, 7 December). The two kinds
   then read alike in the code as in the docs, and Kuraa's own uses are a rename the typechecker covers.* *Settled by [0468](0468-points-of-two-kinds-contributed-to-and-called.md).*
3. **The string form of `ctx.service` kept beside the token until each kit's next planned major**, or removed now while
   the kits are unpublished. *Recommended: kept, with the lint refusing it in Kuraa's own code. `kuraa.format` 4.0 is
   released, and removing a member from it would major it; one rule for every context is simpler than one per kit.* *Settled by [0468](0468-points-of-two-kinds-contributed-to-and-called.md).*
4. **`services: [offer(TOKEN, value)]`**, or the map kept and checked by a helper (`services: { ...offer(TOKEN, value)
   }`). *Recommended: the list. It reads as `contributes` does, so a part's two kinds of point are written the same way.* *Settled by [0468](0468-points-of-two-kinds-contributed-to-and-called.md).*
5. **The order**: words first (step 1), then tokens (2 and 3) before the kits' first publish; or both at once. *Recommended:
   words first. They are worth having alone, cost nothing, and settle question 1 before the code takes the names.* *Settled by [0468](0468-points-of-two-kinds-contributed-to-and-called.md).*

## Step 1, as built

The words, on `worktree-points-two-kinds`, the day the owner decided:

- **The wiki's *Making components***: its section *Contributions to points* is *Points: contribution points and
  service points*, opening with the two kinds (a contribution given at a contribution point, a service offered at a
  service point), both versioned and named in the manifest alike. Rather than one table with a *Kind* column, it has
  two: the core's contribution points (as before) and the core's service points (new: the page's and the host's
  services, and `platform.*`), which say more than a column would. The editor's table and its `editor.embed` say their
  kinds; the contracts' table names each provider contract (`references.sources`, `read-aloud.voices`, `devices.kinds`)
  and each service point. *Brokers and providers* said a provider contract is a contribution point whose contributions
  are alternatives for one job, that most contribution points are not, and the test (with one contributor gone, would
  another do its job?): replaced by the amendment's definition.
- **Each kit's `POINTS`** (and the editor's contract's) marks every point's kind, `// contribution point` or `// service
  point`, beside its version: the one place each point's version is written and its history said. The doc comment on
  each token is left to step 2, which rewrites every token's declaration anyway (`contributionPoint`, `servicePoint`).
- **One point is of both kinds**: `kuraa.prosemirror`, whose members are a format's editor module (contributed, inside
  `kuraa.format`'s contribution) and the editor's views (given to a part). It is marked so. Splitting it in two is not
  needed for this record; it can be weighed at prosemirror-kit's next planned major.
- **The contexts and the person part** (`kuraa.page`, `kuraa.host`, `kuraa.host.person`) are marked service points, as
  §1 says.

## The amendment: a provider contract is what its owner passes on

The owner did not take the test of §1 (2026-12-07): *"I'm not sure I like this test "if you removed one contributor,
would something else do its job?" Zotero and CSL both contribute, but they do it differently. If you want your CSL
references, Zotero won't help you. [...] Perhaps the idea here is that brokers feed content into other components that
are agnostic about the source?"* The interchangeability test asked the wrong thing: References' providers are not
alternatives (each is a different source, and a person may want one and not the other), yet References is the
clearest broker there is. What makes it one is what it does with what it gathers: it passes it on, through
`references.libraries`, to consumers that cannot tell Zotero's libraries from a CSL file's.

So a **provider contract** is a contribution point whose owner passes what it gathers on to other components through a
service point (or a frame member) of its own; its contributors are providers, and the components on the far side see
an abstraction over them. The owner said yes to this definition, to §1 and the wiki's *Points* and *Brokers and
providers* saying it, and to each provider contract in a kit's `POINTS` naming what passes it on. It is structural:
read in the code, not judged.

It widens the term. A survey of every contribution point (the day of the amendment) found:

- **Passed on**, so provider contracts: the page's `shell.surfaces`, `shell.menus`, `shell.views`, `shell.tabs`,
  `shell.document-surface`, `shell.search`, `shell.citing`, `shell.open-link`, `shell.folder-text` and
  `kuraa.file-marks` (through `kuraa.page`, `kuraa.page.window`, `kuraa.page.files` and the frames); the host's
  `kuraa.folder-text` and `kuraa.backup-kinds`; `kuraa.format` (through `kuraa.formats`, `kuraa.document-types`,
  `shown.view`) and `kuraa.block` (`kuraa.blocks`); and the components' `references.sources`, `devices.kinds` and
  `read-aloud.voices`.
- **Partly passed on**: `kuraa.theme` (the chosen theme to the theme editor's frame, its tokens to blocks drawn) and
  `kuraa.run.tools` (`kuraa.tools`' list).
- **Kept by their owner**: `shell.popup-menus`, `shell.settings`, `shell.theme-editor`, `editor.footer`,
  `shown.places`, the host's one-answer points (`compile-folder`, `render-links`, `outside-links`, `new-document`,
  `send-back`, `draft-text`, `commit-line`), `kuraa.style`, `kuraa.language`, `kuraa.run.engines`, `.environments` and
  `.renderers` (run by the core, only their results given), `editor.plugins`, `.overTitle` and `.underTitle`, and the
  components' own (`annotations.kinds`, `files.rows`, `import.*`, `inspector.sections`, `onetext.seams`,
  `search.properties`, `marks.notes`).

So the shell is a broker of commands, as References is of libraries: a feature adding a command is a provider of
commands, and the palette, a consumer, never sees which. That empties no word: "provider" still names one relation,
contributing to a point whose owner passes it on. Each kit's `POINTS` says so beside the version (`// contribution
point, passed on by kuraa.page.window (commandList(), editorCommands())`), and the three components' contracts say it
on their tokens.

## Steps 2 and 3, as built

On `worktree-points-two-kinds`, the day the owner decided, with the amendment:

- **feature-kit**: `contributionPoint` and `ContributionPoint`, the old names (`extensionPoint`, `ExtensionPoint`)
  deprecated aliases; `servicePoint<T>(id, major)` and `ServicePoint<T>`, a frozen `{ id, version, kind: 'service' }`;
  `offer(POINT, service)` and `Offer`; and what the page and the host share to read them (`servicesByName`,
  `serviceName`, `serviceMajorProblem`). A contribution point's token is still `{ id, version }`, so nothing served
  or translated changes.
- **page-kit**: the core's page services as tokens (`KURAA_DOCUMENTS`, `_RENDERS`, `_TOOLS`, `_CODE`,
  `_PUBLICATIONS`, `_BACKUPS`, `_ROOMS`, `_FORMATS`, `_BLOCKS`, `_SYNC_STATE`), made by `coreServicePoint`, which marks
  them `always`: asked by such a token, `ctx.service` gives the service, not `| null`, as the old overloads did.
  `services` takes offers or, as before, a map of names. **host-kit**: the token overload and the host's services as
  tokens (`LINKED_DOCUMENTS_SERVICE`, `WORKSPACE_INDEX_SERVICE`, `RENDERED_SERVICE`, `DOCUMENT_TYPES_SERVICE`);
  **run-kit**'s `RUNS_SERVICE`; **prosemirror-kit**'s `EditorContext.service` overload.
- **format-kit, `kuraa.format` 4.1**: a format names no kit but format-kit (0245), so its tokens are structural there
  (`ServiceToken`, `ServiceOffer`, the same shape as feature-kit's), with `serviceToken(id, major)` to make one
  (format-pandoc's `PANDOC_PAGE`), and `FormatPageContext.service` and `FormatPage.services` take them. format-pandoc and
  format-rmarkdown, which use them, require `kuraa.format` 4.1 (the check said so); the other formats stay at 4.0.
- **The major checked**: the page and the host refuse a token whose major is not the one the manifest names (thrown,
  saying both), and leave out, saying so, an offer whose major is not the one the manifest provides. The host keys the
  core's services by their tokens' ids. `kuraa-component check` (component-test's `sources.ts`) reads a token's
  declaration (`servicePoint`, `coreServicePoint`, `serviceToken`) where the component's source is at hand, to find
  the id its manifest must name; a token imported from a built package it cannot read is left to the run-time check.
- **Kuraa's own components moved**: 114 places in 63 files ask by token, the seven offers are `offer(…)`, every point
  is made with `contributionPoint`, and the contracts' tokens say "by its service point", not "by name". A lint rule
  (`no-restricted-syntax`, over `packages/*/src` and `apps/*/src`) refuses asking by a string, offering a map of names
  and the old names; tests may still try the old forms, which are kept for components made before 0468.
- **Each token's doc comment says its kind**, as §1 asked and step 1 left to this step (done after the merge, with the
  specs it found stale): its first line opens with the point, its major and its kind (`` `references.libraries` 1.x, a
  service point: … ``; `` `shell.menus` 2.x, a contribution point and provider contract, passed on by
  `kuraa.page.window` … ``), on all 73 tokens of the kits and the contracts, so an editor's hover says it where the
  `POINTS` table is not at hand. The host's eight one-answer and backup points had none, and have one now.
- **The wiki** (*Making components*) shows only tokens and `offer(…)`, says how a format makes its tokens, and says
  the old forms still work until each kit's next major.
