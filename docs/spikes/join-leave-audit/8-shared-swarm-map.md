# 8. Map for one swarm and one device key per hub (1037, step 3 b and c)

Read at `fbd4166c0`. Paths are under `core/host/src/` unless they start with `core/`, `node_modules/` or `dev/`.
Each claim is marked **read** (I read that code) or **inferred** (follows from what I read, not seen run).
"lib" means I read the installed library: hyperswarm 4.17.2, protomux 3.13.1, hypercore 11.41.1, corestore 7.16.1.
Nothing was run. What I did not read is listed at the end.

## 1. Swarm and DHT ownership

### The DHT node: already one per process, counted
- `useDht(bootstrap, o)` keeps one `HyperDHT` per bootstrap list (`JSON.stringify(bootstrap)` or `'public'`), in a
  module map, with a `users` count. `peers/dht.ts:27, 89-113`. **read**
- Each caller gets a Proxy handle. Its `destroy()` takes off the listeners added through it, lowers the count, and
  destroys the node only at zero. `peers/dht.ts:115-145`. **read**
- `port` and `ephemeral` are taken from the first caller only; later callers' options are ignored.
  `peers/dht.ts:92-99`. **read**
- Every other method is bound to the real node, so `suspend()` and `resume()` through a handle act on the shared node.
  `peers/dht.ts:140-141`. **read**
- Users of `useDht`: each node's transport (`peers/nodeTransport.ts:268`), the relay (`peers/relay.ts:101`), pairing
  (`peers/pairing.ts:209, 432`), the meeting point (`peers/meeting.ts:154, 297, 371`), server add
  (`peers/serverAdd.ts:260, 342, 348`), the CLI (`peers/cli.ts:184`). **read** (grep, lines seen)

### The swarm: one per workspace node today
- Field `swarm: Hyperswarm | null` on `NodeTransport`. `peers/nodeTransport.ts:73`. **read**
- Made in `start()` under the node's device key: `this.swarm = this.makeSwarm(dht, this.ctx.key())`.
  `peers/nodeTransport.ts:287`; `makeSwarm` at `:337-353`. **read**
- The header comment at `peers/nodeTransport.ts:1-3` and at `:366` still speaks of a key of the week and `rekey`;
  no `rekey` method is left in the file. **read**

Everything that assumes "this swarm is mine alone":

| What | Where | Why it breaks on a shared swarm |
|---|---|---|
| `new Hyperswarm({ keyPair, firewall, relayThrough, maxPeers, dht })` | `peers/nodeTransport.ts:338-350` | One firewall, one `relayThrough`, one `maxPeers`, one key for the whole swarm. **read** |
| firewall = `myKey \|\| ctx.refuse(key) \|\| connections.keepsOwn(key) \|\| direct(key) === false` | `peers/nodeTransport.ts:342-345` | `refuse` and `keepsOwn` are one workspace's answer. Shared, it must refuse only where every node refuses. **read** |
| `dht: joining ? watchedConnects(dht, tries, report).dht : dht` | `peers/nodeTransport.ts:341` | A joining node wraps the DHT at construction to record each try. A swarm already made cannot be wrapped for one node. **read** |
| `swarm.on('connection', conn => this.connected(conn))` | `peers/nodeTransport.ts:351` | One listener gives every connection to one node. **read** |
| `swarm.suspend()` / `swarm.resume()` | `peers/nodeTransport.ts:101, 111` | Called once per node by `Hub.suspend` (`hub.ts:806-808`, `hub.ts:851`). Hyperswarm's suspend also suspends the DHT node (lib `hyperswarm/index.js:610-633`), so today N swarms suspend one shared node N times. **read** / lib |
| `swarm.destroy({ force: true })` when quitting; else `server.close()` + `swarm.clear()` then `destroy()` | `peers/nodeTransport.ts:115-125` | `clear()` destroys every topic on the swarm (lib `:586-590`); `destroy` closes the server for everyone. One workspace closing must not do either. **read** / lib |
| `dht.destroy()` where the node closed during start | `peers/nodeTransport.ts:281-284` | Fine as a handle; must become "release my share". **read** |
| `swarm.join(topic, o)` / `swarm.leave(topic)` | `peers/announcing.ts:82, 84` | `join` on a topic already joined returns a session of the same discovery (lib `:505-522`), but `leave` destroys the whole discovery (lib `:529-545`). No count. See 6. **read** / lib |
| `swarm.joinPeer(pk)` / `swarm.leavePeer(pk)` | `peers/reach.ts:112, 115, 130` | `explicit` is one flag per peer (lib `:547-567`). One node's `leavePeer` ends another node's dial. **read** / lib |
| `swarm.peers.get(key).ban(false)` | `peers/connections.ts:162-166` | Reads Hyperswarm's own peer table; guarded by this node's `refuse`. **read** |
| `swarm.dht.on('network-change' / 'network-update')`, guarded by `this.swarm !== swarm` | `peers/nodeTransport.ts:367-390` | Works shared, but each node adds listeners; they are only taken off when the handle is destroyed (`peers/dht.ts:125`). **read** |
| `swarm.dht` read for state, `addNode`, `hereLines` | `peers/nodeTransport.ts:144, 213, 362`; `peers/hints.ts:178`; `peers/network.ts:142-148` | Read-only, shared without change. **read** |
| `swarm.keyPair` read | only tests: `core/host/test/peers-finding.test.ts:115` | **read** |
| `swarm.flush()` | not called anywhere in `core/host/src` | **read** (grep) |

