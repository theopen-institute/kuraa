---
status: done
area: components
changes: [1000]
---
# 1001 · A server takes components

> Settles [1000](1000-what-the-review-of-21-december-found.md)'s third question, and is built with its items.

**Status: done** (steps 1–3 built, r1221-server-parts; 4–7, r1221-server-components). The review of 21 December found that nothing of a server's can be a component,
Kuraa's own or another's: what its web side answers with no session is a fixed table (`core/server/src/web.ts`,
`opens`), what it answers a person's computer over the pairing channel a fixed list of kinds (`Paired.answerAs`,
`AddRequest`), and what it runs beside its hub is made by hand in `core/server/src/index.ts`. The owner (2026-12-21):
*"let's make servers able to handle components, and the two examples you list are good examples of what a server
component could look like"*: the wake relay (`push.ts`, 0400) and the reports inbox (`reports.ts`, 0936).

Every kind of component is meant to be addable from elsewhere (0196); a server is the one host where none could be.

## What is decided

1. **A host part may have a part for a server.** `defineHost({ …, server(ctx) { return { routes, requests, close }; } })`,
   beside `workspace(ctx)` and `person(ctx)`: made once as a server starts, where the component is on for it, and closed
   as it stops, opened and closed by the one pair every part is (1000, K5: a thenable, a throw and the limit on `close()`
   handled once). It runs in the server's own process, never in a person's server device's, which loads no server part.
   Its context (`kuraa.server`, host-kit) gives what a part needs and no more: a folder of its own under the server's
   data (`ctx.kept`), `ctx.log`, `ctx.fetch` by the network rule, its options (4), `ctx.every`, the server's address
   where it has a web side, and who a request is from. It is given no workspace, no person's keys and no one's copy.
2. **Its scope is the server's.** A manifest's `scope: 'server'`, a fourth beside a workspace's, a person's and a
   device's (0592): on where whoever runs the server has it on, off until then. Added as any component is, by whoever
   runs the server alone (git, zip, folder, the catalogue; 0925); nothing synced and no member turns one on.
