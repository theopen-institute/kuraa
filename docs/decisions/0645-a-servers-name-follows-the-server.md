---
status: done
area: servers
changes: [0442]
---
# 0645 · A paired server's name follows the server

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0855](0855-a-servers-device-named-as-the-server.md).
<!-- /made -->

> Changes [0442](0442-your-servers-take-your-new-workspaces.md)'s entry for a server of yours: its name is the
> server's to say each time it answers, not only its pairing words'. Builds on [0520](0520-your-servers-said-reached.md)'s
> status check and [0638](0638-a-servers-settings-from-the-app.md)'s settings, whose name takes effect as the server
> next starts.

**Status: accepted; built.** Asked for by the owner (2026-12-11), whose server was paired while its domain was
kuraa.mateo.lol and, moved to kuraa.theopen.institute, was still listed under the old one.

## What it was

A server with no `--name` is called by its domain (or its address, or its computer's name). The app kept the name its
pairing words carried, once, and never again: the status check, its settings and its people all reached the server,
but none said its name. A server whose domain changed kept the old one in Settings › You › Your servers, on every
computer of its person, until it was paired again; a name changed under **Settings…** never reached the row. A new
server at the old domain would have been listed under the same name, and the page's test ids, made from the name, would
have clashed.

## What it is now

- **Every answer says the server's name** as it is now (`name`, beside each answer but a refusal): what its pairing
  words would carry, its `--name` or the name set in its settings, else its domain or address.
- **The app takes it** wherever it hears from a server of yours (the dot's status check as You opens, People…,
  Settings…, a workspace handed to it): where it differs from the name kept, the entry is sealed again with it in your
  settings, so every computer of yours shows it. The row takes it at once from the status check.
- **A name changed from Settings…** is the server's once it starts again, as every setting there is (0638). Restarted
  from the panel with a new name waiting, the row asks the server again every ten seconds for a minute, and shows the
  name once it says it. The name field says so.
- **An older server says no name**: the name kept stays, with nothing said. A name the app would not take in a line
  (empty, or over 200 characters) is left aside the same way.
- **Two servers of one name** are told apart by the start of each one's key beside it (as `kuraa-host server key`
  says it there), in Your servers, Add a workspace and Add a server…; the page's test ids go by key.

## Why

- **The name is the server's**, as its role there is (0451): kept to show, as last heard. The person never typed it,
  so nothing they chose is overwritten.
- **On every answer, not a request of its own**: the status check already runs as You opens, so the name is put right
  without one more request against the server's thirty a minute.
- **The key, not the domain**, to tell two apart: every server has one, the app already holds it, and the server's
  shell says it. A domain or address would have to be said and kept as well, and a server without a web side has none.
