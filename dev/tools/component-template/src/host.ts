// The component's host part (kuraa.host 6.0): what the feature does in the background, here, for each workspace, one
// route its page part may ask (/api/features/example.hello/hello). Its name, what it does and whether a workspace has
// it on until someone turns it off are its manifest's ("label", "description", "onByDefault" in package.json). A
// feature with nothing to do in the background has no host part: drop this file and "host" from the manifest.
import { defineHost, route } from '@kuraa-writer/host-kit';
import { HELLO } from './routes.js';

export default defineHost({
  id: 'example.hello',
  workspace: () => ({
    routes: [route(HELLO, () => ({ hello: 'from the host' }))],
  }),
});

// A server's feature ("scope": "server" in the manifest, 1001) has no part for a workspace: its part is made once as
// the server starts, from what the server gives it (its folder, its options as whoever runs it set them, its clocks, the
// network), with routes anyone may ask (under /c/<id>/ on the server) and requests asked over the paired channel, each
// point in its manifest's "requires" and "may" ("server.web", "server.requests"). As:
//
// import { defineHost, serverRequest, serverRoute } from '@kuraa-writer/host-kit';
//
// export default defineHost({
//   id: 'example.hello',
//   server: (ctx) => ({
//     routes: [
//       serverRoute(HELLO, { why: 'Says hello to whoever asks; no cookie read', pace: 'page' }, () => ({
//         hello: `from ${String(ctx.options().name ?? 'the server')}`,
//       })),
//     ],
//     requests: [serverRequest({ kind: 'count', who: 'owner', answer: () => ({ count: 1 }) })],
//   }),
// });
