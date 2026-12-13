---
status: done
area: components
---
# 0344 · What a component's author writes, checked by zod and published as JSON Schema

> Follows the second review of the core (3 December 2026, kept outside the repository): step 2 of its section 9,
> "zod for manifests, themes, language packs and server bodies, with published JSON Schemas", and its section 5 row on
> hand-written shape checks. Interprets [0333](0333-manifests-for-kuraas-own-components.md) (every package of Kuraa's
> own has a manifest) and [0196](0196-components-from-elsewhere.md) (the contracts a manifest names). Departs from the
> review on the server's bodies and on where themes' and language packs' checks live.

**Status: built.** The owner: *"yes, merge and go on to step 2"*.

## Why

A component's code has a schema already: the kits' `.d.ts` files, which an author's editor reads. What an author writes
as data had none outside the host: a manifest (`"kuraa"` in package.json), a theme, a language pack, and a workspace's
`.kuraa/features.json`. Each was checked by hand-written code, and an author learned its shape from the messages it
refused them with. Goal 1, that third parties can add every kind of component, needs that shape published, as JSON
Schema, which editors, CI checks and other languages read.

## What is built

- **A manifest is checked by a zod schema** (packages/host/src/manifest-schema.ts), in place of 30 lines of `typeof`.
  Its messages are those the hand check gave, so an author is told the same. The rules a schema cannot state stay in
  code beside it: an id without a publisher only for Kuraa's own packages, and each contract checked against what
  this host speaks (`CONTRACTS`, moved here).
- **Four JSON Schemas are published** in the test kit, `@kuraa/component-test/schemas/`: `component-manifest`,
  `theme`, `language-pack` and `workspace-features` (`.schema.json`, draft 2020-12). `pnpm schemas` writes them; a
  test fails while one committed is not as the code makes it, so they cannot drift.
  - The manifest's is made by `z.toJSONSchema()` from the schema the host checks with, the contracts' names and
    versions added from `CONTRACTS`.
  - A theme's and a language pack's are made from the kit's own tables (its colours, fonts, sizes, marks and limits)
    and its patterns, newly exported for this: `THEME_PATTERNS`, `LANGUAGE_PATTERNS`. The kit's checks read the same
    tables, so a list changed once changes both.
  - `features.json`'s says what the host reads: by feature id, an object with `on` and the feature's settings.
- **A theme may name its schema**: `"$schema"` at its top, for an editor, is no longer refused. A language pack's
  extra keys were never refused.

Every manifest, theme and language pack in the repository, and the owner's workspaces' `features.json`, pass their
schemas; the fixtures the host refuses for what a schema cannot see (a theme's colours illegible on its backgrounds)
pass too, as they should.

## What is not done, and why

- **Themes and language packs keep their hand checks, in the kit.** Whatever a kit depends on, every component depends
  on (the review's section 4): zod in feature-kit would be in every format and feature. And the checks say more than
  a schema: a theme's text, warnings and accent legible on each background, the fonts it brings named by its fonts and
  never the interface's, no family named as the app's own; a pack's locale in its canonical form. So a file a
  schema passes may still be refused; one it refuses always is. *Decided against: zod in feature-kit would be in every component, and the hand checks say more.*
- **The server's request bodies stay as they are.** Its 15 routes that read a body (packages/server/src/web.ts) check
  each field where it is used, and the order is part of the behaviour: a sign-in forgets the challenge it was asked
  before it looks at the answer, and an answer that does not parse is "This took too long: start again", not a 400 of
  its shape. Passkey answers are typed and checked by SimpleWebAuthn's verifier. A schema in front would change those
  answers and add little: nothing of them is published, and the casts it would remove are each followed by a check. *Decided against: a schema in front would change the answers and add little.*
- **Run components' checks** (components.ts) check JavaScript objects, functions among them, not data: a JSON Schema
  of them would say nothing an author's types do not. *Decided against: a JSON Schema would say nothing the types do not.*
- **Peer messages and a run's record** (outputs.ts `readRun`), which the review's row also names, are not what an
  author writes; they are left to [0249](0249-what-the-audit-leaves-open.md)'s list. *Decided against: not what an author writes; left to 0249's list.*
