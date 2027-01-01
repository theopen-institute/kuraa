---
status: done
area: apps
changes: [0051, 0925, 0944]
---
# 0964 · Looking for updates can be turned off, and Kuraa's source is linked

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) and [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).
<!-- /made -->

> Builds [0051](0051-the-app-updates-itself.md)'s item left open (*a setting to stop looking for updates*) and
> [0707](0707-kuraa-under-the-agpl.md)'s (*source offered from the app*). Changes when the catalogue
> ([0944](0944-components-released-on-their-own.md)) and a component's repository
> ([0925](0925-your-components-from-a-git-repository-or-a-zip.md)) are looked at: not on their own where looking is
> off. Adds a line to Settings › Acknowledgments ([0267](0267-acknowledgments-in-settings.md)).

**Status: asked for by the owner (2026-12-20)**, as two small open items to build together. Built.

## Looking for updates

Each look asks GitHub (or the host a build names), which sees the computer's address. The desktop app looked a minute
after starting and every four hours, and the hub read Kuraa's catalogue of components once a day, with no way to stop
either.

1. **One switch for the device**, in Settings › This computer, a card of its own under Battery and data: **Look for
   updates automatically**, on unless turned off. What it asks, and of whom, is behind its (?). Kept at once by the
   hub, as what the device saves is (`lookForUpdates` in its settings, `GET` and `PUT /hub/api/update-looks`): no Save,
   nothing opened again. The owner's alone.
2. **It covers everything that looks on its own.** 0944 did not say whether a setting should cover the catalogue, and it
   asks GitHub as the app's updater does, so the one switch covers both, and the repositories of components added from
   one (0925, looked at as Settings › Components opens). Off:
   - the app does not look after starting, every four hours, or when a device of a workspace runs a newer Kuraa
     (Devices still says *newer kuraa*);
   - the hub reads the catalogue it has kept and fetches none, nor newer versions of Kuraa's components;
   - a component's repository is asked only by its **Check for updates**.
3. **Asking still looks.** **Check for Updates…** in the app's menu looks for the app's release as before, and now has
   the hub read the catalogue too (`lookNow`), whether the switch is on or off. Download Now and Update Anyway go on as
   they did.
4. **One look is kept: when Kuraa cannot start.** The app then looks for a release that starts (0145), whatever the
   switch says. There is no host to ask then, and no menu to ask from; a copy that could not start would otherwise stay
   so until replaced by hand. The (?) says it.
5. **Several people on one device** (0479): each person's hub keeps their own choice and reads the catalogue by it. The
   app is everyone's, so it looks only where no one signed in has turned looking off (the host's `looks`). Where the
   host cannot say (not running, or older), the app looks, as before.
6. **Shown where something looks**: in the desktop app, and on a hub that reads the catalogue (a `kuraa` host with a
   Components folder), with words for each. Not on a phone, which looks for nothing, nor on a server's page: a
   server's own looking is its operator's (0052, 0951).

## Kuraa's source

Kuraa's own servers need not offer their source (section 13 asks it of a *changed* Kuraa), but a link says it plainly
to anyone using one.

1. **In Settings › Acknowledgments**, above the projects Kuraa rests on: *Kuraa is open source too, under the GNU
   AGPL.* **Source code**, which opens the repository in the browser, as the projects' links do.
2. **On a server's sign-in page**, beneath every screen of it (signing in, making an account, the account's page):
   *Kuraa's source code*, quiet. Signed in, the app's own Settings has the line above. A server has no other page with
   a footer.
3. **One address, named once** (`@kuraa-writer/kernel/source`: `KURAA_SOURCE`, and `KURAA_LATEST_RELEASE` for the
   sign-in page's *Get Kuraa*).

## Later

- A server's own looking (0951: every six hours, whether or not it updates itself) cannot be turned off. It would be a
  setting of the server's, with *updates* in its view (0638).
  *Done in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).*
- A changed Kuraa run for others must offer *its* source: the link is Kuraa's repository, with no setting for another
  address. *Done in [1154](1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md).*