Hyperswarm keeps one connection per remote public key and drops the duplicate (lib `hyperswarm/index.js:353-374`).
With one swarm and one key per hub this is what gives "one connection per pair of devices". **inferred** from lib.

### Other swarms and DHT servers (not part of a node)
- Pairing makes its own short-lived `Hyperswarm` on the shared DHT node and destroys it. `peers/pairing.ts:213-222,
  236, 247, 297, 437, 599`. Destroying goes through the handle, so the node survives. **read** (lines seen, flow not traced)
- The relay is already one per process and counted: `useRelay` (`peers/relay.ts:79, 97-136`), offered to each node
  (`peers/nodeTransport.ts:288-295`), released per node (`peers/network.ts:54-56`, `peers/node.ts:1281`). **read**
- Meeting point and server add listen with `dht.createServer` under their own keys. `peers/meeting.ts:196`,
  `peers/serverAdd.ts:310`. Untouched by this change. **read** (lines seen)
- `hub-meeting.ts:63` makes a meeting key pair. Not read further.

## 2. Connection to link

### Through the DHT
1. `swarm.on('connection')` → `NodeTransport.connected(conn)`. `peers/nodeTransport.ts:351, 485`. **read**
2. Not one of this layer's own: `conn.setTimeout(QUIET_MS)` (15 s, `peers/connections.ts:26`), an error listener,
   `Protomux.from(conn)`, and `mux.pair({ protocol: CONTROL }, () => held)` so the other end's control channel waits.
   `peers/nodeTransport.ts:488-495`. **read**
3. `whose(conn, key)` opens channel `kuraa-whose` (no id), sends `{ key }` (plus a signature over the handshake hash
   where it connected under another key), and resolves to the device key, or to `conn.remotePublicKey` after 4 s of
   silence. `peers/whose.ts:15, 18, 47-86`. **read**
4. Then: destroy the connection if no key, gone, closing, or the claimed key differs and is refused; else
   `ctx.linkUp(conn, key)`; then `mux.unpair({ protocol: CONTROL })` and release. `peers/nodeTransport.ts:496-503`. **read**
5. `PeerNode.linkUp` closes any older link to that key, bounds links not let in (`MAX_UNACCEPTED`, by address), starts
   the let-in timer, makes the `PeerLink`, sets `links.set(key, link)`, wires `serve`, `onGit`, `onTunnel`, `onWork`,
   and sends the hello. `peers/node.ts:1021-1080`. **read**

Since 22ecda068 every device connects under its own key, so `whose` always answers `remotePublicKey`
(`peers/whose.ts:77`, `:84`). It is left over from 0677 and costs a channel and up to 4 s against an old peer.
**inferred**

`link.key` = `o.key ?? conn.remotePublicKey`. `peers/link.ts:768`. **read**

### Authentication per kind
| Kind | How the remote key is proved | Where |
|---|---|---|
| DHT | Noise by Hyperswarm under the swarm's `keyPair`; `conn.remotePublicKey` | `peers/nodeTransport.ts:339, 497` **read** |
| TCP dialled | First line `kuraa <key>\n`, then `NoiseSecretStream(true, sock, { keyPair, remotePublicKey })`: fails unless the other end holds that key | `peers/tcp.ts:173-179` **read** |
| TCP taken | The listener reads the first line, picks the handler by device key, then `NoiseSecretStream(false, sock, { keyPair: ctx.key() })`; the remote key is whatever Noise proved, checked in `ownOpened` | `peers/tcp.ts:90-141`, `peers/connections.ts:254-261, 286-293` **read** |
| LAN | Multicast says key + port + tags; then TCP as above | `peers/lan.ts:164-200`, `peers/connections.ts:175-186` **read** |
| Tunnel | A `TUNNEL` byte channel on another link, Noise inside it with `remotePublicKey` = the device asked for (dialling) or `expect = from` (arriving) | `peers/tunnels.ts:88-94, 133-136` **read** |

Own connections (TCP, LAN, tunnel) go `ownOpened` → marked in `kinds` → `ctx.connected(stream)` → `connected`
sees `isOwn` and calls `linkUp` at once, with no `whose`. `peers/connections.ts:277-298`,
`peers/nodeTransport.ts:486`. **read**

### What closes the underlying connection
Every one of these ends in `PeerLink.close()`, which calls `this.conn.destroy()`. `peers/link.ts:1263-1272`. **read**
On a shared connection each must become "close this workspace's channels, release my hold on the connection".

