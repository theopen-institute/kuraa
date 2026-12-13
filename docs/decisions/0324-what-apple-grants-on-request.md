---
status: done
area: apps
---
# 0324 · What Apple grants on request: multicast and the device's name

[0221](0221-a-host-on-phones.md)'s step 8 left two things to Apple, each an entitlement it grants an app only once
asked, by the team's Account Holder, with a reason it accepts:

- **Multicast** (`com.apple.developer.networking.multicast`): finding your devices on the local network. Kuraa's
  devices say where they are by UDP multicast (0050, `lan.ts`), so two of them sync with no internet at all, at home,
  in an office, on a plane. An iPhone app may not send or receive multicast without it.
- **The device's name** (`com.apple.developer.device-information.user-assigned-device-name`): the name its person
  gave it. Without it iOS tells an app only *iPhone* or *iPad* (0291), so a person's devices are listed under a name
  that does not tell two iPhones, or their iPhone and their partner's, apart. **Withdrawn, not asked:**
  [0332](0332-a-device-named-by-its-person.md) has the person name the device in Kuraa as it first starts there, on
  every device.

**Status: built; multicast granted by Apple and on in the app (2026-12-06).** The owner (2026-12-04): *"Let's get started on
multicast and device id permissions."* Then, the same day, the device's name given up for 0332: *"Instead of
Requesting a Device Name, can we ask users to input their device name on registration, and allow them to edit it from
settings? … This seems like a better privacy model anyway."*; and *"I have requested multi-casting from apple."* Then (2026-12-06): *"apple has approved multicasting for ios. activate
it"*: `GRANTED.multicast` set in `apps/ios/build.mjs`. The *Kuraa iOS App Store* profile, made before the grant, lacks
the entitlement, so an archive signed with it fails until it is made again and put in `IOS_APP_STORE_PROFILE` (the
Account Holder's: the API key here is of the Developer role, which makes no App Store profiles). Made again the same day
(same certificate, `com.apple.developer.networking.multicast` in it) and put in `IOS_APP_STORE_PROFILE`.

## In the app, once granted

- **`apps/ios/build.mjs`** puts each in the app's entitlements once it is in `GRANTED` (`multicast`; `device-name`
  until 0332),
  or named in `KURAA_IOS_GRANTED` to try one before. Not before: a signed build asking for an entitlement no profile
  has fails. Once Apple grants one, it is set there, and the App Store profile is made again (it has it then), and put
  in the release environment's `IOS_APP_STORE_PROFILE` (0308); a build for your own iPhone (`--device`) has Xcode make
  its profile again by itself.
- **Multicast:** nothing else. The phone's host already runs `lan.ts` as a computer's does (it finds no one while
  iOS refuses multicast), and the app already says why it uses the local network (`NSLocalNetworkUsageDescription`:
  iOS asks the person, the first time). That `lan.ts` works under Bare was not known: `bare.test.ts` now joins a
  computer's workspace and syncs with it over the local network alone, a DHT out of reach, under Bare, as
  `peers.test.ts` does under Node. It does.
- **The device's name** (withdrawn, 0332): the app gives the host `UIDevice.current.name`, *iPhone* or *iPad*, until
  its person names it.

## What to send Apple

Each by the Account Holder of the team (329R5JWLNS), signed in at developer.apple.com, for the App ID `org.kuraa.ios`.
Once granted, it shows among the App ID's *Additional Capabilities*.

### Multicast networking

At developer.apple.com/contact/request/networking-multicast:

> Kuraa is a writing app whose workspaces sync directly between a person's own devices, and those of the people they
> share a workspace with: peer to peer, end-to-end encrypted, with no server of ours in between. It runs on macOS,
> Windows and Linux, and now on iPhone and iPad.
>
> To sync with no internet connection (at home, in an office, on a plane's network), devices find each other on the
> local network. Each sends a small UDP announcement to the site-local multicast group 239.255.77.77, port 48776, with
> a TTL of 1: "a device listens on this TCP port", tagged with a keyed hash made from the workspace's secret, so that
> only a device of the same workspace can tell it is theirs and no other device learns which workspace it is. A device
> that hears a tag of its own connects to the sender over TCP (Noise-encrypted) and syncs. Announcements are sent when
> the app starts, when its network changes, and when it looks for a device it misses, and in answer to a device that
> asks; nothing else is sent by multicast.
>
> The protocol is Kuraa's own, the same on every platform, so the iPhone app finds the person's Mac or PC as they find
> each other; it is not Bonjour. Without the entitlement the iPhone app syncs only through the internet, and not at all
> on a network without it.

### The user-assigned device name (withdrawn: not sent, 0332)

Kept for the record. At developer.apple.com/contact/request/user-assigned-device-name:

> Kuraa syncs a person's writing between their own devices directly. Each device is shown by name in the app: in its
> Devices list on the person's other devices, and to the other members of a workspace the person shares (who is
> online, which device a change came from). Today the iPhone app can only name itself "iPhone", so a person with an
> iPhone and an iPad, two iPhones, or an iPhone among a family's devices cannot tell them apart without renaming each
> by hand.
>
> With the entitlement, the app takes the name the person gave the device as its name in Kuraa when the device is
> first set up; the person can change it in the app at any time. The name is kept in the person's workspaces, as each
> of their devices' names is, and goes where they do: to the person's own devices, to the members of workspaces they
> share, in the invitations they send, and to a backup of theirs if they set one up. It is not sent to us or any
> third party, and not used for tracking, analytics or advertising.

## Tested

`bare.test.ts`: the host under Bare finds a computer's workspace on the local network with no DHT to reach, joins it
by an invite link, and the two sync both ways. `node apps/ios/build.mjs --check` with both named in
`KURAA_IOS_GRANTED` (before 0332): the app builds with them. Not tried on an iPhone: it could not be, until Apple granted multicast (2026-12-06); next with a `--device` build.
