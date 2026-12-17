---
status: done
area: people
changes: [0515, 0767, 0850, 0867]
---
# 0875 · The invite dialog and the identity key's pages say less, and what helps when it is needed

> Asked by the owner (2026-12-17), of the invite dialog with a link made: *"This is waaaay too verbose. The explanatory
> text goes on and on, and noone will read it. Simplify it dramatically. Instead of presenting all this info at once,
> find ways to dish it out through error messages, if and when it is needed."* And of Move your identity key: *"The
> options … don't need explanations about the kinds of verification they'll encounter later. Both options' details
> input also have massive explanations that aren't needed. Chop them down to much less or nothing."*

## What was there

Once a link was made, the invite dialog said, in order: whom a link lets in and to share links only with people you
trust; *To join later: send them this link*; whom it lets in and until when, and where they paste it; where no server
holds the workspace, that their computer has to reach yours directly, which some networks do not allow, and that a
server gets them in from anywhere ([0867](0867-pairing-words-of-your-own-go-through-your-relays.md)), or, with a
server, that the link goes through it and is the surer way ([0850](0850-joining-through-the-workspaces-server.md));
the link; *To join right now: read them these words*; that they type the words under Add a workspace… › Invite link
while both computers have Kuraa open ([0515](0515-invite-words-at-once.md)); the words. Seven paragraphs over two
things to do, each said already by its heading or by the dialog the other person sees.

Move your identity key ([0767](0767-your-devices-as-people.md)) gave each of its two choices a line under its name,
and each choice's form a paragraph: where to find the words on the other device and what this device becomes, or what
the server keeps and that the recovery key takes it back. Add a device…, its twin, the same.

## What is decided

1. **The invite dialog, once a link is made, is a heading and a line for the link, and a heading for the words.**
   *Send them this link*, then *For one person, until …* or *For anyone who has it, with no expiry.*; the link; *Or
   read them these words, while they have Kuraa open*; the words, or **Show the words** where the link goes through a
   server (0850). Whom a link lets in, and to share it with care, is said while the link is chosen, not after. The
   link's heading is the same with or without a server: 0850's *the surer way* goes. *Built.*
2. **What may keep the words from getting through is said when they fail, not before.** Where no server holds the
   workspace and the words expire unused: *If their computer could not reach yours, a server gets them in from
   anywhere: Workspace settings › Add a server….* The joiner's dialog, once it has looked for twenty seconds, says it
   from their side: the computer that made the link needs Kuraa open, and if it is, the network may not let the two
   connect directly, which a server on the workspace gets around. 0867's paragraph in the dialog goes. *Built.*
3. **Move your identity key and Add a device… offer their choices by name alone**: *Another computer or phone of
   yours* and *An account on a server*; *Another computer or phone* and *A browser on a server*. What a choice asks
   for is seen once it is chosen. The form for the words says one line, where the other device shows them; the form
   for a server account asks for the server and nothing else, as its own page then says what it does. *Built.*

## Why

A dialog that says everything at once is read by no one, and the one line that matters at the moment of need is lost
among the others. Each thing the dialog said is still said, once, where it is needed: by the heading, by the words'
state, by the joiner's dialog while it waits, or by the server's own page. The one piece that was only there, the
network's part in a first connection, is now where a person meets it: when the words expire, and while a join looks.

## Not decided

- **Whether the joiner's dialog should know the link names no server**, and say the network's part only then. The host
  decodes the link, so it could; for now the line is said whenever looking takes a while.
