// The component's host part (kuraa.host 5.0): what the feature does in the background, here, for each workspace, one
// route its page half may ask (/api/features/example.hello/hello). Its name, what it does and whether a workspace has
// it on until someone turns it off are its manifest's ("label", "description", "onByDefault" in package.json). A
// feature with nothing to do in the background has no host part: drop this file and "host" from the manifest.
import { defineHost } from '@kuraa/feature-kit/host';

export default defineHost({
  id: 'example.hello',
  workspace: () => ({
    routes: [{ method: 'GET', path: 'hello', handle: () => ({ body: { hello: 'from the host' } }) }],
  }),
});
