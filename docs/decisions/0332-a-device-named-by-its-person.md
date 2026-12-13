---
status: done
area: people
---
# 0332 · A device named by its person, as Kuraa first starts on it

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0386](0386-welcome-signs-you-in-from-another-device.md) and [0464](0464-offered-from-devices-still-about.md).
<!-- /made -->

[0324](0324-what-apple-grants-on-request.md) asked Apple for an iPhone app's way to the name its person gave the
device ("Ada's iPhone", not "iPhone"). This takes its place: the person names the device in Kuraa, as Kuraa first
starts on it, with a suggestion to take, and renames it in Settings › You.

**Status: built.** The owner (2026-12-04): *"Instead of Requesting a Device Name, can we ask users to input their device
name on registration, and allow them to edit it from settings? We can make sensible suggestions. This seems like a
better privacy model anyway."* The device-name request to Apple is withdrawn (0324); multicast is still asked.

## Why

- **The person says what they mean to.** The name iOS keeps is often a full name ("Ada Lovelace's iPhone"), and goes,
  in Kuraa, to everyone in each workspace the person shares. Asked, the person gives the name they want seen.
- **One way on every device.** A computer's name was its host name (`ada-mbp-2`), slugged: no better than *iPhone*.
  Every device now gets the same question, and the same place to change the answer.
- **Nothing to wait on Apple for**, nor an entitlement to keep in each profile.

## What it does

- **Welcome to Kuraa** (the dialog shown while you have no name yet), where this device runs the host (the desktop
  app, the phone app, `pnpm dev`; not a page signed in to a server, which is not the server's owner), asks *This
  device* under your name. Its value is a suggestion, your first name and the device's kind (`Ada’s iPhone`,
  `Ada’s Mac`, `Ada’s PC`; the kind told from the page's user agent, an iPad by its touch screen), following your
  name as you type it until you change it. Start writing gives it to the hub.
- **Settings › You** has *This device* under your name, colour and email, where this device runs the host: saved as
  it is changed. A device not yet named shows what its workspaces call it now. (It offered the suggestion too, *Call
  it “Ada’s Mac”*, until the owner dropped it on 2026-12-08: the suggestion is the welcome's alone.)
- **The field's label** says who sees the name: *This device’s name, seen by everyone in your workspaces*, with no
  line under it (owner, 2026-12-08; it was *This device*, with *What your other devices, and everyone in your
  workspaces, call this one.* under it).
- **Renamed in a workspace's Devices** (or a member's view of you), the device is renamed in all of them: the rename
  goes to the hub.

## How

- **The hub's settings keep it** (`Settings.deviceName`, at most 60 letters; null until chosen). It is the device's,
  not a workspace's or yours (your other devices have names of their own), and not synced among your devices (0205).
- **`GET /hub/api/device`** says it (`{ name, chosen }`; what the workspaces call it while not chosen), **`PUT
  /hub/api/device`** sets it, the owner's alone (`mayOwn`). Setting it saves it, then renames the device at once in
  every workspace open and in your settings' store (0205), each telling its devices as a rename in Devices always
  has (`Peers.rename`). A workspace not open takes it as it opens (`PeerOptions.deviceName`, applied by
  `PeerNode.start` where the workspace's name differs), and a workspace joined or copied is joined under it.
- **`PUT /hub/api/settings`** (Settings › Host) never changes it: the page's settings, loaded before a rename, would
  undo it.
- **`POST /api/peers/name`**, a workspace's rename, goes to the hub where the hub keeps settings
  (`HostOptions.renameDevice`); a host without (a server started with flags) renames its workspace alone, as before.
- **A name as the person wrote it.** A device's name was slugged everywhere (`remoteName`: `Ada’s iPhone` became
  `ada-s-iphone`), as it named a git remote too. The name is now kept as written, its control characters and runs of
  spaces cleaned (`deviceLabel`), at most 60 letters; the remote's name is slugged from it where one is made, as it
  already was on the receiving side. Names were already plain strings everywhere they are sent and kept.
- **The phone** gives the host `UIDevice.current.name` (*iPhone*, *iPad*) as the name until its person gives one, as
  before; the entitlement is gone from `apps/ios/build.mjs`'s `GRANTED`.

## Not done

- A device already set up is not asked: it keeps its name until renamed in Settings › You. *Decided against: a device keeps its name until renamed in Settings › You.*
- A server's name stays its flags' or its computer's; its owner renames it from a workspace's Devices as before. *Done in [0638](0638-a-servers-settings-from-the-app.md).*

## Tested

`hub.test.ts`: the device named through the hub is renamed in an open workspace, kept in the settings, taken by a
workspace opened after, and not undone by a save of the hub's settings. `deviceName.test.ts`: the kinds and the
suggestion. `app.spec.ts`'s first start: the welcome's *This device*, its suggestion from the name typed.
