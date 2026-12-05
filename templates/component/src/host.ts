// The component's host half: what the feature does in the background, here one route its page half may ask
// (/api/features/example.hello/hello). Its name, what it does and whether a workspace has it on until someone turns it
// off are its manifest's ("label", "description", "onByDefault" in package.json). A feature with nothing to do in the
// background has no host half: drop this file and "host" from the manifest.
import { defineFeature } from '@kuraa/feature-kit/host';

export default defineFeature({
  id: 'example.hello',
  open: () => ({
    routes: [{ method: 'GET', path: 'hello', handle: () => ({ body: { hello: 'from the host' } }) }],
  }),
});
