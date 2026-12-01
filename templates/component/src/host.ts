// The component's host half: what the host knows of the feature (its id, its name, whether a workspace has it on until
// someone turns it off), and what it does there: here, one route its page half may ask (/api/features/example.hello/hello).
import { defineFeature } from '@kuraa/feature-kit/host';

export default defineFeature({
  id: 'example.hello',
  label: 'Hello',
  description: 'Says hello in the page.',
  onByDefault: true,
  open: () => ({
    routes: [{ method: 'GET', path: 'hello', handle: () => ({ body: { hello: 'from the host' } }) }],
  }),
});
