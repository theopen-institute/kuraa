---
status: done
area: research
changes: [0254]
---
# 0721 · The voices in the list

> Changes [0254](0254-read-aloud-and-voices.md)'s voice list: it listed every voice of every provider; now it lists
> those of your languages, the better ones, and those you chose, and the rest are a step away.

**Status: asked for by the owner (2026-12-13); built.** The owner: *"There are way too many voices to choose from in
the menu, both from the base device and from specific providers. Inside the voice components, is it possible to specify
which of the available voices will be visible on the app?"* Told it was not, and offered the setting below, in read
aloud rather than in each voice component: *"yes, write the record and build it"*.

## What was there

Each voice source gave every voice it has, and read aloud listed them all, grouped by provider and sorted with the
document's language first (0254). Kokoro gives its 28 voices in nine languages; Cloud voices, every voice the key's
account may use (ElevenLabs: up to five pages of a hundred); a Mac, each installed voice in every language, among them
eight plain voices (Eddy, Flo, Grandma…) in a dozen languages each. Nothing was ever left out of the list, and nothing
said which voices a person wants.

## What is decided

- **The setting is read aloud's, not each voice component's.** The system's voices (a Mac's, the browser's) are no
  component's: they are the page's (`platform.speech`), and read aloud lists them beside the providers'. A setting in
  each voice component could never thin them, and they are often most of the list. So read aloud's page in
  Settings › Components has **Voices in the list**, a panel of its settings for you (`ctx.you`, `shell.settings`
  1.1), above *Where it is on*. Kokoro and Cloud voices keep no setting of their own for it. No Settings section is
  added.
- **Two rules make the list without anything chosen, each a checkbox, both on:**
  - **Only voices in your languages**: a voice is listed where it speaks one of your languages: those your browser
    asks for (`navigator.languages`), those you have chosen a voice for, and the language of the document read. A
    multilingual voice (ElevenLabs') speaks each of its languages.
  - **Only the better voices**: within a provider, a language's plain voices (quality *default*) are left out where
    that provider has an enhanced or premium voice of the language. Where it has none, its plain ones stay: a language
    is never left without a voice by this rule.
- **Then your own choices, voice by voice.** The panel lists every voice this computer has now, by provider, each
  provider folded with how many of its voices are listed. Each voice has a checkbox: ticking one the rules leave out
  lists it; unticking one leaves it out. *All* and *None* do so for a provider's voices; *Back to the rules* forgets
  your choices. Voices are named as their source names them (`host:kokoro:af_heart`, `system:com.apple…`), so a choice
  holds on each computer that has the voice.
- **Set for you, and otherwise on this device** (0669, `varies: ['device']`): each computer has voices of its own (a
  Mac's, a browser's), and a phone may want fewer. Not per workspace: the rules already follow the document's language.
- **A voice not listed is never chosen for you.** Without a voice chosen for the language, the best listed voice that
  speaks it is taken (0254's order). Only where no listed voice speaks it are all voices looked at, so a document in a
  language left out is still read. A voice you hid that was chosen before is chosen no longer.
- **The voice read with is always listed**, so the player shows what it reads with.
- **More voices…** ends the player's list: chosen, the list shows every voice until the player closes; **Fewer
  voices** goes back. A voice chosen from it is kept as the language's voice, so it stays listed while chosen.

## Built

- `packages/read-aloud/src/listing.ts`: the setting as kept, your languages, and the voices listed (pure, tested in
  `test/listing.test.ts`).
- The reader keeps the setting in what it shows (`Shown.listing`, `Shown.everyVoice`), and picks a voice from those
  listed (`pickVoice`'s pool), on starting and on Kokoro fetched.
- The player lists them, with *More voices…* and *Fewer voices*; the panel is `VoicesSettings.vue`.
- The wiki's *Read Aloud* says so.
