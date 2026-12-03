// A feature from a package, as someone outside the repository would write one (0196): plain JavaScript, no imports,
// its id its publisher's. What the kit's defineFeature would stamp is written out.
export default {
  apiVersion: 4,
  apiMinor: 0,
  id: 'acme.cloud',
  label: 'Cloud',
  description: 'Says hello from a package.',
  open: () => ({ routes: [{ method: 'GET', path: 'hello', handle: () => ({ body: { hello: 'from a package' } }) }] }),
};
