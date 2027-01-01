---
status: done
area: apps
changes: [0131]
---
# 0244 · Kept in the menu bar

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0893](0893-started-again-in-its-own-dock-tile.md).
<!-- /made -->

> Changes [0131](0131-closing-says-so.md) (closing the window quits the app) where the person asks
> for it; follows [0047](0047-browser-equals-desktop.md) (a browser on this computer is as much the
> owner as the desktop app) and [0136](0136-what-a-review-of-the-whole-application-found.md) (one app
> on one data folder).

**Status: built.** The desktop app can stay running in the menu bar (a Mac's), the notification area
(Windows) or the system tray (Linux), with its window closed. From there it opens its window again, or
your workspaces in the browser you use.

The owner asked whether Kuraa could "live 'always on' in the menu bar of macos or windows or linux.
The application could also be started from there, or it could direct the user to open the host's url
in a browser of their choice", and, told what it would take, to build it.

## Why it fits

The window was already one client of the hub among others: the shell runs the hub in a process of
its own (0127), the hub serves the web client, and a browser on this computer with its access code
has everything the window has (0047). Keeping the hub running without the window, and showing it in a
browser, needs nothing of the hub, the host or the client. What it needs is in the shell, and one
thing in the desktop host: an address that lasts.

## What is decided

- **A setting, off at first: Keep Kuraa in the Menu Bar** (*Keep Kuraa in the System Tray*
  elsewhere). It is in the app's menu, after Settings… (in File, before Settings…, on Windows and
  Linux), and in the icon's own menu. It is kept with the app's data, in `menu-bar.json`, by the shell.
  It is not in the Settings window: the window is the client's and shows the same in a browser, where
  there is no menu bar (as Check for Updates… is the app's alone).
- **While it is on, closing the window hides it.** The hub runs on: workspaces keep syncing with other
  devices, and a browser keeps working. **Quit** (⌘Q, File › Quit, the icon's *Quit Kuraa*) still
  quits, saving and committing first as 0131 says. Closing the window while quitting is still Quit Now.
  On a Mac the app leaves the Dock and the app switcher while its window is hidden, and comes back with
  it. The window is hidden, not closed, so it shows again at once, as it was.
- **The icon's menu:** *Open Kuraa*; *Open in Browser*; *Settings…* (the window, then Settings);
  *Check for Updates…*, which becomes *Restart to Update* once an update is downloaded; *Open at
  Login*; *Keep Kuraa in the Menu Bar* (ticked, to turn it off); *Quit Kuraa*. On a Mac the icon is
  the app icon's drawing alone, a template the menu bar colours (`icons/tray.png`, drawn by
  `icon/make-tray-icon.py`). Elsewhere it is the app's icon. On Windows a click opens the window and
  the right button the menu, as its tray icons do.
- **Open in Browser** opens the hub's address with its access code in the link
  (`http://127.0.0.1:<port>/?token=…`), in the default browser. The page takes the code out of the
  address bar and keeps it for that address (`apps/web/src/shell.ts`, the client's `settings.ts`), so
  the address alone works from then on, bookmarked or typed.
- **The hub's address lasts.** It listened on any free port with a new access code at each start. The
  desktop host now keeps both in `hub-address.json` with the app's data, readable by this user alone
  (`apps/tauri/src/address.ts`): the first start takes any port and makes the code; later starts use
  them again. A port another program has taken since is left for any free one, which is kept from then
  on. The port is checked before the hub starts, as the hub opens every workspace before it listens.
  This holds whether or not the app is kept in the menu bar: the window learns the address from the
  hub either way, and a browser opened once keeps working after a restart.
- **Open at Login** starts Kuraa at login with `--background`: in the menu bar alone, its window hidden
  until asked for. It is a LaunchAgent on a Mac, the registry's Run key on Windows, and an XDG autostart
  entry on Linux (the AppImage's own path, not where it is mounted), all through Tauri's autostart
  plugin. It is offered only with the person's own data (not with `KURAA_USER_DATA`: tests,
  `pnpm try`), and turned off with Keep Kuraa in the Menu Bar, as it only starts in the menu bar.
  Without the menu bar setting, `--background` is passed over and the window shows.
- **A restart shows the window as it was.** Restarting to update starts the app again with the
  arguments it was started with, `--background` among them after a start at login. So the shell tells
  the next start whether the window showed (`KURAA_WINDOW`), and that wins over the flag.
- **Started again, the app shows its window** (0136 brought the window forward; now it also shows a
  hidden one). So a desktop that shows no tray, such as GNOME without an extension, still has a way
  back to a hidden window: opening Kuraa again.
- **Linux: only where the tray's library loads.** The tray needs libayatana-appindicator (or
  libappindicator). The tray crate panics without it, and the app is built to abort on a panic. The
  shell tries to load it first and offers the setting only where it loads. The `.deb` and `.rpm`
  recommend it, not require it, as its package's name differs between distributions. The AppImage
  carries it.

## Not done

- **The window closed, not hidden.** A hidden window keeps its webview, and the page in it stays
  connected: memory, and the person present in the workspace that is open, as with a minimized window.
  Closing it and building it again on Open Kuraa would free that, at the cost of a slower return.
- **A saying-so quit from the menu bar.** Quitting with the window hidden saves and commits as ever,
  out of sight; the icon stays until the app has gone. *Done in [0412](0412-closing-shows-it-is-at-work.md).*
- **A tray-only app (no window at all), or the hub as a service with the tray as its controller.**
  `kuraa-host install --service` already runs a host without any app. Joining the two would mean
  the app finding a host it did not start, which 0136's one-app-on-one-data-folder does not cover yet.
  *Decided against in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md): the app in the menu bar, and the service, each do their part.*
- **Other hosts in the menu.** The icon's menu is about this computer's hub, as Open in Browser opens
  it even while the window shows a host joined (0127).
