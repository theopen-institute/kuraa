---
status: done
area: people
changes: [0170, 0870, 0913, 0643]
---
# 0947 · Signing in by the situation you're in, and no word passkey

**Status: asked for by the owner (2026-12-20); built.** Looking at kuraa.theopen.institute's sign-in page: *"First time
here doesn't really make sense unless somebody is completely new to the application … What exactly is the 'I have an
account here' anyway? People are confused by passkeys. What they'll know is that their computer remembers their
login."* On the proposal: *"yes, build it, and drop passkey from the You page too"*, and of the line under the heading,
*"kuraa.theopen.institute holds your keys and acts as you while you use it. Sign in only if you trust it"*: *"If people
are trying to login to the website with their account, we can assume they do … people don't get what 'holding keys'
and 'acting as you' mean."*

## What was there

The first screen sorted people by how their identity is kept, not by where they are: **Sign in with a passkey**, then,
under *First time here?*, **I use the Kuraa app** (a browser's first sign-in by a link from the app), **Make an account**
(0913) and **I have an account here** (an account's passkey, the first time in this browser, or one made by mail). The
last existed only because Sign in refused an account's passkey that had not yet signed a browser in: the server knew
whose it was, and answered *Sign in under "I have an account here"*. And *First time here?* meant *first time in this
browser*, which reads wrong to someone who has used Kuraa for months.

## What is decided

1. **Three situations.** *This computer remembers me*: one **Sign in**. *It doesn't know me yet*: a link, **This computer
   doesn't know me yet**, to **Email me a code** (where the server keeps accounts) and **Use the Kuraa app**, which covers
   a new computer, a passkey lost and one never made here. *I'm new*: **Make an account**, alone under *New here?*, only
   where the server keeps accounts. *Built.*
2. **Sign in takes an account's passkey too.** `/auth/api/signin/finish`, given an account's passkey with no server
   device's passkey signing in by it (or one that does not open it), signs the browser in by the account, as
   `/account/passkey/used` with `browser` does. As it lends the identity's key, only with user verification: used
   without it (Sign in asks it *preferred*), it answers `account`, and the page asks for the passkey again by
   `/account/passkey/use`, which requires it. A platform authenticator verifies anyway, so in practice once. *Built.*
3. **An address with an account, given to Make an account**, signs in to it there (its passcode proves it, as Email me a
   code's does), not sent back to another button. *Built.*
4. **No word passkey** on the page or Settings › You: *Your computer remembers you. It asks for your fingerprint or
   password.* under Sign in; a passkey made is *Remember this computer*; the list is *Remembered on*, each *Forget…*;
   **Remember another computer…**; *Confirm it's you*; *code*, not *passcode*. The browser's own dialog still says
   passkey, which the line beneath Sign in has prepared. The server's admin settings say *signs in a new computer* for
   passkeys by mail; their accounts' line still counts passkeys, for the admin. The wiki and the command line's help
   keep the word, as reference. *Built.*
5. **The trust line goes** from the sign-in page (0870's step 1 as it was said there): someone signing in to a server
   has chosen it. What it means is said where the choice is made: the app's *Make … one of your devices? Whoever runs it
   can then read your settings and credentials, and act as you in your workspaces.*, as before; making an account is
   that choice for an account. The trust model is unchanged. *Built.*
6. **This is a shared or public computer** is *Not my computer*, beneath Sign in, its effect said once ticked: *Nothing
   is remembered here, and you're signed out after 30 minutes unused. Sign in with your phone.* *Built.*