| Site | Where |
|---|---|
| A newer connection to the same key replaces the link | `peers/node.ts:1023-1025` **read** |
| Too many links not let in | `peers/node.ts:1031-1037` **read** |
| Not let in within `HELLO_MS` / `SERVER_HELLO_MS` | `peers/node.ts:1086-1092` **read** |
| Node closing: every link | `peers/node.ts:1277` **read** |
| App going away: every link | `peers/away.ts:59` **read** |
| Turned away (`bye`, then close after 100 ms) | `peers/hearing.ts:172-176`; callers `:320, 324, 330, 338, 348, 411, 437` **read** (172-176, 309-330), rest grep |
| A hello for another workspace on a link let in | `peers/hearing.ts:293` **read** |
| Too many hellos waiting | `peers/hearing.ts:193` grep |
| Let go (device out), after `LET_GO_MS` | `peers/nodeMembership.ts:237-241` **read** |
| `inbox.ts:86`; `members.ts:347, 405`; `welcomes.ts:156, 169, 177, 200, 205` | grep only, not read |
| Control channel closed by the other end (`onclose`) | `peers/link.ts:776` **read** |
| `conn` error or close | `peers/link.ts:801-802` **read** |
| Sent too much before let in | `peers/link.ts:847-851` **read** |
| Backlog over `MAX_BACKLOG`, or the node's budget | `peers/link.ts:874-876, 896-900` **read** |
| Waiting over `MAX_WAITING` / bytes | `peers/link.ts:1009` **read** |
| `connected` itself: `conn.destroy()` on refusal | `peers/nodeTransport.ts:499` **read** |
| `ownOpened`: `stream.destroy()` on refusal or a live link | `peers/connections.ts:289, 296` **read** |
| Socket timeouts: `conn.setTimeout(QUIET_MS)` (DHT), `stream.setTimeout(QUIET_MS)` (own) | `peers/nodeTransport.ts:488`, `peers/connections.ts:285` **read** |

`onClose` in `linkUp` also unbans the key on the swarm, saves `hints.seen`, tells presence and looks the workspace up
again. `peers/node.ts:1042-1056`. **read**

## 3. Protomux in link.ts

`this.mux = Protomux.from(conn)`: one mux per connection, kept on `conn.userData`. `peers/link.ts:774`;
lib `protomux/index.js:369-371`. A second `PeerLink` on the same `conn` gets the same mux. **read** / lib

| Call | Protocol | id today | Where |
|---|---|---|---|
| `createChannel({ protocol: CONTROL, onclose, ondrain })` + one JSON message | `kuraa/control/1` | none | `peers/link.ts:776-785` **read** |
| `pair({ protocol: ROOMS }, () => whenLetIn)` | rooms | none | `peers/link.ts:789` **read** |
| `pair({ protocol: DATA }, () => whenLetIn)` | data | none | `peers/link.ts:790` **read** |
| `pair({ protocol: GIT }, id => acceptGit(id))` | git | wildcard | `peers/link.ts:794` **read** |
| `pair({ protocol: TUNNEL }, id => …byteChannel)` | tunnel | wildcard | `peers/link.ts:795-797` **read** |
| `pair({ protocol: WORK }, id => …byteChannel)` | work | wildcard | `peers/link.ts:798-800` **read** |
| `createChannel({ protocol: ROOMS, onopen })` at let-in | rooms | none | `peers/link.ts:811-817` **read** |
| `createChannel({ protocol: DATA, ondrain })` at let-in | data | none | `peers/link.ts:818` **read** |
| `createChannel({ protocol, id, ondrain, onclose })` per stream | git / tunnel / work | `randomBytes(16)` | `peers/link.ts:1066, 1081, 1091, 1165-1181` **read** |
| `pair({ protocol: CONTROL })` / `unpair` while `whose` runs | control | none | `peers/nodeTransport.ts:495, 501` **read** |
| `createChannel({ protocol: WHOSE })` | `kuraa-whose` | none | `peers/whose.ts:68` **read** |
| `store.replicate(link.conn)` (Corestore, sealed pack logs) | `hypercore/alpha` | discovery key | `peers/sealedPacks.ts:565-573` **read** |

No handshake field is used on any channel (no `handshake:` option in `link.ts`). **read** (grep)
There is no `cork`/`uncork` call in `link.ts`. Protomux corks by itself when a batch arrives
(lib `protomux/index.js:689-702`), per mux, which is harmless shared. **read** / lib

Protomux keys channels and pairs by `protocol` + `id`, and a pair with no id is the fallback for every id of that
protocol (lib `protomux/index.js:411-416, 796`). A channel opened with a (protocol, id) already open returns null
(`peers/link.ts:1182-1184` handles null). **read** / lib

### Is an id on every channel enough? No. Seven things break.
1. **Wildcard pairs.** GIT, TUNNEL and WORK use a random id per stream and one wildcard pair per protocol
   (`peers/link.ts:794-800`). A second link's `pair` overwrites the first's (lib `:411-413`). Each stream id needs a
   workspace prefix and one dispatcher per connection, or the protocol name must carry the workspace tag. **read** / lib
