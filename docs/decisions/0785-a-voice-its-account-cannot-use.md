---
status: done
area: research
changes: [0254]
---
# 0785 · A voice its account cannot use

> Changes [0254](0254-read-aloud-and-voices.md)'s player: a voice that fails no longer closes it; and a voice its
> account cannot use now is listed as such, and never chosen for the person.

**Status: asked for by the owner (2026-12-14); built.** On a free ElevenLabs plan, read aloud chose a voice that
ElevenLabs would not read with: *"The voice could not read this: ElevenLabs says your account cannot pay for this
(Free users cannot use library voices via the API…)"*. The owner: *"I'm not given the opportunity to pick a voice.
That error pops up before I can change the voice selected."* The player closed with the notice, and ▶ chose the
same voice again.

## The decision

1. **A voice that fails leaves the player open.** The reading stops, and the player stays, stopped, with its voices,
   saying above them why the voice could not read (*Choose another voice to read on.*): another chosen there reads at
   once, from the cursor, and the words go. Its × closes it. The player says it, not a notice: a warning stays until
   dismissed, at the window's foot, over the player's voices and its ×. A failure before any voice is chosen (nothing
   to read, no voice at all) is still a notice, the player closed, as there is nothing to choose there.
2. **A voice says what it needs.** A voice source's voice may carry `needs` (read aloud's `VoiceInfo`), in words:
   *a paid plan*. The player and Read aloud's list show it beside the voice (*needs a paid plan*); read aloud never
   chooses it for the person, not even where it was chosen for the language before. The person may still choose it.
3. **ElevenLabs marks its library voices on a free plan.** A voice of its Voice Library added to the person's voices
   (not `premade`, not the account's own) needs a paid plan where the key's plan is `free`. Where the key may not
   say its plan (without the User permission), nothing is marked: a paid plan's voices would be marked wrongly, and
   the open player (1) is the way out.
