---
status: done
area: people
changes: [0753]
---
# 0759 · Recovery options, asked in a dialog

**Status: decided by the owner (2026-12-14), from Settings › You as 0753 §4 built it; built.** The owner found the
section *"pretty clunky and confusing, all these yes/no choices. They don't seem to do anything. The functionality
seems coherent, but if questions are meant to guide workflow it should happen in a dialog. Not all of this information
needs to be directly on the settings page at all times."*

## Why

0753 §4 put its three questions in Settings › You itself, folded under *Something wrong with your identity?*. Opened,
the page held two Yes/No pairs one under the other, each answer only showing more words or a field further down, and the
recovery panel beneath them. A Yes or No that changes nothing near it reads as a button that does nothing, and a
diagnosis on the page leaves its questions there for good, beside your devices and your recovery key's state. The
recovery key's state was itself two sentences, there at all times.

## Decided

- **Settings › You says who you are and your recovery key's state, short**: *You keep your recovery key: Kuraa no longer
  has it.*, with how it came to you and what it is for in its (?). Then a button, **Recovery options…** (0753's
  *Something wrong with your identity?* read as a diagnosis of the person: *"that's a terrible thing to say"*; not
  *Manage identity*, as it holds only recovering from a loss).
- **The button opens a dialog** (`IdentityTroubleDialog.vue`) of two steps, *Back* and *Cancel* on each:
  1. **What happened?** (the dialog titled *Recovery options*) One choice among three, each saying when it is yours, in place of 0753's questions in turn:
     *A device of mine is lost or stolen* (remove it, so it can no longer act as you); *Someone else may have my
     identity* (with your recovery key, a new key for it); *My identity is lost for good* (no device or server keeps it,
     no recovery key). **Next.**
  2. **What it does**, there in the dialog:
     - a lost device: your other devices, each with **Remove…**, opening the remove dialog (0433, 0435), which blocks
       one that kept your identity and recovers it in one go;
     - someone else may have it: the recovery panel (0753 §1);
     - lost for good: what follows said (0752), first that your identity works here where it does, and **Sign out and
       make a new one** in the dialog itself, no second dialog asking again.
- **Renew…** (0702) and the removed banner's **I have my recovery key** open the dialog at the recovery, without a way
  back to the choice.

## Steps

1. The dialog, the button and the shorter recovery line; the spec and the wiki. *Built.*
