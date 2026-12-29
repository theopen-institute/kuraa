---
status: done
area: interface
changes: [0205, 0857, 1000]
---
# 1090 · Your settings asked for while they are opening

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1092](1092-a-change-the-host-has-not-taken-is-kept.md) and [1093](1093-a-change-to-your-settings-as-its-steps.md).
<!-- /made -->

**Status: found on the owner's iPhone (2026-12-29), and asked for by the owner. Built.**

After Kuraa was force quit and opened again, the iPhone showed smart punctuation on, though it was saved as off. As
Kuraa starts, the host opens your settings beside your workspaces and answers pages meanwhile. A page that asked for them
in that time was told that this host keeps none (404), which means something else: a host that is not yours. So the page
let go of the settings it last knew (0857), showed each component's defaults, and kept a change to one in that browser
alone, never sent. Once your settings were open the page asked again, and the change was gone without a word.

## What it decides

1. **The host says that it keeps none of your settings only where it keeps none.** One who asks as they are opening is
   answered once they are open. After twenty seconds, or where opening them failed, the answer is that they are not open
   yet (503), which the page takes as it takes a host not reached. *Built* (`YouKeeper.whenOpened`).
2. **Until the host has said whether it keeps them, the page goes on as before it answered**: it shows what it last knew,
   and keeps what is changed, to be sent once the host says. This held while an asking was on its way (1000), and not
   once it had failed. *Built* (`you.ts`).

## Later

- A change made while your settings are awaited from another device of yours (1018) is still kept in that browser alone
  where it is a component's setting: the host has none of yours yet, and says so. *Done in [1092](1092-a-change-the-host-has-not-taken-is-kept.md).*
- What is changed before the host first answers is kept by the page while it is open: closed before then, a component's
  setting changed is lost. *Done in [1092](1092-a-change-the-host-has-not-taken-is-kept.md).*
