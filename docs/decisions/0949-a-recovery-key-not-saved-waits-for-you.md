---
status: done
area: people
changes: [0514, 0577]
---
# 0949 · A recovery key not saved waits for you, in the window

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> Builds [0577](0577-the-recovery-key-in-the-key-store.md)'s item left for later (a reminder outside Settings › You and
> the welcome), in the place [0514](0514-the-windows-row.md) keeps for what waits for you.

**Status: asked for by the owner (2026-12-20), from a list of what is worth most for least; built.**

## Why

A recovery key made on this device stays on it until you say it is saved elsewhere (0577), and while it is, losing the
device loses it too: the one way back to your identity when every device is gone (0686, 0752, 0862). Kuraa says so
twice: once in the welcome, as the identity is made, and under Your identity in Settings › You (0760), where you look
only when you go there. Someone who never opens Settings is never told again.

## What is decided

1. **The window's sign says it** (0514's *what waits for you*, at the window's lower right, or in its row along the top
   where that is drawn): **Save recovery key**, with a key, while your recovery key is on this device only; its
   tooltip the warning Settings › You gives (*Your recovery key is only on this device. Lose the device and you lose
   both.*). An update waiting comes first: one sign at a time, the other after it.
2. **Pressed, it opens Settings › You at Save it…**, opened and scrolled to: Copy recovery key and I've saved it, as
   0760 has them. Once saved elsewhere, the sign goes as Settings closes. No dialog, no new section, and nothing to
   dismiss: it is a quiet word that stays until the key is safe, as an update's does until it is installed.
3. **A link opens the same place**: `kuraa://settings?section=you&open=save-recovery` (0502's places in You).
4. **Asked of the hub** once it is known and an identity is there, and again each time Settings closes (where the key
   is saved), from the person's own state (`identity.recovery`, 0577: read from the public half, so a key store that
   is locked still says it is here). Only the device that holds the key says it: on the others, it is not theirs to
   save.

## Later

- A phone, where the window draws no such sign at its width (nor an update's): what waits for you there, in a place of
  its own, for both. *Settled by [1113](1113-notifications-kept-by-the-core-said-by-a-component.md): the notifications’ list.*
- A system notification after some days for someone who does not open Kuraa's window often (0577's other suggestion),
  should the sign prove not to be enough. *Decided against in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md): the notifications’ list has it.*
