---
status: done
area: process
---
# 0350 · The review's library rows, weighed

> Follows the second review of the core (3 December 2026, kept outside the repository): rows of its section 5 that
> its order (section 9) did not place. Applies the owner's rule, as [0160](0160-dialogs-menus-and-find-from-libraries.md)
> and [0161](0161-drag-and-drop-by-a-library.md) did: an established library over code of Kuraa's own, unless what the
> library costs is more than what it saves.

**Status: built.** The owner: *"yes, merge and keep going"*.

## Taken

- **A message's values read by the parser's own type guards** (feature-kit language.ts, `valuesNamed`): the walk over
  a parsed message asked its elements' kinds by number (1 to 6, 8). `@formatjs/icu-messageformat-parser`, which
  intl-messageformat is made with, says them by name (`isArgumentElement`, `isPluralElement`…) and types the tree; the
  kit names it at the version intl-messageformat brings, so no component carries more than before.
- **Bytes as text in the browser's shell, once** (apps/web bytes.ts): hex was written three times (identity.ts,
  recoveryKey.ts, present.ts) and base64url twice. Hex is now `@noble/ed25519`'s, which the shell signs with already
  (and which refuses what is not hex, where the copies read any text as bytes); base64url is written once.
  `@scure/base`, which the review named, is not in the tree, and the browsers' own (`Uint8Array.prototype.toBase64`)
  are too new for the macOS webviews the desktop app runs in.

## Weighed and not taken

- **lru-cache for the capped maps** (ten of them, each forgetting its oldest entry past a number:
  `if (m.size > MAX) m.delete(m.keys().next().value!)`): each is one line, and lru-cache would be a dependency of four
  packages, two of them components, to save one line each. The runner's environment check (an answer kept 10 seconds,
  one check at a time, the last answer shown while the next is made) maps onto lru-cache's `fetchMethod` and
  `allowStale`, but is 20 lines that say what they do: about ten saved for a new dependency.
- **@vueuse/core's useClipboard**: the seven places that copy to the clipboard each call `writeText` once and show
  their own "copied"; none has the fallback the review counted, and two are components that would take @vueuse/core
  as a dependency of their own.
