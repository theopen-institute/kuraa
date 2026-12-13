---
status: done
area: servers
---
# 0491 · Pairing with a server: its listener announced afresh, and *paired* said once the role is given

> Asked by the owner (2026-12-08), pairing a new admin on their server. The app stopped at the claim with *"“…” was
> not reached: see that it runs, and is up to date"*, after it had found the server by its words a moment before;
> the server's shell had shown the words. Restarting the server mended it. Shown the four fixes below, they said:
> *"yes, make the fixes"*.

**Status: asked for by the owner; built.** It interprets [0442](0442-your-servers-take-your-new-workspaces.md) and
[0456](0456-pairing-makes-a-servers-people.md): nothing about who pairs or what a role gives changes. `PROTOCOL` and
`kuraa-server-add/1` are unchanged.

## What was there

Pairing takes two connections over the DHT. The app finds the server by its words (a Hyperswarm topic the offer
announces afresh), and gets its line; then it connects to the server's listener for requests (`listenForAdds`, under
a key pair made from its signing key) to claim its role. That listener was opened once, as the server started, and
kept.

- On a server that had run a while, the words were found but the listener was not reached: its announcement on the
  DHT had gone stale while the DHT node itself was fine (the words, on the same node, were found). A restart, which
  opened the listener anew, mended it.
- `server pair` said *paired* as the words were taken, before the claim. With the claim lost, it said *paired* and no
  one was.
- The claim, a routine request, was given 20 seconds, though the words had been given a minute; and the app let go
  of its DHT node between the two, so the claim could start one afresh.
- `server pair` waited, saying nothing and with no limit, while the server announced the words.

## Decided

- **Each `server pair` opens the listener anew** and waits for it to be announced, as a restart would, before the
  words are shown. A request from someone else in that moment is cut off, and asked again. The owner's *Add an
  admin…* does not: it asks over that listener, which it has just reached, and renewing it would cut off the request.
- **Announcing is given a minute.** Past it, no words: `server pair` says the server could not announce them, and
  where to look (UDP, its firewall, `--dht-port`). It says it is announcing them as it starts.
- **`server pair` says *paired* once the claim is honoured.** As the words are typed it says so, and that it waits
  for the app to claim its role; with no claim within two minutes, it says no one was paired (`unclaimed`) and drops
  the claim. The server's log says both.
- **The app holds its DHT node from the words to the claim**, and gives the claim a minute, as long as the words.

## Not decided

Why the listener's announcement went stale. HyperDHT refreshes it every few minutes by itself; whatever stops that, an
offer now makes it afresh, which is when it is needed. A request handing a workspace to a paired server goes to the
same listener, and is not renewed by anything but an offer or a restart: if *"was not reached"* is seen there too,
the listener should be renewed on a timer, or when a network change is heard.
