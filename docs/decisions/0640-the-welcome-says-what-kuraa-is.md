---
status: done
area: people
---
# 0640 · The welcome says what Kuraa is, why your email is asked, and a server's account as a way of its own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0672](0672-a-quieter-welcome.md) and [0854](0854-the-welcome-in-two-parts.md).
<!-- /made -->

> Rewords [0044](0044-polish.md)'s welcome and [0386](0386-welcome-signs-you-in-from-another-device.md)'s way in for
> someone who uses Kuraa already, and gives [0611](0611-server-held-identities.md)'s server account (and
> [0620](0620-a-vault-the-server-cannot-open.md)'s vault) a place of its own there.

**Status: accepted; built.** Asked for by the owner (2026-12-11): *"The "What should we call you?" is creepy. Who is
"we"? This is somebody's own computer. Files are stored locally first and foremost, and then all syncing is peer to
peer. There's no "we". […] we need to explain properly why the email address is requested, even if it's just optional.
[…] somebody with a server-managed identity doesn't really "use kuraa on another device", but their identity is there
and they need to use that to log in."*

## What changes

- **No "we".** *What should we call you?* is gone. Where this device keeps your work (the app, which runs the host),
  the welcome opens by saying what Kuraa is: *Your writing is kept on this device. Kuraa syncs it directly with your
  other devices and with the people you share a workspace with. No account is needed: your identity is made here*
  (as 0637 makes it, when the welcome is saved). In a browser given another host, where none of that is this device's
  to say, it is left out. The fields then stand under **How others see you**.
- **Each field says what it is for**, beneath it, in the welcome and in Settings › You alike (the section's help
  sentence about name, colour and co-author, said three times, is dropped for it):
  - *Your name*: shown to other users of your workspaces and saved with your changes.
  - *Email (optional)*: saved with each change you make, in the workspace's history, so your work stays credited to
    you; left blank, you are credited by name only. This is what the host does with it: the author and
    `Co-authored-by` lines of each commit.
  - *This device's name*: so you and others can tell your devices apart.
- **Two links, one for each other way to start**, beneath *Start writing* (which makes your identity here):
  - **Sign in from another device** (was *I use Kuraa on another device*): your identity is on a device you already use;
    the three words, or the identity's line pasted, as before.
  - **Use a server account** (new at this level): *Sign in, or make an account, on a server that keeps your identity
    for you; then sign in on any device with your email and password.* It was a fold beneath the three words, so
    someone whose identity a server keeps had to say they used Kuraa on another device to find it, and someone new,
    who may make an account on a server without being invited, was not offered it at all. Its panel opens on the
    server's address at once, with *No account yet? Make one* there as before, and goes back by *Back*, not *I am new
    to Kuraa*, as someone making an account is new too.

  A first draft joined the two under *I already use Kuraa*; the owner: *"given that a user can create their own
  identities on servers without invitation, doesn't the link need to be rephrased?"*

Nothing changes in what any of it does.
