---
status: done
area: servers
---
# 0506 · A command line that says what it does, and helps

Adds to [0099](0099-servers.md) (the server's command line), [0112](0112-server-hardening.md) (how a server stands) and
[0047](0047-browser-equals-desktop.md) (what stays on the command line).

**Status: built.** The owner (2026-12-08): *"improve the kuraa-host binary, especially for servers. It should give more
info about what it's doing while being run, and it should give helpful tips when a command is missing or not right.
Add a help section that outlines available commands, with sub help sections that explain how each command works."*

## 1. Help, in topics

- `kuraa-host help` (and `--help`, `-h`) lists every command of the program by group: running it (with no command, a
  host; `relay`; `server`), workspaces and devices, people and rules, you, the server's commands, installing. Each
  with what it is for in a line.
- `kuraa-host help <command>`, `kuraa-host <command> --help`, and for the server's `kuraa-host server help <command>`
  or `kuraa-host server <command> --help`: one command, whole. How it is typed, what it does, its options (under
  headings where there are many), examples, and the commands that go with it. `help run` gives the options of the
  program run with no command; `help server`, a server's.
- From the repository, `pnpm host help` and `pnpm server help` give the same for each, saying how the two are one
  program when released.
- Each command's topic is written beside its code (the host's `cli-topics.ts`, the server package's `help.ts`). A test
  reads the options each command line declares and fails for one its help does not name, and for a command without a
  topic: help that falls behind its code is caught, not found by someone reading it.

## 2. A mistake answered with what was meant

- A command not known: the nearest command, if one is near (a letter or two off, two swapped), and where they are
  listed. `server` given to the host from the repository says it is `pnpm server`; a host's command given to the server
  says it is the host's.
- An option not known: the nearest of that command's, with its shape (`--port <number>`); else, if another command
  takes it, whose it is (`--hours is an option of kuraa-host invite`). One dash for a long option is said.
- An option without its value, or a value given to one that takes none; a word where none is taken (a path with
  spaces not in quotes, said). Never Node's error with its stack.
- A command without what it needs (`server join` with no link, `remove-device` with no name): how it is typed, and
  `help <command>` for more.
- `install` refuses a flag of its own it does not know, rather than writing a service without what was meant, and
  flags after `--` without `--service`.
- A start that fails says why, and what to do where that is known: a port taken (which flag names it; how to see what
  holds it), a port below 1024 (as Servers.md says), an address not this computer's, a `--dir` that is not there.
  `--dir … --init` makes the folder, as its words say it would. A `--static` folder with no web client is warned of,
  not refused (the host's API and git work without it).

## 3. Saying what it does

A server's log is how whoever runs it sees it working; a host run by hand is watched as it runs. So:

- **Starting:** a line as it begins; each workspace as it opens (`[<id>] open: <name>`), and a server, which opens them
  a few at a time, how many opened and how long it took, or how many could not (each said where it failed); then what
  it is (as before), and *ready*, with how to stop it.
- **Running:** each device of a workspace as it connects and goes, by its name and the start of its key (the peers'
  `sayConnections`, on for the command lines, off for the desktop app, whose log no one watches); the work brought in,
  as before.
- **A server, once an hour:** how it stands in a line: since when it runs, the workspaces held and how many it is in,
  its members' devices online of those it knows, when work last came in, the room left on its disk. `server status`
  says more, at any time. No flag turns it off: one line an hour is little in a log.
