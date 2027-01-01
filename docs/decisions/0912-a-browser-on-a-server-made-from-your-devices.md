---
status: done
area: people
changes: [0702]
---
# 0912 · A browser on a server, made from Your devices alone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0950](0950-who-uses-a-server-from-a-browser.md) and [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-18); built.** Of the *From a browser* card in a server's own view under
Settings › You › Your servers: *"Everything else here is server configuration. I feel like this part, using the server as
a device, should go elsewhere."* Then, on the proposal: *"yes, build it that way"*.

## What was there

[0702](0702-one-holder-and-devices.md) gave two ways to make a server one of your devices, for your browsers to sign in
there with a passkey:

- in a server's own view under Your servers, a card, **From a browser**, with **Make it one of your devices…**, for the
  servers where you are the owner or an admin (asked over their pairing);
- in Your devices, **Add a device… › A browser, on a server**, by the server's address, for one where you have no role.

The same act, in two places, one of them among a server's settings, which are what it does for everyone, not what it
is to you.

## What is decided

- **Add a device… › A browser, on a server is the one place.** It lists your servers where you are the owner or an
  admin by name, the first chosen, and beneath them **Another server, by its address**, the field shown only when that is
  chosen. With no such servers, the address alone, as before. A link from a server's sign-in page
  ([0502](0502-links-to-settings-and-documents-by-id.md)) still opens it at the address, filled in. Each way is asked as it was: a server of yours
  over its pairing, another by its address; the confirm names it, and says what trusting it means.
- **The card goes from the server's view**, which keeps its workspaces, its owner and admins, its settings and Remove….
- **Another browser…** in a server device's own view under Your devices opens Add a device… there, for a new link. Asked
  again for a server already one of your devices, the server gives the key it keeps for you once more, so the act only
  vouches for it again and gives a new link: no second device.

## Not decided

- Choosing the server for **Another browser…** itself: a server device's row says not which of your servers it is, so
  the choice is made again in Add a device…. *Done in [1150](1150-ten-more-open-questions-pictures-codes-and-licences.md).*