2. **`conn.destroy()` in `close()`** (`peers/link.ts:1270`), and `conn.on('error'|'close')` (`:801-802`). Needs a
   counted connection that closes when its last workspace lets go, and gives each link a close of its own. **read**
3. **`conn.pause()` / `conn.resume()`** for back-pressure on what is taken (`peers/link.ts:912, 978, 1026`). One
   workspace held would stop every workspace's reading on that connection. The hold must move to the connection
   (held while any link holds), or the budget becomes per connection. Protomux also resumes by itself
   (`peers/link.ts:976-978` says so; lib `:670-673`). **read**
4. **`ondrain` → `setBacklog(0)`** (`peers/link.ts:776`, `:868-877`). Drain is the stream's, told to every channel
   (lib `:601-605`), so each link zeroes its own backlog: that still works. But `backlog` counts only this link's
   bytes while the socket buffer is shared: `MAX_BACKLOG` per link understates what one remote holds. **inferred**
5. **Corestore replication.** `store.replicate(link.conn)` calls
   `noiseStream.userData.pair({ protocol: 'hypercore/alpha' }, ondiscoverykey)` (lib `hypercore/index.js:201-204`,
   `corestore/index.js:515-544`). A second workspace's store on the same connection overwrites the first's handler,
   so cores the other end opens first are no longer found for the first store. It also takes `link.conn` to be a
   Noise stream. Needs one `ondiscoverykey` per connection that asks each store, or sealed pack logs moved off raw
   `conn`. **read** / lib. Not tested by me.
6. **`conn.rawStream`** read for `way` (`peers/link.ts:688-693`) and for the address in `addressOf(l.conn)`
   (`peers/node.ts:62, 1034-1036`); `rawStream.setTimeout(0)` in `ownOpened` (`peers/connections.ts:290`). Read-only
   or once per connection: these move to the connection object. **read**
7. **Per-connection facts keyed on the link's `conn`**: `Connections.kinds` and `alsoStreams` WeakMaps
   (`peers/connections.ts:135-137, 154-159`), `settles` (`:264-270`, called from `peers/hearing.ts:456`),
   `replaces()` reading `links.get(key).conn.isInitiator` (`:306-312`), `kindOf(link.conn)` (`peers/node.ts:749`).
   All are the connection's, not the workspace's. **read**