3. **Two contribution points, the server's own.**
   - **`server.web`**: what its web side answers with no session. A contribution is a route as feature-kit's typed
     routes are (`defineRoute`: method, path, schemas, the most its body may be), with what the table asks of each of
     its own today: **why** it may be answered with no session, in words (0792 A5), and whether it is asked before the
     checks of where a request comes from. The core counts tries for it (`tooOften`, by a pace the route names: a
     page's, a device's, an upload's), reads no cookie for it, sets the headers every answer has, and gives a body as a
     stream bounded by what the route said. A component's routes are under `/c/<its id>/…`. One of Kuraa's own may
     name a path at the top (`/push/`, `/reports`), as phones and devices already out ask there.
   - **`server.requests`**: what it answers a person's computer, as the identity the request is from, checked by the
     core as every request is (its log as kept, a device removed refused). A contribution names its kind and **who may
     ask**: the owner, an admin, anyone with an account here, anyone at all; the core refuses the rest before the part
     hears of it, and answers the role's refusal by its code (1000, R5). On the wire one new kind carries them all
     (`{ t: 'component', feature, kind, body }`), so a component adds none to `AddRequest`.
   Both are named in the manifest as any point is (`requires`), with `may: ['server.web']`, `['server.requests']`
   checked as the part contributes. Settings › Components on the server's page says what each adds, with each open
   route's why.
4. **Its options are its own, set by whoever runs the server.** A schema in the manifest (as 1000's M1 gives an engine
   and an environment), kept with the server's settings, set from its page in the app or by `kuraa server`; a secret
   among them (the app's push key) is a file's path or a credential, never a value in the settings. The flags of today
   (`--push-key`, `--push-key-id`, `--push-team`, `--push-topic`) go on being read, as its options.
5. **The reports inbox and the wake relay are the first two**, Kuraa's own (`server-reports`, `server-push`): each its
   routes through `server.web` at the paths they have, its store in its own folder (a carry moves `reports/` and
   `push-relay.json`), its counts and limits with it. What the core keeps of each is what a device does: sending a
   report (the host's `reports.ts`, which needs the logs and runs as a host stops) and a phone's registering and being
   woken. That a server takes reports, and where its relay is, are said to devices as now (`reportsAt`, the hello), from
   what the components contribute.

## Steps

1. The server part, its context and scope: host-kit (a minor), the manifest's schema, loading in `core/server`, on and
   off in the server's settings; a fixture component that only logs. *Built (r1221-server-parts): `kuraa.server` 1.0,
   `"scope": "server"`, core/server's `serverParts.ts`; on and off in its `settings.json` (`components`), else the
   manifest's `onByDefault`, not yet from the app nor `kuraa server`.* *Settled (owner, 2026-12-21): where its settings
   say nothing, the manifest's `onByDefault` is followed, not off as 2 above has it: as built.*
2. `server.web`: the point, the table made from the core's own and the contributions, pacing and bounds in the core;
   the fixture answers a route. *Built (r1221-server-parts): `ServerPart.routes`, `serverRoute`, `serverWeb.ts`; each
   component's tries counted apart by its pace; a body read whole or given as it comes (`stream`); nothing else under
   `/c/` answered.*
3. `server.requests`: the point, the one kind on the wire, who-may-ask checked before the part; the fixture answers a
   request for an admin and is refused for anyone else. *Built (r1221-server-parts): `ServerPart.requests`,
   `serverRequest`, `{ t: 'component', … }` answered `{ t: 'component', body }`, refusals by their code (`RefusalCode`);
   a server before it answers the kind as a request it does not take.*
4. Options: the schema, kept and set; the flags read as options. *Built (r1221-server-components): the manifest's
   `options`, a JSON Schema of an object (each a string, number, integer or boolean; `"secret": "file"` the path of a
   file holding it), a server's feature's alone for now; kept with the server's settings (`componentOptions`), set by
   `kuraa server components <id> <option>=<value>` (which also turns one on or off) or given on its command line, which
   wins; checked as its part is given them (`serverOptions.ts`), read again as they change (`ctx.options()`); a part
   whose required options nothing set not made, the log saying how to set them. A secret as a credential is not built:
   a server keeps no credentials of its own yet. Setting them from the app waits on Not decided's second item.*
5. `server-reports` out of `core/server/src/reports.ts` and its route, with its carry. *Built
   (r1221-server-components): `components/server-reports`, on by default (its default; whether it takes reports its
   option `takes`, so a server that took none still answers that it takes none, as devices know it); its routes at
   `/reports/key` and `/reports`; how many at once the route's (`server.web` 1.1's `atOnce`); the carry
   `server-reports-moved` (the carries' new scope, a server's, run as it starts and by `kuraa server reports`) moves
   `reports/` into the component's folder, every report kept and none written over, and `takes` into the option;
   `kuraa server reports` the core's command over the component's store (Not decided's first item answered so, for
   now). Its replies are 200 where 201 was, and its refusals `{ error: { code, message } }`, which the host reads.*
6. `server-push` out of `core/server/src/push.ts` and its route, with its carry. *Built (r1221-server-components):
   `components/server-push`, on by default, made only where its required options are set (the app's push key: the
   `--push-*` flags, read as its options, or `kuraa server components server-push keyFile=…`), as the relay ran only
   with them before; its routes at `/push/register`, `/push/wake`, `/push/forget`; Apple's library loaded only as its
   part is made, and left out of the desktop app's host; the carry `server-push-moved` moves `push-relay.json` into its
   folder. The phone's registering and being woken unchanged but for its statuses (200 where 202 was).*
7. The wiki's pages (Making components, Running a server) and the component template. *Built
   (r1221-server-components): Making components' "A server's part", Running a server's components and options, the
   template's commented server part and its README; `fakeServer` in the test kit's fakes. And a page's `FeatureStatus`
   never a server's (its `scope` narrowed): no host loads a server's feature, and Kuraa's own two are a group apart
   (own-components' `serverFeatures`), passed to a server alone.*

## Not decided

- A component's commands. `kuraa server reports [on | off | <id> | remove <id>]` opens the inbox's folder from a second
  process while the server runs: whether a server part gives commands, asked of the running
  server, or the reports' stay the core's command over the component's store. For now the latter (step 5).
- Where a server component's settings are drawn in the app. Your server's page has its parts (0722, no new sections):
  whether a server component's options are drawn there from its schema alone, or its page part may contribute a panel.
  *Settled (owner, 2026-12-21): on that server's page in the app, for its owner alone; a later step.*
- Whether a component from elsewhere may ever name a path at the top, or only under `/c/<id>/`.

## Later

- A server's components' settings on that server's page in the app, for its owner alone (Not decided's second item,
  settled). Until then, `kuraa server components`.
- A server's other small parts as components, where there is a reason: TLS issuance (`tls.ts`), mail (`mail.ts`), the
  meeting point (`meeting.ts`). Accounts and the sign-in pages stay the core's (they share one store with the server
  devices, 0713). *Known limit.*
- A server part's contributions to what a person's server device does (none today: the two are apart by design).
  *Known limit.*
