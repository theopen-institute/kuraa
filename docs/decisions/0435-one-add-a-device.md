---
status: done
area: people
changes: [0433]
---
# 0435 · One Add a device…, and a lost device said plainly

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0454](0454-one-place-holds-your-identity.md) and [0707](0707-four-holes-in-the-identity-closed.md).
<!-- /made -->

> Asked by the owner (2026-12-06), looking at Settings › You › Your devices: *"Why are add a device and approve a
> browser different dialogs? Aren't they fundamentally equivalent processes?"*, then, shown the answer below: *"keep
> one Add a device… entry and make the choice inside it"*. And of Remove…'s checkbox: *"Make this language more
> strident than 'It may be in someone else's hands'… in red text. Make sure there's an additional warning."* Changes
> [0433](0433-your-devices-and-a-device-removed-comes-back.md) (Settings › You's devices, Remove…).

**Status: decided by the owner (2026-12-06); built**, with the recovery in the same dialog (below).

## One entry, the choice inside it

To the person, adding a computer, a phone or a browser is one act: somewhere else to use Kuraa as yourself. 0433 left
it as two entries, **Add a device…** and **Approve a browser…**, which named the mechanism, not the act, and which
even start from opposite ends: for a computer or phone, this device shows the words and the other types them; for a
browser, the browser shows the words and this device types them. So one had to know which mechanism was meant before
knowing where to start.

Now **Add a device…** alone, its subpanel asking first *Where you will use Kuraa*:

- **Another computer or phone** (chosen at first, the usual): as before (0171), your identity copied, or shown as
  three words. *It takes your identity from this device, and is as much you as this one.*
- **A browser, on a server**: as before (0170, [0172](0172-sign-in-codes-as-words.md)), the server's address and the
  four words its sign-in page shows. *The server keeps a key of its own for you, never your identity.*

The two mechanisms stay, as they differ for good reasons: a server must not hold your identity (0170), so a seat's key
is vouched for, not given it; a computer or phone takes the identity, so it can remove devices and recover you, which
a vouched key could not; and a browser page cannot reach the DHT, so its code goes over the server's HTTPS. 0170's
approving another computer by vouching, without copying, is still for later, and a separate question of trust.

Directions written as *Settings › You › Add a device… › Show as words* stay true, the computer-or-phone choice being
the first. The server's sign-in page now says *Settings › You › Add a device… › A browser, on a server*.

## Lost or stolen, in red

Remove…'s checkbox, *It may be in someone else's hands*, now says **This device is lost or stolen. Block it from
accessing your workspaces in the future.**, in red (the theme's red, `--tok-deleted`, not `--warn`'s orange, which
every Remove button wears). Ticked where your identity is not on this device, a warning under it begins, in red, **Warning: this alone does not shut it out for
good.**: each workspace gets a new secret, but the device still holds your identity, so whoever has it can sign in as
you again; recovering your identity, with the recovery key, is what blocks it for good. The message after removing
says so too. Where your identity is here, it is recovered in the same act (below).

## Blocked, then recovered, in one act

Asked, *"If this is the way it works, the next step should be to initiate an identity recovery. How can we facilitate
that?"*, and shown the plan below, the owner: *"Yes, build it that way"*.

Where your identity is on this device, ticking *lost or stolen* turns the dialog into one act, **Block ⟨device⟩ and
recover my identity**:

- **The recovery key.** Used without asking where it is still on this device (`recovery: 'here'`,
  `PersonShell.recoveryLine`); else pasted. It is checked to be your identity's (`previewRecovery`) before anything is
  done, so a wrong one leaves the device as it was.
- **Your other devices**, listed by name, ticked: kept as yours, they go on syncing. One unticked, doubted too, is
  dropped with the lost one. Not every key by default: dropping all of them stops every device of yours syncing until
  each signs in again, what 0433 was written against, and the device lost is known.
- **Then** the device is removed as before (its key revoked, new secrets), and your identity recovered with the lost
  device's key and the unticked ones dropped (`recover`). Recovery failing after the block says so and offers to try
  the recovery again.
- **It ends** with the new recovery key made here, **Copy recovery key** and **I've saved it**, and your devices kept:
  they keep syncing, and sign in again once to add, remove or recover devices.
- **No recovery key**: the button reads **Block ⟨device⟩ only**, and the warning says, in red, that nothing can stop
  whoever has the device from acting as you.

Whoever recovers an identity first keeps it, and the recovery key stays on the device that made the identity until it
is saved elsewhere: a lost device may hold it. So recovery is offered at once, not as a step left for later.

Where your identity is not on this device (a browser seat, 0170), nothing here can recover it, and the warning still
says to recover it from Settings › You on a device that has it.

The owner's words were *"Permanently block it from accessing this workspace"*; two were changed to keep the label
true. *Permanently*: what is done is not permanent while the device holds your identity, and the warning says what
is. *This workspace*: removing a device of yours takes it out of all your workspaces.