Not a problem: keep-alive (set on the Noise stream once: `peers/tcp.ts:178`, `peers/connections.ts:256`,
`peers/tunnels.ts:92, 135`; Hyperswarm's own for DHT), and `conn.remotePublicKey` (`peers/link.ts:768`). **read**

A channel opened by one end that the other end pairs nothing for is closed back (lib `protomux/index.js:796`, and
`peers/link.ts:793` relies on it). So a device opening workspace X's control channel to a hub without X gets
`onclose` → that one link closes. That is the wanted behaviour. **inferred** from lib

### Per connection vs per workspace on `PeerLink`
- Per connection: `conn`, `mux`, `way`, `held` (pause), the socket timeout, the kind (lan/tcp/tunnel/internet).
- Per workspace: `key` as a member, `hello`, `belongs`, `proved`, `present`, `heads`, `spaces`, `data`, `sealed`,
  `refsSeq`, `health`, `heldLogs`, `heldChains`, `remote`, `said`, let-in state (`LinkLife`), `streams`/`mine`,
  `before`, `malformed`, `waiting`, `inbox`, `budget`, all channels and handlers. `peers/link.ts:639-764`. **read**

## 4. Other listeners

- **TCP: one listener per process**, module state `listening` / `listener`. `peers/tcp.ts:22-23, 149-170`. **read**
  The port is the first asker's; a later different port is logged and ignored (`:150, 156`). **read**
  Dispatch is `handlers: Map<device key, handler>` from the first line (`:19, 128-130, 157`). With one device key
  per hub, a second workspace's `listenTcp` overwrites the first's handler, and `stop()` of either removes it only if
  it is still its own (`:161`). **Breaks at stage b.** **read**
- **LAN: one multicast socket per process**, module state `shared`. `peers/lan.ts:216-235`. **read**
  Each node is a `LanMember` with its own key, port and codes (`peers/lan.ts:33-42`; made in
  `peers/transport.ts:67`). What is said is `{ k: key, p: port, t: tags }` per member (`:173`). Heard: skipped where
  `member.key === m.k` (`:191`), else every member whose codes match is told `found` (`:193-194`). With one key per
  hub: N identical announcements differing only in tags, and two folders on one computer under one key would ignore
  each other. Tags are from each workspace's secret or link topic (`peers/announcing.ts:86`). **read**
- **`LocalTransport`** is per node; it holds the node's share of the listener and the LAN.
  `peers/transport.ts:24-97`; made in `peers/nodeTransport.ts:457-469`. Suspend stops the share (`:81-83`). **read**
- Both authenticate with the node's device key: `key: this.ctx.myKey()` (`peers/nodeTransport.ts:459`),
  `keyPair: this.ctx.key()` (`peers/connections.ts:198, 256`). **read**
- **`peerPort`, `publicAddress`, `dhtPort`, `serveDht`, `maxPeers`, `lan`, `relays`, `bootstrap`** are `NodeOptions`
  (`peers/nodeTypes.ts:20-25, 108-137`) but come from one place per hub: `Hub.peerOptions()` spreads `this.o.peers`
  plus settings into every workspace (`hub.ts:901-912, 1043`), and into a join (`hub-joins.ts:322-326`). The server
  sets them once (`core/server/src/index.ts:296-312`). So they are per hub in fact, per node in type. **read**
- `dhtPort` / `serveDht` only take effect for the first `useDht` caller (`peers/dht.ts:99`). The server's meeting
  point and server add pass the same (`core/server/src/index.ts:472, 598`). **read**

## 5. Device key

| Place | What it does today | With one key per hub |
|---|---|---|
| `storedKeys.ts:407-414` `deviceKeyPair(stateDir, personFile)` | Key in `<repo>/.git/kuraa/device.json`; under the app the secret is in the key store as `<person's prefix>device/<public key>`, the file naming it. `lost: 'refuse'`, `parents: false`. **read** | The key moves beside the identity file; the store name is already per person, not per folder (`storedKeys.ts:346`). Each folder's `device.json` becomes a pointer or goes. |
| `peers/config.ts:220-222` `deviceKey()` | Reads by `this.stateDir`. Every `identity.deviceKey()` goes through it (`peers/identity.ts:322-323`; some 20 callers, grep). **read** | Single seam: give `Settings`/`Identity` the hub's key instead of a state dir. |
| `peers/node.ts:562, 540-542` | `this.key = await identity.deviceKey()`; `myKey` from it. **read** | Unchanged if the seam above holds. |
| `storedKeys.ts:421-432` `keptDeviceKey` | Public half and whether the secret is here; used to tell a copied folder. **read** | See copiedFolder. |
| `storedKeys.ts:438-442` `forgetDeviceKey(stateDir)`; `hub.ts:1703, 1712` | Signing out with keys deleted: each folder's key taken from the store. **read** | One key to forget, once. |
| `peers/join.ts:173, 631, 822` | A key given (`deviceKey` option) is written to the new folder's `device.json` before the node starts. **read** | Goes: the hub's key is used. |
| `hub-types.ts:191, 197, 225`; `hub-joins.ts:324, 453`; `hub-yours.ts:431` | `deviceKeyFor(workspace)`: a server's and a server device's key per workspace id, kept outside the folder so a join tried again is the same device. `core/server/src/index.ts:347-356`, `core/server/src/serverDeviceProcess.ts:582-585`. **read** | Becomes every hub's rule, with one key not one per workspace (the plan says so: 1037 3b). |
| `hub-joins.ts:279-284`; `core/server/src/hub-server.ts:443` `forgetDeviceKey(workspace)` (0933) | A server taken out and invited back joins as a **new device**, because members refuse the removed key. **read** (hub-joins), grep (hub-server) | **Breaks.** One key cannot be new for one workspace. See risks. |
| `copiedFolder.ts:41-62, 70, 90-98` | A folder whose `device.json` names a key not here is a copy; `DEVICE_FILES` (`device.json`, `links.json`, `joined-link`, `held-back.json`, `waiting-runs.json`) are removed to make it this computer's. A folder holding a workspace already on the list is `listed`. **read** | With no key in the folder, "copy from another computer" can no longer be told by the key file. It needs another mark (the folder names the device it was, compared with the hub's key). |
| Records | Signed by the device key, and the signed text includes the workspace id (`peers/records.ts:57-58, 195, 277-280`). **read** | Safe: a record of one workspace means nothing in another. |
| `signs` records, allowed signers | Device → signing key, per workspace (`peers/nodeMembership.ts:268-271`; `peers/records.ts:130, 200`). **read** (lines) | Same device key, one `signs` per workspace: fine. |
| Refs named by device key | `refs/sealed/<space>/<device key>` (`peers/sealedRefs.ts:2, 373`), device data `<shelf>/<device key>` (`peers/link.ts:600`). **read** (lines) | Per repository, so no clash across workspaces. Two folders of one workspace under one key would write one chain from two places: a fork. |
| Removed set, `refuse`, `isOut` | Per node, by device key (`peers/nodeMembership.ts:181, 282-285`); start closes the node where its own key is removed (`peers/node.ts:585-588`). **read** | A device removed from workspace A only: A's node refuses and closes, B's goes on. Works per channel, but not at the swarm's firewall (section 1). |
| Two copies of one workspace on one computer | The hub refuses a second folder of a workspace it holds (`hub-joins.ts:234-266`, `hub-nodes.ts:41`; `copiedFolder.ts:48-49`). `dialThisComputer` / `ownHints` let a server and a device on one computer dial each other (`peers/connections.ts:79-96`, `peers/nodeTransport.ts:189`). **read** (lines) | Two hubs on one computer (app + `pnpm dev`, app + server, a server and its server devices) each have their own key: fine. Two folders in one hub: must stay refused. |
| `peers/tunnels.ts:34-35, 68-75` `computers` map | This process's nodes by `computer` then **by device key**. **read** | **Breaks at stage b**: every node of a hub has the same key, so one entry. Must be keyed by workspace (or go, see 6). |
| `yourWorkspaces.ts:629-634` | "Remove this device from this workspace" writes `{ id, key: deviceKey }` to your list's holders. **read** | Same key in every entry; meaning unchanged. |
| The settings store (`youStore.ts:77, 468`) | A workspace of its own, started with `peers`, so it has a repository and a device key of its own. **read** (lines only) | Takes the hub's key like any workspace. I did not read how its membership is kept; the plan's step 4 changes it anyway. |
| git remotes `kuraa://<device key>` | Per repository (`peers/config.ts:224-228`; `copiedFolder.ts:100`). **read** (lines) | Unchanged. |
| Server devices | One process per person's server device, each a hub with `personFile` and `deviceKeyFor` (`core/server/src/serverDeviceProcess.ts:570-585`). **read** (lines) | One key per server device hub. The server itself: one key, known to every workspace it serves, so members of different workspaces can tell it is the same server (they can today by its address). |

