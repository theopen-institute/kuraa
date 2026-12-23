---
status: done
area: people
changes: [0672, 0640]
---
# 0854 · The welcome in two parts: someone new, and someone who already uses Kuraa

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0930](0930-fewer-words-everywhere.md), [1002](1002-a-testers-reports-of-21-december.md) and [1014](1014-a-line-earns-its-place.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-16); built.** It changes [0672](0672-a-quieter-welcome.md)'s links and
their words, and [0640](0640-the-welcome-says-what-kuraa-is.md)'s welcome, which showed the ways in beside the
questions.

The owner: *"These buttons aren't clear to people unfamiliar with the program. Let's split the window into two modes.
The default is creating a new account, with all the boxes up to cursor color, but underneath the start writing button
give the option to use an existing account. There, give the three options, but explain them more clearly."*

## Decided

- **The welcome opens on someone new**: what Kuraa is, *How others see you*, your name, email, this device's name and
  cursor colour, and **Start writing**. Beneath it one link, **I already use Kuraa** — *Sign in with another device,
  your recovery key or a server account.* — shown where any of those ways is offered.
- **I already use Kuraa** is a part of its own, in the questions' place: *Use Kuraa as you already do*, a line saying
  that your identity comes to this device with your name, settings and workspaces, then each way in, said plainly for
  someone who does not know Kuraa's words:
  - *Sign in from another device* — Kuraa is on another computer or phone of yours, and you have it with you; it
    shows four words to type here.
  - *I have my recovery key* — none of your other devices is at hand, but you saved your recovery key; your work comes
    back from your servers, or from the people you share workspaces with.
  - *Use a server account* — you made an account on a Kuraa server, which keeps your identity key; you sign in on its
    page with a passkey.
  - *Continue as someone already on this computer* (0672's *Use an identity already on this computer*) — Kuraa here
    already knows these people; choose your name to carry on as you left it. Still last.
  
  **I am new to Kuraa** leads back to the questions. A way opened goes **Back** to this part, not to the questions.
- **A sign-in link naming a server** ([0642](0642-people-added-by-a-servers-owner.md), [0643](0643-passkeys-not-passwords.md)) opens its way at
  once, as before; Back from it reaches this part.
- 0672's rule of no words beneath the fields stands: the longer words are on the second part, where someone who
  chose it reads them.