## 6. State a shared connection touches

- **Hints** (`peers/hints.ts:18-30, 66-68`): per workspace, in that repository's `hints.json`, keyed by device key:
  `tcp`, `seen`, `synced`, `servers`, `offers`, `wakes`, plus `relays`. **read**. With one key per device, `tcp`,
  `seen`, `servers` and `relays` are facts about the device, the same in every workspace; `synced` stays per
  workspace. They can stay per workspace at first (duplicated, harmless).
- **Connections** (`peers/connections.ts:131-320`): per node. `live`, `keepsOwn`, `replaces`, `ownDialling`,
  `lanLater`, the hint queue. All are about "is there a connection to this device", which becomes the hub's. **read**
- **Reaching** (`peers/reach.ts:82-320`): per node. `dialling` timers call `joinPeer`/`leavePeer` (not counted,
  section 1); `dial` returns early where `links().has(key)` (`:109`), which is per workspace: on a shared swarm a
  device connected for workspace A is "not linked" for B and would be dialled, though Hyperswarm already holds the
  connection (lib `:554`). Lookups, `refusedAt`, `missingSince`, `dialledAway` are per workspace and fine. **read**
- **Announcing** (`peers/announcing.ts:34-99`): per node, `discoveries` by topic hex. Topics are per workspace
  (from its secret, this week's and last), plus its origin's (`:70-71`), plus live invite links' (`:73-77`); a joining
  node only the link's (`:65-67`). **read**. No counting on shared topics. Two nodes share a topic when a fork and
  its origin are both on the hub (both join the origin's topics): one leaving (`:82`) destroys the discovery for the
  other, and `d.refresh()` on the dead session (`peers/reach.ts:258-264`) then throws and retopics. Options also
  differ per session (`server: true/false`). A counted join is needed. **inferred** from read + lib
- **NetworkView** (`peers/network.ts:40-159`): per node, but reads the shared DHT node and the shared relay.
  `relayCandidates` reads this workspace's links' hellos (`:88-95`); `relayFor` is the swarm's `relayThrough`
  (`peers/nodeTransport.ts:346`). On a shared swarm the candidates must be gathered over all workspaces. **read**
- **Tunnels** (`peers/tunnels.ts`): two jobs. (a) Through a third device to one not reached directly
  (`:88-130`): still needed. (b) `also` (`:138-175`): today's "one link per pair of computers", a Noise stream for
  workspace B carried on workspace A's link, with codes from each workspace's secret so only a member can tell.
  Stage c replaces (b) outright; `alsoStreams`, `sayAlso`, `heardAlso`, `sayAlsoToOthers`
  (`peers/nodeTransport.ts:326`) and the `also` message go. **read**
- **Relay**: shared and counted already (section 1). **read**
- **Presence**: `present` messages list the keys connected here in this workspace (`peers/reach.ts:270-282`),
  used to dial and tunnel (`:290-312`). Per workspace; unchanged. **read**
- **Suspend/resume**: `Hub.suspend` → each node's `away.suspend` → closes every link, then each transport's
  `suspend` (`hub.ts:794-812`, `peers/away.ts:52-62`, `peers/nodeTransport.ts:94-114`, `peers/transport.ts:81-91`).
  `reaching.letGo()` drops dials first (`peers/node.ts:400-403`, `peers/reach.ts:126-133`). Shared: the hub suspends
  its swarm once, after every node closed its channels. `SAVING_BATTERY` only changes lookup times
  (`peers/nodeTransport.ts:168`). **read**
- **Bare**: `ChannelStream` exists because Bare's streams take methods, not options (`peers/link.ts:27-53`);
  `Reader` avoids async iteration for the same reason (`peers/packs.ts:74-80`); TCP listens on `::`
  (`peers/tcp.ts:30`). None is about the swarm; a new per-connection demux must keep to the same stream style. **read**
- **Link budget** (`LinkBudget`, one per node: `peers/node.ts:118`, `peers/link.ts:341-360`): per workspace. A
  remote on five workspaces gets five budgets. **read**

## 7. Joining nodes

- `joinWorkspace` makes a `PeerNode` with `joining: true`, `joinAs = { id, forkedFrom, topic, dial: [issuer key],
  tcp }`, and the hub's `peerPort`, `publicAddress`, `dhtPort`, `serveDht`. `peers/join.ts:173-181`;
  options from `hub-joins.ts:322-326`. **read**
- Its swarm is made exactly as any node's: `transport.start` → `useDht` → `makeSwarm` under its device key, with the
  DHT wrapped to record tries (`peers/nodeTransport.ts:268, 287, 341`). It dials `joinAs.dial`
  (`:302`), looks up only the link's topic as a client (`peers/announcing.ts:65-67`), and dials `joinAs.tcp`
  (`peers/nodeTransport.ts:314-323`). **read**
- Once in, the same node (and swarm) goes on as the member's: `becomeMember` (`peers/node.ts:795`,
  `peers/peers.ts:438, 565`). **read** (lines)
- To use the hub's swarm: `joinWorkspace` and the two copy paths (`peers/join.ts:632`, and the backup path) must be
  handed the hub's swarm and key, not four port options and an optional `deviceKey`. The try log (`watchedConnects`)
  must be a hook on the shared swarm's DHT that a joining node subscribes to. `joinWorkspace` is also called with no
  hub (CLI, tests: `core/host/test/peers-setup.ts:147`), so it must make a swarm of its own where none is given.
  **inferred**
- A joining node knows the workspace id but no secret (`peers/node.ts:561`), so a channel id cannot be derived from
  the secret. **read**

## 8. Tests that reach into this

Nodes are made directly in 5 test files (`new PeerNode` / `startPeers`, grep count); most tests go through
`startHost` in `core/host/test/peers-setup.ts:154` with `keys: deviceKeysFor(dir)`, one host = one device with its own
folder key. Many hosts run in one process on one testnet DHT node. So the shared swarm must be an object handed in
(a default made per node where none is given), never a module global like `tcp.ts`/`lan.ts`/`dht.ts`. **read**

| File | Touches | Note |
|---|---|---|
| `core/host/test/peers-setup.ts:107, 147, 154, 160` | `deviceKeysFor(dir)`, `swarmOf(h)` = `node.transport.swarm` | The fixture: needs "a hub's swarm and key" for multi-workspace cases. |
| `core/host/test/peers-finding.test.ts:73, 108, 115, 221, 235` | `transport.discoveries`, `swarmOf(h).keyPair`, reads `device.json`, `computer:` option | Topic and key assertions per node. |
| `core/host/test/peers-forks.test.ts:735, 743, 887` | `swarmOf(again)` falsy/truthy for a device out | "No swarm" as the sign of not syncing: needs another sign. |
| `core/host/test/peers-joining.test.ts:169, 215` | `transport.swarm.joinPeer/leavePeer`, `discoveries…refresh` | Stubs the swarm's dialling. |
| `core/host/test/sessions.test.ts:140-155` | `node.unban`, `transport.dialling` | Reconnecting by hand. |
| `core/host/test/reach.test.ts:28` | A hand-made `ReachContext` | Unit test of `Reaching`; its context changes if dialling moves. |
| `core/host/test/relay.test.ts:160-191` | `useDht`, `dhtNodesRunning` | The counting of the DHT node; a model for a counted swarm. |
| `core/host/test/peers-invites.test.ts:405` | Deletes `device.json` | A folder that lost its key. |
| `core/host/test/copiedFolder.test.ts:63` | Writes `device.json` | Copied-folder detection by the key file. |
| `core/host/test/keys.test.ts`, `deviceKeysInStore.test.ts` | `device.json`, `deviceKeyPair` | Key storage unit tests. |
| `core/host/test/carries-syncing.test.ts:28, 42`, `peers.test.ts:178` | `deviceKeysFor(dir)` | Fixture use only. |
| `core/host/test/backupMade.test.ts:92` | `computer: 'Laptop'` | Names a computer for tunnels. |
| `dev/tests/e2e/devices.spec.ts:115` | `keptKey(…/device.json)` | A kept device key by path. |
| `core/host-bare/test/bare.test.ts` | testnet only | The Bare run of the peer layer; must pass unchanged. |
| hub and server tests (`core/host/test/hub*.test.ts`, `core/server/test/*.test.ts`) | testnet only | Several hubs in one process: each needs its own swarm. Not read. |

## 9. Assessment

### Steps, each testable alone
1. **Drop `whose`.** `connected` calls `linkUp(conn, remotePublicKey)` directly; delete `whose.ts`, the held CONTROL
   pair and `LinkOptions.key`. Seam: `NodeTransport.connected`. No behaviour change between current builds; it removes
   the one pre-link channel that would otherwise need demuxing. (Check first that no released peer still connects
   under a weekly key: the protocol number is raised with stage c, 1037 line 3a.)
2. **A connection object under `PeerLink`.** `PeerLink` takes a `LinkConn` (the mux, a tag for ids, `pause`/`resume`
   counted, `release()`, `rawStream` facts, kind) instead of `SwarmConnection`. Still one link per connection: the
   tag is empty and `release()` destroys. Seam: `PeerLink` constructor, `Connections.kinds/alsoStreams/settles`,
   `sealedPacks.carry`. Tests: existing suite unchanged.
3. **Channels tagged per workspace**, still one swarm per node. Every channel gets an id; GIT/TUNNEL/WORK ids become
   tag + random with a per-connection dispatcher; Corestore's `ondiscoverykey` goes through the connection. This is
   the wire break (protocol number). Seam: `link.ts` channel making, the new connection object.
4. **Counted swarm port, one user.** A `HubSwarm` (owner of Hyperswarm: counted `join`/`leave` per topic, counted
   `joinPeer`/`leavePeer`, firewall as "every user refuses", `relayThrough` over all users, connection → users,
   suspend/resume/close once). Each node makes its own where none is given. Seam: `TransportContext.swarm()` and the
   three `swarm()` contexts (`AnnouncingContext`, `ReachContext`, `ConnectionsContext`). Tests: unit tests of the
   counting, as `relay.test.ts` does for the DHT.
5. **One device key per hub.** The hub gives the key to `Settings.deviceKey`, joins and copies; `tcp.ts` handlers and
   `tunnels.ts` `computers` re-keyed by workspace; LAN says one member per hub with all codes; copied-folder
   detection by a mark in the folder; a carry for existing folders (each keeps its old key as "the device it was",
   and either goes on under it until re-vouched, or the hub's key is vouched into each workspace). Still one swarm
   per node is impossible here: N swarms under one key on one DHT node clash (one `server.listen(keyPair)` each).
   So 5 and 6 land together, or 5 is tried first with one workspace per hub only.
6. **Hub passes one `HubSwarm` to every node and join.** A connection is routed to nodes by the channels the other
   end opens (pair by workspace tag), and a node opens its channel on a connection only for a device it knows as a
   member, or dialled for that workspace, or that opened it first. `also` tunnels deleted. Suspend moves to the hub.
7. Then stage d of the plan.

### Three riskiest points
1. **A removed key cannot come back for one workspace.** Today a server taken out rejoins under a new key because
   members refuse the old one before its hello (`hub-joins.ts:268-284`, `peers/nodeMembership.ts:282-285`). With one
   key per hub that way is gone, for servers and for "Remove this device from this workspace" followed by a new
   invite. It needs a policy answer (a later record that lets a removed key in again, or removal by person only as
   step 4 has it) before stage b ships. The same question decides the carry for existing folders' keys.
2. **Shared back-pressure and bounds.** `conn.pause()`, `MAX_BACKLOG`, `BEFORE_LET_IN`, `MAX_UNACCEPTED` and the
   link budget were all sized for one workspace per connection (`peers/link.ts:842-851, 868-877, 909-913,
   1005-1027`; `peers/node.ts:1028-1037`). On one connection a stranger let into nothing can open a channel per
   workspace tag, and one slow workspace stalls the rest. Each bound has to be restated per connection.
3. **Which workspace a connection is for, without saying which workspaces a hub holds.** Today a device learns a
   workspace only by finding it. On a shared connection, if a hub opens a channel for each of its workspaces to
   whoever connects, the ids let that device test for workspaces it knows the id of; `also` avoided this with codes
   from the secret (`peers/tunnels.ts:138-153`), which a joining device does not have (`peers/node.ts:561`). Also
   links between a fork and its origin carry two different workspace ids on one link (`peers/hearing.ts:322-324`),
   so "the id is the workspace id" has no single answer there.

### Unsure, or not read
- Not read: `peers/peers.ts` beyond lines 438 and 565; `peers/inbox.ts`, `members.ts`, `welcomes.ts` close sites;
  `youStore.ts` and how the settings store's membership uses its device key; `peers/pairing.ts` flow; `hub-meeting.ts`;
  `core/server/src/hub-server.ts`; the hub and server tests; decisions 0138, 0740, 0883, 0099, 0933 themselves (only the
  code that cites them).
- Not verified by running: the Corestore pair overwrite (3.5), the fork/origin topic clash (6), what Hyperswarm does
  when two swarms listen under one key on one DHT node (step 5).
- I did not check whether a `PeerLink` over a tunnel (Noise inside a channel) satisfies Corestore's
  `outerStream.noiseStream` today; it is the same code path as now either way.
- I did not look at the iOS/Android hosts or `core/host-bare` sources for their own use of the swarm.
